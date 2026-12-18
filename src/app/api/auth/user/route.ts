import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid, SAFE_USER_COLUMNS } from '@/lib/auth-helpers';

const FALLBACK_SAFE_USER_COLUMNS =
  'id, email, name, username, role, avatar_url, description, status, locked_until, created_at, updated_at';

function db() {
  return getSupabaseAdmin().from('users') as any;
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const userId = (session.user as any).id;
    if (!isValidUuid(userId)) {
      return NextResponse.json({ error: 'Tài khoản quản trị hệ thống không có hồ sơ cá nhân' }, { status: 404 });
    }

    let { data: raw, error } = await db()
      .select(SAFE_USER_COLUMNS)
      .eq('id', userId)
      .maybeSingle();

    if (error && (error.code === '42703' || error.code === 'PGRST204' || String(error.message).includes('avatar_updated_at'))) {
      const fallback = await db()
        .select(FALLBACK_SAFE_USER_COLUMNS)
        .eq('id', userId)
        .maybeSingle();
      raw = fallback.data;
      error = fallback.error;
    }

    if (error) {
      console.error('Get user DB error:', error);
      return NextResponse.json({ error: 'Lỗi truy vấn dữ liệu' }, { status: 500 });
    }

    if (!raw) {
      return NextResponse.json({ error: 'Không tìm thấy tài khoản' }, { status: 404 });
    }

    return NextResponse.json(raw);
  } catch (error) {
    console.error('Get user error:', error);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const userId = (session.user as any).id;
    if (!isValidUuid(userId)) {
      return NextResponse.json({ error: 'Không thể cập nhật tài khoản này' }, { status: 400 });
    }

    const body = await request.json();
    const updates: Record<string, any> = {};

    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || body.name.trim().length === 0) {
        return NextResponse.json({ error: 'Tên hiển thị không được để trống' }, { status: 400 });
      }
      if (body.name.trim().length > 100) {
        return NextResponse.json({ error: 'Tên hiển thị tối đa 100 ký tự' }, { status: 400 });
      }
      updates.name = body.name.trim();
    }

    if (body.description !== undefined) {
      if (body.description !== null && typeof body.description !== 'string') {
        return NextResponse.json({ error: 'Mô tả không hợp lệ' }, { status: 400 });
      }
      const trimmedDesc = typeof body.description === 'string' ? body.description.trim() : null;
      if (trimmedDesc && trimmedDesc.length > 500) {
        return NextResponse.json({ error: 'Mô tả tối đa 500 ký tự' }, { status: 400 });
      }
      updates.description = trimmedDesc || null;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'Không có dữ liệu để cập nhật' }, { status: 400 });
    }

    updates.updated_at = new Date().toISOString();

    let { data: raw, error } = await db()
      .update(updates)
      .eq('id', userId)
      .select(SAFE_USER_COLUMNS)
      .single();

    if (error && (error.code === '42703' || error.code === 'PGRST204' || String(error.message).includes('avatar_updated_at'))) {
      const fallback = await db()
        .update(updates)
        .eq('id', userId)
        .select(FALLBACK_SAFE_USER_COLUMNS)
        .single();
      raw = fallback.data;
      error = fallback.error;
    }

    if (error) {
      console.error('Update user error:', error);
      return NextResponse.json({ error: 'Không thể cập nhật hồ sơ' }, { status: 500 });
    }

    return NextResponse.json(raw);
  } catch (error) {
    console.error('Update user error:', error);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
