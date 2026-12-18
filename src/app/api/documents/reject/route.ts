import { NextResponse, type NextRequest } from 'next/server';
import { getAuthToken } from '@/lib/auth-token';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { deleteMessageFromTelegram, parseTelegramFilePath } from '@/lib/telegram';
import { isAdminRole } from '@/lib/auth-helpers';
import { createUserNotification } from '@/lib/notifications';

export async function POST(req: NextRequest) {
  try {
    const token = await getAuthToken(req);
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

    if (doc.user_id) {
      await createUserNotification({
        userId: doc.user_id,
        type: 'DOCUMENT_REJECTED',
        title: 'Tài liệu chưa được phê duyệt',
        message: `Tài liệu "${doc.title}" của bạn không đạt yêu cầu kiểm duyệt và đã bị từ chối.`,
        link: '/profile',
      });
    }

    return NextResponse.json({ success: true, message: 'Document rejected and cleaned up', document: data });
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
