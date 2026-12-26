import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import {
  uploadToTelegramFileChannel,
  deleteFromTelegramFileChannel,
} from '@/lib/telegram';
import {
  AVATAR_COOLDOWN_DAYS,
  AVATAR_COOLDOWN_MS,
  isValidUuid,
  SAFE_USER_COLUMNS,
} from '@/lib/auth-helpers';

const FALLBACK_SAFE_USER_COLUMNS =
  'id, email, name, username, role, avatar_url, description, status, locked_until, created_at, updated_at';

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

function formatRemainingCooldown(remainingMs: number): string {
  const totalHours = Math.ceil(remainingMs / (60 * 60 * 1000));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0 && hours > 0) return `${days} ngày ${hours} giờ`;
  if (days > 0) return `${days} ngày`;
  return `${Math.max(1, hours)} giờ`;
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const userId = (session.user as any).id;
    if (!isValidUuid(userId)) {
      return NextResponse.json({ error: 'Tài khoản này không hỗ trợ đổi ảnh đại diện' }, { status: 400 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    if (!file) {
      return NextResponse.json({ error: 'Không tìm thấy tệp ảnh' }, { status: 400 });
    }

    const safeExt = ALLOWED_MIME_TO_EXT[file.type];
    if (!safeExt) {
      return NextResponse.json(
        { error: 'Chỉ hỗ trợ ảnh định dạng JPG, PNG, WEBP hoặc GIF' },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: 'Ảnh phải có kích thước tối đa 5MB' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();

    // Check 7-day avatar update cooldown
    let hasAvatarUpdatedAtCol = true;
    const { data: existingUser, error: fetchError } = await (supabase.from('users') as any)
      .select('id, avatar_updated_at')
      .eq('id', userId)
      .maybeSingle();

    if (fetchError) {
      if (
        fetchError.code === '42703' ||
        fetchError.code === 'PGRST204' ||
        String(fetchError.message).includes('avatar_updated_at')
      ) {
        hasAvatarUpdatedAtCol = false;
      } else {
        return NextResponse.json({ error: 'Không thể kiểm tra thông tin người dùng' }, { status: 500 });
      }
    } else if (!existingUser) {
      return NextResponse.json({ error: 'Không tìm thấy tài khoản' }, { status: 404 });
    } else if (existingUser.avatar_updated_at) {
      const lastUpdatedMs = new Date(existingUser.avatar_updated_at).getTime();
      const elapsedMs = Date.now() - lastUpdatedMs;
      if (elapsedMs < AVATAR_COOLDOWN_MS) {
        const remainingMs = AVATAR_COOLDOWN_MS - elapsedMs;
        const nextAllowedAt = new Date(lastUpdatedMs + AVATAR_COOLDOWN_MS).toISOString();
        return NextResponse.json(
          {
            error: `Bạn chỉ có thể thay đổi ảnh đại diện 1 lần mỗi ${AVATAR_COOLDOWN_DAYS} ngày. Vui lòng thử lại sau ${formatRemainingCooldown(remainingMs)}.`,
            next_allowed_at: nextAllowedAt,
            remaining_ms: remainingMs,
          },
          { status: 429 }
        );
      }
    }

    const fileName = `avatar-${userId}.${safeExt}`;
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let uploaded: { fileId: string; messageId: number | null; fileRef: string; mimeType: string };
    try {
      uploaded = await uploadToTelegramFileChannel(
        buffer,
        fileName,
        file.type,
        `avatar:${userId}`
      );
    } catch (uploadErr: any) {
      console.error('Telegram avatar upload error:', uploadErr);
      return NextResponse.json(
        { error: uploadErr?.message || 'Tải ảnh lên thất bại' },
        { status: 500 }
      );
    }

    const nowIso = new Date().toISOString();
    const publicUrl = `/api/avatar?fileId=${encodeURIComponent(uploaded.fileId)}&mimeType=${encodeURIComponent(file.type)}&v=${Date.now()}`;

    const updatePayload: Record<string, any> = {
      avatar_url: publicUrl,
      updated_at: nowIso,
    };
    if (hasAvatarUpdatedAtCol) {
      updatePayload.avatar_updated_at = nowIso;
    }

    const selectCols = hasAvatarUpdatedAtCol ? SAFE_USER_COLUMNS : FALLBACK_SAFE_USER_COLUMNS;

    const { data: user, error: userError } = await (supabase.from('users') as any)
      .update(updatePayload)
      .eq('id', userId)
      .select(selectCols)
      .single();

    if (userError) {
      if (uploaded.messageId) {
        await deleteFromTelegramFileChannel(uploaded.messageId);
      }
      return NextResponse.json({ error: userError.message || 'Không thể lưu ảnh đại diện' }, { status: 500 });
    }

    return NextResponse.json(user);
  } catch (err) {
    console.error('Upload avatar error:', err);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
