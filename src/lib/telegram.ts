const CHUNK_SIZE = 19 * 1024 * 1024;

export const SAFE_INLINE_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'video/mp4',
  'audio/mpeg',
  'text/plain',
]);

export function parseBotIndex(raw: string | null | undefined, fallback: number = 1): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 5) {
    return fallback;
  }
  return parsed;
}

export function resolveSafeInlineMime(requestedMime?: string | null): {
  contentType: string;
  allowInline: boolean;
} {
  const normalized = (requestedMime || '').split(';')[0].trim().toLowerCase();
  if (SAFE_INLINE_MIME_TYPES.has(normalized)) {
    return { contentType: normalized, allowInline: true };
  }
  return { contentType: 'application/octet-stream', allowInline: false };
}

export function buildContentDisposition(fileName: string, inline: boolean): string {
  if (inline) return 'inline';
  const cleanName = (fileName || 'download').replace(/[\r\n"]/g, '_');
  const asciiFallback = cleanName.replace(/[^\x20-\x7E]/g, '_') || 'download';
  const utf8Encoded = encodeURIComponent(cleanName);
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${utf8Encoded}`;
}

export function getTelegramBotToken(botIndex: number = 1): string {
  const safeIndex = Number.isInteger(botIndex) && botIndex >= 1 && botIndex <= 5 ? botIndex : 1;
  const token = process.env[`TELEGRAM_BOT_TOKEN_${safeIndex}`];
  if (!token) {
    throw new Error('Telegram bot token is not configured');
  }
  return token;
}

export function getConfiguredBotIndexes(): number[] {
  const indexes: number[] = [];
  for (let i = 1; i <= 5; i++) {
    if (process.env[`TELEGRAM_BOT_TOKEN_${i}`]) {
      indexes.push(i);
    }
  }
  return indexes;
}

export function getDefaultChatId(): string {
  return process.env.TELEGRAM_CHANNEL_ID || '-1003810443754';
}

export function extractTelegramMediaInfo(result: any): {
  file_id: string;
  file_unique_id?: string;
  file_name?: string;
  file_size?: number;
  mime_type?: string;
} | null {
  if (!result || typeof result !== 'object') return null;
  return (
    result.document ||
    result.animation ||
    result.audio ||
    result.video ||
    result.sticker ||
    null
  );
}

export function parseTelegramFilePath(filePath: string): {
  fileId: string;
  messageId: number | null;
  isChunked: boolean;
  chunks: { fileId: string; messageId: number | null }[];
} {
  if (filePath.startsWith('chunk:')) {
    const chunkData = filePath.slice(6);
    const chunks = chunkData
      .split(',')
      .filter(Boolean)
      .map((part) => {
        const [fid, mid] = part.split('|');
        const parsedMid = mid ? parseInt(mid, 10) : null;
        return {
          fileId: fid,
          messageId: parsedMid && !Number.isNaN(parsedMid) ? parsedMid : null,
        };
      });
    return {
      fileId: chunks[0]?.fileId || '',
      messageId: chunks[0]?.messageId || null,
      isChunked: true,
      chunks,
    };
  }

  const parts = filePath.split('|');
  const parsedMid = parts[1] ? parseInt(parts[1], 10) : null;
  return {
    fileId: parts[0],
    messageId: parsedMid && !Number.isNaN(parsedMid) ? parsedMid : null,
    isChunked: false,
    chunks: [
      {
        fileId: parts[0],
        messageId: parsedMid && !Number.isNaN(parsedMid) ? parsedMid : null,
      },
    ],
  };
}

export class TelegramFileTooLargeError extends Error {
  constructor(fileId: string) {
    super(`File ${fileId} exceeds maximum download size`);
    this.name = 'TelegramFileTooLargeError';
  }
}

export class TelegramRateLimitError extends Error {
  retryAfter: number;

  constructor(retryAfter: number, description?: string) {
    super(description || `Telegram rate limit exceeded, retry after ${retryAfter}s`);
    this.name = 'TelegramRateLimitError';
    this.retryAfter = Math.max(1, Math.ceil(retryAfter));
  }
}

export async function uploadFileChunked(
  buffer: Buffer,
  fileName: string,
  mimeType: string,
  caption?: string
): Promise<{ file_path: string; file_name: string; file_size: number; mime_type: string; telegram_bot_index: number }> {
  const chatId = getDefaultChatId();
  const activeBots = getConfiguredBotIndexes();
  const botIndex = activeBots[0] || 1;
  const botToken = getTelegramBotToken(botIndex);

  if (buffer.length <= CHUNK_SIZE) {
    const formData = new FormData();
    const blob = new Blob([new Uint8Array(buffer)], { type: mimeType });
    formData.append('document', blob, fileName);
    formData.append('chat_id', chatId);
    if (caption) formData.append('caption', caption);

    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendDocument`, {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.description || 'Telegram upload failed');

    const media = extractTelegramMediaInfo(data.result);
    if (!media?.file_id) throw new Error('Invalid Telegram upload response');

    const messageId = data.result?.message_id;
    return {
      file_path: messageId ? `${media.file_id}|${messageId}` : media.file_id,
      file_name: media.file_name || fileName,
      file_size: media.file_size || buffer.length,
      mime_type: media.mime_type || mimeType,
      telegram_bot_index: botIndex,
    };
  }

  const chunks: string[] = [];
  let offset = 0;
  let part = 1;
  const totalParts = Math.ceil(buffer.length / CHUNK_SIZE);

  while (offset < buffer.length) {
    const end = Math.min(offset + CHUNK_SIZE, buffer.length);
    const chunkBuffer = buffer.subarray(offset, end);
    const chunkFileName = `${fileName}.part${part}of${totalParts}`;

    const formData = new FormData();
    const blob = new Blob([new Uint8Array(chunkBuffer)], { type: mimeType });
    formData.append('document', blob, chunkFileName);
    formData.append('chat_id', chatId);
    formData.append('caption', `${caption || fileName} (part ${part}/${totalParts})`);

    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendDocument`, {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.description || `Telegram upload failed at part ${part}`);

    const media = extractTelegramMediaInfo(data.result);
    if (!media?.file_id) throw new Error(`Invalid Telegram response at part ${part}`);

    chunks.push(`${media.file_id}|${data.result.message_id}`);
    offset = end;
    part++;
  }

  return {
    file_path: `chunk:${chunks.join(',')}`,
    file_name: fileName,
    file_size: buffer.length,
    mime_type: mimeType,
    telegram_bot_index: botIndex,
  };
}

export async function downloadFileAuto(
  filePath: string,
  botIndex: number = 1
): Promise<{ buffer: Buffer }> {
  const botToken = getTelegramBotToken(botIndex);
  const { isChunked, chunks, fileId } = parseTelegramFilePath(filePath);

  if (!isChunked) {
    return downloadSingleFile(fileId, botToken);
  }

  const buffers: Buffer[] = [];
  for (const chunk of chunks) {
    const result = await downloadSingleFile(chunk.fileId, botToken);
    buffers.push(result.buffer);
  }
  return { buffer: Buffer.concat(buffers) };
}

/**
 * Streams a single or chunked Telegram file directly without buffering the entire payload
 * in a single response body — enables 7–9MB+ previews & downloads on serverless hosts.
 */
export async function streamTelegramFile(
  filePath: string,
  botIndex: number = 1
): Promise<{ stream: ReadableStream<Uint8Array>; contentLength: number | null }> {
  const { isChunked, chunks, fileId } = parseTelegramFilePath(filePath);

  if (!isChunked) {
    const downloadUrl = await getDirectDownloadUrl(fileId, botIndex);
    const res = await fetch(downloadUrl);
    if (!res.ok || !res.body) {
      throw new Error(`Failed to stream file: ${res.statusText || res.status}`);
    }
    const rawLen = res.headers.get('content-length');
    const parsedLen = rawLen ? Number.parseInt(rawLen, 10) : NaN;
    return {
      stream: res.body as ReadableStream<Uint8Array>,
      contentLength: Number.isFinite(parsedLen) && parsedLen > 0 ? parsedLen : null,
    };
  }

  // Resolve all chunk URLs upfront so any missing/too-large error throws before headers are sent
  const chunkUrls: string[] = [];
  for (const chunk of chunks) {
    const url = await getDirectDownloadUrl(chunk.fileId, botIndex);
    chunkUrls.push(url);
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for (const url of chunkUrls) {
          const res = await fetch(url);
          if (!res.ok || !res.body) {
            throw new Error(`Failed to stream chunk: ${res.statusText || res.status}`);
          }
          const reader = (res.body as ReadableStream<Uint8Array>).getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) controller.enqueue(value);
          }
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
  });

  return { stream, contentLength: null };
}

async function downloadSingleFile(fileId: string, botToken: string): Promise<{ buffer: Buffer }> {
  const infoUrl = `https://api.telegram.org/bot${botToken}/getFile?file_id=${encodeURIComponent(fileId)}`;
  const infoRes = await fetch(infoUrl);
  const infoData = await infoRes.json();

  if (!infoData.ok) {
    if (String(infoData.description || '').toLowerCase().includes('file is too big')) {
      throw new TelegramFileTooLargeError(fileId);
    }
    throw new Error(`Cannot get file info: ${infoData.description}`);
  }

  const filePath = infoData.result.file_path;
  const downloadUrl = `https://api.telegram.org/file/bot${botToken}/${filePath}`;
  const fileRes = await fetch(downloadUrl);

  if (!fileRes.ok) throw new Error(`Failed to download file: ${fileRes.statusText}`);

  const buffer = Buffer.from(await fileRes.arrayBuffer());
  return { buffer };
}

export async function getDirectDownloadUrl(fileId: string, botIndex: number = 1): Promise<string> {
  const botToken = getTelegramBotToken(botIndex);
  const cleanFileId = fileId.split('|')[0];
  const infoUrl = `https://api.telegram.org/bot${botToken}/getFile?file_id=${encodeURIComponent(cleanFileId)}`;
  const infoRes = await fetch(infoUrl);
  const infoData = await infoRes.json();
  if (!infoData.ok) {
    if (infoRes.status === 429 || infoData.error_code === 429 || infoData.parameters?.retry_after) {
      throw new TelegramRateLimitError(
        Number(infoData.parameters?.retry_after) || 5,
        infoData.description
      );
    }
    if (String(infoData.description || '').toLowerCase().includes('file is too big')) {
      throw new TelegramFileTooLargeError(cleanFileId);
    }
    throw new Error(`Cannot get file info: ${infoData.description}`);
  }
  return `https://api.telegram.org/file/bot${botToken}/${infoData.result.file_path}`;
}

export async function deleteMessageFromTelegram(messageId: number, botIndex: number = 1): Promise<boolean> {
  const botToken = getTelegramBotToken(botIndex);
  const chatId = getDefaultChatId();
  const res = await fetch(`https://api.telegram.org/bot${botToken}/deleteMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, message_id: messageId }),
  });
  const data = await res.json();
  return Boolean(data.ok);
}

export async function deleteTelegramMessagesBatch(
  messageIds: number[],
  botIndex: number = 1,
  concurrency: number = 5
): Promise<void> {
  const uniqueIds = Array.from(new Set(messageIds.filter((id) => Number.isInteger(id) && id > 0)));
  if (uniqueIds.length === 0) return;

  const limit = Math.max(1, Math.min(concurrency, uniqueIds.length));
  let cursor = 0;

  const worker = async () => {
    while (cursor < uniqueIds.length) {
      const current = cursor++;
      const messageId = uniqueIds[current];
      try {
        await deleteMessageFromTelegram(messageId, botIndex);
      } catch (err) {
        console.error(`Telegram deleteMessage failed for ${messageId}:`, err);
      }
    }
  };

  await Promise.all(Array.from({ length: limit }, () => worker()));
}

/* ─── Dedicated Telegram File Channel (Avatars & Student ID Cards) ─── */

export function getTelegramFileBotConfig(): { botToken: string; chatId: string } {
  const botToken = process.env.TELEGRAM_FILE_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_FILE_CHANNEL_ID?.trim();
  if (!botToken || !chatId) {
    throw new Error('TELEGRAM_FILE_BOT_TOKEN hoặc TELEGRAM_FILE_CHANNEL_ID chưa được cấu hình');
  }
  return { botToken, chatId };
}

export function isValidTelegramFileId(fileId: string): boolean {
  return /^[A-Za-z0-9_-]{10,200}$/.test(fileId);
}

export async function uploadToTelegramFileChannel(
  buffer: Buffer,
  fileName: string,
  mimeType: string,
  caption?: string
): Promise<{
  fileId: string;
  messageId: number | null;
  fileRef: string;
  mimeType: string;
}> {
  const { botToken, chatId } = getTelegramFileBotConfig();

  const formData = new FormData();
  const blob = new Blob([new Uint8Array(buffer)], { type: mimeType });
  // Send as document so Telegram preserves original image quality without compression
  formData.append('document', blob, fileName);
  formData.append('chat_id', chatId);
  if (caption) formData.append('caption', caption.slice(0, 1000));

  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendDocument`, {
    method: 'POST',
    body: formData,
  });
  const data = await res.json();
  if (!data.ok) {
    throw new Error(data.description || 'Tải tệp lên Telegram thất bại');
  }

  const media = extractTelegramMediaInfo(data.result);
  if (!media?.file_id) {
    throw new Error('Phản hồi tải tệp từ Telegram không hợp lệ');
  }

  const messageId =
    typeof data.result?.message_id === 'number' ? data.result.message_id : null;
  const fileRef = messageId ? `${media.file_id}|${messageId}` : media.file_id;

  return {
    fileId: media.file_id,
    messageId,
    fileRef,
    mimeType: media.mime_type || mimeType,
  };
}

export async function downloadFromTelegramFileChannel(
  rawFileRef: string
): Promise<{ buffer: Buffer; telegramFilePath: string }> {
  const { botToken } = getTelegramFileBotConfig();
  const cleanFileId = rawFileRef.split('|')[0].trim();

  if (!isValidTelegramFileId(cleanFileId)) {
    throw new Error('Telegram fileId không hợp lệ');
  }

  const infoUrl = `https://api.telegram.org/bot${botToken}/getFile?file_id=${encodeURIComponent(cleanFileId)}`;
  const infoRes = await fetch(infoUrl, { cache: 'no-store' });
  const infoData = await infoRes.json();

  if (!infoData.ok || !infoData.result?.file_path) {
    if (String(infoData.description || '').toLowerCase().includes('file is too big')) {
      throw new TelegramFileTooLargeError(cleanFileId);
    }
    throw new Error(infoData.description || 'Không thể lấy thông tin tệp từ Telegram');
  }

  const telegramFilePath = String(infoData.result.file_path);
  const downloadUrl = `https://api.telegram.org/file/bot${botToken}/${telegramFilePath}`;
  const fileRes = await fetch(downloadUrl, { cache: 'no-store' });
  if (!fileRes.ok) {
    throw new Error(`Không thể tải tệp từ Telegram: ${fileRes.statusText}`);
  }

  const buffer = Buffer.from(await fileRes.arrayBuffer());
  return { buffer, telegramFilePath };
}

export async function deleteFromTelegramFileChannel(messageId: number): Promise<boolean> {
  try {
    const { botToken, chatId } = getTelegramFileBotConfig();
    const res = await fetch(`https://api.telegram.org/bot${botToken}/deleteMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, message_id: messageId }),
    });
    const data = await res.json();
    return Boolean(data.ok);
  } catch {
    return false;
  }
}
