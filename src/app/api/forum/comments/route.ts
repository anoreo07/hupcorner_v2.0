import { NextResponse, type NextRequest } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isAdminRole, isValidUuid } from '@/lib/auth-helpers';
import { createUserNotification } from '@/lib/notifications';

const SAFE_AUTHOR_SELECT = 'id, name, username, avatar_url, role';

const sa = () => getSupabaseAdmin() as any;
const db = (table: string) => sa().from(table);

async function updateCommentCount(threadId: string) {
  const { count } = await db('forum_comments')
    .select('*', { count: 'exact', head: true })
    .eq('thread_id', threadId);
  await db('forum_threads')
    .update({ comment_count: count ?? 0 })
    .eq('id', threadId);
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const threadId = searchParams.get('threadId');
    if (!threadId || !isValidUuid(threadId)) {
      return NextResponse.json({ error: 'Invalid threadId' }, { status: 400 });
    }

    const { data, error } = await db('forum_comments')
      .select(`*, users!inner(${SAFE_AUTHOR_SELECT})`)
      .eq('thread_id', threadId)
      .order('created_at', { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json(data || []);
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const userId = (session.user as any).id;
    if (!isValidUuid(userId)) {
      return NextResponse.json({ error: 'Tài khoản quản trị hệ thống không thể bình luận trực tiếp' }, { status: 400 });
    }

    const body = await request.json();
    const threadId = body?.thread_id;
    const rawContent = body?.content;

    if (!isValidUuid(threadId) || typeof rawContent !== 'string' || !rawContent.trim()) {
      return NextResponse.json({ error: 'Vui lòng điền đầy đủ thông tin' }, { status: 400 });
    }

    const content = rawContent.trim();
    if (content.length > 3000) {
      return NextResponse.json({ error: 'Bình luận quá dài (tối đa 3.000 ký tự)' }, { status: 400 });
    }

    const { data: comment, error: commentError } = await db('forum_comments')
      .insert({ thread_id: threadId, user_id: userId, content })
      .select(`*, users!inner(${SAFE_AUTHOR_SELECT})`)
      .single();

    if (commentError) {
      return NextResponse.json({ error: 'Không thể tạo bình luận' }, { status: 500 });
    }

    await updateCommentCount(threadId);

    // Notify thread author when someone else comments
    try {
      const { data: thread } = await db('forum_threads')
        .select('user_id, title')
        .eq('id', threadId)
        .maybeSingle();

      if (thread && thread.user_id && thread.user_id !== userId) {
        const name = (session.user as any).name as string | undefined;
        const username = (session.user as any).username as string | undefined;
        const actorName = name
          ? username
            ? `${name} (@${username})`
            : name
          : username
          ? `@${username}`
          : 'Một thành viên';
        const snippet = content.length > 90 ? `${content.slice(0, 90)}…` : content;
        await createUserNotification({
          userId: thread.user_id,
          type: 'FORUM_COMMENT',
          title: `${name || actorName} đã bình luận bài viết của bạn`,
          message: `${actorName} vừa bình luận trong "${thread.title}": "${snippet}"`,
          link: `/forum/${threadId}`,
          actorName,
        });
      }
    } catch {
      // non-blocking
    }

    return NextResponse.json(comment, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const userId = (session.user as any).id;
    const isAdmin = isAdminRole((session.user as any).role);
    const { searchParams } = new URL(request.url);
    const commentId = searchParams.get('id');

    if (!commentId || !isValidUuid(commentId)) {
      return NextResponse.json({ error: 'Missing or invalid comment id' }, { status: 400 });
    }

    const { data: comment } = await db('forum_comments')
      .select('thread_id, user_id, content')
      .eq('id', commentId)
      .maybeSingle();
    if (!comment) {
      return NextResponse.json({ error: 'Không tìm thấy bình luận' }, { status: 404 });
    }
    if (comment.user_id !== userId && !isAdmin) {
      return NextResponse.json({ error: 'Không có quyền xoá' }, { status: 403 });
    }

    const { error } = await db('forum_comments').delete().eq('id', commentId);
    if (error) {
      return NextResponse.json({ error: 'Không thể xoá bình luận' }, { status: 500 });
    }

    await updateCommentCount(comment.thread_id);

    if (isAdmin && comment.user_id && comment.user_id !== userId) {
      const snippet =
        typeof comment.content === 'string' && comment.content.length > 70
          ? `${comment.content.slice(0, 70)}…`
          : comment.content || '';
      await createUserNotification({
        userId: comment.user_id,
        type: 'FORUM_COMMENT_DELETED',
        title: 'Bình luận của bạn đã bị Admin xoá',
        message: `Bình luận "${snippet}" của bạn trên diễn đàn đã bị Quản trị viên gỡ bỏ.`,
        link: `/forum/${comment.thread_id}`,
        actorName: 'Admin HUP Corner',
      });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
