import { NextRequest, NextResponse } from 'next/server';
import { getDirectDownloadUrl, parseBotIndex } from '@/lib/telegram';

export const runtime = 'nodejs';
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
      return NextResponse.json({ error: 'Failed to fetch chunk from Telegram' }, { status: response.status });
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
    return NextResponse.json({ error: error.message || 'Chunk download failed' }, { status: 500 });
  }
}
