import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import type { ConflictNote, PolicyChunk, PolicyDocument } from './types';

export const DEFAULT_CONFLICT_NOTES: ConflictNote[] = [
  {
    id: 'conflict-han-phuc-khao-2026-2027',
    slug: 'han-phuc-khao-bai-thi-2026-2027',
    title: 'Mâu thuẫn thời hạn nộp đơn phúc khảo bài thi kết thúc học phần',
    topic_keywords: ['phúc khảo', 'phuc khao', 'phúc tra', 'phuc tra', 'hạn phúc khảo', 'nộp đơn phúc khảo'],
    related_doc_ids: ['qd-1512', 'tb-phuckhao-2627'],
    related_chunk_ids: [],
    note_text:
      'Hai văn bản quy định thời hạn phúc khảo khác nhau: (1) Điều 13 QĐ 1512/QĐ-DHN (ký 31/12/2025) quy định thời hạn là 05 ngày làm việc kể từ ngày công bố điểm thi; (2) Thông báo phúc khảo năm học 2026-2027 (ngày 16/11/2026) ghi thời hạn là 07 ngày. Phải nêu đầy đủ cả hai mốc kèm ngày ban hành, khuyên sinh viên nộp theo mốc đến sớm hơn (05 ngày làm việc) để an toàn và liên hệ Phòng Đảm bảo chất lượng và Khảo thí để xác nhận.',
    is_active: true,
  },
];

let localChunksCache: PolicyChunk[] | null = null;
let localDocsCache: PolicyDocument[] | null = null;

export async function loadLocalCorpusChunks(): Promise<PolicyChunk[]> {
  if (localChunksCache) return localChunksCache;
  try {
    const raw = await readFile(join(process.cwd(), 'data', 'policies', 'corpus', 'chunks.json'), 'utf8');
    const parsed = JSON.parse(raw);
    localChunksCache = Array.isArray(parsed) ? parsed : [];
    return localChunksCache;
  } catch {
    return [];
  }
}

export async function loadLocalCorpusDocuments(): Promise<PolicyDocument[]> {
  if (localDocsCache) return localDocsCache;
  try {
    const raw = await readFile(join(process.cwd(), 'data', 'policies', 'corpus', 'documents.json'), 'utf8');
    const parsed = JSON.parse(raw);
    localDocsCache = Array.isArray(parsed) ? parsed : [];
    return localDocsCache;
  } catch {
    return [];
  }
}

export interface CorpusSnapshotData {
  chunks: PolicyChunk[];
  conflictNotes: ConflictNote[];
  corpusVersion: number;
  source: 'supabase' | 'local_json';
}

/**
 * Loads approved + transitional chunks and active conflict notes.
 * Production reads from Supabase (`chatbot_chunks`, `conflict_notes`, `chatbot_config`).
 * Falls back to `data/policies/corpus/chunks.json` if Supabase tables are not migrated yet.
 */
export async function loadActiveCorpus(includeDraftForAdmin = false): Promise<CorpusSnapshotData> {
  try {
    const supabase = getSupabaseAdmin();
    const { data: cfg } = await (supabase.from('chatbot_config') as any)
      .select('active_corpus_version')
      .eq('id', 1)
      .maybeSingle();

    const corpusVersion = Number(cfg?.active_corpus_version) || 1;
    const allowedStatuses = includeDraftForAdmin
      ? ['approved', 'transitional', 'draft']
      : ['approved', 'transitional'];

    const [{ data: dbChunks, error: chunkErr }, { data: dbNotes }] = await Promise.all([
      (supabase.from('chatbot_chunks') as any)
        .select('*')
        .in('status', allowedStatuses)
        .lte('corpus_version', corpusVersion),
      (supabase.from('conflict_notes') as any).select('*').eq('is_active', true),
    ]);

    if (!chunkErr && Array.isArray(dbChunks) && dbChunks.length > 0) {
      return {
        chunks: dbChunks as PolicyChunk[],
        conflictNotes:
          Array.isArray(dbNotes) && dbNotes.length > 0
            ? (dbNotes as ConflictNote[])
            : DEFAULT_CONFLICT_NOTES,
        corpusVersion,
        source: 'supabase',
      };
    }
  } catch {
    // Fallback to local verified corpus when DB tables are not yet created
  }

  const localChunks = await loadLocalCorpusChunks();
  return {
    chunks: localChunks.filter((c) =>
      includeDraftForAdmin
        ? c.status === 'approved' || c.status === 'transitional' || c.status === 'draft'
        : c.status === 'approved' || c.status === 'transitional'
    ),
    conflictNotes: DEFAULT_CONFLICT_NOTES,
    corpusVersion: 1,
    source: 'local_json',
  };
}
