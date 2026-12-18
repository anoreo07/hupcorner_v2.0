import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { getClientIp, checkRateLimit, RATE_LIMITS } from '@/utils/rate-limiter';
import {
  extractTelegramMediaInfo,
  getConfiguredBotIndexes,
  getDefaultChatId,
  getTelegramBotToken,
} from '@/lib/telegram';

const MAX_PROXY_CHUNK_SIZE = 20 * 1024 * 1024;

export async function GET() {
  try {
    const activeBots = getConfiguredBotIndexes();
    if (activeBots.length === 0) {
      return NextResponse.json({ error: 'Server not configured for Telegram uploads' }, { status: 403 });
    }
    const randomIndex = Math.floor(Math.random() * activeBots.length);
    return NextResponse.json({ success: true, bot_index: activeBots[randomIndex], available_bots: activeBots });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to retrieve active bots' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
    if (!token) {
      return NextResponse.json({ error: 'Bạn cần đăng nhập để tải tệp lên' }, { status: 401 });
    }

    const clientIp = getClientIp(Object.fromEntries(request.headers.entries()));
    const rateLimitResult = checkRateLimit(`upload:${clientIp}`, RATE_LIMITS.UPLOAD);
    if (!rateLimitResult.success) {
      return NextResponse.json(
        { error: rateLimitResult.message },
        {
          status: 429,
          headers: { 'Retry-After': Math.ceil((rateLimitResult.resetTime - Date.now()) / 1000).toString() },
        }
      );
    }

    const activeBots = getConfiguredBotIndexes();
    if (activeBots.length === 0) {
      return NextResponse.json({ error: 'Server not configured for Telegram uploads' }, { status: 403 });
    }

    const formData = await request.formData();
    const document = formData.get('document') as Blob | null;
    const caption = formData.get('caption') as string | null;
    const clientBotIndexStr = formData.get('bot_index') as string | null;

    if (!document) return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    if (document.size === 0 || document.size > MAX_PROXY_CHUNK_SIZE) {
      return NextResponse.json({ error: 'Invalid chunk size (max 20MB per chunk)' }, { status: 400 });
    }

    // Always lock chat_id server-side to prevent open Telegram relay abuse
    const chatId = getDefaultChatId();

    let botIndex = activeBots[0];
    if (clientBotIndexStr) {
      const idx = parseInt(clientBotIndexStr, 10);
      botIndex = activeBots.includes(idx) ? idx : activeBots[0];
    } else {
      botIndex = activeBots[Math.floor(Math.random() * activeBots.length)];
    }

    const botToken = getTelegramBotToken(botIndex);
    const telegramFormData = new FormData();
    telegramFormData.append('chat_id', chatId);
    telegramFormData.append('document', document);
    if (caption) telegramFormData.append('caption', caption.slice(0, 1000));

    const telegramResponse = await fetch(`https://api.telegram.org/bot${botToken}/sendDocument`, {
      method: 'POST',
      body: telegramFormData,
    });
    const telegramData = await telegramResponse.json();

    if (!telegramResponse.ok || !telegramData.ok) {
      return NextResponse.json(
        { error: telegramData.description || 'Telegram API error' },
        { status: telegramResponse.status >= 400 ? telegramResponse.status : 502 }
      );
    }

    const fileInfo = extractTelegramMediaInfo(telegramData.result);
    if (!fileInfo?.file_id) {
      return NextResponse.json({ error: 'Invalid Telegram response' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      file_id: fileInfo.file_id,
      file_unique_id: fileInfo.file_unique_id || fileInfo.file_id,
      file_name: fileInfo.file_name || 'file',
      file_size: fileInfo.file_size || document.size,
      message_id: telegramData.result.message_id,
      telegram_bot_index: botIndex,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Upload failed' },
      { status: 500 }
    );
  }
}
