import { NextResponse, type NextRequest } from 'next/server';
import { getAuthToken } from '@/lib/auth-token';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isAdminRole, isValidUuid } from '@/lib/auth-helpers';
import { createUserNotification } from '@/lib/notifications';
import { checkRateLimit, getClientIp, RATE_LIMITS } from '@/utils/rate-limiter';
import { z } from 'zod';

const uploadSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(300),
  document_type: z.enum(['EXAM', 'SLIDE', 'TEXTBOOK', 'OTHER', 'OUTLINE']),
  category: z.enum(['THEORY', 'PRACTICAL']).nullable().optional(),
  telegram_bot_index: z.number().int().min(1).max(5).nullable().optional().default(1),
  major_id: z.string().uuid().nullable().optional(),
  subject_id: z.string().uuid().nullable().optional(),
  subject_name: z.string().max(200).nullable().optional(),
  academic_year: z.string().max(50).nullable().optional(),
  lecturer_name: z.string().max(150).nullable().optional(),
  faculty: z.string().max(150).nullable().optional(),
  description: z.string().max(2000).nullable().optional(),
  storage_provider: z.enum(['telegram', 'local', 'supabase', 'r2', 'cloudinary']).default('telegram'),
  file_path: z.string().min(1, 'File path is required'),
  file_name: z.string().min(1, 'File name is required').max(300),
  file_size: z.number().nonnegative().default(0),
  mime_type: z.string().max(200).nullable().optional(),
  uploader_name: z.string().max(150).nullable().optional(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
  is_anonymous: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const token = await getAuthToken(req);
    if (!token) {
      return NextResponse.json({ error: 'Bạn cần đăng nhập để tải lên tài liệu' }, { status: 401 });
    }

    const isAdmin = isAdminRole((token as any).role);

    if (!isAdmin) {
      const clientIp = getClientIp(Object.fromEntries(req.headers.entries()));
      const limiterKey = `doc-upload:${(token as any).id || (token as any).sub || clientIp}`;
      const rateLimitResult = checkRateLimit(limiterKey, RATE_LIMITS.UPLOAD);
      if (!rateLimitResult.success) {
        const retryAfterSec = Math.max(1, Math.ceil((rateLimitResult.resetTime - Date.now()) / 1000));
        return NextResponse.json(
          { error: 'Bạn đã đăng quá nhiều tài liệu liên tục. Vui lòng thử lại sau ít phút.' },
          { status: 429, headers: { 'Retry-After': String(retryAfterSec) } }
        );
      }
    }

    const json = await req.json();
    const result = uploadSchema.safeParse(json);
    if (!result.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { uploader_name, status: requestedStatus, is_anonymous, ...rest } = result.data;

    // Only admins may publish directly as APPROVED; regular users are always PENDING
    const safeStatus = isAdmin && requestedStatus === 'APPROVED' ? 'APPROVED' : 'PENDING';

    // Use real DB UUID (token.id) — never token.sub (which breaks OAuth & env-admin '1')
    const rawUserId = (token as any).id;
    const resolvedUserId = !is_anonymous && isValidUuid(rawUserId) ? rawUserId : null;

    const dataToInsert: Record<string, any> = {
      ...rest,
      status: safeStatus,
      approved_at: safeStatus === 'APPROVED' ? new Date().toISOString() : null,
      view_count: 0,
      download_count: 0,
      user_id: resolvedUserId,
    };

    if (is_anonymous) {
      dataToInsert.uploader_name = 'Người dùng ẩn danh';
    } else if (uploader_name) {
      dataToInsert.uploader_name = uploader_name;
    } else if ((token as any).username) {
      dataToInsert.uploader_name = (token as any).username;
    }

    const supabaseAdmin = getSupabaseAdmin() as any;
    const { data, error } = await supabaseAdmin
      .from('documents')
      .insert(dataToInsert)
      .select()
      .single();

    if (error) {
      console.error('Upload document DB error:', error);
      return NextResponse.json({ error: 'Không thể lưu tài liệu' }, { status: 500 });
    }

    if (isValidUuid(rawUserId)) {
      await createUserNotification({
        userId: rawUserId,
        type: 'DOCUMENT_UPLOAD_SUCCESS',
        title: 'Đăng tải tài liệu thành công',
        message:
          safeStatus === 'APPROVED'
            ? `Tài liệu "${data.title}" đã được đăng tải công khai trên HUP Corner.`
            : `Tài liệu "${data.title}" đã được tải lên thành công và đang chờ Admin phê duyệt.`,
        link: safeStatus === 'APPROVED' ? `/documents/${data.id}` : '/profile',
      });
    }

    return NextResponse.json(data);
  } catch (err: any) {
    console.error('Upload document error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
