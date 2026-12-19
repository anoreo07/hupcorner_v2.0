import { NextRequest, NextResponse } from 'next/server';
import { getAuthToken } from '@/lib/auth-token';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/auth-helpers';
import { createUserNotification } from '@/lib/notifications';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const token = await getAuthToken(req);
    if (!token) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const userId = (token as any).id;
    const supabaseAdmin = getSupabaseAdmin() as any;

    let personalNotifications: any[] = [];
    let unreadCount = 0;

    if (isValidUuid(userId)) {
      const { data, error } = await supabaseAdmin
        .from('user_notifications')
        .select('id, user_id, type, title, message, link, is_read, actor_name, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(30);

      if (!error && Array.isArray(data)) {
        personalNotifications = data;
        unreadCount = data.filter((n: any) => !n.is_read).length;
      }
    }

    // Also return latest published system announcements from Admin
    const { data: systemData } = await supabaseAdmin
      .from('notifications')
      .select('id, title, description, published, created_at')
      .eq('published', true)
      .order('created_at', { ascending: false })
      .limit(10);

    return NextResponse.json({
      notifications: personalNotifications,
      unreadCount,
      systemNotifications: Array.isArray(systemData) ? systemData : [],
    });
  } catch (err) {
    console.error('GET /api/user/notifications error:', err);
    return NextResponse.json(
      { notifications: [], unreadCount: 0, systemNotifications: [] },
      { status: 200 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const token = await getAuthToken(req);
    if (!token) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const userId = (token as any).id;
    if (!isValidUuid(userId)) {
      return NextResponse.json({ success: true });
    }

    const body = await req.json().catch(() => ({}));
    const supabaseAdmin = getSupabaseAdmin() as any;

    if (body?.markAllRead) {
      await supabaseAdmin
        .from('user_notifications')
        .update({ is_read: true })
        .eq('user_id', userId)
        .eq('is_read', false);
      return NextResponse.json({ success: true });
    }

    if (isValidUuid(body?.id)) {
      await supabaseAdmin
        .from('user_notifications')
        .update({ is_read: true })
        .eq('id', body.id)
        .eq('user_id', userId);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  } catch (err) {
    console.error('PATCH /api/user/notifications error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = await getAuthToken(req);
    if (!token) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const userId = (token as any).id;
    if (!isValidUuid(userId)) {
      return NextResponse.json({ success: true });
    }

    const body = await req.json().catch(() => ({}));
    // Only allow recording client-side upload failure notifications for the current user
    if (body?.type !== 'DOCUMENT_UPLOAD_FAILED') {
      return NextResponse.json({ error: 'Unsupported notification type' }, { status: 400 });
    }

    const title = typeof body?.title === 'string' && body.title.trim()
      ? body.title.trim()
      : 'Đăng tải tài liệu thất bại';
    const message = typeof body?.message === 'string' && body.message.trim()
      ? body.message.trim()
      : 'Đã xảy ra lỗi khi tải lên tài liệu. Vui lòng thử lại.';

    await createUserNotification({
      userId,
      type: 'DOCUMENT_UPLOAD_FAILED',
      title,
      message,
      link: null,
    });

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (err) {
    console.error('POST /api/user/notifications error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
