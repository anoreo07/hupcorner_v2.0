import { NextRequest, NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/auth-helpers';

const SAFE_DOCUMENT_REVIEW_COLUMNS =
  'id, document_id, rating, content, user_name, is_anonymous, created_at';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: documentId } = await context.params;
    if (!isValidUuid(documentId)) {
      return NextResponse.json({ error: 'ID tài liệu không hợp lệ' }, { status: 400 });
    }

    const supabaseAdmin = getSupabaseAdmin() as any;
    const { data, error } = await supabaseAdmin
      .from('document_reviews')
      .select(SAFE_DOCUMENT_REVIEW_COLUMNS)
      .eq('document_id', documentId)
      .order('created_at', { ascending: false });

    if (error) {
      // Gracefully return empty list if migration hasn't been applied yet
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json([]);
      }
      console.error('Get document reviews error:', error);
      return NextResponse.json({ error: 'Không thể tải đánh giá tài liệu' }, { status: 500 });
    }

    const sanitized = (data || []).map((row: any) => ({
      ...row,
      user_name: row.is_anonymous ? null : row.user_name,
    }));

    return NextResponse.json(sanitized);
  } catch (error) {
    console.error('Document reviews GET error:', error);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: documentId } = await context.params;
    if (!isValidUuid(documentId)) {
      return NextResponse.json({ error: 'ID tài liệu không hợp lệ' }, { status: 400 });
    }

    const body = await request.json();
    const rating = Number(body?.rating);
    const rawContent = body?.content;
    const isAnonymous = body?.is_anonymous !== undefined ? Boolean(body.is_anonymous) : true;
    const rawUserName = body?.user_name;

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ error: 'Số sao đánh giá phải từ 1 đến 5' }, { status: 400 });
    }

    const content = typeof rawContent === 'string' ? rawContent.trim() : '';
    if (content.length > 2000) {
      return NextResponse.json({ error: 'Nội dung nhận xét tối đa 2.000 ký tự' }, { status: 400 });
    }

    const supabaseAdmin = getSupabaseAdmin() as any;

    const { data: doc } = await supabaseAdmin
      .from('documents')
      .select('id')
      .eq('id', documentId)
      .maybeSingle();

    if (!doc) {
      return NextResponse.json({ error: 'Không tìm thấy tài liệu' }, { status: 404 });
    }

    const session = await getServerSession(authOptions);
    const sessionUser = session?.user as any;
    const userId = isValidUuid(sessionUser?.id) ? sessionUser.id : null;
    const sessionDisplayName = sessionUser?.name || sessionUser?.username || null;

    const userName = isAnonymous
      ? null
      : sessionDisplayName
      ? String(sessionDisplayName).trim().slice(0, 100)
      : typeof rawUserName === 'string' && rawUserName.trim()
      ? rawUserName.trim().slice(0, 100)
      : null;

    const headerList = await headers();
    const forwardedFor = headerList.get('x-forwarded-for');
    const ip =
      (forwardedFor ? forwardedFor.split(',')[0].trim() : headerList.get('x-real-ip')?.trim()) ||
      '127.0.0.1';

    const oneMinuteAgo = new Date(Date.now() - 60 * 1000).toISOString();
    const { count, error: rateError } = await supabaseAdmin
      .from('document_reviews')
      .select('*', { count: 'exact', head: true })
      .eq('document_id', documentId)
      .eq('ip_address', ip)
      .gt('created_at', oneMinuteAgo);

    if (rateError && (rateError.code === '42P01' || rateError.code === 'PGRST205')) {
      return NextResponse.json(
        { error: 'Bảng document_reviews chưa được tạo trong cơ sở dữ liệu. Vui lòng chạy SQL migration.' },
        { status: 500 }
      );
    }

    if (count && count >= 5) {
      return NextResponse.json(
        { error: 'Bạn đã gửi quá nhiều đánh giá. Vui lòng chờ 1 phút sau mới có thể đánh giá tiếp.' },
        { status: 429 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from('document_reviews')
      .insert([
        {
          document_id: documentId,
          user_id: userId,
          rating,
          content,
          user_name: userName,
          is_anonymous: isAnonymous,
          ip_address: ip,
        },
      ])
      .select(SAFE_DOCUMENT_REVIEW_COLUMNS)
      .single();

    if (error) {
      console.error('Submit document review DB error:', error);
      return NextResponse.json({ error: 'Không thể gửi đánh giá tài liệu' }, { status: 500 });
    }

    return NextResponse.json(
      {
        ...data,
        user_name: data.is_anonymous ? null : data.user_name,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('Document reviews POST error:', error);
    return NextResponse.json({ error: error?.message || 'Gửi đánh giá thất bại' }, { status: 400 });
  }
}
