import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import {
  downloadFromTelegramFileChannel,
  isValidTelegramFileId,
} from '@/lib/telegram';

export const dynamic = 'force-dynamic';

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

/**
 * Public avatar image proxy backed by the dedicated Telegram File Channel.
 * Security: verifies the requested fileId is actively registered as a user's avatar_url
 * in public.users so private files (such as student ID cards) in the same channel
 * can NEVER be accessed via this public endpoint.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const fileId = (searchParams.get('fileId') || '').trim();
    const rawMime = (searchParams.get('mimeType') || 'image/jpeg').split(';')[0].trim().toLowerCase();

    if (!isValidTelegramFileId(fileId)) {
      return NextResponse.json({ error: 'Invalid fileId' }, { status: 400 });
    }

    const contentType = ALLOWED_IMAGE_MIMES.has(rawMime) ? rawMime : 'image/jpeg';

    // Ensure this fileId actually belongs to a user's avatar (prevents accessing student cards)
    const supabase = getSupabaseAdmin() as any;
    const expectedPrefix = `/api/avatar?fileId=${fileId}`;
    const { data: ownerRow } = await supabase
      .from('users')
      .select('id')
      .like('avatar_url', `${expectedPrefix}%`)
      .limit(1)
      .maybeSingle();

    if (!ownerRow) {
      return NextResponse.json({ error: 'Avatar not found' }, { status: 404 });
    }

    const { buffer } = await downloadFromTelegramFileChannel(fileId);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': buffer.length.toString(),
        'Content-Disposition': 'inline',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800',
      },
    });
  } catch (err) {
    console.error('GET /api/avatar error:', err);
    return NextResponse.json({ error: 'Không thể tải ảnh đại diện' }, { status: 500 });
  }
}
