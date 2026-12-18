import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/auth-helpers';

const SAFE_AUTHOR_SELECT = 'id, name, username, avatar_url, role';

function db() {
  return getSupabaseAdmin().from('forum_threads') as any;
}

export async function GET() {
  try {
    const { data, error } = await db()
      .select(`*, users!inner(${SAFE_AUTHOR_SELECT})`)
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: 'Không thể tải danh sách bài viết' }, { status: 500 });
    }
    return NextResponse.json(data || []);
  } catch {
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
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
      return NextResponse.json({ error: 'Tài khoản quản trị hệ thống không thể đăng bài diễn đàn trực tiếp' }, { status: 400 });
    }

    const body = await request.json();
    const rawTitle = body?.title;
    const rawContent = body?.content;
    const imageUrl = typeof body?.image_url === 'string' && body.image_url.trim() ? body.image_url.trim() : null;
    const rawBotIndex = body?.telegram_bot_index;
    const botIndex =
      typeof rawBotIndex === 'number' && Number.isInteger(rawBotIndex) && rawBotIndex >= 1 && rawBotIndex <= 5
        ? rawBotIndex
        : 1;

    if (typeof rawTitle !== 'string' || typeof rawContent !== 'string') {
      return NextResponse.json({ error: 'Dữ liệu không hợp lệ' }, { status: 400 });
    }

    const title = rawTitle.trim();
    const content = rawContent.trim();

    if (!title || !content) {
      return NextResponse.json({ error: 'Vui lòng điền đầy đủ thông tin' }, { status: 400 });
    }

    if (title.length > 200) {
      return NextResponse.json({ error: 'Tiêu đề quá dài (tối đa 200 ký tự)' }, { status: 400 });
    }

    if (content.length > 10000) {
      return NextResponse.json({ error: 'Nội dung quá dài (tối đa 10.000 ký tự)' }, { status: 400 });
    }

    let { data: thread, error } = await db()
      .insert({
        user_id: userId,
        title,
        content,
        image_url: imageUrl,
        telegram_bot_index: botIndex,
      })
      .select()
      .single();

    if (error && (error.code === '42703' || error.code === 'PGRST204' || String(error.message).includes('telegram_bot_index'))) {
      const fallback = await db()
        .insert({
          user_id: userId,
          title,
          content,
          image_url: imageUrl,
        })
        .select()
        .single();
      thread = fallback.data;
      error = fallback.error;
    }

    if (error) {
      console.error('Create forum thread error:', error);
      return NextResponse.json({ error: 'Không thể tạo bài viết' }, { status: 500 });
    }

    return NextResponse.json(thread, { status: 201 });
  } catch (error) {
    console.error('Create forum thread error:', error);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
