import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/auth-helpers';

function isSafeHttpUrl(url: unknown): boolean {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Bạn cần đăng nhập để gửi yêu cầu xác nhận' }, { status: 401 });
    }

    const userId = (session.user as any).id;
    if (!isValidUuid(userId)) {
      return NextResponse.json({ error: 'Tài khoản không hợp lệ' }, { status: 400 });
    }

    const body = await request.json();
    const fullName = typeof body?.full_name === 'string' ? body.full_name.trim() : '';
    const studentId = typeof body?.student_id === 'string' ? body.student_id.trim() : '';
    const rawCardImage = body?.id_card_image;

    if (!fullName || !studentId) {
      return NextResponse.json({ error: 'Thiếu thông tin xác nhận' }, { status: 400 });
    }

    if (rawCardImage && !isSafeHttpUrl(rawCardImage)) {
      return NextResponse.json({ error: 'URL ảnh thẻ sinh viên không hợp lệ (chỉ chấp nhận http/https)' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();

    // Prevent duplicate pending verification requests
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
              ? 'Tài khoản của bạn đã được xác nhận sinh viên Dược'
              : 'Bạn đã có yêu cầu xác nhận đang chờ duyệt',
        },
        { status: 409 }
      );
    }

    const { error: insertError } = await (supabase.from('student_verifications') as any).insert({
      user_id: userId,
      full_name: fullName,
      student_id: studentId,
      id_card_image: rawCardImage ? String(rawCardImage).trim() : null,
    });

    if (insertError) {
      console.error('Insert student verification error:', insertError);
      return NextResponse.json({ error: 'Không thể gửi yêu cầu xác nhận' }, { status: 500 });
    }

    return NextResponse.json({ message: 'Đã gửi yêu cầu xác nhận' }, { status: 201 });
  } catch (error) {
    console.error('Student verification error:', error);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
