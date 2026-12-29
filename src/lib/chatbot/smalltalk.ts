import { normalizeUnicodeNFC, stripVietnameseAccents } from './text-utils';

export type SmallTalkCategory =
  | 'greeting'
  | 'thanks'
  | 'goodbye'
  | 'about_bot'
  | 'feedback_test';

export type SmallTalkResult =
  | {
      kind: 'pure_smalltalk';
      category: SmallTalkCategory;
      message: string;
      suggestedQuestions?: string[];
    }
  | {
      kind: 'stripped_prefix';
      category: SmallTalkCategory;
      remainingQuestion: string;
    }
  | { kind: 'none' };

const ROTATING_SUGGESTIONS = [
  'Ngành Dược được học tối đa mấy năm?',
  'Hạn phúc khảo bài thi kết thúc học phần là bao lâu?',
  'Học bổng loại Giỏi cần điều kiện gì và được bao nhiêu?',
  'Hạn đóng học phí học kỳ I và học kỳ II là khi nào?',
];

const TEMPLATES: Record<
  SmallTalkCategory,
  Array<{ message: string; withSuggestions: boolean }>
> = {
  greeting: [
    {
      message:
        'Chào bạn! Mình là trợ lý AI tra cứu quy định và thủ tục của Trường Đại học Dược Hà Nội. Bạn muốn hỏi về thi cử, học phí, học bổng hay cảnh báo học tập?',
      withSuggestions: true,
    },
    {
      message:
        'Xin chào bạn! Mình có thể giúp bạn tra nhanh quy chế đào tạo, phúc khảo, điểm rèn luyện và các thủ tục sinh viên HUP. Bạn đang cần tìm quy định nào?',
      withSuggestions: true,
    },
    {
      message:
        'Chào bạn nhé! Mình hỗ trợ tra cứu văn bản quy định chính thức của trường kèm trích dẫn nguồn. Bạn cứ chọn một gợi ý bên dưới hoặc nhập câu hỏi của mình nha.',
      withSuggestions: true,
    },
  ],
  thanks: [
    {
      message:
        'Không có gì đâu bạn! Nếu còn thắc mắc nào về quy định hay thủ tục của trường, cứ nhắn mình hỗ trợ tiếp nhé.',
      withSuggestions: false,
    },
    {
      message:
        'Rất vui được giúp bạn! Chúc bạn học tập thuận lợi, cần tra cứu thêm điều khoản nào cứ hỏi mình nha.',
      withSuggestions: false,
    },
    {
      message:
        'Cảm ơn bạn đã tin tưởng dùng HUP Corner! Khi nào cần kiểm tra quy chế hay thủ tục, bạn quay lại hỏi mình bất cứ lúc nào nhé.',
      withSuggestions: false,
    },
  ],
  goodbye: [
    {
      message:
        'Tạm biệt bạn nhé! Chúc bạn học tốt và đạt kết quả cao trong kỳ thi sắp tới.',
      withSuggestions: false,
    },
    {
      message:
        'Chào tạm biệt bạn! Chúc bạn có những buổi học thật hiệu quả, cần tra quy định cứ ghé lại hỏi mình nha.',
      withSuggestions: false,
    },
  ],
  about_bot: [
    {
      message:
        'Mình là trợ lý AI của HUP Corner hỗ trợ tra cứu quy định và thủ tục Trường Đại học Dược Hà Nội (không phải kênh chính thức của nhà trường). Bạn có thể hỏi mình về quy chế đào tạo, thi cử, phúc khảo, chuẩn tiếng Anh, học phí hay học bổng nhé!',
      withSuggestions: true,
    },
    {
      message:
        'Mình là AI tra cứu quy chế dành cho sinh viên HUP, không đại diện hay kết luận thay nhà trường. Mình giúp bạn tìm nhanh quy định về tín chỉ, cảnh báo học tập, hoãn thi, bảo lưu, điểm rèn luyện và thủ tục giấy tờ.',
      withSuggestions: true,
    },
  ],
  feedback_test: [
    {
      message:
        'Mình đang sẵn sàng hỗ trợ bạn đây! Bạn thử hỏi mình một câu về quy chế đào tạo, thi cử, học bổng hoặc học phí của trường nhé.',
      withSuggestions: true,
    },
    {
      message:
        'Cảm ơn bạn đã ghé trò chuyện với mình! Mình luôn ở đây để tra nhanh quy định và thủ tục HUP — bạn chọn thử một câu hỏi gợi ý bên dưới nha.',
      withSuggestions: true,
    },
    {
      message:
        'Chào bạn! Nếu bạn đang muốn kiểm tra thông tin quy chế, phúc khảo hay điều kiện tốt nghiệp ở trường, cứ nhắn câu hỏi cho mình nhé.',
      withSuggestions: true,
    },
  ],
};

