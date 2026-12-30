import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isAdminRole, isValidUuid } from '@/lib/auth-helpers';
import { createUserNotification } from '@/lib/notifications';
import { isValidYoutubeUrl } from '@/lib/youtube';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const session = await getServerSession(authOptions);
    if (!session || !isAdminRole((session.user as any)?.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isValidUuid(id)) {
      return NextResponse.json({ error: 'Mã bài giảng không hợp lệ' }, { status: 400 });
    }

    const body = await request.json();
    const supabase = getSupabaseAdmin() as any;

    const { data: existing, error: findErr } = await supabase
      .from('video_lectures')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (findErr) throw findErr;
    if (!existing) {
      return NextResponse.json({ error: 'Không tìm thấy bài giảng' }, { status: 404 });
    }

    const updates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };
    let metadataEdited = false;

    if (typeof body.title === 'string') {
      const cleanTitle = body.title.trim();
      if (!cleanTitle) {
        return NextResponse.json({ error: 'Tiêu đề không được để trống' }, { status: 400 });
      }
      updates.title = cleanTitle.slice(0, 300);
      if (updates.title !== existing.title) metadataEdited = true;
    }

    if (typeof body.youtube_url === 'string') {
      const cleanUrl = body.youtube_url.trim();
      if (!isValidYoutubeUrl(cleanUrl)) {
        return NextResponse.json({ error: 'Đường dẫn YouTube không hợp lệ' }, { status: 400 });
      }
      updates.youtube_url = cleanUrl;
      if (updates.youtube_url !== existing.youtube_url) metadataEdited = true;
    }

    if (body.lecturer_name !== undefined) {
      const val = typeof body.lecturer_name === 'string' && body.lecturer_name.trim()
        ? body.lecturer_name.trim().slice(0, 150)
        : null;
      updates.lecturer_name = val;
      if (val !== existing.lecturer_name) metadataEdited = true;
    }

    if (body.subject_name !== undefined) {
      const val = typeof body.subject_name === 'string' && body.subject_name.trim()
        ? body.subject_name.trim().slice(0, 200)
        : null;
      updates.subject_name = val;
      if (val !== existing.subject_name) metadataEdited = true;
    }

    if (body.subject_code !== undefined) {
      const val = typeof body.subject_code === 'string' && body.subject_code.trim()
        ? body.subject_code.trim().slice(0, 50)
        : null;
      updates.subject_code = val;
      if (val !== existing.subject_code) metadataEdited = true;
    }

    if (body.description !== undefined) {
      const val = typeof body.description === 'string' && body.description.trim()
        ? body.description.trim().slice(0, 2000)
        : null;
      updates.description = val;
      if (val !== existing.description) metadataEdited = true;
    }

    if (body.major_id !== undefined) {
      const val = isValidUuid(body.major_id) ? body.major_id : null;
      updates.major_id = val;
      if (val !== existing.major_id) metadataEdited = true;
    }

    let nextStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | null = null;
    if (body.status !== undefined) {
      if (!['PENDING', 'APPROVED', 'REJECTED'].includes(body.status)) {
        return NextResponse.json({ error: 'Trạng thái không hợp lệ' }, { status: 400 });
      }
      nextStatus = body.status;
      updates.status = nextStatus;
      const adminId = (session.user as any).id;
      updates.reviewed_by = isValidUuid(adminId) ? adminId : null;
      updates.reviewed_at = new Date().toISOString();
    }

    const { data: updated, error: updateErr } = await supabase
      .from('video_lectures')
      .update(updates)
      .eq('id', id)
      .select('*, majors(id, name, code)')
      .single();

    if (updateErr) {
      console.error('Update video lecture error:', updateErr);
      return NextResponse.json({ error: 'Không thể cập nhật bài giảng' }, { status: 500 });
    }

    // Notify uploader when moderated or edited by Admin
    const targetUserId = existing.user_id;
    const finalTitle = updated.title || existing.title;
    if (targetUserId) {
      if (nextStatus === 'APPROVED' && existing.status !== 'APPROVED') {
        await createUserNotification({
          userId: targetUserId,
          type: 'VIDEO_APPROVED',
          title: 'Bài giảng của bạn đã được phê duyệt',
          message: `Bài giảng "${finalTitle}" đã được Admin phê duyệt và hiển thị trong mục Bài giảng trực tuyến.`,
          link: '/video-lectures',
        });
      } else if (nextStatus === 'REJECTED' && existing.status !== 'REJECTED') {
        await createUserNotification({
          userId: targetUserId,
          type: 'VIDEO_REJECTED',
          title: 'Bài giảng của bạn chưa được phê duyệt',
          message: `Bài giảng "${finalTitle}" chưa được chấp thuận. Vui lòng kiểm tra lại đường dẫn hoặc thông tin bài giảng.`,
          link: '/video-lectures',
        });
      } else if (metadataEdited) {
        await createUserNotification({
          userId: targetUserId,
          type: 'VIDEO_UPDATED',
          title: 'Thông tin bài giảng đã được cập nhật',
          message: `Admin đã chỉnh sửa thông tin bài giảng "${finalTitle}".`,
          link: '/video-lectures',
        });
      }
    }

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Admin PATCH video lecture error:', error);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const session = await getServerSession(authOptions);
    if (!session || !isAdminRole((session.user as any)?.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isValidUuid(id)) {
      return NextResponse.json({ error: 'Mã bài giảng không hợp lệ' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin() as any;
    const { data: existing } = await supabase
      .from('video_lectures')
      .select('id, title, user_id')
      .eq('id', id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: 'Không tìm thấy bài giảng' }, { status: 404 });
    }

    const { error: deleteErr } = await supabase
      .from('video_lectures')
      .delete()
      .eq('id', id);

    if (deleteErr) throw deleteErr;

    if (existing.user_id) {
      await createUserNotification({
        userId: existing.user_id,
        type: 'VIDEO_DELETED',
        title: 'Bài giảng đã bị gỡ bỏ',
        message: `Bài giảng "${existing.title}" đã được Admin gỡ bỏ khỏi hệ thống.`,
        link: '/video-lectures',
      });
    }

    return NextResponse.json({ message: 'Đã xoá bài giảng' });
  } catch (error) {
    console.error('Admin DELETE video lecture error:', error);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
