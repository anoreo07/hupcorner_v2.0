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
    const fileName = searchParams.get('fileName') || 'download';
    const preview = searchParams.get('preview') === 'true';
    const requestedMime = searchParams.get('mimeType');
    const botIndex = parseBotIndex(searchParams.get('botIndex'), 1);

    if (!fileId) return NextResponse.json({ error: 'fileId is required' }, { status: 400 });

    const { buffer } = await downloadFileAuto(fileId, botIndex);

    const { contentType, allowInline } = resolveSafeInlineMime(requestedMime);
    const serveInline = preview && allowInline;

    const headers = new Headers();
    headers.set('Content-Disposition', buildContentDisposition(fileName, serveInline));
    headers.set('Content-Type', serveInline ? contentType : 'application/octet-stream');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'SAMEORIGIN');
    headers.set('Content-Length', buffer.length.toString());

    // Note: Do NOT set CSP `sandbox` on application/pdf or media — Chrome/Edge block built-in PDF viewer when sandboxed.
    // XSS is prevented by strict MIME allowlist (no HTML/SVG inline) + X-Content-Type-Options: nosniff.
    if (serveInline && contentType === 'text/plain') {
      headers.set('Content-Security-Policy', "default-src 'none'");
    }

    return new NextResponse(new Uint8Array(buffer), { status: 200, headers });
  } catch (error: any) {
    if (error instanceof TelegramFileTooLargeError) {
      return NextResponse.json({ error: error.message, code: 'TELEGRAM_FILE_TOO_LARGE' }, { status: 413 });
    }
    return NextResponse.json({ error: error.message || 'Download failed' }, { status: 500 });
  }
}
