import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/auth-helpers';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Invalid document ID' }, { status: 400 });
  }

  try {
    const supabaseAdmin = getSupabaseAdmin() as any;

    // Try atomic RPC first
    const { error: rpcError } = await supabaseAdmin.rpc('increment_view_count', { doc_id: id });

    if (rpcError) {
      // Fallback to direct admin update if RPC fails due to missing function/search_path
      const { data: current, error: fetchError } = await supabaseAdmin
        .from('documents')
        .select('view_count')
        .eq('id', id)
        .maybeSingle();

      if (fetchError || !current) {
        return NextResponse.json({ error: 'Document not found' }, { status: 404 });
      }

      const nextCount = (current.view_count || 0) + 1;
      const { error: updateError } = await supabaseAdmin
        .from('documents')
        .update({ view_count: nextCount })
        .eq('id', id);

      if (updateError) {
        console.error('Fallback increment document view error:', updateError);
        return NextResponse.json({ error: 'Failed to increment view count' }, { status: 500 });
      }

      return NextResponse.json({ view_count: nextCount });
    }

    const { data: updated } = await supabaseAdmin
      .from('documents')
      .select('view_count')
      .eq('id', id)
      .maybeSingle();

    return NextResponse.json({ view_count: updated?.view_count ?? null });
  } catch (err) {
    console.error('Increment document view error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
