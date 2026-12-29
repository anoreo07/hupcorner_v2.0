import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDocumentSize,
  getDocumentFormatLabel,
  normalizeDocumentSort,
  normalizeFileTypeFilter,
  sanitizeSearchTerm,
} from '../src/lib/document-format';
import {
  buildCleanTitleFromFileName,
  buildFolderUploadPlans,
  inferDocumentTypeFromPath,
  isIgnoredSystemFile,
  matchFolderNameToSubject,
} from '../src/lib/subject-folder-matcher';
import type { Subject } from '../src/types/database';

test('formatDocumentSize: hiển thị KB cho tệp nhỏ, MB cho tệp lớn, — khi thiếu dung lượng', () => {
  assert.equal(formatDocumentSize(null), '—');
  assert.equal(formatDocumentSize(undefined), '—');
  assert.equal(formatDocumentSize(0), '—');
  assert.equal(formatDocumentSize(512), '512 B');
  assert.equal(formatDocumentSize(24 * 1024), '24 KB');
  assert.equal(formatDocumentSize(42000), '41 KB');
  assert.equal(formatDocumentSize(1.5 * 1024 * 1024), '1.5 MB');
});

test('getDocumentFormatLabel: nhận diện đúng định dạng từ tên file và mime_type', () => {
  assert.equal(getDocumentFormatLabel('de-thi.pdf', 'application/pdf'), 'PDF');
  assert.equal(getDocumentFormatLabel('bai-giang.docx', null), 'DOCX');
  assert.equal(getDocumentFormatLabel('slide.pptx', 'application/octet-stream'), 'PPTX');
  assert.equal(getDocumentFormatLabel('bang-diem.xlsx', null), 'XLSX');
  assert.equal(getDocumentFormatLabel('anh-de.jpg', 'image/jpeg'), 'IMG');
  assert.equal(getDocumentFormatLabel('tai-lieu.zip', 'application/zip'), 'ZIP');
  assert.equal(getDocumentFormatLabel('', 'application/msword'), 'DOC');
  assert.equal(getDocumentFormatLabel('', ''), 'FILE');
});

test('sanitizeSearchTerm & sort/fileType allow-lists chặn ký tự điều khiển PostgREST', () => {
  assert.equal(sanitizeSearchTerm('  Dược lý (1), %test*_\\  '), 'Dược lý 1 test');
  assert.equal(sanitizeSearchTerm("title.ilike.%a%,id.eq.1"), 'title.ilike. a id.eq.1');

  assert.equal(normalizeDocumentSort('views'), 'views');
  assert.equal(normalizeDocumentSort('downloads'), 'downloads');
  assert.equal(normalizeDocumentSort('title_asc'), 'title_asc');
  assert.equal(normalizeDocumentSort('DROP TABLE'), 'newest');
  assert.equal(normalizeDocumentSort(null), 'newest');

  assert.equal(normalizeFileTypeFilter('pdf'), 'pdf');
  assert.equal(normalizeFileTypeFilter('invalid'), 'all');
});

