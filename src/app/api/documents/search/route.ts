import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const rawQ = (url.searchParams.get('q') || '').trim().slice(0, 120);
    // Strip PostgREST filter control characters to prevent filter injection
    const safeQ = rawQ.replace(/[,()%*\\]/g, ' ').trim();
    const supabaseAdmin = getSupabaseAdmin() as any;

    let query = supabaseAdmin
      .from('documents')
      .select('*, majors(*)')
      .eq('status', 'APPROVED')
      .neq('document_type', 'OUTLINE')
      .order('created_at', { ascending: false })
      .limit(50);

    if (safeQ) {
      query = query.or(`title.ilike.%${safeQ}%,subject_name.ilike.%${safeQ}%`);
    }

    const { data, error } = await query;

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
