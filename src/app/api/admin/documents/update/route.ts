import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { isAdminRole } from '@/lib/auth-helpers';
import { createUserNotification } from '@/lib/notifications';

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !isAdminRole((session.user as any)?.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { documentId, title, subject_name, academic_year, category } = await request.json();
    if (!documentId || !title || typeof title !== 'string' || !title.trim()) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const normalizedCategory = category || null;
    if (normalizedCategory && !['THEORY', 'PRACTICAL'].includes(normalizedCategory)) {
      return NextResponse.json({ error: 'Invalid category' }, { status: 400 });
    }

    const supabaseAdmin = getSupabaseAdmin() as any;
    const { data, error } = await supabaseAdmin
      .from('documents')
      .update({
        title: title.trim(),
        subject_name: typeof subject_name === 'string' && subject_name.trim() ? subject_name.trim().toUpperCase() : null,
        academic_year: typeof academic_year === 'string' && academic_year.trim() ? academic_year.trim() : null,
        category: normalizedCategory,
      })
      .eq('id', documentId)
      .select('id, user_id, title')
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    if (data.user_id) {
      await createUserNotification({
        userId: data.user_id,
        type: 'DOCUMENT_UPDATED',
        title: 'Admin đã cập nhật thông tin tài liệu của bạn',
        message: `Thông tin phân loại hoặc tiêu đề của tài liệu "${data.title}" vừa được Quản trị viên chỉnh sửa cho phù hợp.`,
        link: `/documents/${data.id}`,
        actorName: 'Admin HUP Corner',
      });
    }

    return NextResponse.json({ success: true, message: 'Document updated successfully' });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update document' },
      { status: 500 }
    );
  }
}