test('matchFolderNameToSubject & buildFolderUploadPlans: khớp đúng tên môn + mã môn, phân biệt môn trùng tên, hỗ trợ thư mục con và bỏ tệp hệ thống', () => {
  const subjects: Subject[] = [
    {
      id: 'sub-1',
      name: 'Chủ nghĩa xã hội khoa học',
      code: 'DHA0812052',
      major_id: 'maj-dh',
      credits: 2,
      theory_hours: 30,
      practice_hours: 0,
      exercise_hours: 0,
      seminar_hours: 0,
      created_at: '',
    },
    {
      id: 'sub-2',
      name: 'Chủ nghĩa xã hội khoa học',
      code: 'HDA0812052',
      major_id: 'maj-hd',
      credits: 2,
      theory_hours: 30,
      practice_hours: 0,
      exercise_hours: 0,
      seminar_hours: 0,
      created_at: '',
    },
    {
      id: 'sub-3',
      name: 'Dược lý 1',
      code: 'DHA0507113',
      major_id: 'maj-dh',
      credits: 3,
      theory_hours: 30,
      practice_hours: 15,
      exercise_hours: 0,
      seminar_hours: 0,
      created_at: '',
    },
  ];

  // Exact name + code disambiguates duplicate subject names across majors
  const m1 = matchFolderNameToSubject('Chủ nghĩa xã hội khoa học - DHA0812052', subjects);
  assert.equal(m1.status, 'matched');
  assert.equal(m1.confidence, 'exact_name_and_code');
  assert.equal(m1.subject?.id, 'sub-1');

  const m2 = matchFolderNameToSubject('Chu nghia xa hoi khoa hoc - hda0812052', subjects);
  assert.equal(m2.status, 'matched');
  assert.equal(m2.subject?.id, 'sub-2');

  // Duplicate name WITHOUT code -> flagged as ambiguous (never guesses wrong major!)
  const mAmb = matchFolderNameToSubject('Chủ nghĩa xã hội khoa học', subjects);
  assert.equal(mAmb.status, 'ambiguous');
  assert.equal(mAmb.candidates.length, 2);

  // Unique subject name without code -> matched cleanly
  const mUnique = matchFolderNameToSubject('Dược lý 1', subjects);
  assert.equal(mUnique.status, 'matched');
  assert.equal(mUnique.confidence, 'unique_name');
  assert.equal(mUnique.subject?.id, 'sub-3');

  // Single subject folder plan: skips .DS_Store / ~$lock and unsupported .zip, keeps nested valid files
  const singlePlans = buildFolderUploadPlans(
    [
      {
        name: 'De_thi_cuoi_ky_2025.pdf',
        size: 120_000,
        relativePath: 'Chủ nghĩa xã hội khoa học - DHA0812052/Đề thi/De_thi_cuoi_ky_2025.pdf',
      },
      {
        name: 'Slide_chuong_1.pptx',
        size: 500_000,
        relativePath: 'Chủ nghĩa xã hội khoa học - DHA0812052/Slide_chuong_1.pptx',
      },
      {
        name: '.DS_Store',
        size: 6148,
        relativePath: 'Chủ nghĩa xã hội khoa học - DHA0812052/.DS_Store',
      },
      {
        name: '~$temp.docx',
        size: 162,
        relativePath: 'Chủ nghĩa xã hội khoa học - DHA0812052/~$temp.docx',
      },
      {
        name: 'archive.zip',
        size: 50_000,
        relativePath: 'Chủ nghĩa xã hội khoa học - DHA0812052/archive.zip',
      },
    ],
    subjects
  );
  assert.equal(singlePlans.length, 1);
  assert.equal(singlePlans[0].match.subject?.code, 'DHA0812052');
  assert.equal(singlePlans[0].validFiles.length, 2);
  assert.equal(singlePlans[0].skippedFiles.length, 1);
  assert.equal(singlePlans[0].skippedFiles[0].file.name, 'archive.zip');

  // Multi-subject parent folder plan: splits into separate subject groups automatically
  const multiPlans = buildFolderUploadPlans(
    [
      {
        name: 'a.pdf',
        size: 1000,
        relativePath: 'Tai_lieu_Ky_1/Chủ nghĩa xã hội khoa học - DHA0812052/a.pdf',
      },
      {
        name: 'b.pdf',
        size: 2000,
        relativePath: 'Tai_lieu_Ky_1/Dược lý 1 - DHA0507113/b.pdf',
      },
    ],
    subjects
  );
  assert.equal(multiPlans.length, 2);
  assert.deepEqual(
    multiPlans.map((p) => p.match.subject?.code),
    ['DHA0812052', 'DHA0507113']
  );

  assert.equal(isIgnoredSystemFile('.DS_Store'), true);
  assert.equal(isIgnoredSystemFile('~$word.docx'), true);
  assert.equal(buildCleanTitleFromFileName('De_thi_giua_ky_2025.pdf'), 'De thi giua ky 2025');
  assert.equal(inferDocumentTypeFromPath('MonA/De_thi_2025.pdf', 'OTHER'), 'EXAM');
  assert.equal(inferDocumentTypeFromPath('MonA/Slide_bai_giang.pptx', 'OTHER'), 'SLIDE');
  assert.equal(inferDocumentTypeFromPath('MonA/Giao_trinh_chinh.pdf', 'OTHER'), 'TEXTBOOK');
  assert.equal(inferDocumentTypeFromPath('MonA/De_cuong_on_tap.docx', 'OTHER'), 'OUTLINE');
});