// Rotation counter per category so repeated greetings cycle smoothly across 2–3 templates
const rotationIndex: Record<SmallTalkCategory, number> = {
  greeting: 0,
  thanks: 0,
  goodbye: 0,
  about_bot: 0,
  feedback_test: 0,
};

function pickTemplate(category: SmallTalkCategory): {
  message: string;
  suggestedQuestions?: string[];
} {
  const list = TEMPLATES[category];
  const idx = rotationIndex[category] % list.length;
  rotationIndex[category] = (idx + 1) % list.length;
  const item = list[idx];
  return {
    message: item.message,
    suggestedQuestions: item.withSuggestions ? ROTATING_SUGGESTIONS : undefined,
  };
}

/**
 * Checks if a message consists solely of emoji / pictographs + optional whitespace/punctuation.
 */
export function isEmojiOnlyMessage(raw: string): boolean {
  const trimmed = normalizeUnicodeNFC(raw).trim();
  if (!trimmed) return false;
  const hasEmoji = /\p{Extended_Pictographic}/u.test(trimmed);
  if (!hasEmoji) return false;
  const withoutEmojiAndPunct = trimmed
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Component}\uFE0E\uFE0F\u200D]/gu, '')
    .replace(/[\s.,!?~_*()\-:;]+/g, '');
  return withoutEmojiAndPunct.length === 0;
}

/**
 * Collapses stretched letters ONLY for standalone tokens (e.g., "chàooo" -> "chao", "hiiii" -> "hi").
 */
function collapseStretchedToken(token: string): string {
  // Collapse 2+ consecutive identical letters at end or middle for known stretched forms
  return token.replace(/(.)\1{1,}/g, '$1');
}

function normalizeToken(rawToken: string): string {
  const base = stripVietnameseAccents(rawToken).toLowerCase();
  if (!base) return '';
  // Preserve real double-letter words like "hello", "good", "see", "help", "all"
  if (
    base === 'hello' ||
    base === 'good' ||
    base === 'see' ||
    base === 'bye' ||
    base === 'too'
  ) {
    return base;
  }
  const collapsed = collapseStretchedToken(base);
  // Map collapsed forms back to canonical forms where needed
  if (collapsed === 'helo') return 'hello';
  if (collapsed === 'god') return 'good';
  if (collapsed === 'se') return 'see';
  return collapsed;
}

function tokenizeWords(input: string): string[] {
  const cleaned = stripVietnameseAccents(normalizeUnicodeNFC(input))
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Component}\uFE0E\uFE0F\u200D]/gu, ' ')
    .toLowerCase();
  return cleaned
    .split(/[^\p{L}\p{N}]+/u)
    .map((t) => normalizeToken(t))
    .filter(Boolean);
}

