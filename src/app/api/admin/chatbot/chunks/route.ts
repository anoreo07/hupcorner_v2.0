import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthToken } from '@/lib/auth-token';
import { isAdminRole } from '@/lib/auth-helpers';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { loadLocalCorpusChunks } from '@/lib/chatbot/corpus-store';
import { normalizeForSearch, normalizeUnicodeNFC } from '@/lib/chatbot/text-utils';
import { z } from 'zod';

const patchChunkSchema = z.object({
  id: z.string().min(1),
  content: z.string().trim().min(10).max(12000).optional(),
  dieu: z.string().trim().max(200).nullable().optional(),
  khoan: z.string().trim().max(100).nullable().optional(),
  status: z.enum(['draft', 'approved', 'superseded', 'transitional']).optional(),
  superseded_by: z.string().trim().max(120).nullable().optional(),
});

const createChunkSchema = z.object({
  id: z.string().trim().min(3).max(120),
  doc_id: z.string().trim().min(2).max(80),
  so_hieu: z.string().trim().min(2).max(120),
  ngay_ky: z.string().trim().max(40).nullable().optional(),
  chuong: z.string().trim().max(200).nullable().optional(),
  dieu: z.string().trim().max(200).nullable().optional(),
  khoan: z.string().trim().max(100).nullable().optional(),
  trang_pdf: z.number().int().positive().nullable().optional(),
  page_image_path: z.string().trim().max(300).nullable().optional(),
  url_nguon: z.string().url(),
  content: z.string().trim().min(20).max(12000),
  status: z.enum(['draft', 'approved', 'superseded', 'transitional']).default('draft'),
});

async function requireAdmin(req: NextRequest) {
  const token = await getAuthToken(req);
  if (!token || !isAdminRole((token as any).role)) return null;
  return token;
}

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const docId = searchParams.get('doc_id');
  const status = searchParams.get('status');

  try {
    const supabase = getSupabaseAdmin();
    let query = (supabase.from('chatbot_chunks') as any)
      .select('*')
      .order('doc_id', { ascending: true })
      .order('trang_pdf', { ascending: true, nullsFirst: false });

    if (docId) query = query.eq('doc_id', docId);
    if (status && status !== 'all') query = query.eq('status', status);

    const { data, error } = await query.limit(300);
    if (!error && Array.isArray(data) && data.length > 0) {
      return NextResponse.json({ source: 'supabase', chunks: data });
    }
  } catch {
    // fall back to local JSON
  }

  let local = await loadLocalCorpusChunks();
  if (docId) local = local.filter((c) => c.doc_id === docId);
  if (status && status !== 'all') local = local.filter((c) => c.status === status);
  return NextResponse.json({ source: 'local_json', chunks: local.slice(0, 300) });
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await req.json();
    const parsed = createChunkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dữ liệu đoạn văn bản không hợp lệ', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const cleanContent = normalizeUnicodeNFC(parsed.data.content);
    const contentHash = createHash('sha256').update(cleanContent).digest('hex');
    const supabase = getSupabaseAdmin();

    const { data: cfg } = await (supabase.from('chatbot_config') as any)
      .select('active_corpus_version')
      .eq('id', 1)
      .maybeSingle();

    const { data, error } = await (supabase.from('chatbot_chunks') as any)
      .insert({
        ...parsed.data,
        content: cleanContent,
        content_unaccent: normalizeForSearch(cleanContent),
        content_hash: contentHash,
        corpus_version: Number(cfg?.active_corpus_version) || 1,
        reviewed_by: parsed.data.status === 'approved' ? String((admin as any).email || (admin as any).name || 'admin') : null,
        reviewed_at: parsed.data.status === 'approved' ? new Date().toISOString() : null,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, chunk: data }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await req.json();
    const parsed = patchChunkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dữ liệu cập nhật không hợp lệ', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { id, content, dieu, khoan, status, superseded_by } = parsed.data;
    const patch: Record<string, any> = { updated_at: new Date().toISOString() };

    if (content !== undefined) {
      const clean = normalizeUnicodeNFC(content);
      patch.content = clean;
      patch.content_unaccent = normalizeForSearch(clean);
      patch.content_hash = createHash('sha256').update(clean).digest('hex');
      // Content changed -> invalidate old embedding so next sync regenerates it
      patch.embedding = null;
      patch.embedding_model = null;
    }
    if (dieu !== undefined) patch.dieu = dieu;
    if (khoan !== undefined) patch.khoan = khoan;
    if (status !== undefined) {
      patch.status = status;
      if (status === 'approved') {
        patch.reviewed_by = String((admin as any).email || (admin as any).name || 'admin');
        patch.reviewed_at = new Date().toISOString();
      }
    }
    if (superseded_by !== undefined) patch.superseded_by = superseded_by;

    const supabase = getSupabaseAdmin();
    const { data, error } = await (supabase.from('chatbot_chunks') as any)
      .update(patch)
      .eq('id', id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, chunk: data });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 });
  }
}
