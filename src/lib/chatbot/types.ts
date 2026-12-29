export type PolicyDocStatus = 'draft' | 'approved' | 'superseded' | 'transitional';
export type PolicySourceType = 'text_pdf' | 'scan_pdf' | 'web' | 'sub_document';

export interface PolicyDocument {
  doc_id: string;
  parent_doc_id?: string | null;
  title: string;
  so_hieu: string;
  ngay_ky?: string | null;
  source_type: PolicySourceType;
  url_nguon: string;
  page_url?: string | null;
  raw_file_path?: string | null;
  sha256?: string | null;
  page_count?: number | null;
  doi_tuong_ap_dung?: string | null;
  status: PolicyDocStatus;
  superseded_by?: string | null;
  corpus_version: number;
  notes?: string | null;
}

export interface OcrDiffItem {
  kind: 'number' | 'date' | 'negation' | 'article' | 'text';
  pass1: string;
  pass2: string;
  context: string;
}

export interface PolicyChunk {
  id: string;
  doc_id: string;
  title?: string;
  so_hieu: string;
  ngay_ky?: string | null;
  chuong?: string | null;
  dieu?: string | null;
  khoan?: string | null;
  trang_pdf?: number | null;
  page_image_path?: string | null;
  url_nguon: string;
  doi_tuong_ap_dung?: string | null;
  status: PolicyDocStatus;
  superseded_by?: string | null;
  content: string;
  content_unaccent: string;
  ocr_pass_1?: string | null;
  ocr_pass_2?: string | null;
  ocr_diffs?: OcrDiffItem[];
  content_hash: string;
  embedding?: number[] | null;
  embedding_model?: string | null;
  corpus_version: number;
}

export interface ConflictNote {
  id: string;
  slug: string;
  title: string;
  topic_keywords: string[];
  related_doc_ids: string[];
  related_chunk_ids: string[];
  note_text: string;
  is_active: boolean;
}

export interface RetrievedChunk {
  chunk: PolicyChunk;
  rrfScore: number;
  keywordScore: number;
  vectorScore: number;
  metadataBoost: number;
}

export interface RetrievalResult {
  chunks: RetrievedChunk[];
  conflictNotes: ConflictNote[];
  hasSufficientEvidence: boolean;
  topScore: number;
  missingRequestedArticle?: {
    requestedArticle: number;
    docId: string;
    docTitle: string;
    maxArticle: number;
  } | null;
  effectiveQuery: string;
  usedVectorSearch: boolean;
}

export interface ClaimSource {
  chunk_id: string;
  quote: string;
}

export interface ModelClaim {
  text: string;
  sources: ClaimSource[];
  doi_tuong_nguon?: string | null;
  tra_loi_dung_cau_hoi?: boolean;
}

export type ModelAnswerStatus = 'answered' | 'partial' | 'not_found' | 'refused';

export interface StructuredModelOutput {
  status: ModelAnswerStatus;
  doi_tuong_hoi?: string | null;
  claims: ModelClaim[];
  need_info: string | null;
}

export interface CitationMetadata {
  index: number;
  chunk_id: string;
  doc_id: string;
  title: string;
  so_hieu: string;
  ngay_ky: string | null;
  dieu: string | null;
  khoan: string | null;
  trang_pdf: number | null;
  page_image_path: string | null;
  url_nguon: string;
  quote: string;
  excerpt: string;
  status: PolicyDocStatus;
}

export interface VerifiedClaim {
  text: string;
  citationIndexes: number[];
}

export interface ChatbotAskResponse {
  status:
    | 'answered'
    | 'partial'
    | 'not_found'
    | 'refused'
    | 'smalltalk'
    | 'crisis'
    | 'fallback_excerpts'
    | 'disabled'
    | 'quota_exceeded'
    | 'rate_limited';
  claims: VerifiedClaim[];
  message?: string;
  need_info?: string | null;
  citations: CitationMetadata[];
  conflict_notes?: Array<{ title: string; note_text: string }>;
  suggested_contacts?: Array<{ office: string; scope: string; phone?: string }>;
  suggested_questions?: string[];
  quota?: {
    tier: 'guest' | 'user' | 'pharmacy_student';
    used: number;
    limit: number;
    remaining: number;
    reset_at_vn: string;
  };
  meta?: {
    log_id?: string | null;
    conversation_id?: string | null;
    model_used?: string | null;
    from_cache?: boolean;
    corpus_version?: number;
    quota_charged?: boolean;
  };
}
