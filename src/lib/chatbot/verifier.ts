import type {
  CitationMetadata,
  PolicyChunk,
  StructuredModelOutput,
  VerifiedClaim,
} from './types';
import {
  extractNormalizedNumbers,
  normalizeForQuoteMatch,
  normalizeUnicodeNFC,
} from './text-utils';
import {
  checkClaimSubjectMatch,
  detectSubjectsInQuestion,
  isChunkCompatibleWithSubjects,
} from './subject-guard';

export interface VerificationReport {
  verifiedClaims: VerifiedClaim[];
  citations: CitationMetadata[];
  totalClaims: number;
  droppedClaims: number;
  subjectMismatchDropped: number;
  droppedReasons: string[];
  allDropped: boolean;
}

const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>()]+/gi;
const HTML_TAG_PATTERN = /<[^>]+>/g;

/**
 * Strips any raw HTML tags and model-invented URLs from claim text (Section 7.2 rule 5).
 */
export function sanitizeClaimText(raw: string): string {
  return normalizeUnicodeNFC(raw)
    .replace(HTML_TAG_PATTERN, '')
    .replace(URL_PATTERN, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Verifies verbatim quote presence inside chunk content (after Unicode NFC + whitespace normalization).
 */
export function quoteMatchesChunk(quote: string, chunkContent: string): boolean {
  const normQuote = normalizeForQuoteMatch(quote);
  if (normQuote.length < 4) return false;
  const normChunk = normalizeForQuoteMatch(chunkContent);
  if (normChunk.includes(normQuote)) return true;

  // Fallback: tolerate punctuation spacing differences (e.g., "10/10(" vs "10/10 (")
  const compactQuote = normQuote.replace(/[.,;:!?()[\]"']/g, ' ').replace(/\s+/g, ' ').trim();
  const compactChunk = normChunk.replace(/[.,;:!?()[\]"']/g, ' ').replace(/\s+/g, ' ').trim();
  return compactQuote.length >= 6 && compactChunk.includes(compactQuote);
}

/**
 * Strict server-side claim verification (Section 7.2):
 * Drops any claim that fails ANY of the 5 checks:
 * 1. chunk_id must belong to the retrieved chunks sent to the model.
 * 2. quote must appear verbatim inside that chunk.
 * 3. Every number, date, percentage, or Article number in claim.text must appear in
 *    at least one cited chunk OR in the user's question (treating "1,4" == "1.4").
 * 4. Never cite a `superseded` chunk; `transitional` chunk requires `qd-976` present.
 * 5. Strip all model-generated URLs and HTML; links come ONLY from server chunk metadata.
 */
export function verifyModelOutput(
  output: StructuredModelOutput,
  retrievedChunks: PolicyChunk[],
  question: string
): VerificationReport {
  const chunkMap = new Map<string, PolicyChunk>(retrievedChunks.map((c) => [c.id, c]));
  const hasQd976InContext = retrievedChunks.some((c) => c.doc_id === 'qd-976');
  const questionNumbers = new Set(extractNormalizedNumbers(question));
  const questionSubjects = detectSubjectsInQuestion(question);

  const citationKeyToIndex = new Map<string, number>();
  const citations: CitationMetadata[] = [];
  const verifiedClaims: VerifiedClaim[] = [];
  const droppedReasons: string[] = [];
  let subjectMismatchDropped = 0;

  const claims = Array.isArray(output?.claims) ? output.claims.slice(0, 5) : [];

  for (let idx = 0; idx < claims.length; idx++) {
    const claim = claims[idx];
    const cleanText = sanitizeClaimText(claim?.text || '');
    if (!cleanText) {
      droppedReasons.push(`claim#${idx + 1}: empty text`);
      continue;
    }

    // Rule 0a: Model itself marked claim as NOT answering the user's question
    if (claim?.tra_loi_dung_cau_hoi === false) {
      subjectMismatchDropped += 1;
      droppedReasons.push(`claim#${idx + 1}: tra_loi_dung_cau_hoi=false`);
      continue;
    }

    // Rule 0b: Subject alignment between question / doi_tuong_hoi and doi_tuong_nguon / claimText
    const subjectCheck = checkClaimSubjectMatch({
      question,
      doiTuongHoi: output?.doi_tuong_hoi,
      doiTuongNguon: claim?.doi_tuong_nguon,
      claimText: cleanText,
    });
    if (!subjectCheck.ok) {
      subjectMismatchDropped += 1;
      droppedReasons.push(`claim#${idx + 1}: ${subjectCheck.reason}`);
      continue;
    }

    const rawSources = Array.isArray(claim?.sources) ? claim.sources : [];
    const validSources: Array<{ chunk: PolicyChunk; quote: string }> = [];
    let hadSubjectIncompatibleSource = false;

    for (const src of rawSources) {
      if (!src || typeof src.chunk_id !== 'string' || typeof src.quote !== 'string') continue;
      const chunk = chunkMap.get(src.chunk_id);
      if (!chunk) continue; // Rule 1: unknown chunk_id
      if (chunk.status === 'superseded') continue; // Rule 4: never superseded
      if (chunk.status === 'transitional' && !hasQd976InContext) continue; // Rule 4: transitional must pair with qd-976
      if (!isChunkCompatibleWithSubjects(chunk, questionSubjects).compatible) {
        hadSubjectIncompatibleSource = true;
        continue; // Rule 0c: source chunk is about a different confusable subject
      }
      if (!quoteMatchesChunk(src.quote, chunk.content)) continue; // Rule 2: verbatim quote match
      validSources.push({ chunk, quote: normalizeUnicodeNFC(src.quote) });
    }

    if (validSources.length === 0) {
      if (hadSubjectIncompatibleSource) {
        subjectMismatchDropped += 1;
        droppedReasons.push(`claim#${idx + 1}: source chunk subject mismatch`);
      } else {
        droppedReasons.push(`claim#${idx + 1}: no valid verified source/quote`);
      }
      continue;
    }

    // Rule 3: Every number/date/percentage/Article in claim.text must exist in cited chunk(s) or question
    const claimNums = extractNormalizedNumbers(cleanText);
    const allowedNums = new Set<string>(questionNumbers);
    for (const vs of validSources) {
      for (const n of extractNormalizedNumbers(vs.chunk.content)) {
        allowedNums.add(n);
      }
      if (vs.chunk.ngay_ky) {
        for (const n of extractNormalizedNumbers(vs.chunk.ngay_ky)) allowedNums.add(n);
      }
      if (vs.chunk.so_hieu) {
        for (const n of extractNormalizedNumbers(vs.chunk.so_hieu)) allowedNums.add(n);
      }
      if (vs.chunk.dieu) {
        for (const n of extractNormalizedNumbers(vs.chunk.dieu)) allowedNums.add(n);
      }
    }

    const unsupportedNums = claimNums.filter((n) => !allowedNums.has(n));
    if (unsupportedNums.length > 0) {
      droppedReasons.push(
        `claim#${idx + 1}: unsupported numbers [${unsupportedNums.join(', ')}]`
      );
      continue;
    }

    // Register verified citations using ONLY server-owned metadata & URLs (Rule 5)
    const citationIndexes: number[] = [];
    for (const vs of validSources) {
      const key = `${vs.chunk.id}::${normalizeForQuoteMatch(vs.quote)}`;
      let citIdx = citationKeyToIndex.get(key);
      if (citIdx === undefined) {
        citIdx = citations.length + 1;
        citationKeyToIndex.set(key, citIdx);
        citations.push({
          index: citIdx,
          chunk_id: vs.chunk.id,
          doc_id: vs.chunk.doc_id,
          title: vs.chunk.title || vs.chunk.so_hieu,
          so_hieu: vs.chunk.so_hieu,
          ngay_ky: vs.chunk.ngay_ky || null,
          dieu: vs.chunk.dieu || null,
          khoan: vs.chunk.khoan || null,
          trang_pdf: vs.chunk.trang_pdf ?? null,
          page_image_path: vs.chunk.page_image_path || null,
          url_nguon: vs.chunk.url_nguon,
          quote: vs.quote,
          excerpt: vs.chunk.content,
          status: vs.chunk.status,
        });
      }
      if (!citationIndexes.includes(citIdx)) {
        citationIndexes.push(citIdx);
      }
    }

    verifiedClaims.push({
      text: cleanText,
      citationIndexes,
    });
  }

  return {
    verifiedClaims,
    citations,
    totalClaims: claims.length,
    droppedClaims: claims.length - verifiedClaims.length,
    subjectMismatchDropped,
    droppedReasons,
    allDropped: claims.length > 0 && verifiedClaims.length === 0,
  };
}
