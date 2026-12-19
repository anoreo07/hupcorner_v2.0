import { NextResponse, type NextRequest } from 'next/server';
import { getAuthToken } from '@/lib/auth-token';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isAdminRole } from '@/lib/auth-helpers';
import { createUserNotification } from '@/lib/notifications';

export async function POST(req: NextRequest) {
  try {
    const token = await getAuthToken(req);
    if (!token || !isAdminRole((token as any).role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await req.json();
    if (!id) return NextResponse.json({ error: 'Document ID is required' }, { status: 400 });

    const supabaseAdmin = getSupabaseAdmin() as any;
    const { data, error } = await supabaseAdmin
      .from('documents')
      .update({ status: 'APPROVED', approved_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ error: 'Document not found' }, { status: 404 });

    if (data.user_id) {
      await createUserNotification({
        userId: data.user_id,
        type: 'DOCUMENT_APPROVED',
        title: 'Tài liệu của bạn đã được phê duyệt!',
        message: `Cảm ơn bạn đã đóng góp tài liệu "${data.title}". Nhấn vào đây để xem thư cảm ơn từ Admin và bản xem trước tài liệu.`,
        link: `/documents/${data.id}/approved`,
        actorName: 'Admin HUP Corner',
      });
    }

    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
