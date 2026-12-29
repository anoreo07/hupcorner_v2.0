import { getSupabaseAdmin } from '../supabaseAdmin';
import type { ConflictNote, PolicyChunk, StructuredModelOutput } from './types';
import type { ChatbotUserTier } from './auth';
import {
  CHATBOT_CIRCUIT_BREAKER_COOLDOWN_MS,
  CHATBOT_CIRCUIT_BREAKER_FAILURES,
  CHATBOT_MODELS,
  CHATBOT_SAFETY_STOP_RATIO,
  CHATBOT_TOTAL_DEADLINE_MS,
  EMBEDDING_MODEL_CONFIG,
  FLASH_LITE_GUEST_RESERVE_THRESHOLD,
  FLASH_LITE_PHARMACY_PRIORITY_THRESHOLD,
  RESPONSE_JSON_SCHEMA,
  SYSTEM_PROMPT_V1,
  getPacificDateString,
  type ModelConfig,
} from './config';
import { estimateTokenCount } from './text-utils';

export interface ModelUsageRecord {
  model_id: string;
  window_date_pt: string;
  rpd_used: number;
  minute_bucket: number;
  rpm_used: number;
  tpm_used: number;
  consecutive_failures: number;
  circuit_open_until: string | null;
  disabled_until_reset: boolean;
  disabled_reason: string | null;
}

export interface ModelQuotaStore {
  getUsage(modelId: string, now: Date): Promise<ModelUsageRecord>;
  saveUsage(record: ModelUsageRecord): Promise<void>;
}

function emptyUsage(modelId: string, now: Date): ModelUsageRecord {
  return {
    model_id: modelId,
    window_date_pt: getPacificDateString(now),
    rpd_used: 0,
    minute_bucket: Math.floor(now.getTime() / 60_000),
    rpm_used: 0,
    tpm_used: 0,
    consecutive_failures: 0,
    circuit_open_until: null,
    disabled_until_reset: false,
    disabled_reason: null,
  };
}

function rollUsageWindows(record: ModelUsageRecord, now: Date): ModelUsageRecord {
  const todayPt = getPacificDateString(now);
  const curMinute = Math.floor(now.getTime() / 60_000);
  const next = { ...record };

  if (next.window_date_pt !== todayPt) {
    next.window_date_pt = todayPt;
    next.rpd_used = 0;
    next.disabled_until_reset = false;
    if (next.disabled_reason === 'RPD_EXHAUSTED') {
      next.disabled_reason = null;
    }
  }
  if (next.minute_bucket !== curMinute) {
    next.minute_bucket = curMinute;
    next.rpm_used = 0;
    next.tpm_used = 0;
  }
  return next;
}

/**
 * Shared DB-backed quota & circuit breaker store (PostgreSQL `chatbot_model_usage`).
 * Never stores shared quota exclusively in serverless RAM.
 */
export function createSupabaseModelQuotaStore(): ModelQuotaStore {
  return {
    async getUsage(modelId: string, now: Date): Promise<ModelUsageRecord> {
      try {
        const supabase = getSupabaseAdmin();
        const { data, error } = await (supabase.from('chatbot_model_usage') as any)
          .select('*')
          .eq('model_id', modelId)
          .maybeSingle();
        if (!error && data) {
          return rollUsageWindows(
            {
              model_id: data.model_id,
              window_date_pt: String(data.window_date_pt).slice(0, 10),
              rpd_used: Number(data.rpd_used) || 0,
              minute_bucket: Number(data.minute_bucket) || 0,
              rpm_used: Number(data.rpm_used) || 0,
              tpm_used: Number(data.tpm_used) || 0,
              consecutive_failures: Number(data.consecutive_failures) || 0,
              circuit_open_until: data.circuit_open_until || null,
              disabled_until_reset: Boolean(data.disabled_until_reset),
              disabled_reason: data.disabled_reason || null,
            },
            now
          );
        }
      } catch {
        // DB not migrated yet -> treat as fresh zero record
      }
      return emptyUsage(modelId, now);
    },

    async saveUsage(record: ModelUsageRecord): Promise<void> {
      try {
        const supabase = getSupabaseAdmin();
        await (supabase.from('chatbot_model_usage') as any).upsert(
          {
            ...record,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'model_id' }
        );
      } catch {
        // silent when DB tables aren't migrated yet
      }
    },
  };
}

