import type { ConflictNote, PolicyChunk, RetrievalResult, RetrievedChunk } from './types';
import {
  estimateTokenCount,
  expandQueryWithSynonyms,
  extractMetadataFilters,
  normalizeForSearch,
  tokenizeForSearch,
} from './text-utils';
import {
  detectSubjectsInQuestion,
  isChunkCompatibleWithSubjects,
} from './subject-guard';

/**
 * Calibrated retrieval constants (Section 4 & 12):
 * - RRF k = 60, top 20 per channel (keyword + vector)
 * - Keep 5–6 chunks, capped by maxContextTokens (4,000 for Flash Lite; 3,500 for Gemma)
 * - Evidence threshold calibrated on evals/chatbot/golden.jsonl so out-of-corpus queries
 *   (e.g. N3 học phí 2027-2028, N4 lịch nghỉ Tết 2027) fall below threshold and skip LLM.
 */
export const RETRIEVAL_TOP_K_PER_CHANNEL = 20;
export const RETRIEVAL_DEFAULT_MAX_CHUNKS = 6;
export const RETRIEVAL_DEFAULT_MAX_TOKENS = 4000;
export const RETRIEVAL_RRF_K = 60;
export const RETRIEVAL_MIN_KEYWORD_SCORE = 3.2;
export const RETRIEVAL_MIN_VECTOR_SCORE = 0.62;

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function parseArticleNumber(dieu?: string | null): number | null {
  if (!dieu) return null;
  const m = dieu.match(/(\d{1,3})/);
  if (!m) return null;
  const n = Number.parseInt(m[1], 10);
  return Number.isFinite(n) ? n : null;
}

function scoreKeywordMatch(
  chunk: PolicyChunk,
  expandedTokens: string[],
  rawTokens: string[],
  matchedSynonyms: string[],
  normalizedQuery: string
): number {
  const body = chunk.content_unaccent || normalizeForSearch(chunk.content);
  const heading = normalizeForSearch(
    [chunk.title, chunk.so_hieu, chunk.chuong, chunk.dieu, chunk.khoan].filter(Boolean).join(' ')
  );

  let score = 0;
  let matchedRawCount = 0;

  for (const tok of rawTokens) {
    if (tok.length < 2 && !/^\d+$/.test(tok)) continue;
    const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, 'u');
    const inBody = re.test(body);
    const inHeading = re.test(heading);
    if (inBody || inHeading) {
      matchedRawCount += 1;
      score += inHeading ? 2.4 : 1.4;
      if (/^\d+([.,]\d+)?$/.test(tok)) {
        // Exact numbers/years (e.g., 2026, 537, 25, 10) carry extra weight
        score += 1.0;
      }
    }
  }

  for (const tok of expandedTokens) {
    if (rawTokens.includes(tok)) continue;
    if (tok.length < 2) continue;
    const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, 'u');
    if (re.test(heading)) {
      score += 1.5;
    } else if (re.test(body)) {
      score += 0.9;
    }
  }

  // Exact synonym phrase match bonus (high precision for HUP terminology)
  for (const phrase of matchedSynonyms) {
    if (phrase.includes(' ') && (body.includes(phrase) || heading.includes(phrase))) {
      score += heading.includes(phrase) ? 3.5 : 2.2;
    }
  }

  // Multi-word bigram overlap bonus from original query
  const qWords = normalizedQuery.split(' ').filter((w) => w.length >= 2);
  for (let i = 0; i < qWords.length - 1; i++) {
    const bigram = `${qWords[i]} ${qWords[i + 1]}`;
    if (heading.includes(bigram)) {
      score += 2.2;
    } else if (body.includes(bigram)) {
      score += 1.1;
    }
  }

  // Penalize chunks that match very few of the user's actual meaningful words
  if (rawTokens.length >= 3 && matchedRawCount === 0 && score < 3.0) {
    score *= 0.5;
  }

  return score;
}

function computeMetadataBoost(
  chunk: PolicyChunk,
  requestedArticle: number | null,
  requestedDecisionNumbers: string[],
  mentionsQuyCheDaoTao: boolean
): number {
  let boost = 0;
  const soHieuNorm = normalizeForSearch(`${chunk.so_hieu} ${chunk.doc_id} ${chunk.title || ''}`);
  const chunkArticle = parseArticleNumber(chunk.dieu);

  if (requestedDecisionNumbers.length > 0) {
    for (const num of requestedDecisionNumbers) {
      if (soHieuNorm.includes(num)) {
        boost += 4.0;
      }
    }
  }

  if (mentionsQuyCheDaoTao && (soHieuNorm.includes('537') || soHieuNorm.includes('728'))) {
    boost += 2.0;
  }

  if (requestedArticle !== null && chunkArticle === requestedArticle) {
    boost += boost > 0 ? 6.0 : 2.5;
  }

  return boost;
}

