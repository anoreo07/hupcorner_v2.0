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
    const { error: rpcError } = await supabaseAdmin.rpc('increment_thread_view', { thread_id: threadId });

    if (rpcError) {
      const { data: current } = await supabaseAdmin
        .from('forum_threads')
        .select('view_count')
        .eq('id', threadId)
        .maybeSingle();

      if (!current) {
        return NextResponse.json({ error: 'Thread not found' }, { status: 404 });
      }

      const nextCount = (current.view_count || 0) + 1;
      const { error: updateError } = await supabaseAdmin
        .from('forum_threads')
        .update({ view_count: nextCount })
        .eq('id', threadId);

      if (updateError) {
        console.error('Fallback increment thread view error:', updateError);
        return NextResponse.json({ error: 'Failed to increment view' }, { status: 500 });
      }
      return NextResponse.json({ success: true, view_count: nextCount });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
