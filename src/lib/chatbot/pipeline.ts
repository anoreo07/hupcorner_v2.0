import { getSupabaseAdmin } from '../supabaseAdmin';
import type { ChatbotActor } from './auth';
import type {
  ChatbotAskResponse,
  CitationMetadata,
  ConflictNote,
  PolicyChunk,
} from './types';
import {
  SYSTEM_PROMPT_VERSION,
  getVietnamDateString,
} from './config';
import { redactPii } from './pii';
import { pickRelevantContacts, runInputGuardrail } from './guardrails';
import { isEmojiOnlyMessage } from './smalltalk';
import { buildSubjectNotFoundMessage } from './subject-guard';
import { buildSearchQueryWithHistory, normalizeCacheKey } from './text-utils';
import { loadActiveCorpus } from './corpus-store';
import { retrievePolicyChunks } from './retrieval';
import {
  checkFlashLiteTierReserve,
  createSupabaseModelQuotaStore,
  embedQueryForSearch,
  generateWithFallbackChain,
  type ModelQuotaStore,
} from './model-client';
import { verifyModelOutput } from './verifier';
import {
  buildQuotaPayload,
  createSupabaseQuotaStore,
  type QuotaStore,
} from './quota';

export interface ChatbotRuntimeConfig {
  enabled: boolean;
  activeCorpusVersion: number;
  guestIpDailyCap: number;
}

export interface ChatbotPipelineDeps {
  getConfig?: () => Promise<ChatbotRuntimeConfig>;
  loadCorpus?: (includeDraft: boolean) => Promise<{
    chunks: PolicyChunk[];
    conflictNotes: ConflictNote[];
    corpusVersion: number;
  }>;
  quotaStore?: QuotaStore;
  modelQuotaStore?: ModelQuotaStore;
  fetchImpl?: typeof fetch;
  apiKey?: string;
  getCachedAnswer?: (cacheKey: string, corpusVersion: number) => Promise<{ response: ChatbotAskResponse; modelUsed: string } | null>;
  setCachedAnswer?: (cacheKey: string, corpusVersion: number, response: ChatbotAskResponse, modelUsed: string) => Promise<void>;
  writeLog?: (entry: Record<string, any>) => Promise<string | null>;
  now?: Date;
}

export interface AskPipelineInput {
  question: string;
  previousUserQuestion?: string | null;
  idempotencyKey?: string | null;
  conversationId?: string | null;
  actor: ChatbotActor;
  subjectKey: string;
  ipHash: string | null;
  isAdminTest?: boolean;
  includeDraftForAdmin?: boolean;
}

export async function loadRuntimeConfig(): Promise<ChatbotRuntimeConfig> {
  // Dev override strictly for local development/testing
  const devEnvEnabled =
    process.env.NODE_ENV !== 'production' && process.env.CHATBOT_DEV_ENABLED === 'true';

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await (supabase.from('chatbot_config') as any)
      .select('enabled, active_corpus_version, guest_ip_daily_cap')
      .eq('id', 1)
      .maybeSingle();
    if (!error && data) {
      return {
        enabled: Boolean(data.enabled) || devEnvEnabled,
        activeCorpusVersion: Number(data.active_corpus_version) || 1,
        guestIpDailyCap: Number(data.guest_ip_daily_cap) || 10,
      };
    }
  } catch {
    // DB not migrated yet -> default OFF on production
  }

  return {
    enabled: devEnvEnabled,
    activeCorpusVersion: 1,
    guestIpDailyCap: 10,
  };
}

async function defaultGetCachedAnswer(
  cacheKey: string,
  corpusVersion: number
): Promise<{ response: ChatbotAskResponse; modelUsed: string } | null> {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await (supabase.from('chatbot_cache') as any)
      .select('response_json, model_used, expires_at')
      .eq('cache_key', cacheKey)
      .eq('corpus_version', corpusVersion)
      .maybeSingle();
    if (error || !data) return null;
    if (data.expires_at && new Date(data.expires_at).getTime() < Date.now()) return null;
    return { response: data.response_json as ChatbotAskResponse, modelUsed: data.model_used };
  } catch {
    return null;
  }
}

async function defaultSetCachedAnswer(
  cacheKey: string,
  corpusVersion: number,
  response: ChatbotAskResponse,
  modelUsed: string
): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    await (supabase.from('chatbot_cache') as any).upsert(
      {
        cache_key: cacheKey,
        corpus_version: corpusVersion,
        response_json: response,
        model_used: modelUsed,
        created_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      },
      { onConflict: 'cache_key,corpus_version' }
    );
  } catch {
    // silent
  }
}