export function createInMemoryModelQuotaStore(): ModelQuotaStore {
  const map = new Map<string, ModelUsageRecord>();
  return {
    async getUsage(modelId: string, now: Date): Promise<ModelUsageRecord> {
      const existing = map.get(modelId);
      return existing ? rollUsageWindows(existing, now) : emptyUsage(modelId, now);
    },
    async saveUsage(record: ModelUsageRecord): Promise<void> {
      map.set(record.model_id, { ...record });
    },
  };
}

export function isModelEligible(
  model: ModelConfig,
  usage: ModelUsageRecord,
  estimatedInputTokens: number,
  now: Date
): { ok: boolean; reason?: string } {
  if (usage.disabled_until_reset) {
    return { ok: false, reason: usage.disabled_reason || 'DISABLED_UNTIL_RESET' };
  }
  if (usage.circuit_open_until && new Date(usage.circuit_open_until).getTime() > now.getTime()) {
    return { ok: false, reason: 'CIRCUIT_OPEN' };
  }
  if (usage.rpd_used >= Math.floor(model.rpd * CHATBOT_SAFETY_STOP_RATIO)) {
    return { ok: false, reason: 'RPD_90_PERCENT_CAP' };
  }
  if (usage.rpm_used >= Math.floor(model.rpm * CHATBOT_SAFETY_STOP_RATIO)) {
    return { ok: false, reason: 'RPM_90_PERCENT_CAP' };
  }
  if (usage.tpm_used + estimatedInputTokens >= Math.floor(model.tpm * CHATBOT_SAFETY_STOP_RATIO)) {
    return { ok: false, reason: 'TPM_90_PERCENT_CAP' };
  }
  return { ok: true };
}

/**
 * Checks combined Flash Lite remaining capacity (Section 6):
 * - < 25% remaining: pause guests (do not charge quota).
 * - < 10% remaining: prioritize verified Pharmacy students only.
 */
export async function checkFlashLiteTierReserve(
  tier: ChatbotUserTier,
  store: ModelQuotaStore,
  now: Date = new Date()
): Promise<{ allowed: boolean; remainingRatio: number; message?: string }> {
  const flashModels = CHATBOT_MODELS.filter((m) => m.tier === 'flash_lite');
  let totalCap = 0;
  let totalUsed = 0;

  for (const m of flashModels) {
    const usage = await store.getUsage(m.id, now);
    const effectiveCap = Math.floor(m.rpd * CHATBOT_SAFETY_STOP_RATIO);
    totalCap += effectiveCap;
    totalUsed += Math.min(effectiveCap, usage.rpd_used);
  }

  const remainingRatio = totalCap > 0 ? Math.max(0, (totalCap - totalUsed) / totalCap) : 0;

  if (remainingRatio < FLASH_LITE_PHARMACY_PRIORITY_THRESHOLD && tier !== 'pharmacy_student') {
    return {
      allowed: false,
      remainingRatio,
      message:
        'Hệ thống AI đang gần chạm hạn mức miễn phí trong ngày nên tạm ưu tiên cho sinh viên Dược đã được xác minh. Lượt hỏi của bạn không bị trừ; bạn có thể thử lại sau hoặc xác minh tài khoản Sinh viên Dược.',
    };
  }

  if (remainingRatio < FLASH_LITE_GUEST_RESERVE_THRESHOLD && tier === 'guest') {
    return {
      allowed: false,
      remainingRatio,
      message:
        'Hạn mức AI trong ngày đang ở mức thấp nên hệ thống tạm ưu tiên cho sinh viên đã đăng nhập. Lượt hỏi của bạn không bị trừ — hãy đăng nhập tài khoản HUP Corner để tiếp tục nhé.',
    };
  }

  return { allowed: true, remainingRatio };
}

/**
 * Builds the prompt payload wrapped in explicit <van_ban> and <cau_hoi> data delimiters
 * (defends against indirect prompt injection inside source text or user question).
 */
