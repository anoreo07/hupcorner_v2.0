'use client';

export interface FileChunk {
  index: number;
  blob: Blob;
  fileName: string;
  totalChunks: number;
}

const CHUNK_SIZE = 4 * 1024 * 1024;
const MAX_CONCURRENT_UPLOADS_SMALL = 3;
const MAX_CONCURRENT_UPLOADS_LARGE = 2;
// Telegram channel limit is ~20 messages/minute. Keep an initial burst of 15 chunks,
// then pace launches at ~3.2s intervals (~18.7 chunks/min) to avoid repeated 429 flood waits.
const PACING_BURST_CHUNKS = 15;
const PACING_INTERVAL_MS = 3200;

const MAX_UPLOAD_RETRIES = 6;
const UPLOAD_CHUNK_TIMEOUT_MS = 45_000;
const MAX_CONCURRENT_DOWNLOADS = 4;
const MAX_DOWNLOAD_RETRIES = 4;

export const LARGE_PREVIEW_THRESHOLD_BYTES = 25 * 1024 * 1024; // 25MB
export const LARGE_PREVIEW_MAX_AUTO_CHUNKS = 7; // ~28MB
export const OFFICE_PREVIEW_MAX_BYTES = 9 * 1024 * 1024; // 9MB
export const OFFICE_PREVIEW_MAX_CHUNKS = 3; // 3 x 4MB covers files up to 9MB+

interface RateLimitGate {
  pauseUntil: number;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function waitForGate(gate?: RateLimitGate, signal?: AbortSignal): Promise<void> {
  if (!gate) return;
  while (Date.now() < gate.pauseUntil) {
    await sleep(gate.pauseUntil - Date.now(), signal);
  }
}

function extendGate(gate: RateLimitGate | undefined, waitMs: number): void {
  if (!gate) return;
  const target = Date.now() + waitMs;
  if (target > gate.pauseUntil) {
    gate.pauseUntil = target;
  }
}

function isRetryableHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || (status >= 500 && status <= 599);
}

function parseRetryAfterSeconds(headerValue: string | null, responseText?: string): number | null {
  if (headerValue) {
    const parsed = Number.parseFloat(headerValue);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.ceil(parsed);
    }
  }
  if (responseText) {
    try {
      const json = JSON.parse(responseText);
      const fromBody = Number(json?.retry_after ?? json?.parameters?.retry_after);
      if (Number.isFinite(fromBody) && fromBody > 0) {
        return Math.ceil(fromBody);
      }
      const match = String(json?.error || '').match(/retry after (\d+)/i);
      if (match) {
        const sec = Number.parseInt(match[1], 10);
        if (Number.isFinite(sec) && sec > 0) return sec;
      }
    } catch {
      // ignore non-JSON body
    }
  }
  return null;
}

// Aligned with CHUNK_SIZE so files between 4.0MB and 4.5MB are NEVER truncated
export function needsChunking(fileSize: number): boolean {
  return fileSize > CHUNK_SIZE;
}

export function calculateChunks(fileSize: number): number {
  if (fileSize <= CHUNK_SIZE) return 1;
  return Math.ceil(fileSize / CHUNK_SIZE);
}

export function shouldDeferChunkedPreview(filePath: string, fileSize?: number | null): boolean {
  if (typeof fileSize === 'number' && fileSize > LARGE_PREVIEW_THRESHOLD_BYTES) {
    return true;
  }
  if (filePath.startsWith('chunk:')) {
    const chunkCount = filePath.substring(6).split(',').filter(Boolean).length;
    return chunkCount > LARGE_PREVIEW_MAX_AUTO_CHUNKS;
  }
  return false;
}

/**
 * Returns true when an Office file (.docx, .doc, .pptx, .xlsx) fits within the 9MB preview limit,
 * including chunked Telegram files (streamed / converted server-side up to 9MB).
 */
export function canPreviewOfficeFile(filePath: string, fileSize?: number | null): boolean {
  if (typeof fileSize === 'number' && fileSize > 0) {
    return fileSize <= OFFICE_PREVIEW_MAX_BYTES;
  }
  if (filePath.startsWith('chunk:')) {
    const chunkCount = filePath.substring(6).split(',').filter(Boolean).length;
    return chunkCount > 0 && chunkCount <= OFFICE_PREVIEW_MAX_CHUNKS;
  }
  return true;
}

