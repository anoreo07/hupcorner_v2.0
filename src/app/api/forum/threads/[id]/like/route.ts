import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/auth-helpers';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: threadId } = await params;
  if (!isValidUuid(threadId)) {
    return NextResponse.json({ liked: false });
  }

  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id;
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
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: threadId } = await params;
  if (!isValidUuid(threadId)) {
    return NextResponse.json({ error: 'ID không hợp lệ' }, { status: 400 });
  }

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const userId = (session.user as any).id;
    if (!isValidUuid(userId)) {
      return NextResponse.json({ error: 'Tài khoản không hợp lệ' }, { status: 400 });
    }

    const supabaseAdmin = getSupabaseAdmin() as any;
    const { data: existing } = await supabaseAdmin
      .from('forum_likes')
      .select('id')
      .eq('user_id', userId)
      .eq('thread_id', threadId)
      .maybeSingle();

    let liked = false;
    if (existing) {
      const { error } = await supabaseAdmin.from('forum_likes').delete().eq('id', existing.id);
      if (error) throw error;
      liked = false;
    } else {
      const { error } = await supabaseAdmin.from('forum_likes').insert({ user_id: userId, thread_id: threadId });
      if (error) throw error;
      liked = true;
    }

    const { count } = await supabaseAdmin
      .from('forum_likes')
      .select('*', { count: 'exact', head: true })
      .eq('thread_id', threadId);

    const likeCount = count ?? 0;
    await supabaseAdmin.from('forum_threads').update({ like_count: likeCount }).eq('id', threadId);

    return NextResponse.json({ liked, like_count: likeCount });
  } catch (error) {
    console.error('Toggle thread like error:', error);
    return NextResponse.json({ error: 'Không thể cập nhật lượt thích' }, { status: 500 });
  }
}
