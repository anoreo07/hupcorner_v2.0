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
import { normalizeSubjectNameKey } from '@/lib/subject-folder-matcher';
import type { CourseReviewPublic, CourseReviewSemester } from '@/types/database';

export const dynamic = 'force-dynamic';

const createReviewSchema = z.object({
  semester: z.enum(['HK1', 'HK2', 'HK_HE']),
  academic_year: z
    .string()
    .trim()
    .refine(isValidCourseAcademicYear, 'Năm học không hợp lệ (VD: 2025-2026)'),
  content_html: z.string().min(1, 'Vui lòng nhập nội dung đánh giá').max(60000),
  is_anonymous: z.boolean().default(true),
  guest_name: z.string().trim().max(80).optional().nullable(),
  agreed_guidelines: z.literal(true, {
    errorMap: () => ({ message: 'Vui lòng xác nhận đồng ý với quy định nội dung trước khi đăng' }),
  }),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: subjectId } = await params;
  if (!isValidUuid(subjectId)) {
    return NextResponse.json({ error: 'ID môn học không hợp lệ' }, { status: 400 });
  }

  try {
    const token = await getAuthToken(req).catch(() => null);
    const requesterId = isValidUuid((token as any)?.id) ? ((token as any).id as string) : null;
    const requesterIsAdmin = isAdminRole((token as any)?.role);

    const { searchParams } = new URL(req.url);
    const semesterFilter = searchParams.get('semester');
    const yearFilter = searchParams.get('academicYear');

    const supabaseAdmin = getSupabaseAdmin() as any;

    // Include reviews from any sibling subject rows sharing the same canonical subject name
    let siblingSubjectIds = [subjectId];
    const { data: currentSub } = await supabaseAdmin
      .from('subjects')
      .select('id, name')
      .eq('id', subjectId)
      .maybeSingle();
    if (currentSub?.name) {
      const targetKey = normalizeSubjectNameKey(currentSub.name);
      const { data: allSubs } = await supabaseAdmin.from('subjects').select('id, name');
      if (Array.isArray(allSubs)) {
        const matched = allSubs
          .filter((s: any) => normalizeSubjectNameKey(s.name || '') === targetKey)
          .map((s: any) => s.id);
        if (matched.length > 0) siblingSubjectIds = matched;
      }
    }

    let query = supabaseAdmin
      .from('course_reviews')
      .select(
        'id, subject_id, user_id, semester, academic_year, content_html, is_anonymous, author_name, status, report_count, created_at, updated_at'
      )
      .in('subject_id', siblingSubjectIds)
      .eq('status', 'PUBLISHED')
      .order('created_at', { ascending: false });

    if (semesterFilter && ['HK1', 'HK2', 'HK_HE'].includes(semesterFilter)) {
      query = query.eq('semester', semesterFilter);
    }
    if (yearFilter && isValidCourseAcademicYear(yearFilter)) {
      query = query.eq('academic_year', yearFilter);
    }

    const { data, error } = await query;

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json({ reviews: [], dbReady: false });
      }
      return NextResponse.json({ error: 'Không thể tải danh sách đánh giá' }, { status: 500 });
    }

    const rows: any[] = Array.isArray(data) ? data : [];

    // Fetch public author profiles ONLY for non-anonymous reviews with user_id
    const publicUserIds = Array.from(
      new Set(
        rows
          .filter((r) => !r.is_anonymous && isValidUuid(r.user_id))
          .map((r) => r.user_id as string)
      )
    );

    const userMap = new Map<
      string,
      { id: string; name: string; username: string | null; avatar_url: string | null; role: string }
    >();

    if (publicUserIds.length > 0) {
      const { data: users } = await supabaseAdmin
        .from('users')
        .select('id, name, username, avatar_url, role')
        .in('id', publicUserIds);
      if (Array.isArray(users)) {
        for (const u of users) {
          userMap.set(u.id, u);
        }
      }
    }

    // Strict privacy mapping: NEVER expose author_name, user_id, avatar or role when is_anonymous = true
    const reviews: CourseReviewPublic[] = rows.map((row) => {
      const isAnon = Boolean(row.is_anonymous);
      const isOwner = Boolean(requesterId && row.user_id && row.user_id === requesterId);
      const profile = !isAnon && row.user_id ? userMap.get(row.user_id) : undefined;

      return {
        id: row.id,
        subject_id: row.subject_id,
        semester: row.semester as CourseReviewSemester,
        academic_year: row.academic_year,
        content_html: sanitizeRichTextHtml(row.content_html || ''),
        is_anonymous: isAnon,
        display_name: isAnon
          ? 'Sinh viên ẩn danh'
          : profile?.name || row.author_name || 'Sinh viên HUP',
        author_username: isAnon ? null : profile?.username || null,
        author_avatar: isAnon ? null : profile?.avatar_url || null,
        author_role: isAnon ? null : profile?.role || null,
        author_user_id: isAnon ? null : profile?.id || null,
        can_edit: isOwner || requesterIsAdmin,
        can_delete: isOwner || requesterIsAdmin,
        report_count: row.report_count ?? 0,
        created_at: row.created_at,
        updated_at: row.updated_at,
      };
    });

    return NextResponse.json(
      { reviews, dbReady: true },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('GET /api/subjects/[id]/reviews error:', err);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: subjectId } = await params;
  if (!isValidUuid(subjectId)) {
    return NextResponse.json({ error: 'ID môn học không hợp lệ' }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = createReviewSchema.safeParse(body);
    if (!parsed.success) {
      const firstError =
        Object.values(parsed.error.flatten().fieldErrors).flat()[0] ||
        'Dữ liệu đánh giá không hợp lệ';
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const { semester, academic_year, content_html, is_anonymous, guest_name } = parsed.data;
    const sanitizedHtml = sanitizeRichTextHtml(content_html);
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

    const supabaseAdmin = getSupabaseAdmin() as any;

    // Verify subject exists
    const { data: subject } = await supabaseAdmin
      .from('subjects')
      .select('id')
      .eq('id', subjectId)
      .maybeSingle();

    if (!subject) {
      return NextResponse.json({ error: 'Không tìm thấy môn học' }, { status: 404 });
    }

    // Resolve identity (supports both logged-in user and guest)
    const token = await getAuthToken(req).catch(() => null);
    const tokenUserId = isValidUuid((token as any)?.id) ? ((token as any).id as string) : null;
    const isLoggedIn = Boolean(token);

    let finalAnonymous = is_anonymous;
    let finalAuthorName: string | null = null;

    if (!finalAnonymous) {
      if (isLoggedIn) {
        finalAuthorName =
          ((token as any).name as string | undefined)?.trim() ||
          ((token as any).username as string | undefined)?.trim() ||
          'Sinh viên HUP';
      } else {
        const cleanedGuest = (guest_name || '').trim();
        if (cleanedGuest) {
          finalAuthorName = cleanedGuest;
        } else {
          // Guest left display name blank -> default back to anonymous
          finalAnonymous = true;
          finalAuthorName = null;
        }
      }
    }

    const { data: created, error } = await supabaseAdmin
      .from('course_reviews')
      .insert({
        subject_id: subjectId,
        user_id: tokenUserId,
        semester,
        academic_year,
        content_html: sanitizedHtml,
        content_text: plainText,
        is_anonymous: finalAnonymous,
        author_name: finalAnonymous ? null : finalAuthorName,
        status: 'PUBLISHED',
      })
      .select(
        'id, subject_id, user_id, semester, academic_year, content_html, is_anonymous, author_name, report_count, created_at, updated_at'
      )
      .single();

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json(
          {
            error:
              'Bảng course_reviews chưa được tạo trong Supabase. Vui lòng chạy migration 20261226000001_course_reviews.sql.',
          },
          { status: 503 }
        );
      }
      console.error('Create course review DB error:', error);
      return NextResponse.json({ error: 'Không thể lưu đánh giá môn học' }, { status: 500 });
    }

    const responseReview: CourseReviewPublic = {
      id: created.id,
      subject_id: created.subject_id,
      semester: created.semester,
      academic_year: created.academic_year,
      content_html: created.content_html,
      is_anonymous: Boolean(created.is_anonymous),
      display_name: created.is_anonymous
        ? 'Sinh viên ẩn danh'
        : created.author_name || 'Sinh viên HUP',
      author_username: created.is_anonymous ? null : ((token as any)?.username ?? null),
      author_avatar: created.is_anonymous ? null : ((token as any)?.avatar_url ?? null),
      author_role: created.is_anonymous ? null : ((token as any)?.role ?? null),
      author_user_id: created.is_anonymous ? null : tokenUserId,
      can_edit: Boolean(tokenUserId) || isAdminRole((token as any)?.role),
      can_delete: Boolean(tokenUserId) || isAdminRole((token as any)?.role),
      report_count: 0,
      created_at: created.created_at,
      updated_at: created.updated_at,
    };

    return NextResponse.json({ review: responseReview }, { status: 201 });
  } catch (err) {
    console.error('POST /api/subjects/[id]/reviews error:', err);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