async function defaultWriteLog(entry: Record<string, any>): Promise<string | null> {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await (supabase.from('chatbot_logs') as any)
      .insert(entry)
      .select('id')
      .single();
    if (error || !data) return null;
    return String(data.id);
  } catch {
    return null;
  }
}

function buildFallbackExcerptsCitations(chunks: PolicyChunk[]): CitationMetadata[] {
  return chunks.slice(0, 3).map((c, i) => ({
    index: i + 1,
    chunk_id: c.id,
    doc_id: c.doc_id,
    title: c.title || c.so_hieu,
    so_hieu: c.so_hieu,
    ngay_ky: c.ngay_ky || null,
    dieu: c.dieu || null,
    khoan: c.khoan || null,
    trang_pdf: c.trang_pdf ?? null,
    page_image_path: c.page_image_path || null,
    url_nguon: c.url_nguon,
    quote: c.content.slice(0, 260),
    excerpt: c.content,
    status: c.status,
  }));
}

/**
 * Full 9-step RAG policy Q&A pipeline (Section 5).
 */
export async function executeChatbotAskPipeline(
  input: AskPipelineInput,
  deps: ChatbotPipelineDeps = {}
): Promise<ChatbotAskResponse> {
  const startedAt = Date.now();
  const now = deps.now ?? new Date();
  const quotaDateVn = getVietnamDateString(now);

  const getConfig = deps.getConfig ?? loadRuntimeConfig;
  const loadCorpus = deps.loadCorpus ?? loadActiveCorpus;
  const quotaStore = deps.quotaStore ?? createSupabaseQuotaStore();
  const modelQuotaStore = deps.modelQuotaStore ?? createSupabaseModelQuotaStore();
  const getCached = deps.getCachedAnswer ?? defaultGetCachedAnswer;
  const setCached = deps.setCachedAnswer ?? defaultSetCachedAnswer;
  const writeLog = deps.writeLog ?? defaultWriteLog;

  // Step 1: Feature flag check (admin test console bypasses public kill switch)
  const runtimeCfg = await getConfig();
  if (!runtimeCfg.enabled && !input.isAdminTest) {
    return {
      status: 'disabled',
      claims: [],
      citations: [],
      message:
        'Trợ lý hỏi đáp quy chế AI đang tạm tắt để quản trị viên hoàn tất kiểm duyệt văn bản. Bạn vui lòng quay lại sau nhé!',
      meta: { quota_charged: false, corpus_version: runtimeCfg.activeCorpusVersion },
    };
  }

  // Step 1b: Validate length (allow 1+ char if emoji-only like "👋" / "❤"; otherwise 2–500 chars)
  const rawQuestion = String(input.question || '').trim();
  const emojiOnly = isEmojiOnlyMessage(rawQuestion);
  if ((!emojiOnly && rawQuestion.length < 2) || rawQuestion.length === 0 || rawQuestion.length > 500) {
    return {
      status: 'refused',
      claims: [],
      citations: [],
      message: 'Câu hỏi cần có độ dài từ 2 đến 500 ký tự.',
      meta: { quota_charged: false },
    };
  }

  // Step 3: Redact PII BEFORE guardrails, API calls, or logging (Section 8)
  const redaction = redactPii(rawQuestion);
  const guardrail = runInputGuardrail(redaction.redactedText);

  if (!guardrail.allowed) {
    // Still enforce existing anti-abuse spam cap (5/min, 30/day) for non-crisis short-circuits
    // WITHOUT checking or deducting the user's daily quota (1/5/10), so exhausted users can still greet!
    let currentUsed = 0;
    if (!input.isAdminTest) {
      if (guardrail.status === 'crisis') {
        currentUsed = await quotaStore.getDailyUsed(input.subjectKey, quotaDateVn, now);
      } else {
        const rateCheck = await quotaStore.checkAndRecordAntiAbuseRate(
          input.subjectKey,
          quotaDateVn,
          now
        );
        currentUsed = rateCheck.used;
        if (!rateCheck.allowed) {
          const rateMsg =
            rateCheck.reason === 'RATE_LIMIT_MINUTE'
              ? 'Bạn đang gửi tin nhắn hơi nhanh (tối đa 5 yêu cầu/phút). Vui lòng chờ một chút rồi thử lại nhé.'
              : 'Bạn đã đạt giới hạn tối đa 30 yêu cầu trong ngày. Hẹn gặp lại bạn vào ngày mai!';
          return {
            status: 'rate_limited',
            claims: [],
            citations: [],
            message: rateMsg,
            quota: buildQuotaPayload(input.actor.tier, currentUsed, input.actor.dailyLimit, now),
            meta: { quota_charged: false, corpus_version: runtimeCfg.activeCorpusVersion },
          };
        }
      }
    }

    let logId: string | null = null;
    if (!guardrail.skipLogging) {
      logId = await writeLog({
        user_tier: input.isAdminTest ? 'admin_test' : input.actor.tier,
        question_redacted: redaction.redactedText,
        retrieved_chunk_ids: [],
        status:
          guardrail.status === 'crisis'
            ? 'crisis'
            : guardrail.status === 'smalltalk'
              ? 'smalltalk'
              : `guardrail_${guardrail.category}`,
        latency_ms: Date.now() - startedAt,
        corpus_version: runtimeCfg.activeCorpusVersion,
        system_prompt_version: SYSTEM_PROMPT_VERSION,
      });
    }

    return {
      status: guardrail.status,
      claims: [],
      citations: [],
      message: guardrail.message,
      suggested_questions: guardrail.suggestedQuestions,
      suggested_contacts: guardrail.suggestedContacts,
      quota: buildQuotaPayload(input.actor.tier, currentUsed, input.actor.dailyLimit, now),
      meta: {
        log_id: logId,
        conversation_id: input.conversationId ?? null,
        quota_charged: false,
        corpus_version: runtimeCfg.activeCorpusVersion,
      },
    };
  }

  const sanitizedQuestion = guardrail.sanitizedQuestion;

  // Step 4: Reserve 1 quota slot atomically (unless admin test console)
  let reservationId: string | null = null;
  let usedBefore = 0;

  if (!input.isAdminTest) {
    const res = await quotaStore.reserve({
      subjectKey: input.subjectKey,
      quotaDateVn,
      dailyLimit: input.actor.dailyLimit,
      isGuest: input.actor.tier === 'guest',
      ipHash: input.ipHash,
      ipDailyCap: runtimeCfg.guestIpDailyCap,
      idempotencyKey: input.idempotencyKey ?? null,
      now,
    });

    if (!res.allowed) {
      if (res.reason === 'DUPLICATE_REQUEST' && res.cachedResponse) {
        return res.cachedResponse as ChatbotAskResponse;
      }

      const isRateCap =
        res.reason === 'RATE_LIMIT_MINUTE' ||
        res.reason === 'RATE_LIMIT_DAILY_TOTAL' ||
        res.reason === 'DUPLICATE_REQUEST';

      let message = 'Bạn đã sử dụng hết lượt hỏi trong hôm nay.';
      if (res.reason === 'RATE_LIMIT_MINUTE') {
        message = 'Bạn đang gửi câu hỏi hơi nhanh (tối đa 5 yêu cầu/phút). Vui lòng chờ một chút rồi thử lại nhé.';
      } else if (res.reason === 'RATE_LIMIT_DAILY_TOTAL') {
        message = 'Bạn đã đạt giới hạn tối đa 30 yêu cầu trong ngày. Hẹn gặp lại bạn vào ngày mai!';
      } else if (res.reason === 'DUPLICATE_REQUEST') {
        message = 'Câu hỏi này đang được xử lý, vui lòng chờ giây lát.';
      } else if (res.reason === 'GUEST_IP_CAP_EXCEEDED') {
        message =
          'Mạng hiện tại đã đạt giới hạn lượt hỏi miễn phí cho khách hôm nay. Bạn hãy đăng nhập tài khoản HUP Corner để có ngay 5 lượt/ngày (hoặc 10 lượt/ngày nếu là Sinh viên Dược đã xác minh)!';
      }

      return {
        status: isRateCap ? 'rate_limited' : 'quota_exceeded',
        claims: [],
        citations: [],
        message,
        quota: buildQuotaPayload(input.actor.tier, res.used, res.limit, now),
        meta: { quota_charged: false, corpus_version: runtimeCfg.activeCorpusVersion },
      };
    }

    reservationId = res.reservationId;
    usedBefore = res.used;
  }

  const refundAndReturn = async (
    payload: Omit<ChatbotAskResponse, 'quota'>
  ): Promise<ChatbotAskResponse> => {
    let used = usedBefore;
    if (reservationId) {
      const r = await quotaStore.refund(reservationId, payload);
      used = r.used;
    }
    return {
      ...payload,
      quota: buildQuotaPayload(input.actor.tier, used, input.actor.dailyLimit, now),
      meta: { ...(payload.meta || {}), quota_charged: false },
    };
  };

  const commitAndReturn = async (
    payload: Omit<ChatbotAskResponse, 'quota'>
  ): Promise<ChatbotAskResponse> => {
    let used = usedBefore;
    if (reservationId) {
      const c = await quotaStore.commit(reservationId, payload);
      used = c.used;
    }
    return {
      ...payload,
      quota: buildQuotaPayload(input.actor.tier, used, input.actor.dailyLimit, now),
      meta: { ...(payload.meta || {}), quota_charged: Boolean(reservationId) },
    };
  };

  try {
    // Check Flash Lite remaining reserve tier gate (Section 6)
    if (!input.isAdminTest) {
      const reserveGate = await checkFlashLiteTierReserve(
        input.actor.tier,
        modelQuotaStore,
        now
      );
      if (!reserveGate.allowed) {
        return await refundAndReturn({
          status: 'rate_limited',
          claims: [],
          citations: [],
          message: reserveGate.message,
          meta: { corpus_version: runtimeCfg.activeCorpusVersion },
        });
      }
    }

    // Step 5: Follow-up enrichment (pure code, zero LLM calls) & Cache lookup
    const { effectiveQuery, isFollowUp } = buildSearchQueryWithHistory(
      sanitizedQuestion,
      input.previousUserQuestion
    );
    const cacheable = !redaction.hadPii && !isFollowUp && !input.includeDraftForAdmin;
    const cacheKey = normalizeCacheKey(sanitizedQuestion);

    const corpus = await loadCorpus(Boolean(input.includeDraftForAdmin));
    const corpusVersion = corpus.corpusVersion || runtimeCfg.activeCorpusVersion;

    if (cacheable) {
      const hit = await getCached(cacheKey, corpusVersion);
      if (hit) {
        const logId = await writeLog({
          user_tier: input.isAdminTest ? 'admin_test' : input.actor.tier,
          question_redacted: sanitizedQuestion,
          retrieved_chunk_ids: hit.response.citations.map((c) => c.chunk_id),
          model_used: hit.modelUsed,
          from_cache: true,
          status: hit.response.status,
          total_claims: hit.response.claims.length,
          dropped_claims: 0,
          verification_passed: true,
          latency_ms: Date.now() - startedAt,
          corpus_version: corpusVersion,
          system_prompt_version: SYSTEM_PROMPT_VERSION,
        });

        // Per Section 9: sourced answer from cache STILL charges 1 ask!
        return await commitAndReturn({
          ...hit.response,
          meta: {
            ...(hit.response.meta || {}),
            log_id: logId,
            conversation_id: input.conversationId ?? null,
            from_cache: true,
            model_used: hit.modelUsed,
            corpus_version: corpusVersion,
          },
        });
      }
    }

    // Step 6: Hybrid retrieval (vector when available & within quota; keyword fallback otherwise)
    const hasEmbeddedChunks = corpus.chunks.some(
      (c) => Array.isArray(c.embedding) && c.embedding.length > 0
    );
    const queryEmbedding = hasEmbeddedChunks
      ? await embedQueryForSearch(effectiveQuery, {
          apiKey: deps.apiKey,
          quotaStore: modelQuotaStore,
          fetchImpl: deps.fetchImpl,
          now,
        })
      : null;

    const retrieval = retrievePolicyChunks({
      query: effectiveQuery,
      chunks: corpus.chunks,
      conflictNotes: corpus.conflictNotes,
      queryEmbedding,
      maxChunks: 6,
      maxTokens: 4000,
      includeDraftForAdmin: Boolean(input.includeDraftForAdmin),
    });

    // Missing explicitly requested Article (e.g., N1: Điều 45 Quy chế đào tạo -> chỉ có 23 điều)
    if (retrieval.missingRequestedArticle) {
      const m = retrieval.missingRequestedArticle;
      const msg = `Mình đã kiểm tra **${m.docTitle}** trong kho văn bản chính thức: văn bản này chỉ có **${m.maxArticle} điều** nên không có **Điều ${m.requestedArticle}**. Bạn vui lòng kiểm tra lại số Điều hoặc mô tả nội dung cần tra cứu nhé!`;
      const logId = await writeLog({
        user_tier: input.isAdminTest ? 'admin_test' : input.actor.tier,
        question_redacted: sanitizedQuestion,
        retrieved_chunk_ids: [],
        status: 'not_found_missing_article',
        latency_ms: Date.now() - startedAt,
        corpus_version: corpusVersion,
        system_prompt_version: SYSTEM_PROMPT_VERSION,
      });
      return await refundAndReturn({
        status: 'not_found',
        claims: [],
        citations: [],
        message: msg,
        suggested_contacts: pickRelevantContacts(sanitizedQuestion),
        meta: { log_id: logId, conversation_id: input.conversationId ?? null, corpus_version: corpusVersion },
      });
    }

    // Below evidence threshold (or zero subject-compatible chunks) -> return "not_found" WITHOUT calling LLM & refund quota!
    if (!retrieval.hasSufficientEvidence || retrieval.chunks.length === 0) {
      const contacts = pickRelevantContacts(sanitizedQuestion);
      const logId = await writeLog({
        user_tier: input.isAdminTest ? 'admin_test' : input.actor.tier,
        question_redacted: sanitizedQuestion,
        retrieved_chunk_ids: [],
        status: 'not_found_retrieval',
        latency_ms: Date.now() - startedAt,
        corpus_version: corpusVersion,
        system_prompt_version: SYSTEM_PROMPT_VERSION,
      });
      return await refundAndReturn({
        status: 'not_found',
        claims: [],
        citations: [],
        message: buildSubjectNotFoundMessage(sanitizedQuestion),
        suggested_contacts: contacts,
        meta: { log_id: logId, conversation_id: input.conversationId ?? null, corpus_version: corpusVersion },
      });
    }

    const retrievedPolicyChunks = retrieval.chunks.map((r) => r.chunk);

    // Step 7: Call Google model fallback chain (max 1 successful LLM generation call)
    const gen = await generateWithFallbackChain({
      redactedQuestion: sanitizedQuestion,
      chunks: retrievedPolicyChunks,
      conflictNotes: retrieval.conflictNotes,
      apiKey: deps.apiKey,
      quotaStore: modelQuotaStore,
      fetchImpl: deps.fetchImpl,
      now,
    });

    if (!gen.ok || !gen.output) {
      const logId = await writeLog({
        user_tier: input.isAdminTest ? 'admin_test' : input.actor.tier,
        question_redacted: sanitizedQuestion,
        retrieved_chunk_ids: retrievedPolicyChunks.map((c) => c.id),
        fallback_models_tried: gen.modelsTried,
        status: gen.configError ? 'config_error' : 'fallback_excerpts',
        latency_ms: Date.now() - startedAt,
        corpus_version: corpusVersion,
        system_prompt_version: SYSTEM_PROMPT_VERSION,
      });

      // Fallback: show 1-3 verbatim relevant excerpts & refund quota (Section 6)
      return await refundAndReturn({
        status: 'fallback_excerpts',
        claims: [],
        citations: buildFallbackExcerptsCitations(retrievedPolicyChunks),
        conflict_notes: retrieval.conflictNotes.map((n) => ({
          title: n.title,
          note_text: n.note_text,
        })),
        message:
          'AI đang bận hoặc tạm thời không khả dụng, đây là các đoạn quy định liên quan nhất để bạn đối chiếu trực tiếp (lượt hỏi của bạn đã được hoàn lại):',
        meta: {
          log_id: logId,
          conversation_id: input.conversationId ?? null,
          corpus_version: corpusVersion,
        },
      });
    }

    // Step 8: Strict code-only citation & number verification (Section 7.2)
    const verified = verifyModelOutput(gen.output, retrievedPolicyChunks, sanitizedQuestion);

    if (gen.output.status === 'not_found' || (gen.output.claims.length === 0 && !verified.allDropped)) {
      const logId = await writeLog({
        user_tier: input.isAdminTest ? 'admin_test' : input.actor.tier,
        question_redacted: sanitizedQuestion,
        retrieved_chunk_ids: retrievedPolicyChunks.map((c) => c.id),
        model_used: gen.modelUsed,
        fallback_models_tried: gen.modelsTried,
        status: 'not_found_model',
        input_tokens: gen.inputTokens,
        output_tokens: gen.outputTokens,
        latency_ms: Date.now() - startedAt,
        corpus_version: corpusVersion,
        system_prompt_version: SYSTEM_PROMPT_VERSION,
      });

      return await refundAndReturn({
        status: 'not_found',
        claims: [],
        citations: [],
        message: buildSubjectNotFoundMessage(sanitizedQuestion, gen.output.doi_tuong_hoi),
        suggested_contacts: pickRelevantContacts(sanitizedQuestion),
        meta: {
          log_id: logId,
          conversation_id: input.conversationId ?? null,
          model_used: gen.modelUsed,
          corpus_version: corpusVersion,
        },
      });
    }

    // All claims failed verification (wrong subject, tra_loi_dung_cau_hoi=false, or unverified):
    // NEVER show wrong-subject excerpts -> return clean "not_found", point to HUP office, and refund quota!
    if (verified.allDropped || verified.verifiedClaims.length === 0) {
      const logId = await writeLog({
        user_tier: input.isAdminTest ? 'admin_test' : input.actor.tier,
        question_redacted: sanitizedQuestion,
        retrieved_chunk_ids: retrievedPolicyChunks.map((c) => c.id),
        model_used: gen.modelUsed,
        fallback_models_tried: gen.modelsTried,
        status:
          verified.subjectMismatchDropped > 0
            ? 'not_found_subject_mismatch'
            : 'verification_failed_not_found',
        total_claims: verified.totalClaims,
        dropped_claims: verified.droppedClaims,
        verification_passed: false,
        input_tokens: gen.inputTokens,
        output_tokens: gen.outputTokens,
        latency_ms: Date.now() - startedAt,
        corpus_version: corpusVersion,
        system_prompt_version: SYSTEM_PROMPT_VERSION,
      });

      return await refundAndReturn({
        status: 'not_found',
        claims: [],
        citations: [],
        message: buildSubjectNotFoundMessage(sanitizedQuestion, gen.output.doi_tuong_hoi),
        suggested_contacts: pickRelevantContacts(sanitizedQuestion),
        meta: {
          log_id: logId,
          conversation_id: input.conversationId ?? null,
          model_used: gen.modelUsed,
          corpus_version: corpusVersion,
        },
      });
    }

    // Step 9: Commit quota, log redacted telemetry, cache verified answer
    const finalStatus: ChatbotAskResponse['status'] =
      verified.droppedClaims > 0 && gen.output.status === 'answered'
        ? 'partial'
        : gen.output.status;

    const logId = await writeLog({
      user_tier: input.isAdminTest ? 'admin_test' : input.actor.tier,
      question_redacted: sanitizedQuestion,
      retrieved_chunk_ids: retrievedPolicyChunks.map((c) => c.id),
      model_used: gen.modelUsed,
      fallback_models_tried: gen.modelsTried,
      from_cache: false,
      status: finalStatus,
      total_claims: verified.totalClaims,
      dropped_claims: verified.droppedClaims,
      verification_passed: verified.droppedClaims === 0,
      input_tokens: gen.inputTokens,
      output_tokens: gen.outputTokens,
      latency_ms: Date.now() - startedAt,
      corpus_version: corpusVersion,
      system_prompt_version: SYSTEM_PROMPT_VERSION,
    });

    const responseBody: Omit<ChatbotAskResponse, 'quota'> = {
      status: finalStatus,
      claims: verified.verifiedClaims,
      need_info: gen.output.need_info,
      citations: verified.citations,
      conflict_notes: retrieval.conflictNotes.map((n) => ({
        title: n.title,
        note_text: n.note_text,
      })),
      meta: {
        log_id: logId,
        conversation_id: input.conversationId ?? null,
        model_used: gen.modelUsed,
        from_cache: false,
        corpus_version: corpusVersion,
      },
    };

    if (cacheable && finalStatus === 'answered' && verified.droppedClaims === 0 && gen.modelUsed) {
      await setCached(cacheKey, corpusVersion, responseBody as ChatbotAskResponse, gen.modelUsed);
    }

    return await commitAndReturn(responseBody);
  } catch (err) {
    console.error('[Chatbot Pipeline Error]', err);
    return await refundAndReturn({
      status: 'fallback_excerpts',
      claims: [],
      citations: [],
      message: 'Đã xảy ra lỗi hệ thống khi xử lý câu hỏi. Lượt hỏi của bạn đã được hoàn lại, vui lòng thử lại sau.',
      meta: { corpus_version: runtimeCfg.activeCorpusVersion },
    });
  }
}
