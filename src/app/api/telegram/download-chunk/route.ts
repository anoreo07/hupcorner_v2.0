import { NextRequest, NextResponse } from 'next/server';
import {
  getDirectDownloadUrl,
  parseBotIndex,
  TelegramFileTooLargeError,
  TelegramRateLimitError,
} from '@/lib/telegram';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const fileId = searchParams.get('fileId');
    const botIndex = parseBotIndex(searchParams.get('botIndex'), 1);

    if (!fileId) return NextResponse.json({ error: 'fileId is required' }, { status: 400 });

    const downloadUrl = await getDirectDownloadUrl(fileId, botIndex);
    const response = await fetch(downloadUrl);

    if (!response.ok) {
      const retryAfter = response.headers.get('retry-after');
      return NextResponse.json(
        { error: 'Failed to fetch chunk from Telegram' },
        {
          status: response.status,
          ...(retryAfter ? { headers: { 'Retry-After': retryAfter } } : {}),
        }
      );
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'attachment',
      'Cache-Control': 'public, max-age=31536000, immutable',
    };
    const contentLength = response.headers.get('Content-Length');
    if (contentLength) {
      headers['Content-Length'] = contentLength;
    }

    return new NextResponse(response.body, { status: 200, headers });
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
    return NextResponse.json({ error: error.message || 'Chunk download failed' }, { status: 500 });
  }
}
