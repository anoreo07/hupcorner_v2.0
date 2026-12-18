import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { uploadFileChunked } from '@/lib/telegram';

export const runtime = 'nodejs';
export const maxDuration = 120;

export async function POST(request: NextRequest) {
  try {
    const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
    if (!token) {
      return NextResponse.json({ error: 'Bạn cần đăng nhập để tải tệp lên' }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const caption = formData.get('caption') as string | null;

    if (!file) return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    if (file.size === 0 || file.size > 50 * 1024 * 1024) {
      return NextResponse.json({ error: 'File size must be between 1 byte and 50MB' }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const result = await uploadFileChunked(
      buffer,
      file.name,
      file.type || 'application/octet-stream',
      caption || undefined
    );

    return NextResponse.json({
      success: true,
      data: {
        file_id: result.file_path,
        file_unique_id: result.file_path,
        file_name: result.file_name,
        file_size: result.file_size,
        mime_type: result.mime_type,
        telegram_bot_index: result.telegram_bot_index,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Upload failed' }, { status: 500 });
  }
}