// Multi-word and single-word exact phrase patterns (matched STRICTLY by whole tokens, never substrings!)
const PHRASE_PATTERNS: Array<{ category: SmallTalkCategory; tokens: string[] }> = [
  // Greeting (longest first)
  { category: 'greeting', tokens: ['chao', 'buoi', 'sang'] },
  { category: 'greeting', tokens: ['chao', 'buoi', 'chieu'] },
  { category: 'greeting', tokens: ['chao', 'buoi', 'toi'] },
  { category: 'greeting', tokens: ['good', 'morning'] },
  { category: 'greeting', tokens: ['good', 'afternoon'] },
  { category: 'greeting', tokens: ['good', 'evening'] },
  { category: 'greeting', tokens: ['xin', 'chao'] },
  { category: 'greeting', tokens: ['chao', 'ban'] },
  { category: 'greeting', tokens: ['chao', 'ad'] },
  { category: 'greeting', tokens: ['chao', 'admin'] },
  { category: 'greeting', tokens: ['chao', 'bot'] },
  { category: 'greeting', tokens: ['chao'] },
  { category: 'greeting', tokens: ['hi'] },
  { category: 'greeting', tokens: ['hello'] },
  { category: 'greeting', tokens: ['hey'] },
  { category: 'greeting', tokens: ['alo'] },

  // Thanks
  { category: 'thanks', tokens: ['ok', 'cam', 'on'] },
  { category: 'thanks', tokens: ['oke', 'cam', 'on'] },
  { category: 'thanks', tokens: ['cam', 'on', 'nhieu'] },
  { category: 'thanks', tokens: ['cam', 'on'] },
  { category: 'thanks', tokens: ['thank', 'you'] },
  { category: 'thanks', tokens: ['thanks'] },
  { category: 'thanks', tokens: ['thank'] },
  { category: 'thanks', tokens: ['tks'] },
  { category: 'thanks', tokens: ['tk'] },
  { category: 'thanks', tokens: ['ty'] },

  // Goodbye
  { category: 'goodbye', tokens: ['tam', 'biet'] },
  { category: 'goodbye', tokens: ['bye', 'bye'] },
  { category: 'goodbye', tokens: ['goodbye'] },
  { category: 'goodbye', tokens: ['see', 'you'] },
  { category: 'goodbye', tokens: ['bye'] },
  { category: 'goodbye', tokens: ['byebye'] },

  // About bot
  { category: 'about_bot', tokens: ['ban', 'lam', 'duoc', 'gi'] },
  { category: 'about_bot', tokens: ['ban', 'giup', 'duoc', 'gi'] },
  { category: 'about_bot', tokens: ['ban', 'ho', 'tro', 'gi'] },
  { category: 'about_bot', tokens: ['ban', 'la', 'ai'] },
  { category: 'about_bot', tokens: ['cau', 'la', 'ai'] },
  { category: 'about_bot', tokens: ['bot', 'la', 'ai'] },
  { category: 'about_bot', tokens: ['day', 'la', 'ai'] },
  { category: 'about_bot', tokens: ['giup', 'minh', 'voi'] },
  { category: 'about_bot', tokens: ['giup', 'em', 'voi'] },
  { category: 'about_bot', tokens: ['giup', 'toi', 'voi'] },
  { category: 'about_bot', tokens: ['giup', 'voi'] },

  // Feedback / praise / complaint / test
  { category: 'feedback_test', tokens: ['hay', 'qua'] },
  { category: 'feedback_test', tokens: ['tuyet', 'qua'] },
  { category: 'feedback_test', tokens: ['gioi', 'qua'] },
  { category: 'feedback_test', tokens: ['tot', 'qua'] },
  { category: 'feedback_test', tokens: ['xinh', 'qua'] },
  { category: 'feedback_test', tokens: ['chan', 'the'] },
  { category: 'feedback_test', tokens: ['chan', 'qua'] },
  { category: 'feedback_test', tokens: ['do', 'qua'] },
  { category: 'feedback_test', tokens: ['te', 'qua'] },
  { category: 'feedback_test', tokens: ['thu', 'nghiem'] },
  { category: 'feedback_test', tokens: ['test', 'thu'] },
  { category: 'feedback_test', tokens: ['testing'] },
  { category: 'feedback_test', tokens: ['test'] },
  { category: 'feedback_test', tokens: ['ping'] },
];

const FILLER_TOKENS = new Set([
  'a',
  'nhe',
  'nha',
  'oi',
  'ad',
  'admin',
  'bot',
  'ban',
  'cau',
  'em',
  'minh',
  'toi',
  'anh',
  'chi',
  'ok',
  'oke',
  'okay',
  'ne',
  'nhi',
  'hen',
  'nhieu',
  'lam',
  'qua',
  'the',
  'voi',
  'nua',
  'hihi',
  'hehe',
  'haha',
  'tro',
  'ly',
]);

