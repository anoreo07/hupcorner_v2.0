import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthToken } from '@/lib/auth-token';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isAdminRole, isValidUuid } from '@/lib/auth-helpers';
import {
  extractPlainTextFromHtml,
  isValidCourseAcademicYear,
  sanitizeRichTextHtml,
} from '@/lib/rich-text';

export const dynamic = 'force-dynamic';

const updateReviewSchema = z.object({
  semester: z.enum(['HK1', 'HK2', 'HK_HE']),
  academic_year: z
    .string()
    .trim()
    .refine(isValidCourseAcademicYear, 'Năm học không hợp lệ (VD: 2025-2026)'),
  content_html: z.string().min(1, 'Vui lòng nhập nội dung đánh giá').max(60000),
  is_anonymous: z.boolean(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; reviewId: string }> }
) {
  const { id: subjectId, reviewId } = await params;
  if (!isValidUuid(subjectId) || !isValidUuid(reviewId)) {
    return NextResponse.json({ error: 'ID không hợp lệ' }, { status: 400 });
  }

  try {
    const token = await getAuthToken(req);
    if (!token) {
      return NextResponse.json({ error: 'Bạn cần đăng nhập để chỉnh sửa đánh giá' }, { status: 401 });
    }

    const requesterId = isValidUuid((token as any).id) ? ((token as any).id as string) : null;
    const isAdmin = isAdminRole((token as any).role);

    const supabaseAdmin = getSupabaseAdmin() as any;
    const { data: existing } = await supabaseAdmin
      .from('course_reviews')
      .select('id, subject_id, user_id, author_name')
      .eq('id', reviewId)
      .eq('subject_id', subjectId)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: 'Không tìm thấy đánh giá' }, { status: 404 });
    }

    const isOwner = Boolean(requesterId && existing.user_id && existing.user_id === requesterId);
    if (!isOwner && !isAdmin) {
      return NextResponse.json({ error: 'Bạn không có quyền chỉnh sửa đánh giá này' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = updateReviewSchema.safeParse(body);
    if (!parsed.success) {
      const firstError =
        Object.values(parsed.error.flatten().fieldErrors).flat()[0] || 'Dữ liệu không hợp lệ';
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const sanitizedHtml = sanitizeRichTextHtml(parsed.data.content_html);
    const plainText = extractPlainTextFromHtml(sanitizedHtml);
    if (plainText.length < 15) {
      return NextResponse.json(
        { error: 'Nội dung đánh giá quá ngắn (tối thiểu 15 ký tự)' },
        { status: 400 }
      );
    }
    if (plainText.length > 10000) {
      return NextResponse.json(
        { error: 'Nội dung đánh giá quá dài (tối đa 10.000 ký tự)' },
        { status: 400 }
      );
    }

    let nextAuthorName: string | null = null;
    if (!parsed.data.is_anonymous) {
      if (isOwner) {
        nextAuthorName =
          ((token as any).name as string | undefined)?.trim() ||
          ((token as any).username as string | undefined)?.trim() ||
          existing.author_name ||
          'Sinh viên HUP';
      } else {
        nextAuthorName = existing.author_name || 'Sinh viên HUP';
      }
    }

    const { error } = await supabaseAdmin
      .from('course_reviews')
      .update({
        semester: parsed.data.semester,
        academic_year: parsed.data.academic_year,
        content_html: sanitizedHtml,
        content_text: plainText,
        is_anonymous: parsed.data.is_anonymous,
        author_name: parsed.data.is_anonymous ? null : nextAuthorName,
        updated_at: new Date().toISOString(),
      })
      .eq('id', reviewId)
      .eq('subject_id', subjectId);

    if (error) {
      return NextResponse.json({ error: 'Không thể cập nhật đánh giá' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('PATCH /api/subjects/[id]/reviews/[reviewId] error:', err);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; reviewId: string }> }
) {
  const { id: subjectId, reviewId } = await params;
  if (!isValidUuid(subjectId) || !isValidUuid(reviewId)) {
    return NextResponse.json({ error: 'ID không hợp lệ' }, { status: 400 });
  }

  try {
    const token = await getAuthToken(req);
    if (!token) {
      return NextResponse.json({ error: 'Bạn cần đăng nhập để xóa đánh giá' }, { status: 401 });
    }

    const requesterId = isValidUuid((token as any).id) ? ((token as any).id as string) : null;
    const isAdmin = isAdminRole((token as any).role);

    const supabaseAdmin = getSupabaseAdmin() as any;
    const { data: existing } = await supabaseAdmin
      .from('course_reviews')
      .select('id, subject_id, user_id')
      .eq('id', reviewId)
      .eq('subject_id', subjectId)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: 'Không tìm thấy đánh giá' }, { status: 404 });
    }

    const isOwner = Boolean(requesterId && existing.user_id && existing.user_id === requesterId);
    if (!isOwner && !isAdmin) {
      return NextResponse.json({ error: 'Bạn không có quyền xóa đánh giá này' }, { status: 403 });
    }

    const { error } = await supabaseAdmin
      .from('course_reviews')
      .delete()
      .eq('id', reviewId)
      .eq('subject_id', subjectId);

    if (error) {
      return NextResponse.json({ error: 'Không thể xóa đánh giá' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/subjects/[id]/reviews/[reviewId] error:', err);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
