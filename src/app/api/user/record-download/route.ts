import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/auth-helpers';

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    const userId = (session.user as any).id;
    if (!isValidUuid(userId)) {
      return NextResponse.json({ success: true });
    }

    const { documentId } = await request.json();
    if (!isValidUuid(documentId)) {
      return NextResponse.json({ error: 'Missing or invalid documentId' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await (supabase.from('download_history') as any).insert({
      user_id: userId,
      document_id: documentId,
    });

    if (error) {
      return NextResponse.json({ error: 'Không thể ghi nhận lịch sử tải' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
