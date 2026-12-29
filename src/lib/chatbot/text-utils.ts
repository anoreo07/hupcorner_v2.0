/**
 * Vietnamese text normalization, unaccenting, synonym expansion, and metadata parsing
 * for HUP Corner RAG Policy Chatbot (Section 4).
 */

export function normalizeUnicodeNFC(input: string): string {
  return input
    .normalize('NFC')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function stripVietnameseAccents(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFC');
}

export function normalizeForSearch(input: string): string {
  return stripVietnameseAccents(normalizeUnicodeNFC(input))
    .toLowerCase()
    .replace(/[–—−]/g, '-')
    .replace(/[^\p{L}\p{N}\s.,/%-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeForQuoteMatch(input: string): string {
  return normalizeUnicodeNFC(input)
    .toLowerCase()
    .replace(/[“”„‟]/g, '"')
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[–—−]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeCacheKey(question: string): string {
  return normalizeForSearch(question)
    .replace(/[.,?!:;]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Bidirectional synonym groups required by Section 4 of the spec.
 * Stored in unaccented lowercase so matching works for both accented and unaccented queries.
 */
export const HUP_SYNONYM_GROUPS: ReadonlyArray<readonly string[]> = [
  ['sv', 'sinh vien'],
  ['hp', 'hoc phan', 'mon hoc'],
  ['gpa', 'diem trung binh tich luy', 'diem tich luy', 'tbtl', 'tbctl'],
  ['ktx', 'ky tuc xa', 'khu noi tru', 'noi tru'],
  ['drl', 'diem ren luyen', 'ket qua ren luyen', 'ket qua danh gia ren luyen', 'danh gia ren luyen', 'ren luyen'],
  ['hbkkht', 'hoc bong khuyen khich hoc tap', 'hoc bong khuyen khich'],
  ['kltn', 'khoa luan tot nghiep', 'khoa luan'],
  ['ltth', 'ly thuyet tong hop'],
  ['bao luu', 'nghi hoc tam thoi', 'tam nghi hoc'],
  ['duoi hoc', 'buoc thoi hoc', 'thoi hoc'],
  ['phuc tra', 'phuc khao'],
  [
    'diem qua trinh',
    'diem thanh phan',
    'diem kiem tra thuong xuyen',
    'diem kttx',
    'diem giua ky',
    'diem danh gia qua trinh',
  ],
  ['rot', 'truot', 'diem f', 'khong dat', 'hoc lai'],
  ['canh bao hoc vu', 'canh bao hoc tap', 'canh bao ket qua hoc tap'],
  ['qldt', 'phong quan ly dao tao', 'quan ly dao tao', 'phong dao tao'],
  ['dbcl&kt', 'dbclkt', 'phong dam bao chat luong va khao thi', 'phong khao thi', 'khao thi'],
  [
    'cthvsv-yt',
    'cthvsv',
    'phong cong tac hoc vien sinh vien y te',
    'phong cong tac hoc vien, sinh vien - y te',
    'phong quan ly sinh vien',
    'cong tac sinh vien',
  ],
  ['tckt', 'phong tai chinh ke toan', 'tai chinh ke toan'],
  ['chuan dau ra tieng anh', 'chuan ngoai ngu', 'ielts', 'toefl', 'vstep', 'chung chi tieng anh'],
  ['gdqp-an', 'gdqp', 'giao duc quoc phong an ninh', 'quoc phong'],
  ['gdtc', 'giao duc the chat', 'the chat'],
  ['hoan thi', 'vang thi co ly do', 'xin hoan thi', 'om thi'],
  ['thi lai', 'thi ky phu', 'thi lan 2'],
  ['thuc tap bu', 'hoc bu thuc tap', 'nghi thuc tap'],
  ['giay xac nhan sinh vien', 'xac nhan sinh vien', 'giay chung nhan sinh vien'],
  ['tan sinh vien tai nang', 'hoc bong tan sinh vien', 'hoc sinh gioi quoc gia'],
  ['chuyen nganh', 'chuyen chuong trinh dao tao', 'chuyen ctdt'],
  ['ctdt', 'chuong trinh dao tao'],
  ['hoc toi da', 'thoi gian toi da', 'thoi gian dao tao', 'thoi gian khoa hoc'],
  ['nganh duoc', 'duoc si', 'duoc hoc'],
  ['dinh chi thi', 'canh cao', 'khien trach', 'vi pham quy che thi', 'mang dien thoai'],
];

const STOPWORDS = new Set([
  'la',
  'gi',
  'nao',
  'bao',
  'nhieu',
  'nhu',
  'the',
  'co',
  'duoc',
  'khong',
  'cho',
  'em',
  'toi',
  'minh',
  'ban',
  'cua',
  'va',
  'voi',
  've',
  'khi',
  'thi',
  'bi',
  'phai',
  'can',
  'hoi',
  'xin',
  'trong',
  'mot',
  'cac',
  'nhung',
  'o',
  'tai',
  'den',
  'tu',
  'theo',
  'a',
  'nhi',
  'nhe',
  'voi',
  'sao',
  'hay',
]);

export function tokenizeForSearch(input: string): string[] {
  const norm = normalizeForSearch(input);
  if (!norm) return [];
  return norm
    .split(/[\s,;/()]+/)
    .map((t) => t.replace(/^[.-]+|[.-]+$/g, ''))
    .filter((t) => t.length >= 1 && !STOPWORDS.has(t));
}

export interface ExpandedQuery {
  normalized: string;
  tokens: string[];
  expandedTerms: string[];
  matchedSynonyms: string[];
}

export function expandQueryWithSynonyms(query: string): ExpandedQuery {
  const normalized = normalizeForSearch(query);
  const baseTokens = tokenizeForSearch(query);
  const expanded = new Set<string>(baseTokens);
  const matchedSynonyms: string[] = [];

  for (const group of HUP_SYNONYM_GROUPS) {
    let groupMatched = false;
    for (const term of group) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(^|[\\s,;/()-])${escaped}($|[\\s,;/()-])`, 'i');
      if (regex.test(normalized)) {
        groupMatched = true;
        break;
      }
    }
    if (groupMatched) {
      for (const term of group) {
        matchedSynonyms.push(term);
        for (const tok of tokenizeForSearch(term)) {
          expanded.add(tok);
        }
      }
    }
  }

  return {
    normalized,
    tokens: baseTokens,
    expandedTerms: Array.from(expanded),
    matchedSynonyms: Array.from(new Set(matchedSynonyms)),
  };
}

export interface MetadataFilter {
  requestedArticle: number | null;
  requestedDecisionNumbers: string[];
  mentionsQuyCheDaoTao: boolean;
}

const KNOWN_DECISION_NUMBERS = [
  '537',
  '728',
  '1512',
  '976',
  '811',
  '829',
  '1389',
  '320',
  '321',
  '481',
  '894',
  '865',
  '875',
  '738',
];

export function extractMetadataFilters(query: string): MetadataFilter {
  const norm = normalizeForSearch(query);

  let requestedArticle: number | null = null;
  const articleMatch = norm.match(/\bdieu\s+(\d{1,3})\b/i);
  if (articleMatch) {
    const parsed = Number.parseInt(articleMatch[1], 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      requestedArticle = parsed;
    }
  }

  const requestedDecisionNumbers: string[] = [];
  for (const num of KNOWN_DECISION_NUMBERS) {
    const re = new RegExp(`\\b(qd|quyet dinh|so)?\\s*${num}(/qd-dhn|/20\\d{2})?\\b`, 'i');
    if (re.test(norm)) {
      requestedDecisionNumbers.push(num);
    }
  }

  const mentionsQuyCheDaoTao =
    /\bquy che dao tao\b/i.test(norm) || requestedDecisionNumbers.includes('537');

  return {
    requestedArticle,
    requestedDecisionNumbers,
    mentionsQuyCheDaoTao,
  };
}

/**
 * Normalizes numbers for citation verification (Section 7.2 rule 3):
 * treats "1,4" and "1.4" as identical, strips thousands separators in Vietnamese ("100.000" -> "100000").
 */
export function extractNormalizedNumbers(text: string): string[] {
  const found = new Set<string>();
  const cleaned = normalizeUnicodeNFC(text);

  // Match dates like 31/7/2026 or 16/11/2026 or 10/10
  for (const m of cleaned.matchAll(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/g)) {
    const d = String(Number.parseInt(m[1], 10));
    const mo = String(Number.parseInt(m[2], 10));
    if (m[3]) {
      found.add(`${d}/${mo}/${m[3]}`);
      found.add(d);
      found.add(mo);
      found.add(m[3]);
    } else {
      found.add(`${d}/${mo}`);
      found.add(d);
      found.add(mo);
    }
  }

  // Match Vietnamese thousands like 100.000 or 80.000
  for (const m of cleaned.matchAll(/\b(\d{1,3}(?:\.\d{3})+)\b/g)) {
    found.add(m[1].replace(/\./g, ''));
  }

  // Match decimals / integers / percentages (e.g., 1,4 | 1.4 | 05 | 25% | 58)
  for (const m of cleaned.matchAll(/\b(\d+(?:[.,]\d+)?)\s*(%?)/g)) {
    const rawNum = m[1];
    // Skip thousands-dot pattern already handled above when matched as part of 100.000
    if (/^\d{1,3}\.\d{3}$/.test(rawNum)) {
      found.add(rawNum.replace(/\./g, ''));
    }
    const dotNum = rawNum.replace(',', '.');
    const numericVal = Number.parseFloat(dotNum);
    if (Number.isFinite(numericVal)) {
      const canonical = String(numericVal);
      found.add(canonical);
      if (m[2] === '%') {
        found.add(`${canonical}%`);
      }
    }
  }

  return Array.from(found);
}

const FOLLOW_UP_PATTERN =
  /^(the con|vay con|con |vay neu|the neu|nhu vay|cu the hon|chi tiet hon|truong hop|neu vay|vay thi|the thi|bao nhieu|mat phi|thoi han|can giay to)/i;

export function isFollowUpQuestion(question: string): boolean {
  const norm = normalizeForSearch(question);
  if (!norm) return false;
  if (FOLLOW_UP_PATTERN.test(norm)) return true;
  // Very short contextual questions like "năm 3 thì sao?" or "còn khóa 2026?"
  const words = norm.split(' ').filter(Boolean);
  if (words.length <= 6 && /\b(con|thi sao|the nao|bao nhieu|duoc khong)\b/i.test(norm)) {
    return true;
  }
  return false;
}

/**
 * Appends previous question to search query purely in code (zero LLM calls — Section 4).
 */
export function buildSearchQueryWithHistory(
  currentQuestion: string,
  previousUserQuestion?: string | null
): { effectiveQuery: string; isFollowUp: boolean } {
  const cleanCurrent = normalizeUnicodeNFC(currentQuestion);
  if (!previousUserQuestion || !previousUserQuestion.trim()) {
    return { effectiveQuery: cleanCurrent, isFollowUp: false };
  }
  if (isFollowUpQuestion(cleanCurrent)) {
    const cleanPrev = normalizeUnicodeNFC(previousUserQuestion);
    return {
      effectiveQuery: `${cleanPrev} ${cleanCurrent}`,
      isFollowUp: true,
    };
  }
  return { effectiveQuery: cleanCurrent, isFollowUp: false };
}

export function estimateTokenCount(text: string): number {
  // Vietnamese UTF-8 text averages ~3.5 characters per token
  return Math.ceil(text.length / 3.5);
}
