/**
 * Strict allow-list HTML sanitizer and validator for Course Review Rich Text.
 * Zero external dependencies. Strips ALL attributes and disallowed tags so XSS is impossible.
 */

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'h2',
  'h3',
  'ul',
  'ol',
  'li',
  'blockquote',
]);

const VOID_TAGS = new Set(['br']);

// Tags whose entire inner content must be removed (not just unwrapped)
const DROP_CONTENT_TAGS = ['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'noscript', 'template'];

export function sanitizeRichTextHtml(rawHtml: string): string {
  if (typeof rawHtml !== 'string') return '';

  let cleaned = rawHtml.slice(0, 60000);

  // 1. Remove HTML comments
  cleaned = cleaned.replace(/<!--[\s\S]*?-->/g, '');

  // 2. Drop dangerous tags together with their inner content
  for (const tag of DROP_CONTENT_TAGS) {
    const pairRe = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
    const singleRe = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    cleaned = cleaned.replace(pairRe, '').replace(singleRe, '');
  }

  // 3. Normalize common editor tags: <div> -> <p>, <h1>/<h4> -> <h3>
  cleaned = cleaned
    .replace(/<(\/?)div\b[^>]*>/gi, '<$1p>')
    .replace(/<(\/?)h1\b[^>]*>/gi, '<$1h2>')
    .replace(/<(\/?)h[4-6]\b[^>]*>/gi, '<$1h3>');

  // 4. Tokenize tags and enforce strict allow-list with ZERO attributes
  const openStack: string[] = [];
  const tokenRe = /<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*\/?>/g;
  let result = '';
  let lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(cleaned)) !== null) {
    // Append text before tag (escape stray '<' or '>' in text nodes)
    const textChunk = cleaned.slice(lastIndex, match.index);
    result += textChunk.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    lastIndex = tokenRe.lastIndex;

    const fullTag = match[0];
    const tagName = match[1].toLowerCase();
    const isClosing = fullTag.startsWith('</');

    if (!ALLOWED_TAGS.has(tagName)) {
      continue;
    }

    if (VOID_TAGS.has(tagName)) {
      if (!isClosing) {
        result += `<${tagName}>`;
      }
      continue;
    }

    if (!isClosing) {
      openStack.push(tagName);
      result += `<${tagName}>`;
    } else {
      // Close matching tag if currently open on stack
      const idx = openStack.lastIndexOf(tagName);
      if (idx !== -1) {
        for (let i = openStack.length - 1; i >= idx; i--) {
          result += `</${openStack.pop()}>`;
        }
      }
    }
  }

  // Remaining trailing text
  if (lastIndex < cleaned.length) {
    result += cleaned.slice(lastIndex).replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // Close any unclosed allowed tags in LIFO order
  while (openStack.length > 0) {
    result += `</${openStack.pop()}>`;
  }

  // Trim empty paragraphs at edges and excessive consecutive <br>
  result = result
    .replace(/(<br>){3,}/gi, '<br><br>')
    .replace(/^(?:<p>(?:<br>|\s|&nbsp;)*<\/p>)+/gi, '')
    .replace(/(?:<p>(?:<br>|\s|&nbsp;)*<\/p>)+$/gi, '')
    .trim();

  return result;
}

export function extractPlainTextFromHtml(html: string): string {
  return html
    .replace(/<(?:br|\/?(?:p|li|h2|h3|blockquote))>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{2,}/g, '\n')
    .trim();
}

export function isValidCourseAcademicYear(value: string): boolean {
  const m = value.trim().match(/^(\d{4})-(\d{4})$/);
  if (!m) return false;
  const start = Number(m[1]);
  const end = Number(m[2]);
  return start >= 2000 && end <= 2100 && end === start + 1;
}

export const COURSE_SEMESTERS = [
  { value: 'HK1', label: 'Học kỳ 1' },
  { value: 'HK2', label: 'Học kỳ 2' },
  { value: 'HK_HE', label: 'Học kỳ hè' },
] as const;

export type CourseSemesterKey = (typeof COURSE_SEMESTERS)[number]['value'];

export function getSemesterLabel(semester: string): string {
  const found = COURSE_SEMESTERS.find((s) => s.value === semester);
  return found ? found.label : semester;
}

export const COURSE_REVIEW_REPORT_REASONS = [
  { value: 'INAPPROPRIATE_LANGUAGE', label: 'Ngôn ngữ thiếu văn minh, thô tục' },
  { value: 'PERSONAL_ATTACK', label: 'Xúc phạm, công kích cá nhân / giảng viên' },
  { value: 'FALSE_INFO', label: 'Thông tin sai sự thật, gây hiểu nhầm' },
  { value: 'SPAM', label: 'Spam, quảng cáo hoặc nội dung không liên quan' },
  { value: 'OTHER', label: 'Lý do khác' },
] as const;

export type CourseReviewReportReason = (typeof COURSE_REVIEW_REPORT_REASONS)[number]['value'];
