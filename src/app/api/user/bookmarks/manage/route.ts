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
      return NextResponse.json({ error: 'Tài khoản không hỗ trợ lưu bookmark' }, { status: 400 });
    }

    const { documentId } = await request.json();
    if (!isValidUuid(documentId)) {
      return NextResponse.json({ error: 'Missing or invalid documentId' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await (supabase.from('bookmarks') as any).insert({
      user_id: userId,
      document_id: documentId,
    });

    if (error && error.code !== '23505') {
      return NextResponse.json({ error: 'Không thể lưu tài liệu' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    const userId = (session.user as any).id;
    if (!isValidUuid(userId)) {
      return NextResponse.json({ error: 'Tài khoản không hợp lệ' }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    let documentId = searchParams.get('documentId');
    if (!documentId) {
      try {
        const body = await request.json();
        documentId = body?.documentId;
      } catch {}
    }

    if (!isValidUuid(documentId)) {
      return NextResponse.json({ error: 'Missing or invalid documentId' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await (supabase.from('bookmarks') as any)
      .delete()
      .eq('user_id', userId)
      .eq('document_id', documentId);

    if (error) {
      return NextResponse.json({ error: 'Không thể xoá khỏi mục đã lưu' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
