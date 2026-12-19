import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isAdminRole, isValidUuid } from '@/lib/auth-helpers';
import { createUserNotification } from '@/lib/notifications';

const SAFE_AUTHOR_SELECT = 'id, name, username, avatar_url, role';

function db() {
  return getSupabaseAdmin().from('forum_threads') as any;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'ID không hợp lệ' }, { status: 400 });
  }

  try {
    const { data, error } = await db()
      .select(`*, users!inner(${SAFE_AUTHOR_SELECT})`)
      .eq('id', id)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: 'Lỗi truy vấn bài viết' }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: 'Không tìm thấy bài viết' }, { status: 404 });
    }
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'ID không hợp lệ' }, { status: 400 });
  }

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const userId = (session.user as any).id;
    const isAdmin = isAdminRole((session.user as any).role);

    const { data: existing } = await db().select('id, user_id').eq('id', id).maybeSingle();
    if (!existing) {
      return NextResponse.json({ error: 'Không tìm thấy bài viết' }, { status: 404 });
    }
    if (existing.user_id !== userId && !isAdmin) {
      return NextResponse.json({ error: 'Không có quyền sửa bài viết này' }, { status: 403 });
    }

    const body = await request.json();
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const content = typeof body?.content === 'string' ? body.content.trim() : '';
    if (!title || !content) {
      return NextResponse.json({ error: 'Vui lòng điền đầy đủ thông tin' }, { status: 400 });
    }
    if (title.length > 200 || content.length > 10000) {
      return NextResponse.json({ error: 'Nội dung vượt quá giới hạn cho phép' }, { status: 400 });
    }

    const { data, error } = await db()
      .update({ title, content, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: 'Không thể cập nhật bài viết' }, { status: 500 });
    }
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'ID không hợp lệ' }, { status: 400 });
  }

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const userId = (session.user as any).id;
    const isAdmin = isAdminRole((session.user as any).role);

    const { data: existing } = await db().select('id, user_id, title').eq('id', id).maybeSingle();
    if (!existing) {
      return NextResponse.json({ error: 'Không tìm thấy bài viết' }, { status: 404 });
    }
    if (existing.user_id !== userId && !isAdmin) {
      return NextResponse.json({ error: 'Không có quyền xoá bài viết này' }, { status: 403 });
    }

    const { error } = await db().delete().eq('id', id);
    if (error) {
      return NextResponse.json({ error: 'Không thể xoá bài viết' }, { status: 500 });
    }

    if (isAdmin && existing.user_id && existing.user_id !== userId) {
      await createUserNotification({
        userId: existing.user_id,
        type: 'FORUM_THREAD_DELETED',
        title: 'Bài viết diễn đàn của bạn đã bị Admin xoá',
        message: `Bài viết "${existing.title}" của bạn trên diễn đàn đã bị Quản trị viên gỡ bỏ.`,
        link: '/forum',
        actorName: 'Admin HUP Corner',
      });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
