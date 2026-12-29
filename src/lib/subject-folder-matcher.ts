import type { DocumentType, Subject } from '../types/database';

export const ALLOWED_BULK_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.jpg',
  '.jpeg',
  '.png',
  '.mp4',
  '.mp3',
]);

export const MAX_BULK_FILE_SIZE = 500 * 1024 * 1024; // 500 MB

export function normalizeMatchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[–—−]/g, '-')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Canonical key for grouping duplicate subject rows that share the same name
 * across different legacy course codes (e.g., Bào chế HDA0101143 & HHA0101123).
 */
export function normalizeSubjectNameKey(name: string): string {
  return normalizeMatchText(name)
    .replace(/\s*-\s*/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Deduplicates subjects by normalized name so every subject appears exactly once.
 * Picks a deterministic canonical row (preferring DHA... first, then lowest code/id)
 * and sorts alphabetically in Vietnamese.
 */
export function deduplicateSubjectsByName(subjects: Subject[]): Subject[] {
  const groups = new Map<string, Subject[]>();
  for (const s of subjects) {
    const key = normalizeSubjectNameKey(s.name || '');
    if (!key) continue;
    const arr = groups.get(key) || [];
    arr.push(s);
    groups.set(key, arr);
  }

  const unique: Subject[] = [];
  for (const group of groups.values()) {
    const sorted = [...group].sort((a, b) => {
      const aDha = (a.code || '').toUpperCase().startsWith('DHA') ? 0 : 1;
      const bDha = (b.code || '').toUpperCase().startsWith('DHA') ? 0 : 1;
      if (aDha !== bDha) return aDha - bDha;
      const codeCmp = (a.code || '').localeCompare(b.code || '');
      if (codeCmp !== 0) return codeCmp;
      return a.id.localeCompare(b.id);
    });
    unique.push(sorted[0]);
  }

  return unique.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

export interface FolderSubjectMatchResult {
  status: 'matched' | 'unmatched';
  confidence: 'exact_name' | 'contains_name' | 'none';
  subject: Subject | null;
  candidates: Subject[];
  parsedFolderName: string;
  warning?: string;
}

function containsWholePhrase(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, 'u');
  return re.test(haystack);
}

/**
 * Matches a picked folder name against unique database subjects purely by subject name.
 * Examples:
 * - "Bào chế" -> matches "Bào chế"
 * - "Chủ nghĩa xã hội khoa học" -> matches "Chủ nghĩa xã hội khoa học"
 * - "Chủ nghĩa xã hội khoa học - DHA0812052" -> also matches "Chủ nghĩa xã hội khoa học"
 */
export function matchFolderNameToSubject(
  folderName: string,
  subjects: Subject[]
): FolderSubjectMatchResult {
  const cleanedFolder = folderName.normalize('NFC').trim();
  const uniqueSubjects = deduplicateSubjectsByName(subjects);

  if (!cleanedFolder || uniqueSubjects.length === 0) {
    return {
      status: 'unmatched',
      confidence: 'none',
      subject: null,
      candidates: [],
      parsedFolderName: cleanedFolder,
    };
  }

  const normFolder = normalizeSubjectNameKey(cleanedFolder);

  // 1. Exact normalized subject name match (case-insensitive & accent-insensitive)
  const exactMatch = uniqueSubjects.find(
    (s) => normalizeSubjectNameKey(s.name) === normFolder
  );
  if (exactMatch) {
    return {
      status: 'matched',
      confidence: 'exact_name',
      subject: exactMatch,
      candidates: [exactMatch],
      parsedFolderName: cleanedFolder,
    };
  }

  // 2. Folder name with optional trailing suffix like "Tên môn - Ghi chú" or "Tên môn (K77)"
  const strippedFolder = normalizeSubjectNameKey(
    cleanedFolder
      .replace(/\s*[\(\[].*?[\)\]]\s*/g, ' ')
      .replace(/\s+[-–—_]\s+[A-Za-z0-9\s]+$/, '')
  );
  if (strippedFolder && strippedFolder !== normFolder) {
    const strippedMatch = uniqueSubjects.find(
      (s) => normalizeSubjectNameKey(s.name) === strippedFolder
    );
    if (strippedMatch) {
      return {
        status: 'matched',
        confidence: 'exact_name',
        subject: strippedMatch,
        candidates: [strippedMatch],
        parsedFolderName: cleanedFolder,
      };
    }
  }

  // 3. Whole-phrase containment: folder name contains a unique subject's full name
  //    (longest subject name first so "Hóa hữu cơ 2" wins over "Hóa hữu cơ")
  const phraseMatches = uniqueSubjects
    .filter((s) => {
      const sNorm = normalizeSubjectNameKey(s.name);
      return sNorm.length >= 3 && containsWholePhrase(normFolder, sNorm);
    })
    .sort((a, b) => normalizeSubjectNameKey(b.name).length - normalizeSubjectNameKey(a.name).length);

  if (phraseMatches.length > 0) {
    const winner = phraseMatches[0];
    return {
      status: 'matched',
      confidence: 'contains_name',
      subject: winner,
      candidates: phraseMatches.slice(0, 5),
      parsedFolderName: cleanedFolder,
    };
  }

  return {
    status: 'unmatched',
    confidence: 'none',
    subject: null,
    candidates: [],
    parsedFolderName: cleanedFolder,
    warning: `Không tìm thấy môn học khớp với tên thư mục "${cleanedFolder}". Hãy đặt tên thư mục trùng với tên môn học hoặc chọn thủ công bên dưới.`,
  };
}

/**
 * Skips OS metadata / hidden / Office temporary lock files inside picked directories.
 */
export function isIgnoredSystemFile(fileName: string, relativePath = ''): boolean {
  const base = fileName.trim();
  if (!base) return true;
  if (
    base.startsWith('.') ||
    base.startsWith('~$') ||
    base === 'Thumbs.db' ||
    base === 'desktop.ini' ||
    base === '.DS_Store'
  ) {
    return true;
  }
  if (relativePath.split('/').some((seg) => seg === '__MACOSX' || seg.startsWith('.'))) {
    return true;
  }
  return false;
}

export function validateBulkFile(file: {
  name: string;
  size: number;
}): { valid: boolean; reason?: string } {
  if (file.size <= 0) {
    return { valid: false, reason: 'Tệp rỗng (0 byte)' };
  }
  if (file.size > MAX_BULK_FILE_SIZE) {
    return {
      valid: false,
      reason: `Vượt giới hạn 500 MB (${(file.size / (1024 * 1024)).toFixed(1)} MB)`,
    };
  }
  const lastDot = file.name.lastIndexOf('.');
  const ext = lastDot > 0 ? file.name.slice(lastDot).toLowerCase() : '';
  if (!ext || !ALLOWED_BULK_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      reason: `Định dạng không hỗ trợ (${ext || 'không rõ'})`,
    };
  }
  return { valid: true };
}

export function buildCleanTitleFromFileName(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function inferDocumentTypeFromPath(
  relativePath: string,
  fallback: DocumentType = 'OTHER'
): DocumentType {
  const norm = normalizeMatchText(relativePath);
  if (/\b(de thi|thi giua ky|thi cuoi ky|kiem tra|exam|test|dap an|giai de)\b/.test(norm)) {
    return 'EXAM';
  }
  if (/\b(slide|bai giang|lecture|powerpoint|ppt)\b/.test(norm)) {
    return 'SLIDE';
  }
  if (/\b(giao trinh|sach|textbook|book)\b/.test(norm)) {
    return 'TEXTBOOK';
  }
  if (/\b(de cuong|outline|on tap|tom tat|tong hop)\b/.test(norm)) {
    return 'OUTLINE';
  }
  return fallback;
}

export interface FolderGroupingInputFile {
  name: string;
  size: number;
  relativePath: string;
}

export interface FolderGroupPlan<T extends FolderGroupingInputFile = FolderGroupingInputFile> {
  folderName: string;
  match: FolderSubjectMatchResult;
  validFiles: T[];
  skippedFiles: Array<{ file: T; reason: string }>;
}

/**
 * Groups picked directory files into one or more subject folder plans by subject name:
 * - Single subject folder (e.g., "Bào chế/de_thi.pdf") -> grouped into that single subject.
 * - Parent container folder with multiple subject folders (e.g., "TaiLieu/Bào chế/a.pdf", "TaiLieu/Hóa sinh/b.pdf")
 *   -> split automatically by each child folder!
 */
export function buildFolderUploadPlans<T extends FolderGroupingInputFile>(
  files: T[],
  subjects: Subject[]
): FolderGroupPlan<T>[] {
  const uniqueSubjects = deduplicateSubjectsByName(subjects);
  const nonSystemFiles = files.filter((f) => !isIgnoredSystemFile(f.name, f.relativePath));
  if (nonSystemFiles.length === 0) return [];

  const firstRel = nonSystemFiles[0].relativePath || nonSystemFiles[0].name;
  const rootFolder = firstRel.includes('/') ? firstRel.split('/')[0] : firstRel;
  const rootMatch = matchFolderNameToSubject(rootFolder, uniqueSubjects);

  const childFolderNames = new Set<string>();
  for (const f of nonSystemFiles) {
    const parts = (f.relativePath || f.name).split('/');
    if (parts.length >= 3) {
      childFolderNames.add(parts[1]);
    }
  }

  const matchedChildFolders = Array.from(childFolderNames).filter(
    (name) => matchFolderNameToSubject(name, uniqueSubjects).status === 'matched'
  );

  if (rootMatch.status === 'unmatched' && matchedChildFolders.length > 0) {
    const byChild = new Map<string, T[]>();
    for (const f of nonSystemFiles) {
      const parts = (f.relativePath || f.name).split('/');
      const key = parts.length >= 3 ? parts[1] : rootFolder;
      const arr = byChild.get(key) || [];
      arr.push(f);
      byChild.set(key, arr);
    }

    const plans: FolderGroupPlan<T>[] = [];
    for (const [folderName, folderFiles] of byChild.entries()) {
      const validFiles: T[] = [];
      const skippedFiles: Array<{ file: T; reason: string }> = [];
      for (const f of folderFiles) {
        const check = validateBulkFile(f);
        if (check.valid) validFiles.push(f);
        else skippedFiles.push({ file: f, reason: check.reason || 'Không hợp lệ' });
      }
      plans.push({
        folderName,
        match: matchFolderNameToSubject(folderName, uniqueSubjects),
        validFiles,
        skippedFiles,
      });
    }
    return plans;
  }

  const validFiles: T[] = [];
  const skippedFiles: Array<{ file: T; reason: string }> = [];
  for (const f of nonSystemFiles) {
    const check = validateBulkFile(f);
    if (check.valid) validFiles.push(f);
    else skippedFiles.push({ file: f, reason: check.reason || 'Không hợp lệ' });
  }

  return [
    {
      folderName: rootFolder,
      match: rootMatch,
      validFiles,
      skippedFiles,
    },
  ];
}
