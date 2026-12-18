import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

export async function GET(req: Request) {
  try {
    const supabaseAdmin = getSupabaseAdmin() as any;
    const url = new URL(req.url);
    const pageParam = url.searchParams.get('page');
    const perPageParam = url.searchParams.get('perPage');
    const majorCode = url.searchParams.get('majorCode') || undefined;
    const onlyOther = url.searchParams.get('other') === 'true';

    const page = pageParam ? Math.max(1, parseInt(pageParam, 10) || 1) : undefined;
    const perPage = perPageParam ? Math.min(100, Math.max(1, parseInt(perPageParam, 10) || 12)) : undefined;

    let majorId: string | null = null;
    if (majorCode && !onlyOther) {
      const { data: major } = await supabaseAdmin
        .from('majors')
        .select('id')
        .eq('code', majorCode)
        .maybeSingle();
      if (!major) {
        if (!page || !perPage) return NextResponse.json([]);
        return NextResponse.json({ data: [], count: 0, page, perPage, totalPages: 1 });
      }
      majorId = (major as any).id;
    }

    if (!page || !perPage) {
      let query = supabaseAdmin
        .from('documents')
        .select('*, majors(*)')
        .eq('status', 'APPROVED')
        .neq('document_type', 'OUTLINE')
        .order('created_at', { ascending: false });

      if (onlyOther) {
        query = query.is('major_id', null);
      } else if (majorId) {
        query = query.eq('major_id', majorId);
      }

      const { data, error } = await query;
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json(data || []);
    }

    const start = (page - 1) * perPage;
    const end = start + perPage - 1;

    let query = supabaseAdmin
      .from('documents')
      .select('*, majors(*)', { count: 'exact' })
      .eq('status', 'APPROVED')
      .neq('document_type', 'OUTLINE')
      .order('created_at', { ascending: false })
      .range(start, end);

    if (onlyOther) {
      query = query.is('major_id', null);
    } else if (majorId) {
      query = query.eq('major_id', majorId);
    }

    const { data, error, count } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const total = count ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    return NextResponse.json({ data: data || [], count: total, page, perPage, totalPages });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 });
  }
}
