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

export function normalizeSubjectCode(code: string): string {
  return code
    .normalize('NFC')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export interface FolderSubjectMatchResult {
  status: 'matched' | 'ambiguous' | 'unmatched';
  confidence: 'exact_name_and_code' | 'code_match' | 'unique_name' | 'none';
  subject: Subject | null;
  candidates: Subject[];
  parsedFolderName: string;
  warning?: string;
}

/**
 * Matches a picked folder name (e.g., "Chủ nghĩa xã hội khoa học - DHA0812052")
 * against the database subjects list.
 *
 * Priority:
 * 1. Exact subject.code token match (uniquely distinguishes subjects with duplicate names across majors).
 * 2. Unique exact normalized subject.name match (only when 1 subject has that name).
 * 3. Ambiguous list when name matches multiple subjects without a disambiguating code.
 */
export function matchFolderNameToSubject(
  folderName: string,
  subjects: Subject[]
): FolderSubjectMatchResult {
  const cleanedFolder = folderName.normalize('NFC').trim();
  if (!cleanedFolder || subjects.length === 0) {
    return {
      status: 'unmatched',
      confidence: 'none',
      subject: null,
      candidates: [],
      parsedFolderName: cleanedFolder,
    };
  }

  const upperFolder = cleanedFolder.toUpperCase();
  const normFolder = normalizeMatchText(cleanedFolder);

  // 1. Check exact subject.code match as a standalone alphanumeric token in folderName
  const codeMatches: Subject[] = [];
  for (const subject of subjects) {
    const code = normalizeSubjectCode(subject.code || '');
    if (code.length < 3) continue;
    const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^A-Z0-9])${escaped}($|[^A-Z0-9])`);
    if (re.test(upperFolder)) {
      codeMatches.push(subject);
    }
  }

  if (codeMatches.length > 0) {
    // Prefer longest code match first, then best name match if multiple codes somehow matched
    const sorted = [...codeMatches].sort((a, b) => {
      const aName = normalizeMatchText(a.name);
      const bName = normalizeMatchText(b.name);
      const aNameHit = aName && normFolder.includes(aName) ? 1 : 0;
      const bNameHit = bName && normFolder.includes(bName) ? 1 : 0;
      if (bNameHit !== aNameHit) return bNameHit - aNameHit;
      return normalizeSubjectCode(b.code).length - normalizeSubjectCode(a.code).length;
    });

    const winner = sorted[0];
    const winnerNameNorm = normalizeMatchText(winner.name);
    const codeNorm = normalizeMatchText(winner.code);

    // Extract the name portion by stripping the matched code & surrounding separators
    const namePart = normFolder
      .replace(new RegExp(`(^|\\s|-)${codeNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|\\s|-)`, 'g'), ' ')
      .replace(/^[\s-]+|[\s-]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    const nameMatches =
      !namePart ||
      namePart === winnerNameNorm ||
      winnerNameNorm.includes(namePart) ||
      namePart.includes(winnerNameNorm);

    return {
      status: 'matched',
      confidence: nameMatches ? 'exact_name_and_code' : 'code_match',
      subject: winner,
      candidates: sorted,
      parsedFolderName: cleanedFolder,
      warning: nameMatches
        ? undefined
        : `Khớp mã môn ${winner.code}, nhưng tên thư mục khác tên trong hệ thống ("${winner.name}"). Vui lòng kiểm tra lại trước khi tải lên.`,
    };
  }

  // 2. Fallback: exact normalized name match (ONLY unambiguous if exactly 1 subject has that name)
  const exactNameMatches = subjects.filter((s) => normalizeMatchText(s.name) === normFolder);
  if (exactNameMatches.length === 1) {
    return {
      status: 'matched',
      confidence: 'unique_name',
      subject: exactNameMatches[0],
      candidates: exactNameMatches,
      parsedFolderName: cleanedFolder,
    };
  }
  if (exactNameMatches.length > 1) {
    return {
      status: 'ambiguous',
      confidence: 'none',
      subject: null,
      candidates: exactNameMatches,
      parsedFolderName: cleanedFolder,
      warning: `Có ${exactNameMatches.length} môn trùng tên "${exactNameMatches[0].name}" (${exactNameMatches
        .map((s) => s.code)
        .join(', ')}). Hãy đặt tên thư mục kèm mã môn (VD: "${exactNameMatches[0].name} - ${exactNameMatches[0].code}") hoặc chọn đúng môn bên dưới.`,
    };
  }

  return {
    status: 'unmatched',
    confidence: 'none',
    subject: null,
    candidates: [],
    parsedFolderName: cleanedFolder,
    warning: `Không tìm thấy môn học khớp với tên thư mục "${cleanedFolder}". Đặt tên theo dạng "Tên môn học - Mã_môn" hoặc chọn thủ công bên dưới.`,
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
 * Groups picked directory files into one or more subject folder plans:
 * - If the picked root folder matches a subject (e.g., "Chủ nghĩa xã hội khoa học - DHA0812052/..."),
 *   all valid files inside (including nested subfolders) are grouped into that single subject folder.
 * - If the picked root folder is a container folder holding multiple subject folders
 *   (e.g., "HocKy1/MonA - CODE1/a.pdf", "HocKy1/MonB - CODE2/b.pdf"),
 *   splits automatically by each immediate child folder!
 */
export function buildFolderUploadPlans<T extends FolderGroupingInputFile>(
  files: T[],
  subjects: Subject[]
): FolderGroupPlan<T>[] {
  const nonSystemFiles = files.filter((f) => !isIgnoredSystemFile(f.name, f.relativePath));
  if (nonSystemFiles.length === 0) return [];

  const firstRel = nonSystemFiles[0].relativePath || nonSystemFiles[0].name;
  const rootFolder = firstRel.includes('/') ? firstRel.split('/')[0] : firstRel;
  const rootMatch = matchFolderNameToSubject(rootFolder, subjects);

  // Check if root folder itself matches a subject OR has files directly inside it without matching child subject folders
  const childFolderNames = new Set<string>();
  for (const f of nonSystemFiles) {
    const parts = (f.relativePath || f.name).split('/');
    if (parts.length >= 3) {
      childFolderNames.add(parts[1]);
    }
  }

  const matchedChildFolders = Array.from(childFolderNames).filter(
    (name) => matchFolderNameToSubject(name, subjects).status !== 'unmatched'
  );

  // Multi-subject parent container mode ONLY when root itself didn't match a subject
  // AND at least one child subfolder matched a subject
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
        match: matchFolderNameToSubject(folderName, subjects),
        validFiles,
        skippedFiles,
      });
    }
    return plans;
  }

  // Single subject folder mode (primary case)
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
