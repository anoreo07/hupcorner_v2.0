import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { resolveChatbotActor } from '@/lib/chatbot/auth';
import { CONSENT_VERSION } from '@/lib/chatbot/config';
import {
  GUEST_COOKIE_NAME,
  attachGuestCookie,
  buildSubjectKey,
  createSignedGuestCookieValue,
  verifySignedGuestCookieValue,
} from '@/lib/chatbot/quota';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const actor = await resolveChatbotActor(req);
    let guestId = verifySignedGuestCookieValue(req.cookies.get(GUEST_COOKIE_NAME)?.value);
    let newCookieValue: string | null = null;
    if (!actor.userId && !guestId) {
      const created = createSignedGuestCookieValue();
      guestId = created.rawId;
      newCookieValue = created.cookieValue;
    }

    const subjectKey = buildSubjectKey(actor, guestId);
    const acceptedAt = new Date().toISOString();

    try {
      const supabase = getSupabaseAdmin();
      await (supabase.from('chatbot_consents') as any).upsert(
        {
          subject_key: subjectKey,
          consent_version: CONSENT_VERSION,
          accepted_at: acceptedAt,
        },
        { onConflict: 'subject_key,consent_version' }
      );
    } catch {
      // Allow UI consent flow even before migration is applied in dev
    }

    const res = NextResponse.json({
      success: true,
      consent_version: CONSENT_VERSION,
      accepted_at: acceptedAt,
    });
    if (newCookieValue) attachGuestCookie(res, newCookieValue, req);
    return res;
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Không thể lưu xác nhận đồng ý' },
      { status: 500 }
    );
  }
}
