import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isAdminRole } from '@/lib/auth-helpers';

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !isAdminRole((session.user as any)?.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const rawPath = (searchParams.get('path') || '').trim();

    // Prevent path traversal; only allow `<uuid>/card-<digits>.<ext>`
    if (
      !rawPath ||
      rawPath.includes('..') ||
      rawPath.startsWith('/') ||
      !/^[0-9a-f-]{36}\/card-\d+\.(jpg|jpeg|png|webp|gif)$/i.test(rawPath)
    ) {
      return NextResponse.json({ error: 'Invalid card path' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.storage.from('student-cards').download(rawPath);

    if (error || !data) {
      return NextResponse.json({ error: 'Không tìm thấy ảnh thẻ sinh viên' }, { status: 404 });
    }

    const ext = rawPath.split('.').pop()?.toLowerCase() || 'jpg';
    const contentType = EXT_TO_MIME[ext] || 'image/jpeg';
    const buffer = Buffer.from(await data.arrayBuffer());

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': buffer.length.toString(),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=300',
      },
    });
  } catch (err) {
    console.error('Fetch student card image error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
