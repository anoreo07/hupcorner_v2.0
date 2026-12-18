import { NextResponse, type NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { deleteMessageFromTelegram, parseTelegramFilePath } from '@/lib/telegram';
import { isAdminRole } from '@/lib/auth-helpers';

export async function POST(req: NextRequest) {
  try {
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
    if (!token || !isAdminRole((token as any).role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await req.json();
    if (!id) return NextResponse.json({ error: 'Document ID is required' }, { status: 400 });

    const supabaseAdmin = getSupabaseAdmin() as any;
    const { data: doc, error: docError } = await supabaseAdmin.from('documents').select('*').eq('id', id).maybeSingle();
    if (docError || !doc) return NextResponse.json({ error: 'Document not found' }, { status: 404 });

    if (doc.storage_provider === 'telegram' && doc.file_path) {
      const botIndex = doc.telegram_bot_index || 1;
      const { chunks } = parseTelegramFilePath(doc.file_path);
      for (const chunk of chunks) {
        if (chunk.messageId) {
          try {
            await deleteMessageFromTelegram(chunk.messageId, botIndex);
          } catch (tgErr) {
            console.error('Telegram cleanup failed during reject:', tgErr);
          }
        }
      }
    }

    const { data, error } = await supabaseAdmin
      .from('documents')
      .update({ status: 'REJECTED' })
      .eq('id', id)
      .select()
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ success: true, message: 'Document rejected and cleaned up', document: data });
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
