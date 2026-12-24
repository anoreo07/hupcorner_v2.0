import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDocumentSize,
  getDocumentFormatLabel,
  normalizeDocumentSort,
  normalizeFileTypeFilter,
  sanitizeSearchTerm,
} from '../src/lib/document-format';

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
