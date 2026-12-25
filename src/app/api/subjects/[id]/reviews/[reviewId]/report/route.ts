import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthToken } from '@/lib/auth-token';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/auth-helpers';

export const dynamic = 'force-dynamic';

const reportSchema = z.object({
  reason: z.enum([
    'INAPPROPRIATE_LANGUAGE',
    'FALSE_INFO',
    'PERSONAL_ATTACK',
    'SPAM',
    'OTHER',
  ]),
  details: z.string().trim().max(500).optional().nullable(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; reviewId: string }> }
) {
  const { id: subjectId, reviewId } = await params;
  if (!isValidUuid(subjectId) || !isValidUuid(reviewId)) {
    return NextResponse.json({ error: 'ID không hợp lệ' }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = reportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Vui lòng chọn lý do báo cáo hợp lệ' }, { status: 400 });
    }

    const supabaseAdmin = getSupabaseAdmin() as any;

    const { data: review } = await supabaseAdmin
      .from('course_reviews')
      .select('id, report_count')
      .eq('id', reviewId)
      .eq('subject_id', subjectId)
      .maybeSingle();

    if (!review) {
      return NextResponse.json({ error: 'Không tìm thấy đánh giá để báo cáo' }, { status: 404 });
    }

    const token = await getAuthToken(req).catch(() => null);
    const reporterUserId = isValidUuid((token as any)?.id) ? ((token as any).id as string) : null;

    const { error: insertError } = await supabaseAdmin.from('course_review_reports').insert({
      review_id: reviewId,
      reporter_user_id: reporterUserId,
      reason: parsed.data.reason,
      details: parsed.data.details || null,
    });

    if (insertError) {
      if (insertError.code === '42P01' || insertError.code === 'PGRST205') {
        return NextResponse.json(
          { error: 'Bảng course_review_reports chưa được khởi tạo trong cơ sở dữ liệu.' },
          { status: 503 }
        );
      }
      console.error('Report course review insert error:', insertError);
      return NextResponse.json({ error: 'Không thể gửi báo cáo' }, { status: 500 });
    }

    // Increment report_count on the review
    await supabaseAdmin
      .from('course_reviews')
      .update({ report_count: (review.report_count || 0) + 1 })
      .eq('id', reviewId);

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (err) {
    console.error('POST /api/subjects/[id]/reviews/[reviewId]/report error:', err);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
