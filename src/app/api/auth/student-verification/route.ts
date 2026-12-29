import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isPharmacyOrAdmin, isValidUuid } from '@/lib/auth-helpers';
import { createUserNotification } from '@/lib/notifications';
import {
  uploadToTelegramFileChannel,
  deleteFromTelegramFileChannel,
} from '@/lib/telegram';

export const dynamic = 'force-dynamic';

const ALLOWED_CARD_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const MAX_CARD_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

function isSafeHttpUrl(url: unknown): boolean {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json(
        { error: 'Bạn cần đăng nhập để xem trạng thái xác minh' },
        { status: 401 }
      );
    }

    const sessionUser = session.user as any;
    const userId = sessionUser.id;
    const fallbackRole = sessionUser.role || 'USER';

    if (!isValidUuid(userId)) {
      return NextResponse.json(
        { role: fallbackRole, verification: null },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const supabase = getSupabaseAdmin();

    const [{ data: dbUser }, { data: latestVerification, error: verError }] = await Promise.all([
      (supabase.from('users') as any)
        .select('role')
        .eq('id', userId)
        .maybeSingle(),
      (supabase.from('student_verifications') as any)
        .select('id, status, full_name, student_id, created_at, reviewed_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (verError) {
      console.error('Fetch student verification status error:', verError);
      return NextResponse.json({ error: 'Không thể tải trạng thái xác minh' }, { status: 500 });
    }

    return NextResponse.json(
      {
        role: dbUser?.role || fallbackRole,
        verification: latestVerification || null,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('GET student verification error:', error);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json(
        { error: 'Bạn cần đăng nhập để gửi yêu cầu xác minh' },
        { status: 401 }
      );
    }

    const userId = (session.user as any).id;
    if (!isValidUuid(userId)) {
      return NextResponse.json({ error: 'Tài khoản không hợp lệ' }, { status: 400 });
    }

    const contentType = request.headers.get('content-type') || '';
    let fullName = '';
    let studentId = '';
    let cardFile: File | null = null;
    let rawCardUrl: string | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      fullName = String(formData.get('full_name') || '').trim();
      studentId = String(formData.get('student_id') || '').trim();
      const uploadedFile = formData.get('student_card_file');
      if (uploadedFile instanceof File && uploadedFile.size > 0) {
        cardFile = uploadedFile;
      }
    } else {
      const body = await request.json();
      fullName = typeof body?.full_name === 'string' ? body.full_name.trim() : '';
      studentId = typeof body?.student_id === 'string' ? body.student_id.trim() : '';
      if (body?.id_card_image) {
        rawCardUrl = String(body.id_card_image).trim();
      }
    }

    if (!fullName || !studentId) {
      return NextResponse.json(
        { error: 'Vui lòng điền đầy đủ họ tên và mã sinh viên' },
        { status: 400 }
      );
    }

    if (fullName.length > 120 || studentId.length > 40) {
      return NextResponse.json(
        { error: 'Họ tên hoặc mã sinh viên vượt quá độ dài cho phép' },
        { status: 400 }
      );
    }

    if (contentType.includes('multipart/form-data')) {
      if (!cardFile) {
        return NextResponse.json(
          { error: 'Vui lòng tải lên ảnh thẻ sinh viên' },
          { status: 400 }
        );
      }
      if (!ALLOWED_CARD_MIME_TO_EXT[cardFile.type]) {
        return NextResponse.json(
          { error: 'Ảnh thẻ sinh viên chỉ hỗ trợ định dạng JPG, PNG, WEBP hoặc GIF' },
          { status: 400 }
        );
      }
      if (cardFile.size > MAX_CARD_SIZE_BYTES) {
        return NextResponse.json(
          { error: 'Ảnh thẻ sinh viên không được vượt quá 5MB' },
          { status: 400 }
        );
      }
    } else if (rawCardUrl && !isSafeHttpUrl(rawCardUrl)) {
      return NextResponse.json(
        { error: 'Đường dẫn ảnh thẻ sinh viên không hợp lệ' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    // Check current role from DB so already-verified users cannot submit duplicates
    const { data: currentUser } = await (supabase.from('users') as any)
      .select('role')
      .eq('id', userId)
      .maybeSingle();

    if (isPharmacyOrAdmin(currentUser?.role)) {
      return NextResponse.json(
        { error: 'Tài khoản của bạn đã có quyền Sinh viên Dược' },
        { status: 409 }
      );
    }

    // Prevent duplicate pending or approved verification requests
    const { data: existing } = await (supabase.from('student_verifications') as any)
      .select('id, status')
      .eq('user_id', userId)
      .in('status', ['PENDING', 'APPROVED'])
      .limit(1)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        {
          error:
            existing.status === 'APPROVED'
              ? 'Tài khoản của bạn đã được xác nhận Sinh viên Dược'
              : 'Bạn đã có hồ sơ xác minh đang chờ Admin xét duyệt',
        },
        { status: 409 }
      );
    }

    let storedCardRef: string | null = rawCardUrl;
    let uploadedMessageId: number | null = null;

    if (cardFile) {
      const safeExt = ALLOWED_CARD_MIME_TO_EXT[cardFile.type] || 'jpg';
      const fileName = `student-card-${userId}-${Date.now()}.${safeExt}`;
      const fileBuffer = Buffer.from(await cardFile.arrayBuffer());

      try {
        const uploaded = await uploadToTelegramFileChannel(
          fileBuffer,
          fileName,
          cardFile.type,
          `student-card:${userId}:${studentId}`
        );
        uploadedMessageId = uploaded.messageId;
        storedCardRef = `tgfile:${uploaded.fileRef}:${safeExt}`;
      } catch (uploadErr) {
        console.error('Upload student card error:', uploadErr);
        return NextResponse.json(
          { error: 'Không thể tải ảnh thẻ sinh viên lên. Vui lòng thử lại.' },
          { status: 500 }
        );
      }
    }

    const { data: inserted, error: insertError } = await (
      supabase.from('student_verifications') as any
    )
      .insert({
        user_id: userId,
        full_name: fullName,
        student_id: studentId,
        id_card_image: storedCardRef,
      })
      .select('id, status, full_name, student_id, created_at, reviewed_at')
      .single();

    if (insertError) {
      console.error('Insert student verification error:', insertError);
      if (uploadedMessageId) {
        await deleteFromTelegramFileChannel(uploadedMessageId);
      }
      return NextResponse.json(
        { error: 'Không thể gửi hồ sơ xác minh. Vui lòng thử lại.' },
        { status: 500 }
      );
    }

    await createUserNotification({
      userId,
      type: 'VERIFICATION_PENDING',
      title: 'Hồ sơ Sinh viên Dược đang chờ duyệt',
      message:
        'Yêu cầu xác minh Sinh viên Dược của bạn đã được gửi tới Admin. Hệ thống sẽ thông báo ngay tại biểu tượng chuông khi hồ sơ có kết quả.',
      link: '/verify-pharmacy',
    });

    return NextResponse.json(
      {
        message: 'Đã gửi hồ sơ xác minh Sinh viên Dược thành công',
        verification: inserted,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Student verification error:', error);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
