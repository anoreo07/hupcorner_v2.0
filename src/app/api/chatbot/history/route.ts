import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { resolveChatbotActor } from '@/lib/chatbot/auth';
import {
  GUEST_COOKIE_NAME,
  buildSubjectKey,
  verifySignedGuestCookieValue,
} from '@/lib/chatbot/quota';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function resolveSubjectKeyForHistory(req: NextRequest): Promise<string | null> {
  const actor = await resolveChatbotActor(req);
  if (actor.userId) return buildSubjectKey(actor, null);
  const guestId = verifySignedGuestCookieValue(req.cookies.get(GUEST_COOKIE_NAME)?.value);
  if (!guestId) return null;
  return buildSubjectKey(actor, guestId);
}

export async function GET(req: NextRequest) {
  try {
    const subjectKey = await resolveSubjectKeyForHistory(req);
    if (!subjectKey) {
      return NextResponse.json({ conversations: [], messages: [] });
    }

    const supabase = getSupabaseAdmin();
    const { data: conversations, error } = await (supabase.from('chatbot_conversations') as any)
      .select('id, title, created_at, updated_at')
      .eq('subject_key', subjectKey)
      .order('updated_at', { ascending: false })
      .limit(20);

    if (error || !Array.isArray(conversations) || conversations.length === 0) {
      return NextResponse.json({ conversations: [], messages: [] });
    }

    const latestId = conversations[0].id;
    const { data: messages } = await (supabase.from('chatbot_messages') as any)
      .select('id, conversation_id, role, content_redacted, payload, log_id, created_at')
      .eq('conversation_id', latestId)
      .eq('subject_key', subjectKey)
      .order('created_at', { ascending: true })
      .limit(100);

    return NextResponse.json({
      conversations,
      active_conversation_id: latestId,
      messages: messages || [],
    });
  } catch {
    return NextResponse.json({ conversations: [], messages: [] });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const subjectKey = await resolveSubjectKeyForHistory(req);
    if (!subjectKey) {
      return NextResponse.json({ success: true, deleted: 0 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await (supabase.from('chatbot_conversations') as any)
      .delete()
      .eq('subject_key', subjectKey);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Không thể xóa lịch sử trò chuyện' },
      { status: 500 }
    );
  }
}
