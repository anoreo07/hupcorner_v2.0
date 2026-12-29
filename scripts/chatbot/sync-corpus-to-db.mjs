#!/usr/bin/env node
/**
 * Idempotent DB sync + incremental embedding script (Section 3.6 & 4):
 * - Upserts data/policies/corpus/documents.json, chunks.json, and optional ocr-drafts.json into Supabase.
 * - Never auto-approves `draft` chunks and preserves existing admin edits/approvals when content_hash is unchanged.
 * - Only calls `gemini-embedding-2` (768 dims, with `title: ... | text: ...` prefix) for chunks
 *   whose `content_hash` changed or whose `embedding` is missing.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const ROOT = process.cwd();
const CORPUS_DIR = join(ROOT, 'data', 'policies', 'corpus');
const EMBED_MODEL = 'gemini-embedding-2';
const EMBED_DIM = 768;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function embedChunkText(apiKey, chunk) {
  const title = [chunk.title || chunk.so_hieu, chunk.dieu].filter(Boolean).join(' - ');
  const prefixed = `title: ${title} | text: ${chunk.content}`;
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${EMBED_MODEL}:embedContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        model: `models/${EMBED_MODEL}`,
        content: { parts: [{ text: prefixed }] },
        outputDimensionality: EMBED_DIM,
      }),
      signal: AbortSignal.timeout(20000),
    }
  );
  const json = await res.json();
  if (!res.ok) {
    throw new Error(`Embed HTTP ${res.status}: ${json?.error?.message || JSON.stringify(json)}`);
  }
  const values = json?.embedding?.values;
  if (!Array.isArray(values) || values.length !== EMBED_DIM) {
    throw new Error(`Unexpected embedding length: ${values?.length}`);
  }
  return values;
}

async function readJsonOptional(filePath) {
  try {
    return JSON.parse(await readFile(filePath, 'utf8'));
  } catch {
    return [];
  }
}

async function main() {
  const skipEmbeddings = process.argv.includes('--skip-embeddings');
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (!supabaseUrl || !serviceKey) {
    console.error('Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY.');
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const documents = await readJsonOptional(join(CORPUS_DIR, 'documents.json'));
  const textChunks = await readJsonOptional(join(CORPUS_DIR, 'chunks.json'));
  const ocrDrafts = await readJsonOptional(join(CORPUS_DIR, 'ocr-drafts.json'));
  const allChunks = [...textChunks, ...ocrDrafts];

  // Upsert parent docs first, then child sub-documents
  const parentDocs = documents.filter((d) => !d.parent_doc_id);
  const childDocs = documents.filter((d) => d.parent_doc_id);

  for (const batch of [parentDocs, childDocs]) {
    if (batch.length === 0) continue;
    const { error } = await supabase.from('chatbot_documents').upsert(batch, { onConflict: 'doc_id' });
    if (error) throw new Error(`Upsert chatbot_documents failed: ${error.message}`);
  }
  console.log(`Synced ${documents.length} documents.`);

  // Fetch existing hashes & embeddings so we only re-embed changed chunks
  const { data: existingRows, error: fetchErr } = await supabase
    .from('chatbot_chunks')
    .select('id, content_hash, embedding, status');
  if (fetchErr) throw new Error(`Read existing chunks failed: ${fetchErr.message}`);

  const existingMap = new Map((existingRows || []).map((r) => [r.id, r]));

  let embeddedCount = 0;
  let skippedEmbedCount = 0;

  for (const chunk of allChunks) {
    const prev = existingMap.get(chunk.id);
    const unchangedHash = prev && prev.content_hash === chunk.content_hash;

    // Never overwrite an already-approved chunk back to draft during re-sync
    const safeStatus =
      prev?.status === 'approved' && chunk.status === 'draft' ? 'approved' : chunk.status;

    let embedding = unchangedHash && Array.isArray(prev?.embedding) ? prev.embedding : null;
    let embeddingModel = embedding ? EMBED_MODEL : null;

    if (!embedding && !skipEmbeddings && geminiKey && safeStatus !== 'superseded') {
      embedding = await embedChunkText(geminiKey, chunk);
      embeddingModel = EMBED_MODEL;
      embeddedCount += 1;
      await sleep(700); // Stay safely under 100 RPM / 30K TPM
    } else {
      skippedEmbedCount += 1;
    }

    const row = {
      id: chunk.id,
      doc_id: chunk.doc_id,
      so_hieu: chunk.so_hieu,
      ngay_ky: chunk.ngay_ky || null,
      chuong: chunk.chuong || null,
      dieu: chunk.dieu || null,
      khoan: chunk.khoan || null,
      trang_pdf: chunk.trang_pdf ?? null,
      page_image_path: chunk.page_image_path || null,
      url_nguon: chunk.url_nguon,
      doi_tuong_ap_dung: chunk.doi_tuong_ap_dung || 'Sinh viên trình độ đại học HUP',
      status: safeStatus,
      superseded_by: chunk.superseded_by || null,
      content: chunk.content,
      content_unaccent: chunk.content_unaccent,
      ocr_pass_1: chunk.ocr_pass_1 || null,
      ocr_pass_2: chunk.ocr_pass_2 || null,
      ocr_diffs: chunk.ocr_diffs || [],
      content_hash: chunk.content_hash,
      embedding,
      embedding_model: embeddingModel,
      corpus_version: chunk.corpus_version || 1,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase.from('chatbot_chunks').upsert(row, { onConflict: 'id' });
    if (error) throw new Error(`Upsert chunk ${chunk.id} failed: ${error.message}`);
  }

  console.log(
    `Synced ${allChunks.length} chunks (new embeddings: ${embeddedCount}, reused/skipped: ${skippedEmbedCount}).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
