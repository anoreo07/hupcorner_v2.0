import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isAdminRole, isValidUuid } from '@/lib/auth-helpers';

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Vui lòng đăng nhập để trả lời đánh giá' }, { status: 401 });
    }

    const body = await request.json();
    const reviewId = body?.review_id;
    const rawContent = body?.content;

    if (!isValidUuid(reviewId)) {
      return NextResponse.json({ error: 'Đánh giá không hợp lệ' }, { status: 400 });
    }

    if (typeof rawContent !== 'string' || !rawContent.trim()) {
      return NextResponse.json({ error: 'Vui lòng nhập nội dung phản hồi' }, { status: 400 });
    }

    const content = rawContent.trim();
    if (content.length > 1000) {
      return NextResponse.json({ error: 'Phản hồi tối đa 1.000 ký tự' }, { status: 400 });
    }

    const sessionUser = session.user as any;
    const isAdmin = isAdminRole(sessionUser.role);
    const userId = isValidUuid(sessionUser.id) ? sessionUser.id : null;
    const authorName = isAdmin
      ? sessionUser.name || 'Quản trị viên'
      : sessionUser.name || sessionUser.username || 'Sinh viên HUP';
    const authorRole = isAdmin ? 'ADMIN' : sessionUser.role || 'USER';

    const supabaseAdmin = getSupabaseAdmin() as any;

    const { data: review } = await supabaseAdmin
      .from('site_reviews')
      .select('id')
      .eq('id', reviewId)
      .maybeSingle();

    if (!review) {
      return NextResponse.json({ error: 'Không tìm thấy đánh giá này' }, { status: 404 });
    }

    const { data: reply, error } = await supabaseAdmin
      .from('feedback_replies')
      .insert({
        review_id: reviewId,
        user_id: userId,
        author_name: authorName,
        author_role: authorRole,
        is_admin: isAdmin,
        content,
      })
      .select('id, review_id, user_id, author_name, author_role, is_admin, content, created_at')
      .single();

    if (error) {
      console.error('Create feedback reply error:', error);
      if (error.code === '42P01') {
        return NextResponse.json(
          { error: 'Bảng feedback_replies chưa được khởi tạo trong cơ sở dữ liệu. Vui lòng chạy SQL migration.' },
          { status: 500 }
        );
      }
      return NextResponse.json({ error: 'Không thể gửi phản hồi' }, { status: 500 });
    }

    return NextResponse.json(reply, { status: 201 });
  } catch (error) {
    console.error('Feedback reply POST error:', error);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const replyId = searchParams.get('id');
    if (!isValidUuid(replyId)) {
      return NextResponse.json({ error: 'ID phản hồi không hợp lệ' }, { status: 400 });
    }

    const sessionUser = session.user as any;
    const isAdmin = isAdminRole(sessionUser.role);
    const userId = sessionUser.id;

    const supabaseAdmin = getSupabaseAdmin() as any;
    const { data: existing } = await supabaseAdmin
      .from('feedback_replies')
      .select('id, user_id, is_admin')
      .eq('id', replyId)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: 'Không tìm thấy phản hồi' }, { status: 404 });
    }

    if (!isAdmin && (!existing.user_id || existing.user_id !== userId)) {
      return NextResponse.json({ error: 'Bạn không có quyền xoá phản hồi này' }, { status: 403 });
    }

    const { error } = await supabaseAdmin.from('feedback_replies').delete().eq('id', replyId);
    if (error) {
      return NextResponse.json({ error: 'Không thể xoá phản hồi' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
