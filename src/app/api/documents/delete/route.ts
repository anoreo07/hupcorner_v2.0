import { NextResponse, type NextRequest } from 'next/server';
import { getAuthToken } from '@/lib/auth-token';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { deleteTelegramMessagesBatch, parseTelegramFilePath } from '@/lib/telegram';
import { isAdminRole } from '@/lib/auth-helpers';
import { createUserNotification } from '@/lib/notifications';

export const maxDuration = 60;

export async function DELETE(req: NextRequest) {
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

    // Delete database record first so multi-chunk Telegram cleanup never blocks or leaves orphaned DB rows
    const { error } = await supabaseAdmin.from('documents').delete().eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    if (doc.storage_provider === 'telegram' && doc.file_path) {
      const botIndex = doc.telegram_bot_index || 1;
      const { chunks } = parseTelegramFilePath(doc.file_path);
      const messageIds = chunks
        .map((c) => c.messageId)
        .filter((mid): mid is number => typeof mid === 'number' && mid > 0);
      await deleteTelegramMessagesBatch(messageIds, botIndex, 5);
    }

    if (doc.user_id) {
      await createUserNotification({
        userId: doc.user_id,
        type: 'DOCUMENT_DELETED',
        title: 'Tài liệu của bạn đã bị Admin xoá',
        message: `Tài liệu "${doc.title}" bạn đã tải lên đã bị Quản trị viên gỡ khỏi hệ thống HUP Corner.`,
        link: '/profile',
        actorName: 'Admin HUP Corner',
      });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