export function buildUserPromptPayload(
  redactedQuestion: string,
  chunks: PolicyChunk[],
  conflictNotes: ConflictNote[],
  maxInputTokens: number,
  useDelimiterFormat: boolean
): string {
  const docBlocks: string[] = [];
  let tokenBudget = Math.max(800, maxInputTokens - 550);

  for (const c of chunks) {
    const block = [
      `--- CHUNK_ID: ${c.id} ---`,
      `Văn bản: ${c.title || c.so_hieu} | Số hiệu: ${c.so_hieu} | Ngày ký: ${c.ngay_ky || 'không ghi'} | Điều: ${c.dieu || 'không ghi'} | Trang PDF: ${c.trang_pdf ?? 'không ghi'} | Trạng thái: ${c.status}`,
      c.content,
    ].join('\n');
    const cost = estimateTokenCount(block);
    if (docBlocks.length > 0 && cost > tokenBudget) break;
    docBlocks.push(block);
    tokenBudget -= cost;
  }

  const notesBlock =
    conflictNotes.length > 0
      ? `\n<ghi_chu_mau_thuan>\n${conflictNotes.map((n) => `- ${n.title}: ${n.note_text}`).join('\n')}\n</ghi_chu_mau_thuan>`
      : '';

  const formatInstruction = useDelimiterFormat
    ? `\nHãy trả lời ĐÚNG định dạng phân cách sau (không viết thêm văn bản ngoài khung):
STATUS: answered | partial | not_found | refused
DOI_TUONG_HOI: <đối tượng cụ thể câu hỏi đang hỏi>
NEED_INFO: <thông tin cần hỏi thêm hoặc NONE>
CLAIM_START
DOI_TUONG_NGUON: <đối tượng cụ thể mà đoạn nguồn quy định>
TRA_LOI_DUNG_CAU_HOI: true | false
TEXT: <một ý trả lời ngắn gọn>
SOURCE: <CHUNK_ID> ||| <trích nguyên văn ngắn từ đúng CHUNK_ID đó>
CLAIM_END`
    : `\nHãy trả về JSON đúng schema gồm "status", "doi_tuong_hoi", "claims" (mỗi claim có "text", "doi_tuong_nguon", "tra_loi_dung_cau_hoi", và "sources": [{ "chunk_id", "quote" }]), và "need_info". Nguồn nói về đối tượng khác thì không dùng, dù nội dung gần giống; nếu không còn nguồn phù hợp thì đặt status là "not_found".`;

  return `<van_ban>\n${docBlocks.join('\n\n')}\n</van_ban>${notesBlock}\n\n<cau_hoi>\n${redactedQuestion}\n</cau_hoi>${formatInstruction}`;
}

/**
 * Parses either structured JSON output (Gemini Flash Lite) OR delimiter text format (Gemma 4 fallback).
 */
