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
    const fileName = searchParams.get('fileName') || 'download';
    const preview = searchParams.get('preview') === 'true';
    const requestedMime = searchParams.get('mimeType');
    const botIndex = parseBotIndex(searchParams.get('botIndex'), 1);

    if (!fileId) return NextResponse.json({ error: 'fileId is required' }, { status: 400 });

    const { stream, contentLength } = await streamTelegramFile(fileId, botIndex);

    const { contentType, allowInline } = resolveSafeInlineMime(requestedMime);
    const serveInline = preview && allowInline;

    const headers = new Headers();
    headers.set('Content-Disposition', buildContentDisposition(fileName, serveInline));
    headers.set('Content-Type', serveInline ? contentType : 'application/octet-stream');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'SAMEORIGIN');
    if (contentLength) {
      headers.set('Content-Length', contentLength.toString());
    }
    if (preview) {
      headers.set('Cache-Control', 'public, max-age=3600');
    }

    // Note: Do NOT set CSP `sandbox` on application/pdf or media — Chrome/Edge block built-in PDF viewer when sandboxed.
    // XSS is prevented by strict MIME allowlist (no HTML/SVG inline) + X-Content-Type-Options: nosniff.
    if (serveInline && contentType === 'text/plain') {
      headers.set('Content-Security-Policy', "default-src 'none'");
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
    return NextResponse.json({ error: error.message || 'Download failed' }, { status: 500 });
  }
}
