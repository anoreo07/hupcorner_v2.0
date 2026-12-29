import { NextRequest, NextResponse } from 'next/server';
import { getAuthToken } from '@/lib/auth-token';
import { isAdminRole } from '@/lib/auth-helpers';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { loadLocalCorpusDocuments, loadLocalCorpusChunks } from '@/lib/chatbot/corpus-store';
import { z } from 'zod';

const createDocumentSchema = z.object({
  doc_id: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/i, 'doc_id chỉ gồm chữ, số và dấu gạch ngang'),
  title: z.string().trim().min(3).max(300),
  so_hieu: z.string().trim().min(2).max(120),
  ngay_ky: z.string().trim().max(40).nullable().optional(),
  source_type: z.enum(['text_pdf', 'scan_pdf', 'web', 'sub_document']).default('text_pdf'),
  url_nguon: z.string().url('URL nguồn không hợp lệ'),
  doi_tuong_ap_dung: z.string().trim().max(300).optional(),
  supersedes_doc_id: z.string().trim().max(80).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

async function requireAdmin(req: NextRequest) {
  const token = await getAuthToken(req);
  if (!token || !isAdminRole((token as any).role)) return null;
  return token;
}

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const supabase = getSupabaseAdmin();
    const [{ data: docs, error: dErr }, { data: chunks }] = await Promise.all([
      (supabase.from('chatbot_documents') as any).select('*').order('created_at', { ascending: false }),
      (supabase.from('chatbot_chunks') as any).select('id, doc_id, status, ocr_diffs'),
    ]);

    if (!dErr && Array.isArray(docs) && docs.length > 0) {
      const counts = new Map<string, { draft: number; approved: number; superseded: number; transitional: number; diffCount: number }>();
      for (const c of chunks || []) {
        const cur = counts.get(c.doc_id) || { draft: 0, approved: 0, superseded: 0, transitional: 0, diffCount: 0 };
        if (c.status in cur) (cur as any)[c.status] += 1;
        if (Array.isArray(c.ocr_diffs) && c.ocr_diffs.length > 0) cur.diffCount += c.ocr_diffs.length;
        counts.set(c.doc_id, cur);
      }

      return NextResponse.json({
        source: 'supabase',
        documents: docs.map((d: any) => ({
          ...d,
          chunk_counts: counts.get(d.doc_id) || { draft: 0, approved: 0, superseded: 0, transitional: 0, diffCount: 0 },
        })),
      });
    }
  } catch {
    // fallback to local JSON below
  }

  const [localDocs, localChunks] = await Promise.all([
    loadLocalCorpusDocuments(),
    loadLocalCorpusChunks(),
  ]);
  const counts = new Map<string, { draft: number; approved: number; superseded: number; transitional: number; diffCount: number }>();
  for (const c of localChunks) {
    const cur = counts.get(c.doc_id) || { draft: 0, approved: 0, superseded: 0, transitional: 0, diffCount: 0 };
    if (c.status in cur) (cur as any)[c.status] += 1;
    counts.set(c.doc_id, cur);
  }

  return NextResponse.json({
    source: 'local_json',
    documents: localDocs.map((d) => ({
      ...d,
      chunk_counts: counts.get(d.doc_id) || { draft: 0, approved: 0, superseded: 0, transitional: 0, diffCount: 0 },
    })),
  });
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await req.json();
    const parsed = createDocumentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dữ liệu văn bản không hợp lệ', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { supersedes_doc_id, ...docInput } = parsed.data;
    const supabase = getSupabaseAdmin();

    const { data: cfg } = await (supabase.from('chatbot_config') as any)
      .select('active_corpus_version')
      .eq('id', 1)
      .maybeSingle();
    const corpusVersion = Number(cfg?.active_corpus_version) || 1;

    const { data: inserted, error } = await (supabase.from('chatbot_documents') as any)
      .insert({
        ...docInput,
        status: 'draft',
        corpus_version: corpusVersion,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Admin can mark an older document/article as superseded without touching code (Section 2.4)
    if (supersedes_doc_id) {
      await (supabase.from('chatbot_documents') as any)
        .update({
          status: 'superseded',
          superseded_by: docInput.doc_id,
          updated_at: new Date().toISOString(),
        })
        .eq('doc_id', supersedes_doc_id);

      await (supabase.from('chatbot_chunks') as any)
        .update({
          status: 'superseded',
          superseded_by: docInput.doc_id,
          updated_at: new Date().toISOString(),
        })
        .eq('doc_id', supersedes_doc_id);
    }

    return NextResponse.json({ success: true, document: inserted }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 });
  }
}
