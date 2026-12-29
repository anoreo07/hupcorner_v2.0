import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { resolveChatbotActor } from '@/lib/chatbot/auth';
import { CONSENT_VERSION, getVietnamDateString } from '@/lib/chatbot/config';
import { loadRuntimeConfig } from '@/lib/chatbot/pipeline';
import {
  GUEST_COOKIE_NAME,
  attachGuestCookie,
  buildQuotaPayload,
  buildSubjectKey,
  createSignedGuestCookieValue,
  createSupabaseQuotaStore,
  verifySignedGuestCookieValue,
} from '@/lib/chatbot/quota';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const actor = await resolveChatbotActor(req);
    const runtimeCfg = await loadRuntimeConfig();

    let guestId = verifySignedGuestCookieValue(req.cookies.get(GUEST_COOKIE_NAME)?.value);
    let newCookieValue: string | null = null;
    if (!actor.userId && !guestId) {
      const created = createSignedGuestCookieValue();
      guestId = created.rawId;
      newCookieValue = created.cookieValue;
    }

    const subjectKey = buildSubjectKey(actor, guestId);
    const now = new Date();
    const quotaDateVn = getVietnamDateString(now);

    const quotaStore = createSupabaseQuotaStore();
    const used = await quotaStore.getDailyUsed(subjectKey, quotaDateVn, now);

    let consentAccepted = false;
    try {
      const supabase = getSupabaseAdmin();
      const { data } = await (supabase.from('chatbot_consents') as any)
        .select('accepted_at')
        .eq('subject_key', subjectKey)
        .eq('consent_version', CONSENT_VERSION)
        .maybeSingle();
      consentAccepted = Boolean(data?.accepted_at);
    } catch {
      consentAccepted = false;
    }

    const res = NextResponse.json(
      {
        enabled: runtimeCfg.enabled,
        corpus_version: runtimeCfg.activeCorpusVersion,
        is_admin: actor.isAdmin,
        verification_status: actor.verificationStatus,
        consent_version: CONSENT_VERSION,
        consent_accepted: consentAccepted,
        quota: buildQuotaPayload(actor.tier, used, actor.dailyLimit, now),
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );

    if (newCookieValue) {
      attachGuestCookie(res, newCookieValue, req);
    }
    return res;
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to load chatbot status' },
      { status: 500 }
    );
  }
}
