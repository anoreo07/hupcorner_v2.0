import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isAdminRole, isValidUuid } from '@/lib/auth-helpers';
import { createUserNotification } from '@/lib/notifications';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: verificationId } = await params;
  try {
    const session = await getServerSession(authOptions);
    if (!session || !isAdminRole((session.user as any)?.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { status } = body;

    if (!status || !['APPROVED', 'REJECTED'].includes(status)) {
      return NextResponse.json({ error: 'Trạng thái không hợp lệ' }, { status: 400 });
    }

    const adminId = (session.user as any).id;
    const reviewedBy = isValidUuid(adminId) ? adminId : null;
    const supabase = getSupabaseAdmin();

    const { data: verification, error: findError } = await (supabase.from('student_verifications') as any)
      .select('*')
      .eq('id', verificationId)
      .maybeSingle();

    if (findError) throw findError;

    if (!verification) {
      return NextResponse.json({ error: 'Không tìm thấy yêu cầu xác nhận' }, { status: 404 });
    }

    if (verification.status !== 'PENDING') {
      return NextResponse.json({ error: 'Yêu cầu xác nhận này đã được xử lý trước đó' }, { status: 400 });
    }

    const { error: updateError } = await (supabase.from('student_verifications') as any)
      .update({
        status,
        reviewed_by: reviewedBy,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', verificationId);

    if (updateError) throw updateError;

    if (status === 'APPROVED') {
      const { data: targetUser } = await (supabase.from('users') as any)
        .select('role')
        .eq('id', verification.user_id)
        .maybeSingle();

      // Do not downgrade an existing ADMIN account
      if (targetUser && !isAdminRole(targetUser.role)) {
        const { error: roleError } = await (supabase.from('users') as any)
          .update({
            role: 'PHARMACY_STUDENT',
            updated_at: new Date().toISOString(),
          })
          .eq('id', verification.user_id);

        if (roleError) throw roleError;
      }

      await createUserNotification({
        userId: verification.user_id,
        type: 'VERIFICATION_APPROVED',
        title: 'Xác nhận Sinh viên Dược thành công',
        message:
          'Chúc mừng! Hồ sơ chứng minh Sinh viên Dược của bạn đã được Admin phê duyệt. Bạn đã có thể truy cập Bài giảng video và đăng bài giảng.',
        link: '/video-lectures',
      });
    } else if (status === 'REJECTED') {
      await createUserNotification({
        userId: verification.user_id,
        type: 'VERIFICATION_REJECTED',
        title: 'Yêu cầu xác nhận Sinh viên Dược chưa được duyệt',
        message:
          'Hồ sơ xác minh Sinh viên Dược của bạn chưa được chấp thuận. Bạn có thể kiểm tra lại ảnh thẻ và gửi yêu cầu mới hoặc liên hệ hupcorner.team@gmail.com.',
        link: '/verify-pharmacy',
      });
    }

    return NextResponse.json({ message: status === 'APPROVED' ? 'Đã xác nhận' : 'Đã từ chối' });
  } catch (error) {
    console.error('Update verification error:', error);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
