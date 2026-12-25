import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractPlainTextFromHtml,
  isValidCourseAcademicYear,
  sanitizeRichTextHtml,
} from '../src/lib/rich-text';

test('sanitizeRichTextHtml: giữ lại định dạng cơ bản hợp lệ và xóa toàn bộ thuộc tính', () => {
  const input =
    '<h3 class="evil" style="color:red">Kinh nghiệm học</h3><p onclick="alert(1)">Học <strong>kỹ</strong> <em>slide</em> và <u>làm đề</u>.</p><ul><li>Giữa kỳ: trắc nghiệm</li><li>Cuối kỳ: tự luận</li></ul>';
  const out = sanitizeRichTextHtml(input);
  assert.equal(
    out,
    '<h3>Kinh nghiệm học</h3><p>Học <strong>kỹ</strong> <em>slide</em> và <u>làm đề</u>.</p><ul><li>Giữa kỳ: trắc nghiệm</li><li>Cuối kỳ: tự luận</li></ul>'
  );
});

test('sanitizeRichTextHtml: loại bỏ hoàn toàn các vector XSS phổ biến', () => {
  const xss =
    '<p>Bình thường</p><script>alert("xss")</script><img src=x onerror="alert(1)"><svg onload="alert(2)"><path d="M0 0"/></svg><a href="javascript:alert(3)">click</a><iframe src="https://evil.com">x</iframe>';
  const out = sanitizeRichTextHtml(xss);
  assert.ok(!out.includes('<script'));
  assert.ok(!out.includes('onerror'));
  assert.ok(!out.includes('onload'));
  assert.ok(!out.includes('javascript:'));
  assert.ok(!out.includes('<iframe'));
  assert.ok(!out.includes('<img'));
  assert.ok(!out.includes('<svg'));
  assert.ok(out.includes('<p>Bình thường</p>'));
  assert.ok(out.includes('click'));
});

test('sanitizeRichTextHtml: tự đóng thẻ mở thiếu và chuyển div thành p', () => {
  const broken = '<div><strong>Nhớ ôn tập kỹ<div>Dòng 2</div>';
  const out = sanitizeRichTextHtml(broken);
  assert.equal(out, '<p><strong>Nhớ ôn tập kỹ<p>Dòng 2</p></strong></p>');
  assert.equal(extractPlainTextFromHtml(out), 'Nhớ ôn tập kỹ\nDòng 2');
});

test('isValidCourseAcademicYear: chấp nhận năm học liên tiếp hợp lệ và từ chối sai định dạng', () => {
  assert.equal(isValidCourseAcademicYear('2025-2026'), true);
  assert.equal(isValidCourseAcademicYear('2024-2025'), true);
  assert.equal(isValidCourseAcademicYear('2025-2027'), false);
  assert.equal(isValidCourseAcademicYear('2026-2025'), false);
  assert.equal(isValidCourseAcademicYear('2025/2026'), false);
  assert.equal(isValidCourseAcademicYear('abc'), false);
});
