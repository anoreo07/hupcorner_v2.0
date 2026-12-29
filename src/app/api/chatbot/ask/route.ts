import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { resolveChatbotActor } from '@/lib/chatbot/auth';
import { CONSENT_VERSION } from '@/lib/chatbot/config';
import { executeChatbotAskPipeline } from '@/lib/chatbot/pipeline';
import { redactPii } from '@/lib/chatbot/pii';
import {
  GUEST_COOKIE_NAME,
  attachGuestCookie,
  buildSubjectKey,
  createSignedGuestCookieValue,
  extractHashedClientIp,
  verifySignedGuestCookieValue,
} from '@/lib/chatbot/quota';
import { z } from 'zod';

export const runtime = 'nodejs';
export const maxDuration = 30;
export const dynamic = 'force-dynamic';

const askBodySchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập nội dung câu hỏi')
    .max(500, 'Câu hỏi tối đa 500 ký tự'),
  previous_question: z.string().trim().max(500).nullable().optional(),
  idempotency_key: z.string().trim().min(6).max(120).nullable().optional(),
  conversation_id: z.string().uuid().nullable().optional(),
  consent_accepted: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const json = await req.json().catch(() => null);
    const parsed = askBodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Dữ liệu câu hỏi không hợp lệ' },
        { status: 400 }
      );
    }

    // Never trust role/tier/quota sent from client — resolve live on server!
    const actor = await resolveChatbotActor(req);

    let guestId = verifySignedGuestCookieValue(req.cookies.get(GUEST_COOKIE_NAME)?.value);
    let newCookieValue: string | null = null;
    if (!actor.userId && !guestId) {
      const created = createSignedGuestCookieValue();
      guestId = created.rawId;
      newCookieValue = created.cookieValue;
    }

    const subjectKey = buildSubjectKey(actor, guestId);
    const ipHash = extractHashedClientIp(req);

    // Check consent on server (allow explicit consent_accepted=true on first turn)
    let hasConsent = Boolean(parsed.data.consent_accepted);
    try {
      const supabase = getSupabaseAdmin();
      if (!hasConsent) {
        const { data } = await (supabase.from('chatbot_consents') as any)
          .select('accepted_at')
          .eq('subject_key', subjectKey)
          .eq('consent_version', CONSENT_VERSION)
          .maybeSingle();
        hasConsent = Boolean(data?.accepted_at);
      } else {
        await (supabase.from('chatbot_consents') as any).upsert(
          {
            subject_key: subjectKey,
            consent_version: CONSENT_VERSION,
            accepted_at: new Date().toISOString(),
          },
          { onConflict: 'subject_key,consent_version' }
        );
      }
    } catch {
      // Fallback when consent table not yet migrated
    }

    if (!hasConsent) {
      const res = NextResponse.json(
        {
          error: 'Bạn cần xác nhận đồng ý điều khoản sử dụng Trợ lý AI trước khi đặt câu hỏi.',
          code: 'CONSENT_REQUIRED',
        },
        { status: 428 }
      );
      if (newCookieValue) attachGuestCookie(res, newCookieValue, req);
      return res;
    }

    const result = await executeChatbotAskPipeline({
      question: parsed.data.question,
      previousUserQuestion: parsed.data.previous_question ?? null,
      idempotencyKey: parsed.data.idempotency_key ?? null,
      conversationId: parsed.data.conversation_id ?? null,
      actor,
      subjectKey,
      ipHash,
    });

    // Save redacted history for non-crisis, non-disabled turns (best-effort)
    let conversationId = parsed.data.conversation_id ?? null;
    if (result.status !== 'crisis' && result.status !== 'disabled') {
      try {
        const supabase = getSupabaseAdmin();
        const redactedQ = redactPii(parsed.data.question).redactedText;
        if (!conversationId) {
          const { data: conv } = await (supabase.from('chatbot_conversations') as any)
            .insert({
              subject_key: subjectKey,
              title: redactedQ.slice(0, 100),
            })
            .select('id')
            .single();
          if (conv?.id) conversationId = String(conv.id);
        } else {
          await (supabase.from('chatbot_conversations') as any)
            .update({ updated_at: new Date().toISOString() })
            .eq('id', conversationId)
            .eq('subject_key', subjectKey);
        }

        if (conversationId) {
          await (supabase.from('chatbot_messages') as any).insert([
            {
              conversation_id: conversationId,
              subject_key: subjectKey,
              role: 'user',
              content_redacted: redactedQ,
            },
            {
              conversation_id: conversationId,
              subject_key: subjectKey,
              role: 'assistant',
              content_redacted:
                result.message ||
                result.claims.map((c) => c.text).join('\n') ||
                result.status,
              payload: result,
              log_id: result.meta?.log_id || null,
            },
          ]);
        }
      } catch {
        // Non-fatal if history tables aren't migrated yet
      }
    }

    const finalPayload = {
      ...result,
      meta: { ...(result.meta || {}), conversation_id: conversationId },
    };

    const httpStatus =
      result.status === 'disabled'
        ? 503
        : result.status === 'quota_exceeded' || result.status === 'rate_limited'
          ? 429
          : 200;

    const res = NextResponse.json(finalPayload, {
      status: httpStatus,
      headers: { 'Cache-Control': 'private, no-store' },
    });
    if (newCookieValue) attachGuestCookie(res, newCookieValue, req);
    return res;
  } catch (err: any) {
    console.error('[POST /api/chatbot/ask] Error:', err);
    return NextResponse.json(
      { error: 'Không thể xử lý câu hỏi lúc này. Vui lòng thử lại sau.' },
      { status: 500 }
    );
  }
}
