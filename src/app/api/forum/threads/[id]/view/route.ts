import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/auth-helpers';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: threadId } = await params;
  if (!isValidUuid(threadId)) {
    return NextResponse.json({ error: 'ID không hợp lệ' }, { status: 400 });
  }

  try {
    const supabaseAdmin = getSupabaseAdmin() as any;
    const { error } = await supabaseAdmin.rpc('increment_thread_view', { thread_id: threadId });
    if (error) {
      console.error('Increment thread view error:', error);
      return NextResponse.json({ error: 'Failed to increment view' }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