export function parseModelStructuredText(rawText: string): StructuredModelOutput | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  // Attempt 1: Pure JSON or fenced ```json ... ```
  const jsonCandidate = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (jsonCandidate.startsWith('{')) {
    try {
      const parsed = JSON.parse(jsonCandidate);
      if (parsed && typeof parsed === 'object' && typeof parsed.status === 'string') {
        const validStatus = ['answered', 'partial', 'not_found', 'refused'].includes(parsed.status)
          ? parsed.status
          : 'partial';
        const parsedClaims: StructuredModelOutput['claims'] = Array.isArray(parsed.claims)
          ? parsed.claims.map((c: any) => ({
              text: typeof c?.text === 'string' ? c.text : '',
              sources: Array.isArray(c?.sources) ? c.sources : [],
              doi_tuong_nguon:
                typeof c?.doi_tuong_nguon === 'string' && c.doi_tuong_nguon.trim()
                  ? c.doi_tuong_nguon.trim()
                  : null,
              tra_loi_dung_cau_hoi:
                typeof c?.tra_loi_dung_cau_hoi === 'boolean'
                  ? c.tra_loi_dung_cau_hoi
                  : typeof c?.tra_loi_dung_cau_hoi === 'string'
                    ? c.tra_loi_dung_cau_hoi.trim().toLowerCase() !== 'false'
                    : undefined,
            }))
          : [];
        return {
          status: validStatus,
          doi_tuong_hoi:
            typeof parsed.doi_tuong_hoi === 'string' && parsed.doi_tuong_hoi.trim()
              ? parsed.doi_tuong_hoi.trim()
              : null,
          claims: parsedClaims,
          need_info: typeof parsed.need_info === 'string' && parsed.need_info.trim() ? parsed.need_info.trim() : null,
        };
      }
    } catch {
      // Fall through to delimiter parser
    }
  }

  // Attempt 2: Delimiter format (Gemma 4 reliable fallback)
  const statusMatch = trimmed.match(/STATUS:\s*(answered|partial|not_found|refused)/i);
  const doiTuongHoiMatch = trimmed.match(/DOI_TUONG_HOI:\s*([^\n]+)/i);
  const needInfoMatch = trimmed.match(/NEED_INFO:\s*([^\n]+)/i);
  const claims: StructuredModelOutput['claims'] = [];

  for (const block of trimmed.matchAll(/CLAIM_START([\s\S]*?)CLAIM_END/gi)) {
    const body = block[1];
    const doiTuongNguonMatch = body.match(/DOI_TUONG_NGUON:\s*([^\n]+)/i);
    const matchesQuestionMatch = body.match(/TRA_LOI_DUNG_CAU_HOI:\s*(true|false)/i);
    const textMatch = body.match(/TEXT:\s*([\s\S]*?)(?=\nSOURCE:|\nDOI_TUONG_NGUON:|\nTRA_LOI_DUNG_CAU_HOI:|$)/i);
    if (!textMatch) continue;
    const sources: Array<{ chunk_id: string; quote: string }> = [];
    for (const sm of body.matchAll(/SOURCE:\s*([^\n|]+?)\s*\|\|\|\s*([^\n]+)/gi)) {
      sources.push({
        chunk_id: sm[1].trim(),
        quote: sm[2].trim().replace(/^["“]|["”]$/g, ''),
      });
    }
    claims.push({
      text: textMatch[1].trim(),
      sources,
      doi_tuong_nguon: doiTuongNguonMatch?.[1]?.trim() || null,
      tra_loi_dung_cau_hoi: matchesQuestionMatch
        ? matchesQuestionMatch[1].toLowerCase() === 'true'
        : undefined,
    });
  }

  if (statusMatch || claims.length > 0) {
    const rawNeed = needInfoMatch?.[1]?.trim() || '';
    const rawHoi = doiTuongHoiMatch?.[1]?.trim() || '';
    return {
      status: (statusMatch?.[1]?.toLowerCase() as StructuredModelOutput['status']) || 'partial',
      doi_tuong_hoi: rawHoi && !/^(none|null)$/i.test(rawHoi) ? rawHoi : null,
      claims,
      need_info: rawNeed && !/^(none|null|không|khong)$/i.test(rawNeed) ? rawNeed : null,
    };
  }

  return null;
}

export interface GenerateChainOptions {
  redactedQuestion: string;
  chunks: PolicyChunk[];
  conflictNotes: ConflictNote[];
  apiKey?: string;
  quotaStore?: ModelQuotaStore;
  fetchImpl?: typeof fetch;
  now?: Date;
  models?: readonly ModelConfig[];
  totalDeadlineMs?: number;
}

export interface GenerateChainResult {
  ok: boolean;
  output: StructuredModelOutput | null;
  modelUsed: string | null;
  modelsTried: string[];
  inputTokens: number;
  outputTokens: number;
  configError?: { status: number; message: string; modelId: string };
  allModelsUnavailable: boolean;
}

/**
 * Calls Google Gemini / Gemma models strictly once per model in fallback order (Section 6):
 * - Zero SDK auto-retries.
 * - Falls back on 429, 500, 503, 504, timeout, or unparseable output.
 * - STOPS IMMEDIATELY on 400, 401, 403 (configuration error — logged for admin).
 * - Temporarily disables model on 404.
 * - Opens circuit breaker for 60s after 3 consecutive failures.
 * - Respects total 25s deadline.
 */
