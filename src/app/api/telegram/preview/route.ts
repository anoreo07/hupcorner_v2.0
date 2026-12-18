import { NextRequest, NextResponse } from 'next/server';
import {
  buildContentDisposition,
  downloadFileAuto,
  parseBotIndex,
  resolveSafeInlineMime,
  TelegramFileTooLargeError,
} from '@/lib/telegram';

export const runtime = 'nodejs';
export const maxDuration = 120;
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const fileId = searchParams.get('fileId');
    const requestedMime = searchParams.get('mimeType');
    const botIndex = parseBotIndex(searchParams.get('botIndex'), 1);

    if (!fileId) return NextResponse.json({ error: 'fileId is required' }, { status: 400 });

    const { buffer } = await downloadFileAuto(fileId, botIndex);
    const { contentType, allowInline } = resolveSafeInlineMime(requestedMime);

    const headers: Record<string, string> = {
      'Content-Type': allowInline ? contentType : 'application/octet-stream',
      'Content-Length': buffer.length.toString(),
      'Content-Disposition': buildContentDisposition('preview', allowInline),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=3600',
    };

    if (allowInline) {
      headers['Content-Security-Policy'] =
        "sandbox; default-src 'none'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'unsafe-inline'";
    }

    return new NextResponse(new Uint8Array(buffer), { status: 200, headers });
  } catch (error: any) {
    if (error instanceof TelegramFileTooLargeError) {
      return NextResponse.json({ error: error.message, code: 'TELEGRAM_FILE_TOO_LARGE' }, { status: 413 });
    }
    return NextResponse.json({ error: error.message || 'Preview failed' }, { status: 500 });
  }
}
