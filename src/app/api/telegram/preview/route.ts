import { NextRequest, NextResponse } from 'next/server';
import {
  buildContentDisposition,
  parseBotIndex,
  resolveSafeInlineMime,
  streamTelegramFile,
  TelegramFileTooLargeError,
  TelegramRateLimitError,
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

    const { stream, contentLength } = await streamTelegramFile(fileId, botIndex);
    const { contentType, allowInline } = resolveSafeInlineMime(requestedMime);

    const headers: Record<string, string> = {
      'Content-Type': allowInline ? contentType : 'application/octet-stream',
      'Content-Disposition': buildContentDisposition('preview', allowInline),
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Cache-Control': 'public, max-age=3600',
    };
    if (contentLength) {
      headers['Content-Length'] = contentLength.toString();
    }

    if (allowInline && contentType === 'text/plain') {
      headers['Content-Security-Policy'] = "default-src 'none'";
    }

    return new NextResponse(stream, { status: 200, headers });
  } catch (error: any) {
    if (error instanceof TelegramRateLimitError) {
      return NextResponse.json(
        { error: error.message, retry_after: error.retryAfter },
        { status: 429, headers: { 'Retry-After': String(error.retryAfter) } }
      );
    }
    if (error instanceof TelegramFileTooLargeError) {
      return NextResponse.json({ error: error.message, code: 'TELEGRAM_FILE_TOO_LARGE' }, { status: 413 });
    }
    return NextResponse.json({ error: error.message || 'Preview failed' }, { status: 500 });
  }
}