// Regex to strip ONLY a leading greeting / thanks / polite filler prefix from a mixed question,
// preserving the real question text with original Vietnamese accents intact!
const LEADING_PREFIX_REGEX =
  /^(?:[\p{Extended_Pictographic}\p{Emoji_Component}\uFE0E\uFE0F\u200D\s]*(?:xin\s+ch[aàáảãạ]+o+|ch[aàáảãạ]+o+(?:\s+bu[oổ]i\s+(?:s[aá]ng|chi[eề]u|t[oố]i))?|h+i+|h+e+l+o+|h+e+y+|a+l+o+|c[aảá]m\s+[oơ]n|thank(?:s|\s+you)?|tks|ok(?:e|ay)?(?:\s+c[aảá]m\s+[oơ]n)?)(?=$|[\s,!.:;–—-])(?:\s+(?:b[aạ]n|ad(?:min)?|bot|tr[oợ]\s+l[yý]|[oơ]i|[aạ]|nh[eé]|nha|nhi[eề]u|l[aắ]m)(?=$|[\s,!.:;–—-]))*[\s,!.:;–—-]*)+/iu;

function matchPhraseAt(tokens: string[], start: number): { category: SmallTalkCategory; length: number } | null {
  for (const p of PHRASE_PATTERNS) {
    if (start + p.tokens.length > tokens.length) continue;
    let allMatch = true;
    for (let j = 0; j < p.tokens.length; j++) {
      if (tokens[start + j] !== p.tokens[j]) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) {
      return { category: p.category, length: p.tokens.length };
    }
  }
  return null;
}

/**
 * Classifies pure small-talk vs leading small-talk prefix + real question vs normal question.
 * - Matches strictly by whole words ("hi" NEVER matches inside "thi" or "nghỉ").
 * - Only returns `pure_smalltalk` when the ENTIRE message consists of small-talk + fillers (or emoji-only).
 * - If a real question follows a greeting/thanks, strips ONLY the greeting prefix and returns `stripped_prefix`.
 */
export function classifySmallTalk(rawInput: string): SmallTalkResult {
  const trimmed = normalizeUnicodeNFC(rawInput).trim();
  if (!trimmed) return { kind: 'none' };

  // 1. Emoji-only message (e.g., "👋", "👍", "❤️")
  if (isEmojiOnlyMessage(trimmed)) {
    const picked = pickTemplate('feedback_test');
    return {
      kind: 'pure_smalltalk',
      category: 'feedback_test',
      message: picked.message,
      suggestedQuestions: picked.suggestedQuestions,
    };
  }

  const tokens = tokenizeWords(trimmed);
  if (tokens.length === 0) return { kind: 'none' };

  // Walk through ALL tokens to check if ENTIRE sentence is pure small-talk + fillers
  let i = 0;
  let matchedCategory: SmallTalkCategory | null = null;
  let matchedPhraseCount = 0;
  let hasNonSmallTalkToken = false;

  while (i < tokens.length) {
    const hit = matchPhraseAt(tokens, i);
    if (hit) {
      if (!matchedCategory) matchedCategory = hit.category;
      matchedPhraseCount += 1;
      i += hit.length;
      continue;
    }
    if (FILLER_TOKENS.has(tokens[i])) {
      i += 1;
      continue;
    }
    hasNonSmallTalkToken = true;
    break;
  }

  if (!hasNonSmallTalkToken && matchedCategory && matchedPhraseCount > 0) {
    const picked = pickTemplate(matchedCategory);
    return {
      kind: 'pure_smalltalk',
      category: matchedCategory,
      message: picked.message,
      suggestedQuestions: picked.suggestedQuestions,
    };
  }

  // 2. Mixed sentence: check if message STARTS with a greeting or thanks phrase followed by a real question
  const leadingHit = matchPhraseAt(tokens, 0);
  if (
    leadingHit &&
    (leadingHit.category === 'greeting' || leadingHit.category === 'thanks')
  ) {
    const stripped = trimmed.replace(LEADING_PREFIX_REGEX, '').trim();
    if (stripped.length >= 2 && stripped !== trimmed) {
      return {
        kind: 'stripped_prefix',
        category: leadingHit.category,
        remainingQuestion: stripped,
      };
    }
  }

  return { kind: 'none' };
}
