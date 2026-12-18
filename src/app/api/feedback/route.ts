import { NextRequest, NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

const SAFE_REVIEW_COLUMNS = 'id, rating, title, content, user_name, is_anonymous, created_at';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const documentTitle = searchParams.get('documentTitle');
    const supabaseAdmin = getSupabaseAdmin() as any;

    let query = supabaseAdmin
      .from('site_reviews')
      .select(SAFE_REVIEW_COLUMNS)
      .order('created_at', { ascending: false });

    if (documentTitle) {
      query = query.eq('title', `Đánh giá: ${documentTitle}`);
    } else {
      query = query.not('title', 'ilike', 'Đánh giá:%');
    }

    const { data: reviews, error } = await query;
    if (error) {
      return NextResponse.json({ error: 'Không thể tải đánh giá' }, { status: 500 });
    }

    const reviewList = (reviews || []) as any[];
    if (reviewList.length === 0) {
      return NextResponse.json([]);
    }

    // Fetch replies for all returned reviews (gracefully handle if migration not yet applied)
    const reviewIds = reviewList.map((r) => r.id);
    let repliesByReview: Record<string, any[]> = {};

    const { data: replies, error: repliesError } = await supabaseAdmin
      .from('feedback_replies')
      .select('id, review_id, user_id, author_name, author_role, is_admin, content, created_at')
      .in('review_id', reviewIds)
      .order('created_at', { ascending: true });

    if (!repliesError && Array.isArray(replies)) {
      repliesByReview = replies.reduce((acc: Record<string, any[]>, reply: any) => {
        if (!acc[reply.review_id]) acc[reply.review_id] = [];
        acc[reply.review_id].push(reply);
        return acc;
      }, {});
    }

    const enriched = reviewList.map((r) => ({
      ...r,
      replies: repliesByReview[r.id] || [],
    }));

    return NextResponse.json(enriched);
  } catch (error) {
    console.error('Get feedback error:', error);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rating = Number(body?.rating);
    const rawTitle = body?.title;
    const rawContent = body?.content;
    const rawUserName = body?.user_name;
    const isAnonymous = Boolean(body?.is_anonymous);
    const isDocumentReview = Boolean(body?.is_document_review);

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ error: 'Số sao đánh giá phải từ 1 đến 5' }, { status: 400 });
    }

    const title = typeof rawTitle === 'string' ? rawTitle.trim() : '';
    const content = typeof rawContent === 'string' ? rawContent.trim() : '';
    const session = await getServerSession(authOptions);
    const sessionUser = session?.user as any;
    const sessionDisplayName =
      sessionUser?.name || sessionUser?.username || null;

    const userName = isAnonymous
      ? null
      : sessionDisplayName && !isDocumentReview
      ? sessionDisplayName.trim().slice(0, 100)
      : typeof rawUserName === 'string' && rawUserName.trim()
      ? rawUserName.trim().slice(0, 100)
      : null;

    if (!title || !content) {
      return NextResponse.json({ error: 'Vui lòng điền đầy đủ tiêu đề và nội dung' }, { status: 400 });
    }

    if (title.length > 200 || content.length > 2000) {
      return NextResponse.json({ error: 'Nội dung vượt quá độ dài cho phép' }, { status: 400 });
    }

    const headerList = await headers();
    const forwardedFor = headerList.get('x-forwarded-for');
    const ip = (forwardedFor ? forwardedFor.split(',')[0].trim() : headerList.get('x-real-ip')?.trim()) || '127.0.0.1';

    const supabaseAdmin = getSupabaseAdmin() as any;

    if (isDocumentReview) {
      const oneMinuteAgo = new Date(Date.now() - 60 * 1000).toISOString();
      const { count } = await supabaseAdmin
        .from('site_reviews')
        .select('*', { count: 'exact', head: true })
        .eq('title', title)
        .eq('ip_address', ip)
        .gt('created_at', oneMinuteAgo);
      if (count && count >= 5) {
        return NextResponse.json(
          { error: 'Bạn đã gửi quá nhiều đánh giá. Vui lòng chờ 1 phút sau mới có thể đánh giá tiếp.' },
          { status: 429 }
        );
      }
    } else {
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { count } = await supabaseAdmin
        .from('site_reviews')
        .select('*', { count: 'exact', head: true })
        .eq('ip_address', ip)
        .not('title', 'ilike', 'Đánh giá:%')
        .gt('created_at', oneHourAgo);
      if (count && count > 0) {
        return NextResponse.json(
          { error: 'Bạn chỉ có thể gửi đánh giá 1 lần mỗi giờ. Vui lòng quay lại sau.' },
          { status: 429 }
        );
      }
    }

    const { data, error } = await supabaseAdmin
      .from('site_reviews')
      .insert([
        {
          rating,
          title,
          content,
          user_name: userName,
          is_anonymous: isAnonymous,
          ip_address: ip,
        },
      ])
      .select(SAFE_REVIEW_COLUMNS)
      .single();

    if (error) {
      console.error('Submit review DB error:', error);
      return NextResponse.json({ error: 'Không thể gửi đánh giá' }, { status: 500 });
    }

    return NextResponse.json({ ...data, replies: [] }, { status: 201 });
  } catch (error: any) {
    console.error('Submit review error:', error);
    return NextResponse.json({ error: error.message || 'Gửi đánh giá thất bại' }, { status: 400 });
  }
}
