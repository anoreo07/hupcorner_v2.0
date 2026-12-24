import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import {
  normalizeDocumentSort,
  normalizeFileTypeFilter,
  sanitizeSearchTerm,
  type DocumentFileTypeFilter,
  type DocumentSortKey,
} from '@/lib/document-format';

function applyFileTypeFilter(query: any, fileType: DocumentFileTypeFilter) {
  switch (fileType) {
    case 'pdf':
      return query.or('mime_type.ilike.%pdf%,file_name.ilike.%.pdf');
    case 'word':
      return query.or(
        'mime_type.ilike.%word%,mime_type.ilike.%msword%,file_name.ilike.%.doc,file_name.ilike.%.docx'
      );
    case 'slide':
      return query.or(
        'mime_type.ilike.%presentation%,mime_type.ilike.%powerpoint%,file_name.ilike.%.ppt,file_name.ilike.%.pptx'
      );
    case 'sheet':
      return query.or(
        'mime_type.ilike.%spreadsheet%,mime_type.ilike.%excel%,file_name.ilike.%.xls,file_name.ilike.%.xlsx'
      );
    case 'image':
      return query.or(
        'mime_type.ilike.image/%,file_name.ilike.%.jpg,file_name.ilike.%.jpeg,file_name.ilike.%.png,file_name.ilike.%.webp,file_name.ilike.%.gif'
      );
    case 'other':
      return query
        .not('mime_type', 'ilike', '%pdf%')
        .not('file_name', 'ilike', '%.pdf')
        .not('mime_type', 'ilike', '%word%')
        .not('file_name', 'ilike', '%.doc')
        .not('file_name', 'ilike', '%.docx')
        .not('mime_type', 'ilike', '%presentation%')
        .not('file_name', 'ilike', '%.ppt')
        .not('file_name', 'ilike', '%.pptx')
        .not('mime_type', 'ilike', '%spreadsheet%')
        .not('file_name', 'ilike', '%.xls')
        .not('file_name', 'ilike', '%.xlsx')
        .not('mime_type', 'ilike', 'image/%');
    default:
      return query;
  }
}

function applySort(query: any, sort: DocumentSortKey) {
  switch (sort) {
    case 'views':
      return query
        .order('view_count', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });
    case 'downloads':
      return query
        .order('download_count', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });
    case 'title_asc':
      return query
        .order('title', { ascending: true })
        .order('created_at', { ascending: false });
    case 'newest':
    default:
      return query.order('created_at', { ascending: false });
  }
}

export async function GET(req: Request) {
  try {
    const supabaseAdmin = getSupabaseAdmin() as any;
    const url = new URL(req.url);
    const pageParam = url.searchParams.get('page');
    const perPageParam = url.searchParams.get('perPage');
    const majorCode = url.searchParams.get('majorCode') || undefined;
    const onlyOther = url.searchParams.get('other') === 'true';
    const safeQ = sanitizeSearchTerm(url.searchParams.get('q') || '');
    const rawSubject = (url.searchParams.get('subject') || '').trim().slice(0, 120);
    const fileType = normalizeFileTypeFilter(url.searchParams.get('fileType'));
    const sort = normalizeDocumentSort(url.searchParams.get('sort'));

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

    const buildBaseQuery = (withCount: boolean) => {
      let query = supabaseAdmin
        .from('documents')
        .select('*, majors(*)', withCount ? { count: 'exact' } : undefined)
        .eq('status', 'APPROVED')
        .neq('document_type', 'OUTLINE');

      if (onlyOther) {
        query = query.is('major_id', null);
      } else if (majorId) {
        query = query.eq('major_id', majorId);
      }

      if (rawSubject) {
        query = query.ilike('subject_name', rawSubject);
      }

      if (safeQ) {
        query = query.or(
          `title.ilike.%${safeQ}%,subject_name.ilike.%${safeQ}%,description.ilike.%${safeQ}%,file_name.ilike.%${safeQ}%`
        );
      }

      if (fileType !== 'all') {
        query = applyFileTypeFilter(query, fileType);
      }

      return applySort(query, sort);
    };

    if (!page || !perPage) {
      const { data, error } = await buildBaseQuery(false);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json(data || []);
    }

    const start = (page - 1) * perPage;
    const end = start + perPage - 1;

    const { data, error, count } = await buildBaseQuery(true).range(start, end);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const total = count ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    return NextResponse.json({ data: data || [], count: total, page, perPage, totalPages });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 });
  }
}