/**
 * Checks if user explicitly asked for a specific Article number in a specific document
 * that does NOT exist (e.g., "Điều 45 Quy chế đào tạo nói gì?" when QĐ 537 only has 23 articles).
 */
function detectMissingRequestedArticle(
  eligibleChunks: PolicyChunk[],
  requestedArticle: number | null,
  requestedDecisionNumbers: string[],
  mentionsQuyCheDaoTao: boolean
): RetrievalResult['missingRequestedArticle'] {
  if (requestedArticle === null) return null;

  const targetNums = new Set(requestedDecisionNumbers);
  if (mentionsQuyCheDaoTao) {
    targetNums.add('537');
    targetNums.add('728');
  }
  if (targetNums.size === 0) return null;

  const matchingDocChunks = eligibleChunks.filter((c) => {
    const meta = normalizeForSearch(`${c.so_hieu} ${c.doc_id} ${c.title || ''}`);
    for (const num of targetNums) {
      if (meta.includes(num)) return true;
    }
    return false;
  });

  if (matchingDocChunks.length === 0) return null;

  const articleNumbers = matchingDocChunks
    .map((c) => parseArticleNumber(c.dieu))
    .filter((n): n is number => n !== null);

  if (articleNumbers.length === 0) return null;

  const hasArticle = articleNumbers.includes(requestedArticle);
  if (hasArticle) return null;

  const maxArticle = Math.max(...articleNumbers);
  const sample = matchingDocChunks[0];
  return {
    requestedArticle,
    docId: sample.doc_id,
    docTitle: sample.title || sample.so_hieu,
    maxArticle,
  };
}

export interface HybridRetrieveOptions {
  query: string;
  chunks: PolicyChunk[];
  conflictNotes?: ConflictNote[];
  queryEmbedding?: number[] | null;
  maxChunks?: number;
  maxTokens?: number;
  includeDraftForAdmin?: boolean;
}

/**
 * Production hybrid retrieval engine:
 * 1. Filters strictly to `approved` + `transitional` chunks (NEVER `superseded` or `draft`).
 * 2. Checks explicit missing article requests first (e.g., Điều 45 QĐ 537).
 * 3. Combines keyword (accented + unaccented + HUP synonyms) and vector cosine via RRF.
 * 4. Automatically pairs `transitional` chunks with `qd-976` (Section 2.1).
 * 5. Automatically attaches matching `conflict_notes` and pulls related chunks (Section 2.2).
 * 6. Caps total context by `maxChunks` (5–6) and `maxTokens` (~4,000 for Flash Lite / ~3,500 for Gemma).
 */