export function splitFileIntoChunks(file: File): FileChunk[] {
  const chunks: FileChunk[] = [];
  const totalChunks = calculateChunks(file.size);

  if (totalChunks === 1) {
    chunks.push({ index: 0, blob: file, fileName: file.name, totalChunks: 1 });
    return chunks;
  }

  const lastDot = file.name.lastIndexOf('.');
  const baseName = lastDot > 0 ? file.name.substring(0, lastDot) : file.name;
  const extension = lastDot > 0 ? file.name.substring(lastDot) : '';

  for (let i = 0; i < totalChunks; i++) {
    const start = i * CHUNK_SIZE;
    const end = Math.min(start + CHUNK_SIZE, file.size);
    const blob = file.slice(start, end);
    const chunkFileName = `${baseName}.chunk${i + 1}of${totalChunks}${extension}`;

    chunks.push({
      index: i,
      blob: new File([blob], chunkFileName, { type: file.type }),
      fileName: chunkFileName,
      totalChunks,
    });
  }

  return chunks;
}

function sendChunkXhr(
  chunk: FileChunk,
  chatId: string,
  onProgress?: (progress: number) => void,
  botIndex?: number
): Promise<{
  ok: boolean;
  status: number;
  responseText: string;
  retryAfterHeader: string | null;
  networkError?: string;
}> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.timeout = UPLOAD_CHUNK_TIMEOUT_MS;

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && onProgress) {
        const percentComplete = Math.round((event.loaded / event.total) * 100);
        onProgress(percentComplete);
      }
    });

    xhr.addEventListener('load', () => {
      resolve({
        ok: xhr.status === 200,
        status: xhr.status,
        responseText: xhr.responseText,
        retryAfterHeader: xhr.getResponseHeader('Retry-After'),
      });
    });

    xhr.addEventListener('error', () => {
      resolve({
        ok: false,
        status: 0,
        responseText: '',
        retryAfterHeader: null,
        networkError: 'Lỗi kết nối mạng khi tải tệp lên',
      });
    });

    xhr.addEventListener('timeout', () => {
      resolve({
        ok: false,
        status: 408,
        responseText: '',
        retryAfterHeader: null,
        networkError: 'Quá thời gian tải phần tệp lên máy chủ',
      });
    });

    xhr.addEventListener('abort', () => {
      resolve({
        ok: false,
        status: -1,
        responseText: '',
        retryAfterHeader: null,
        networkError: 'Quá trình tải lên đã bị hủy',
      });
    });

    const formData = new FormData();
    formData.append('document', chunk.blob, chunk.fileName);
    if (chatId) formData.append('chat_id', chatId);

    if (chunk.totalChunks > 1) {
      formData.append('caption', `${chunk.fileName} (${chunk.index + 1}/${chunk.totalChunks})`);
    }

    if (botIndex) {
      formData.append('bot_index', String(botIndex));
    }

    xhr.open('POST', '/api/telegram/upload-proxy');
    xhr.send(formData);
  });
}

export async function uploadChunkToTelegram(
  chunk: FileChunk,
  chatId: string,
  onProgress?: (progress: number) => void,
  retryCount = 0,
  botIndex?: number,
  options?: {
    rateLimitGate?: RateLimitGate;
    onStatusMessage?: (message: string) => void;
  }
): Promise<{
  file_id: string;
  message_id: number;
  file_name: string;
  file_size: number;
  chunk_info: string;
  telegram_bot_index?: number;
}> {
  let attempt = retryCount;

  while (true) {
    await waitForGate(options?.rateLimitGate);

    const res = await sendChunkXhr(chunk, chatId, onProgress, botIndex);

    if (res.ok) {
      try {
        const result = JSON.parse(res.responseText);
        if (!result?.file_id) {
          throw new Error('Phản hồi từ máy chủ lưu trữ không hợp lệ');
        }
        return {
          file_id: result.file_id,
          message_id: result.message_id || 0,
          file_name: result.file_name,
          file_size: result.file_size,
          chunk_info: `Chunk ${chunk.index + 1}/${chunk.totalChunks}`,
          telegram_bot_index: result.telegram_bot_index,
        };
      } catch (err) {
        if (attempt >= MAX_UPLOAD_RETRIES) {
          throw err instanceof Error ? err : new Error('Invalid response from server');
        }
      }
    }

    if (res.status === -1) {
      throw new Error(res.networkError || 'Quá trình tải lên đã bị hủy');
    }

    const canRetry =
      attempt < MAX_UPLOAD_RETRIES &&
      (res.status === 0 || isRetryableHttpStatus(res.status));

    if (!canRetry) {
      if (res.networkError) {
        throw new Error(res.networkError);
      }
      try {
        const errorData = JSON.parse(res.responseText);
        throw new Error(errorData.error || `Upload failed with status ${res.status}`);
      } catch (parseErr) {
        if (parseErr instanceof Error && parseErr.message !== 'Unexpected end of JSON input') {
          if (!res.responseText.trim().startsWith('{')) {
            throw new Error(`Tải phần ${chunk.index + 1}/${chunk.totalChunks} thất bại (mã ${res.status})`);
          }
          throw parseErr;
        }
        throw new Error(`Tải phần ${chunk.index + 1}/${chunk.totalChunks} thất bại (mã ${res.status})`);
      }
    }

    attempt += 1;
    onProgress?.(0);

    let waitMs: number;
    if (res.status === 429) {
      const retryAfterSec = parseRetryAfterSeconds(res.retryAfterHeader, res.responseText) ?? 10;
      const boundedSec = Math.min(90, Math.max(2, retryAfterSec));
      const jitterMs = Math.floor(Math.random() * 1000) + 500;
      waitMs = boundedSec * 1000 + jitterMs;
      extendGate(options?.rateLimitGate, waitMs);
      options?.onStatusMessage?.(
        `Telegram tạm giới hạn tốc độ, tự động tiếp tục sau ${boundedSec}s...`
      );
    } else {
      const baseMs = Math.min(16_000, 2000 * Math.pow(2, attempt - 1));
      const jitterMs = Math.floor(Math.random() * 800);
      waitMs = baseMs + jitterMs;
      options?.onStatusMessage?.(
        `Đang thử lại phần ${chunk.index + 1}/${chunk.totalChunks} (lần ${attempt}/${MAX_UPLOAD_RETRIES})...`
      );
    }

    await sleep(waitMs);
  }
}