export async function generateWithFallbackChain(
  options: GenerateChainOptions
): Promise<GenerateChainResult> {
  const apiKey = (options.apiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
  const fetchImpl = options.fetchImpl ?? fetch;
  const quotaStore = options.quotaStore ?? createSupabaseModelQuotaStore();
  const now = options.now ?? new Date();
  const models = options.models ?? CHATBOT_MODELS;
  const totalDeadlineMs = options.totalDeadlineMs ?? CHATBOT_TOTAL_DEADLINE_MS;

  if (!apiKey) {
    return {
      ok: false,
      output: null,
      modelUsed: null,
      modelsTried: [],
      inputTokens: 0,
      outputTokens: 0,
      configError: { status: 401, message: 'GEMINI_API_KEY chưa được cấu hình ở server', modelId: 'none' },
      allModelsUnavailable: true,
    };
  }

  const startedAt = Date.now();
  const modelsTried: string[] = [];

  for (const model of models) {
    const elapsed = Date.now() - startedAt;
    const remainingBudgetMs = totalDeadlineMs - elapsed;
    if (remainingBudgetMs < 2500) break;

    const userPayload = buildUserPromptPayload(
      options.redactedQuestion,
      options.chunks,
      options.conflictNotes,
      model.maxInputTokens,
      !model.supportsStructuredJson
    );
    const estInputTokens = estimateTokenCount(SYSTEM_PROMPT_V1 + userPayload);

    const usage = await quotaStore.getUsage(model.id, now);
    const eligibility = isModelEligible(model, usage, estInputTokens, now);
    if (!eligibility.ok) continue;

    modelsTried.push(model.id);

    const generationConfig: Record<string, any> = {
      temperature: 0.1,
      maxOutputTokens: model.maxOutputTokens,
    };

    if (model.supportsStructuredJson) {
      generationConfig.responseMimeType = 'application/json';
      generationConfig.responseSchema = RESPONSE_JSON_SCHEMA;
    }
    if (model.thinkingLevel) {
      generationConfig.thinkingConfig = {
        thinkingLevel: model.thinkingLevel,
        includeThoughts: false,
      };
    }

    const requestBody: Record<string, any> = {
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT_V1 }] },
      contents: [{ role: 'user', parts: [{ text: userPayload }] }],
      generationConfig,
    };

    const attemptTimeout = Math.min(model.timeoutMs, remainingBudgetMs);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), attemptTimeout);

    try {
      const res = await fetchImpl(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.id)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(requestBody),
          signal: controller.signal,
        }
      );

      clearTimeout(timer);

      let json: any = null;
      try {
        json = await res.json();
      } catch {
        json = null;
      }

      // Config errors: DO NOT fall back (Section 6)
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        const msg = json?.error?.message || `Google API config error HTTP ${res.status}`;
        console.error(`[Chatbot Config Error] model=${model.id} status=${res.status}: ${msg}`);
        return {
          ok: false,
          output: null,
          modelUsed: null,
          modelsTried,
          inputTokens: 0,
          outputTokens: 0,
          configError: { status: res.status, message: msg, modelId: model.id },
          allModelsUnavailable: false,
        };
      }

      // 404: Temporarily disable model and alert admin log, then continue fallback
      if (res.status === 404) {
        console.error(`[Chatbot Model 404] Disabling ${model.id} until reset`);
        usage.disabled_until_reset = true;
        usage.disabled_reason = 'HTTP_404_MODEL_NOT_FOUND';
        await quotaStore.saveUsage(usage);
        continue;
      }

      // 429 / 500 / 503 / 504: update failure counter & circuit breaker, then fall back
      if (!res.ok) {
        usage.consecutive_failures += 1;
        if (res.status === 429 && /day|daily|rpd|quota.*per day/i.test(String(json?.error?.message || ''))) {
          usage.disabled_until_reset = true;
          usage.disabled_reason = 'RPD_EXHAUSTED';
        } else if (usage.consecutive_failures >= CHATBOT_CIRCUIT_BREAKER_FAILURES) {
          usage.circuit_open_until = new Date(
            now.getTime() + CHATBOT_CIRCUIT_BREAKER_COOLDOWN_MS
          ).toISOString();
        }
        await quotaStore.saveUsage(usage);
        continue;
      }

      // Record successful usage
      const inTok = Number(json?.usageMetadata?.promptTokenCount) || estInputTokens;
      const outTok = Number(json?.usageMetadata?.candidatesTokenCount) || 0;
      usage.rpd_used += 1;
      usage.rpm_used += 1;
      usage.tpm_used += inTok + outTok;
      usage.consecutive_failures = 0;
      usage.circuit_open_until = null;
      await quotaStore.saveUsage(usage);

      const rawText = (json?.candidates?.[0]?.content?.parts || [])
        .filter((p: any) => !p.thought && typeof p.text === 'string')
        .map((p: any) => p.text)
        .join('\n')
        .trim();

      const parsed = parseModelStructuredText(rawText);
      if (!parsed) {
        continue;
      }

      return {
        ok: true,
        output: parsed,
        modelUsed: model.id,
        modelsTried,
        inputTokens: inTok,
        outputTokens: outTok,
        allModelsUnavailable: false,
      };
    } catch {
      clearTimeout(timer);
      // Timeout or network error -> increment failures, open circuit after 3 consecutive failures, try next model
      usage.consecutive_failures += 1;
      if (usage.consecutive_failures >= CHATBOT_CIRCUIT_BREAKER_FAILURES) {
        usage.circuit_open_until = new Date(
          now.getTime() + CHATBOT_CIRCUIT_BREAKER_COOLDOWN_MS
        ).toISOString();
      }
      await quotaStore.saveUsage(usage);
      continue;
    }
  }

  return {
    ok: false,
    output: null,
    modelUsed: null,
    modelsTried,
    inputTokens: 0,
    outputTokens: 0,
    allModelsUnavailable: true,
  };
}