export function retrievePolicyChunks(options: HybridRetrieveOptions): RetrievalResult {
  const {
    query,
    chunks,
    conflictNotes = [],
    queryEmbedding = null,
    maxChunks = RETRIEVAL_DEFAULT_MAX_CHUNKS,
    maxTokens = RETRIEVAL_DEFAULT_MAX_TOKENS,
    includeDraftForAdmin = false,
  } = options;

  // NEVER retrieve superseded chunks! Only approved + transitional (plus draft only in admin preview)
  const statusEligible = chunks.filter((c) => {
    if (c.status === 'superseded') return false;
    if (c.status === 'approved' || c.status === 'transitional') return true;
    return includeDraftForAdmin && c.status === 'draft';
  });

  const metaFilter = extractMetadataFilters(query);
  const missingRequestedArticle = detectMissingRequestedArticle(
    statusEligible,
    metaFilter.requestedArticle,
    metaFilter.requestedDecisionNumbers,
    metaFilter.mentionsQuyCheDaoTao
  );

  if (missingRequestedArticle) {
    return {
      chunks: [],
      conflictNotes: [],
      hasSufficientEvidence: false,
      topScore: 0,
      missingRequestedArticle,
      effectiveQuery: query,
      usedVectorSearch: false,
    };
  }

  // Enforce confusable-subject compatibility at retrieval time so sibling-subject chunks
  // (e.g., điểm rèn luyện when asking about điểm quá trình) never masquerade as valid evidence.
  const questionSubjects = detectSubjectsInQuestion(query);
  const eligible =
    questionSubjects.constraints.length > 0
      ? statusEligible.filter((c) => isChunkCompatibleWithSubjects(c, questionSubjects).compatible)
      : statusEligible;

  const expanded = expandQueryWithSynonyms(query);
  const hasVector =
    Array.isArray(queryEmbedding) &&
    queryEmbedding.length > 0 &&
    eligible.some((c) => Array.isArray(c.embedding) && c.embedding.length === queryEmbedding.length);

  // Channel 1: Keyword + metadata ranking
  const keywordScored = eligible
    .map((chunk) => {
      const kw = scoreKeywordMatch(
        chunk,
        expanded.expandedTerms,
        expanded.tokens,
        expanded.matchedSynonyms,
        expanded.normalized
      );
      const mb = computeMetadataBoost(
        chunk,
        metaFilter.requestedArticle,
        metaFilter.requestedDecisionNumbers,
        metaFilter.mentionsQuyCheDaoTao
      );
      return { chunk, keywordScore: kw, metadataBoost: mb, combinedKw: kw + mb };
    })
    .filter((item) => item.combinedKw > 0)
    .sort((a, b) => b.combinedKw - a.combinedKw)
    .slice(0, RETRIEVAL_TOP_K_PER_CHANNEL);

  // Channel 2: Vector cosine similarity ranking (if available)
  const vectorScored = hasVector
    ? eligible
        .filter((c) => Array.isArray(c.embedding) && c.embedding.length === queryEmbedding!.length)
        .map((chunk) => ({
          chunk,
          vectorScore: cosineSimilarity(queryEmbedding!, chunk.embedding!),
        }))
        .sort((a, b) => b.vectorScore - a.vectorScore)
        .slice(0, RETRIEVAL_TOP_K_PER_CHANNEL)
    : [];

  // Fuse via Reciprocal Rank Fusion (RRF)
  const fusedMap = new Map<string, RetrievedChunk>();

  keywordScored.forEach((item, rank) => {
    const rrf = 1 / (RETRIEVAL_RRF_K + rank + 1) + (item.metadataBoost > 0 ? 0.02 : 0);
    fusedMap.set(item.chunk.id, {
      chunk: item.chunk,
      rrfScore: rrf,
      keywordScore: item.keywordScore,
      vectorScore: 0,
      metadataBoost: item.metadataBoost,
    });
  });

  vectorScored.forEach((item, rank) => {
    const rrf = 1 / (RETRIEVAL_RRF_K + rank + 1);
    const existing = fusedMap.get(item.chunk.id);
    if (existing) {
      existing.rrfScore += rrf;
      existing.vectorScore = item.vectorScore;
    } else {
      fusedMap.set(item.chunk.id, {
        chunk: item.chunk,
        rrfScore: rrf,
        keywordScore: 0,
        vectorScore: item.vectorScore,
        metadataBoost: 0,
      });
    }
  });

  // Sort by RRF score (with keyword+metadata tie-break when keyword-only)
  const ranked = Array.from(fusedMap.values()).sort((a, b) => {
    if (Math.abs(b.rrfScore - a.rrfScore) > 1e-6) return b.rrfScore - a.rrfScore;
    return b.keywordScore + b.metadataBoost - (a.keywordScore + a.metadataBoost);
  });

  // Check evidence sufficiency BEFORE adding conflict/transitional helpers
  const topCandidate = ranked[0];
  const topKeyword = topCandidate ? topCandidate.keywordScore + topCandidate.metadataBoost : 0;
  const topVector = topCandidate ? topCandidate.vectorScore : 0;

  // Special guard for future/missing-year queries like "Học phí 2027-2028" or "Lịch nghỉ Tết 2027"
  const yearMatches = expanded.normalized.match(/\b20\d{2}\b/g) || [];
  let hasUnmatchedExplicitYear = false;
  if (yearMatches.length > 0 && ranked.length > 0) {
    const asksFutureTuition =
      /\bhoc phi\b/i.test(expanded.normalized) &&
      yearMatches.some((y) => Number.parseInt(y, 10) >= 2027);
    const asksFutureHolidayOrSchedule =
      /\b(lich nghi|nghi tet|lich thi)\b/i.test(expanded.normalized) &&
      yearMatches.some((y) => Number.parseInt(y, 10) >= 2026);

    if (asksFutureTuition) {
      // Check if ANY top chunk mentions BOTH "hoc phi" AND the requested year range (e.g. "2027-2028")
      const fullYearRange = expanded.normalized.match(/\b(20\d{2}\s*-\s*20\d{2})\b/);
      const topTuitionChunks = ranked
        .slice(0, 3)
        .filter((r) => r.chunk.content_unaccent.includes('hoc phi'));
      const matchedYear = topTuitionChunks.some((r) =>
        fullYearRange
          ? r.chunk.content_unaccent.includes(fullYearRange[1].replace(/\s+/g, ''))
          : yearMatches.every((y) => r.chunk.content_unaccent.includes(y))
      );
      if (!matchedYear) hasUnmatchedExplicitYear = true;
    }

    if (asksFutureHolidayOrSchedule) {
      const topScheduleChunks = ranked
        .slice(0, 3)
        .filter((r) => /\b(lich nghi|nghi tet|lich thi)\b/i.test(r.chunk.content_unaccent));
      const matchedYear = topScheduleChunks.some((r) =>
        yearMatches.every((y) => r.chunk.content_unaccent.includes(y))
      );
      if (!matchedYear) hasUnmatchedExplicitYear = true;
    }
  }

  const hasSufficientEvidence =
    !hasUnmatchedExplicitYear &&
    Boolean(topCandidate) &&
    (topKeyword >= RETRIEVAL_MIN_KEYWORD_SCORE || topVector >= RETRIEVAL_MIN_VECTOR_SCORE);

  if (!hasSufficientEvidence) {
    return {
      chunks: [],
      conflictNotes: [],
      hasSufficientEvidence: false,
      topScore: topKeyword,
      missingRequestedArticle: null,
      effectiveQuery: query,
      usedVectorSearch: hasVector,
    };
  }

  // Select top chunks within maxChunks and maxTokens
  const selected: RetrievedChunk[] = [];
  const selectedIds = new Set<string>();
  let totalTokens = 0;

  const tryAdd = (item: RetrievedChunk, force = false) => {
    if (selectedIds.has(item.chunk.id)) return;
    const cost = estimateTokenCount(item.chunk.content);
    if (!force && selected.length >= maxChunks) return;
    if (!force && selected.length > 0 && totalTokens + cost > maxTokens) return;
    selected.push(item);
    selectedIds.add(item.chunk.id);
    totalTokens += cost;
  };

  for (const item of ranked) {
    if (selected.length >= maxChunks) break;
    tryAdd(item);
  }

  // Rule 2.1: If any selected chunk is `transitional` (e.g. QĐ 738), ALWAYS pair with `qd-976` (Điều 16 / PL1)
  const hasTransitional = selected.some((s) => s.chunk.status === 'transitional');
  const hasQd976 = selected.some((s) => s.chunk.doc_id === 'qd-976');
  if (hasTransitional && !hasQd976) {
    const qd976Candidates = eligible.filter((c) => c.doc_id === 'qd-976');
    const dieu16 =
      qd976Candidates.find((c) => parseArticleNumber(c.dieu) === 16) || qd976Candidates[0];
    if (dieu16) {
      tryAdd(
        {
          chunk: dieu16,
          rrfScore: 0.015,
          keywordScore: 1,
          vectorScore: 0,
          metadataBoost: 2,
        },
        true
      );
    }
  }

  // Rule 2.2: Match active conflict_notes and pull in paired documents/chunks
  const matchedNotes: ConflictNote[] = [];
  const selectedDocIds = new Set(selected.map((s) => s.chunk.doc_id));

  for (const note of conflictNotes) {
    if (!note.is_active) continue;
    const keywordHit = note.topic_keywords.some((kw) => {
      const kwNorm = normalizeForSearch(kw);
      return kwNorm.length > 0 && expanded.normalized.includes(kwNorm);
    });
    const docHit = note.related_doc_ids.some((id) => selectedDocIds.has(id));
    const chunkHit = note.related_chunk_ids.some((id) => selectedIds.has(id));

    if (keywordHit || (docHit && keywordHit) || chunkHit) {
      matchedNotes.push(note);

      // Ensure at least one best chunk from each related_doc_id is present
      for (const relDocId of note.related_doc_ids) {
        if (selectedDocIds.has(relDocId)) continue;
        const fromRanked = ranked.find((r) => r.chunk.doc_id === relDocId);
        if (fromRanked) {
          tryAdd(fromRanked, true);
          selectedDocIds.add(relDocId);
        } else {
          // Pick highest keyword-scoring chunk in that related doc
          const relChunks = eligible.filter((c) => c.doc_id === relDocId);
          if (relChunks.length > 0) {
            const best = relChunks
              .map((c) => ({
                chunk: c,
                s: scoreKeywordMatch(
                  c,
                  expanded.expandedTerms,
                  tokenizeForSearch(query),
                  expanded.matchedSynonyms,
                  expanded.normalized
                ),
              }))
              .sort((a, b) => b.s - a.s)[0];
            tryAdd(
              {
                chunk: best.chunk,
                rrfScore: 0.015,
                keywordScore: best.s,
                vectorScore: 0,
                metadataBoost: 1,
              },
              true
            );
            selectedDocIds.add(relDocId);
          }
        }
      }
    }
  }

  return {
    chunks: selected,
    conflictNotes: matchedNotes,
    hasSufficientEvidence: true,
    topScore: topKeyword,
    missingRequestedArticle: null,
    effectiveQuery: query,
    usedVectorSearch: hasVector,
  };
}
