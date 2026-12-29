export const ALLOWED_DOCUMENT_SORTS = ['newest', 'views', 'downloads', 'title_asc'] as const;
export type DocumentSortKey = (typeof ALLOWED_DOCUMENT_SORTS)[number];

export const ALLOWED_FILE_TYPES = ['all', 'pdf', 'word', 'slide', 'sheet', 'image', 'other'] as const;
export type DocumentFileTypeFilter = (typeof ALLOWED_FILE_TYPES)[number];

export function normalizeDocumentSort(raw: string | null | undefined): DocumentSortKey {
  if (raw && (ALLOWED_DOCUMENT_SORTS as readonly string[]).includes(raw)) {
    return raw as DocumentSortKey;
  }
  return 'newest';
}

export function normalizeFileTypeFilter(raw: string | null | undefined): DocumentFileTypeFilter {
  if (raw && (ALLOWED_FILE_TYPES as readonly string[]).includes(raw)) {
    return raw as DocumentFileTypeFilter;
  }
  return 'all';
}

/**
 * Sanitizes user search keyword before interpolating into PostgREST .or() filter strings.
 * Removes PostgREST operator/grouping control chars and neutralizes LIKE wildcards.
 */
export function sanitizeSearchTerm(raw: string): string {
  return raw
    .trim()
    .slice(0, 120)
    .replace(/[,()%*_\\'";]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatDocumentSize(bytes: number | null | undefined): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
    return '—';
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getDocumentFormatLabel(
  fileName?: string | null,
  mimeType?: string | null
): string {
  const name = (fileName || '').toLowerCase().trim();
  const extMatch = name.match(/\.([a-z0-9]{1,8})$/);
  const ext = extMatch ? extMatch[1] : '';

  if (ext === 'pdf') return 'PDF';
  if (ext === 'docx') return 'DOCX';
  if (ext === 'doc') return 'DOC';
  if (ext === 'pptx') return 'PPTX';
  if (ext === 'ppt') return 'PPT';
  if (ext === 'xlsx') return 'XLSX';
  if (ext === 'xls') return 'XLS';
  if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) return 'IMG';
  if (['zip', 'rar', '7z'].includes(ext)) return 'ZIP';
  if (ext === 'txt') return 'TXT';

  const mime = (mimeType || '').toLowerCase();
  if (mime.includes('pdf')) return 'PDF';
  if (mime.includes('wordprocessingml')) return 'DOCX';
  if (mime.includes('msword')) return 'DOC';
  if (mime.includes('presentation') || mime.includes('powerpoint')) return 'PPTX';
  if (mime.includes('spreadsheet') || mime.includes('excel')) return 'XLSX';
  if (mime.startsWith('image/')) return 'IMG';
  if (mime.includes('zip') || mime.includes('compressed')) return 'ZIP';
  if (mime.includes('text/plain')) return 'TXT';

  return 'FILE';
}

export interface RecentlyViewedDoc {
  id: string;
  title: string;
  majorName: string;
  formatLabel: string;
  sizeLabel: string;
  viewedAt: number;
}

export const RECENTLY_VIEWED_STORAGE_KEY = 'hup_corner_recently_viewed_docs';
const MAX_RECENTLY_VIEWED = 6;

export function getRecentlyViewedDocuments(): RecentlyViewedDoc[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENTLY_VIEWED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentlyViewedDoc =>
        item &&
        typeof item.id === 'string' &&
        typeof item.title === 'string'
    );
  } catch {
    return [];
  }
}

export function recordRecentlyViewedDocument(doc: {
  id: string;
  title: string;
  majorName?: string | null;
  fileName?: string | null;
  mimeType?: string | null;
  fileSize?: number | null;
}): void {
  if (typeof window === 'undefined' || !doc.id) return;
  try {
    const current = getRecentlyViewedDocuments().filter((item) => item.id !== doc.id);
    const entry: RecentlyViewedDoc = {
      id: doc.id,
      title: doc.title,
      majorName: doc.majorName?.trim() || 'Khác',
      formatLabel: getDocumentFormatLabel(doc.fileName, doc.mimeType),
      sizeLabel: formatDocumentSize(doc.fileSize),
      viewedAt: Date.now(),
    };
    const next = [entry, ...current].slice(0, MAX_RECENTLY_VIEWED);
    localStorage.setItem(RECENTLY_VIEWED_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

export function clearRecentlyViewedDocuments(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(RECENTLY_VIEWED_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Filters out deleted / unapproved document IDs from browser localStorage
 * so "Xem gần đây" never links to removed documents (404).
 */
export function pruneRecentlyViewedDocuments(validIds: Iterable<string>): RecentlyViewedDoc[] {
  const validSet = new Set(validIds);
  const current = getRecentlyViewedDocuments();
  const pruned = current.filter((item) => validSet.has(item.id));
  if (typeof window !== 'undefined') {
    try {
      if (pruned.length === 0) {
        localStorage.removeItem(RECENTLY_VIEWED_STORAGE_KEY);
      } else if (pruned.length !== current.length) {
        localStorage.setItem(RECENTLY_VIEWED_STORAGE_KEY, JSON.stringify(pruned));
      }
    } catch {
      // ignore storage errors
    }
  }
  return pruned;
}