/**
 * Generates a 768-dim query embedding using `gemini-embedding-2` (Section 4).
 * Uses prefix `task: question answering | query: {question}` (no task_type parameter).
 * Returns null gracefully when quota is exhausted or API key missing -> keyword-only fallback.
 * NEVER falls back to `gemini-embedding-001`.
 */
export async function embedQueryForSearch(
  redactedQuery: string,
  options?: {
    apiKey?: string;
    quotaStore?: ModelQuotaStore;
    fetchImpl?: typeof fetch;
    now?: Date;
  }
): Promise<number[] | null> {
  const apiKey = (options?.apiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) return null;

  const fetchImpl = options?.fetchImpl ?? fetch;
  const quotaStore = options?.quotaStore ?? createSupabaseModelQuotaStore();
  const now = options?.now ?? new Date();

  const usage = await quotaStore.getUsage(EMBEDDING_MODEL_CONFIG.id, now);
  if (
    usage.disabled_until_reset ||
    usage.rpd_used >= Math.floor(EMBEDDING_MODEL_CONFIG.rpd * CHATBOT_SAFETY_STOP_RATIO) ||
    usage.rpm_used >= Math.floor(EMBEDDING_MODEL_CONFIG.rpm * CHATBOT_SAFETY_STOP_RATIO)
  ) {
    return null;
  }

  const prefixed = `task: question answering | query: ${redactedQuery}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EMBEDDING_MODEL_CONFIG.timeoutMs);

  try {
    const res = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL_CONFIG.id}:embedContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          model: `models/${EMBEDDING_MODEL_CONFIG.id}`,
          content: { parts: [{ text: prefixed }] },
          outputDimensionality: EMBEDDING_MODEL_CONFIG.dimensions,
        }),
        signal: controller.signal,
      }
    );
    clearTimeout(timer);

    if (!res.ok) {
      if (res.status === 429) {
        usage.consecutive_failures += 1;
        await quotaStore.saveUsage(usage);
      }
      return null;
    }

    const json = await res.json();
    const values = json?.embedding?.values;
    if (!Array.isArray(values) || values.length !== EMBEDDING_MODEL_CONFIG.dimensions) {
      return null;
    }

    usage.rpd_used += 1;
    usage.rpm_used += 1;
    usage.tpm_used += estimateTokenCount(prefixed);
    usage.consecutive_failures = 0;
    await quotaStore.saveUsage(usage);

    return values;
  } catch {
    clearTimeout(timer);
    return null;
  }
}
