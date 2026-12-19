import { NextRequest, NextResponse, after } from 'next/server';
import { getAuthToken } from '@/lib/auth-token';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/auth-helpers';
import { createUserNotification } from '@/lib/notifications';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: threadId } = await params;
  if (!isValidUuid(threadId)) {
    return NextResponse.json({ liked: false });
  }

  try {
    const token = await getAuthToken(req);
    const userId = (token as any)?.id;
    if (!isValidUuid(userId)) {
      return NextResponse.json({ liked: false });
    }

    const supabaseAdmin = getSupabaseAdmin() as any;
    const { data } = await supabaseAdmin
      .from('forum_likes')
      .select('id')
      .eq('user_id', userId)
      .eq('thread_id', threadId)
      .maybeSingle();

    return NextResponse.json({ liked: Boolean(data) });
  } catch {
    return NextResponse.json({ liked: false });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: threadId } = await params;
  if (!isValidUuid(threadId)) {
    return NextResponse.json({ error: 'ID không hợp lệ' }, { status: 400 });
  }

  try {
    // Fast pure-JWT auth check (avoids extra DB query from getServerSession)
    const token = await getAuthToken(req);
    if (!token) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const userId = (token as any).id;
    if (!isValidUuid(userId)) {
      return NextResponse.json({ error: 'Tài khoản không hợp lệ' }, { status: 400 });
    }

    const supabaseAdmin = getSupabaseAdmin() as any;

    // Single-query toggle: attempt DELETE first; if nothing deleted, INSERT
    const { data: deletedRows, error: deleteError } = await supabaseAdmin
      .from('forum_likes')
      .delete()
      .eq('user_id', userId)
      .eq('thread_id', threadId)
      .select('id');

    if (deleteError) throw deleteError;

    let liked = false;
    if (!deletedRows || deletedRows.length === 0) {
      const { error: insertError } = await supabaseAdmin
        .from('forum_likes')
        .insert({ user_id: userId, thread_id: threadId });
      if (insertError) throw insertError;
      liked = true;
    }

    // Recalculate accurate count and persist on forum_threads
    const { count } = await supabaseAdmin
      .from('forum_likes')
      .select('id', { count: 'exact', head: true })
      .eq('thread_id', threadId);

    const likeCount = count ?? 0;
    await supabaseAdmin
      .from('forum_threads')
      .update({ like_count: likeCount })
      .eq('id', threadId);

    // Notify thread author on like after response is sent (zero added latency, guaranteed on serverless)
    if (liked) {
      const rawName = (token as any).name as string | undefined;
      const rawUsername = (token as any).username as string | undefined;
      const actorDisplay = rawName
        ? rawUsername
          ? `${rawName} (@${rawUsername})`
          : rawName
        : rawUsername
        ? `@${rawUsername}`
        : 'Một thành viên';
      const titleActor = rawName || actorDisplay;
      after(async () => {
        try {
          const { data: thread } = await supabaseAdmin
            .from('forum_threads')
            .select('user_id, title')
            .eq('id', threadId)
            .maybeSingle();

          if (thread && thread.user_id && thread.user_id !== userId) {
            await createUserNotification({
              userId: thread.user_id,
              type: 'FORUM_LIKE',
              title: `${titleActor} đã thả tim bài viết của bạn`,
              message: `${actorDisplay} vừa thả tim cho bài viết "${thread.title}" của bạn.`,
              link: `/forum/${threadId}`,
              actorName: actorDisplay,
            });
          }
        } catch {
          // non-blocking
        }
      });
    }

    return NextResponse.json({ liked, like_count: likeCount });
  } catch (error) {
    console.error('Toggle thread like error:', error);
    return NextResponse.json({ error: 'Không thể cập nhật lượt thích' }, { status: 500 });
  }
}