export async function uploadFileWithChunking(
  file: File,
  chatId: string,
  onProgress?: (progress: number, message?: string) => void,
  botIndex?: number
): Promise<string[]> {
  const chunks = splitFileIntoChunks(file);

  if (chunks.length === 1) {
    onProgress?.(0, 'Đang tải lên...');
    const result = await uploadChunkToTelegram(
      chunks[0],
      chatId,
      (p) => onProgress?.(p),
      0,
      botIndex,
      { onStatusMessage: (msg) => onProgress?.(0, msg) }
    );
    onProgress?.(100, 'Hoàn tất!');
    return [result.message_id ? `${result.file_id}|${result.message_id}` : result.file_id];
  }

  onProgress?.(0, `Chia nhỏ file thành ${chunks.length} phần...`);

  const results = new Array<string>(chunks.length);
  const chunkProgress = new Array<number>(chunks.length).fill(0);
  let completedCount = 0;

  const reportOverall = (msg?: string) => {
    const avg = Math.round(chunkProgress.reduce((a, b) => a + b, 0) / chunks.length);
    onProgress?.(avg, msg);
  };

  const isLargeFile = chunks.length > PACING_BURST_CHUNKS;
  const concurrency = Math.min(
    chunks.length,
    isLargeFile ? MAX_CONCURRENT_UPLOADS_LARGE : MAX_CONCURRENT_UPLOADS_SMALL
  );
  const rateLimitGate: RateLimitGate = { pauseUntil: 0 };

  let nextChunkIndex = 0;
  let launchedCount = 0;
  let nextPacedSlotAt = 0;
  let fatalError: unknown = null;

  const acquireLaunchSlot = async () => {
    const slotNumber = ++launchedCount;
    if (!isLargeFile || slotNumber <= PACING_BURST_CHUNKS) {
      return;
    }
    const now = Date.now();
    const scheduled = Math.max(now, nextPacedSlotAt);
    nextPacedSlotAt = scheduled + PACING_INTERVAL_MS;
    const delay = scheduled - now;
    if (delay > 0) {
      await sleep(delay);
    }
  };

  const worker = async () => {
    while (true) {
      if (fatalError) return;
      const idx = nextChunkIndex++;
      if (idx >= chunks.length) return;

      const chunk = chunks[idx];
      try {
        await acquireLaunchSlot();
        if (fatalError) return;

        const result = await uploadChunkToTelegram(
          chunk,
          chatId,
          (p) => {
            chunkProgress[chunk.index] = p;
            reportOverall(`Đang tải phần ${completedCount + 1}/${chunks.length}...`);
          },
          0,
          botIndex,
          {
            rateLimitGate,
            onStatusMessage: (statusMsg) => reportOverall(statusMsg),
          }
        );

        chunkProgress[chunk.index] = 100;
        completedCount += 1;
        results[chunk.index] = result.message_id
          ? `${result.file_id}|${result.message_id}`
          : result.file_id;
        reportOverall(`Đã tải ${completedCount}/${chunks.length} phần...`);
      } catch (err) {
        if (!fatalError) fatalError = err;
        return;
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  if (fatalError) {
    throw fatalError;
  }

  onProgress?.(100, `✓ Hoàn tất! (${chunks.length} phần)`);
  return results;
}

async function fetchSingleChunkBlobWithRetry(
  fileId: string,
  chunkNumber: number,
  totalChunks: number,
  botIndex: number,
  rateLimitGate: RateLimitGate,
  signal?: AbortSignal
): Promise<Blob> {
  const botQuery = botIndex ? `&botIndex=${botIndex}` : '';
  const url = `/api/telegram/download-chunk?fileId=${encodeURIComponent(fileId)}${botQuery}`;

  let attempt = 0;
  while (true) {
    await waitForGate(rateLimitGate, signal);

    try {
      const res = await fetch(url, { signal });
      if (res.ok) {
        return await res.blob();
      }

      const canRetry =
        attempt < MAX_DOWNLOAD_RETRIES && isRetryableHttpStatus(res.status);
      if (!canRetry) {
        throw new Error(`Không thể tải phần ${chunkNumber}/${totalChunks} (mã ${res.status})`);
      }

      attempt += 1;
      let waitMs: number;
      if (res.status === 429) {
        const text = await res.text().catch(() => '');
        const retrySec = parseRetryAfterSeconds(res.headers.get('Retry-After'), text) ?? 5;
        waitMs = Math.min(60, Math.max(2, retrySec)) * 1000 + 300;
        extendGate(rateLimitGate, waitMs);
      } else {
        waitMs = Math.min(10_000, 1500 * Math.pow(2, attempt - 1)) + Math.floor(Math.random() * 500);
      }
      await sleep(waitMs, signal);
    } catch (err: any) {
      if (err?.name === 'AbortError' || signal?.aborted) {
        throw err;
      }
      if (attempt >= MAX_DOWNLOAD_RETRIES) {
        throw err instanceof Error
          ? err
          : new Error(`Không thể tải phần ${chunkNumber}/${totalChunks}`);
      }
      attempt += 1;
      const waitMs = Math.min(10_000, 1500 * Math.pow(2, attempt - 1)) + Math.floor(Math.random() * 500);
      await sleep(waitMs, signal);
    }
  }
}

export async function downloadTelegramChunksAsBlob(
  filePath: string,
  mimeType: string = 'application/octet-stream',
  botIndex: number = 1,
  onProgress?: (progress: number, message?: string) => void,
  signal?: AbortSignal
): Promise<Blob> {
  const chunks = filePath.startsWith('chunk:')
    ? filePath.substring(6).split(',').filter(Boolean)
    : [filePath].filter(Boolean);

  if (chunks.length === 0) {
    throw new Error('Không tìm thấy dữ liệu tệp để tải');
  }

  onProgress?.(0, `Đang tải ${chunks.length} phần...`);

  const blobs = new Array<Blob>(chunks.length);
  const rateLimitGate: RateLimitGate = { pauseUntil: 0 };
  const concurrency = Math.min(MAX_CONCURRENT_DOWNLOADS, chunks.length);

  let nextIndex = 0;
  let completed = 0;
  let fatalError: unknown = null;

  const worker = async () => {
    while (true) {
      if (fatalError || signal?.aborted) return;
      const idx = nextIndex++;
      if (idx >= chunks.length) return;

      const fileId = chunks[idx].split('|')[0];
      try {
        const blob = await fetchSingleChunkBlobWithRetry(
          fileId,
          idx + 1,
          chunks.length,
          botIndex,
          rateLimitGate,
          signal
        );
        blobs[idx] = blob;
        completed += 1;
        const pct = Math.round((completed / chunks.length) * 85);
        onProgress?.(pct, `Đang tải phần ${completed}/${chunks.length} (${pct}%)...`);
      } catch (err) {
        if (!fatalError) fatalError = err;
        return;
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  if (fatalError) {
    throw fatalError;
  }

  onProgress?.(90, 'Đang ghép tệp...');
  return new Blob(blobs, { type: mimeType });
}

export async function downloadFileParallel(
  filePath: string,
  fileName: string,
  onProgress?: (progress: number, message?: string) => void,
  botIndex: number = 1
): Promise<void> {
  if (!filePath.startsWith('chunk:')) {
    const a = document.createElement('a');
    const botQuery = botIndex ? `&botIndex=${botIndex}` : '';
    a.href = `/api/telegram/download?fileId=${encodeURIComponent(filePath)}&fileName=${encodeURIComponent(fileName)}${botQuery}`;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }

  const mergedBlob = await downloadTelegramChunksAsBlob(
    filePath,
    'application/octet-stream',
    botIndex,
    onProgress
  );

  onProgress?.(95, 'Đang lưu tệp...');
  const url = URL.createObjectURL(mergedBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Delay revokeObjectURL so browsers finish initiating large (>100MB) blob downloads safely
  setTimeout(() => URL.revokeObjectURL(url), 10_000);

  onProgress?.(100, 'Hoàn tất!');
}
