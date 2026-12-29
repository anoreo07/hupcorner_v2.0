import type { OcrDiffItem } from './types';
import { normalizeUnicodeNFC } from './text-utils';

/**
 * Compares two independent OCR passes and flags every critical discrepancy:
 * - numbers & decimals / percentages
 * - dates (dd/mm/yyyy, dd/mm)
 * - negations ("không", "chưa", "trừ", "ngoại trừ")
 * - Article / clause markers ("Điều N", "Khoản N")
 * - uncertain markers ("[?]")
 */
export function compareOcrPasses(pass1Raw: string, pass2Raw: string): OcrDiffItem[] {
  const p1Lines = normalizeUnicodeNFC(pass1Raw).split('\n').map((l) => l.trim()).filter(Boolean);
  const p2Lines = normalizeUnicodeNFC(pass2Raw).split('\n').map((l) => l.trim()).filter(Boolean);
  const diffs: OcrDiffItem[] = [];

  const maxLines = Math.max(p1Lines.length, p2Lines.length);

  const extractPatterns = (text: string, re: RegExp): string[] => {
    const out: string[] = [];
    for (const m of text.matchAll(re)) out.push(m[0].toLowerCase().replace(/\s+/g, ' '));
    return out;
  };

  for (let i = 0; i < maxLines; i++) {
    const l1 = p1Lines[i] || '';
    const l2 = p2Lines[i] || '';
    if (l1 === l2) continue;

    // 1. Dates
    const d1 = extractPatterns(l1, /\b\d{1,2}\/\d{1,2}(?:\/\d{4})?\b/g);
    const d2 = extractPatterns(l2, /\b\d{1,2}\/\d{1,2}(?:\/\d{4})?\b/g);
    if (d1.join('|') !== d2.join('|')) {
      diffs.push({
        kind: 'date',
        pass1: d1.join(', ') || '(trống)',
        pass2: d2.join(', ') || '(trống)',
        context: `Dòng ${i + 1}: "${l1.slice(0, 120)}" vs "${l2.slice(0, 120)}"`,
      });
    }

    // 2. Article / Clause numbers (Unicode-safe word boundaries for Vietnamese)
    const a1 = extractPatterns(l1, /(?:^|[^\p{L}\p{N}])(?:điều|khoản|phụ lục)\s+\d+(?=$|[^\p{L}\p{N}])/giu);
    const a2 = extractPatterns(l2, /(?:^|[^\p{L}\p{N}])(?:điều|khoản|phụ lục)\s+\d+(?=$|[^\p{L}\p{N}])/giu);
    if (a1.join('|') !== a2.join('|')) {
      diffs.push({
        kind: 'article',
        pass1: a1.join(', ') || '(trống)',
        pass2: a2.join(', ') || '(trống)',
        context: `Dòng ${i + 1}: "${l1.slice(0, 120)}" vs "${l2.slice(0, 120)}"`,
      });
    }

    // 3. Numbers & percentages
    const n1 = extractPatterns(l1, /\b\d+(?:[.,]\d+)?%?\b/g);
    const n2 = extractPatterns(l2, /\b\d+(?:[.,]\d+)?%?\b/g);
    if (n1.join('|') !== n2.join('|')) {
      diffs.push({
        kind: 'number',
        pass1: n1.join(', ') || '(trống)',
        pass2: n2.join(', ') || '(trống)',
        context: `Dòng ${i + 1}: "${l1.slice(0, 120)}" vs "${l2.slice(0, 120)}"`,
      });
    }

    // 4. Negations ("không", "chưa", "trừ") — Unicode-safe boundaries
    const negRe = /(?:^|[^\p{L}\p{N}])(không|chưa|ngoại trừ|trừ trường hợp|cấm|bãi bỏ)(?=$|[^\p{L}\p{N}])/giu;
    const neg1 = extractPatterns(l1, negRe);
    const neg2 = extractPatterns(l2, negRe);
    if (neg1.join('|') !== neg2.join('|')) {
      diffs.push({
        kind: 'negation',
        pass1: neg1.join(', ') || '(không có phủ định)',
        pass2: neg2.join(', ') || '(không có phủ định)',
        context: `Dòng ${i + 1}: "${l1.slice(0, 120)}" vs "${l2.slice(0, 120)}"`,
      });
    }

    // 5. Uncertain markers [?]
    if (l1.includes('[?]') || l2.includes('[?]')) {
      diffs.push({
        kind: 'text',
        pass1: l1.slice(0, 140),
        pass2: l2.slice(0, 140),
        context: `Dòng ${i + 1}: có ký hiệu không chắc [?] cần đối chiếu ảnh gốc`,
      });
    }
  }

  return diffs;
}
