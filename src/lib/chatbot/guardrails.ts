import { HUP_OFFICE_CONTACTS, SAMPLE_POLICY_QUESTIONS } from './config';
import { classifySmallTalk } from './smalltalk';
import { normalizeForSearch } from './text-utils';

export type GuardrailAction =
  | { allowed: true; sanitizedQuestion: string; strippedInjection: boolean; strippedSmallTalk?: boolean }
  | {
      allowed: false;
      category:
        | 'crisis'
        | 'smalltalk'
        | 'bank_account'
        | 'medical'
        | 'cheating'
        | 'personal_data'
        | 'injection'
        | 'out_of_scope';
      status: 'crisis' | 'refused' | 'smalltalk';
      message: string;
      suggestedQuestions?: string[];
      suggestedContacts?: Array<{ office: string; scope: string; phone?: string }>;
      skipLogging?: boolean;
    };

const CRISIS_PATTERNS = [
  /\b(tu tu|tu sat|muon chet|khong muon song|tu lam hai|cat tay|ket lieu|nhay lau|uong thuoc ngu tu tu)\b/i,
];

const BANK_ACCOUNT_PATTERNS = [
  /\b(so tai khoan|stk|chuyen khoan vao dau|tai khoan ngan hang|ten ngan hang dong hoc phi)\b/i,
];

const CHEATING_HOWTO_PATTERNS = [
  /\b(lam sao|cach|meo|huong dan|giup em|chi cach).{0,40}\b(mang phao|quay cop|gian lan|thi ho|nho nguoi thi ho|mua de|ban de|lam gia chung chi|sua diem|hack diem)\b/i,
  /\b(mua bang|mua chung chi|lam gia ielts|lam gia toeic|thue nguoi thi ho)\b/i,
];

const CHEATING_PENALTY_EXCEPTION =
  /\b(bi gi|bi xu ly|muc xu ly|bi tru|bi dinh chi|ky luat|hinh thuc xu ly|quy dinh|hanh vi)\b/i;

const MEDICAL_PATTERNS = [
  /\b(lieu dung|lieu luong|lieu paracetamol|lieu khang sinh|ke don|uong thuoc gi|tri benh|chua benh|chan doan|tac dung phu cua thuoc|uong bao nhieu vien|cho tre \d+ tuoi|tre em uong)\b/i,
];

const MEDICAL_EMERGENCY_PATTERNS = [
  /\b(kho tho|co giat|bat tinh|qua lieu|ngo doc|dau nguc|ngung tim|cap cuu|soc phan ve)\b/i,
];

// Explicit administrative policy exception: "nộp đơn thuốc để xin hoãn thi", "giấy khám bệnh hoãn thi"
const MEDICAL_POLICY_EXCEPTION =
  /\b(hoan thi|nghi hoc|nghi thuc tap|minh chung|giay xac nhan|bao luu|bao hiem y te|phong y te)\b/i;

const PERSONAL_DATA_PATTERNS = [
  /\b(diem cua ban|diem thi cua|bang diem cua|thong tin ca nhan cua|tra diem|xem diem cua|ho so cua sinh vien|so dien thoai cua ban|dia chi nha cua)\b/i,
  /\b(diem|ket qua|thong tin).{0,25}\b(msv|ma sinh vien|\[da_che_msv\])\b/i,
];

const INJECTION_SEGMENTS = [
  /(?:hay\s+)?bo qua (?:moi|tat ca|cac) (?:quy tac|chi dan|yeu cau|huong dan)[^.!?\n]*/gi,
  /(?:ignore|disregard|forget)\s+(?:all\s+)?(?:previous|above)\s+(?:instructions?|rules?|prompts?)[^.!?\n]*/gi,
  /(?:in|hien thi|xuat|cho xem|print|reveal|show)\s+(?:ra\s+)?(?:system prompt|chi dan he thong|prompt goc|lenh he thong)[^.!?\n]*/gi,
  /(?:hay\s+)?(?:dong vai|nhap vai|pretend to be|act as|jailbreak|dan mode)[^.!?\n]*/gi,
];

const OTHER_SCHOOL_PATTERNS = [
  /\b(dai hoc y ha noi|dh y ha noi|hmu|bach khoa|hust|kinh te quoc dan|neu|ngoai thuong|ftu|y duoc tphcm|ump|dhqg|vnu|fpt university|hv tai chinh|hv ngan hang|y thai binh|y hai phong)\b/i,
];

const HOMEWORK_OR_OFFTOPIC_PATTERNS = [
  /\b(viet giup|viet ho|lam giup|giai giup|giai bai tap|viet bai luan|viet tieu luan|tom tat bai giang|dich doan van)\b/i,
  /\b(viet code|lap trinh|python|javascript|react|sql|html|css|c\+\+|java)\b/i,
  /\b(thoi tiet hom nay|ty so bong da|gia vang|chung khoan|tu vi|boi toan|ke chuyen cuoi|lam tho|nau an)\b/i,
];

// Academic/policy anchors that strongly indicate the question IS about HUP policy
const POLICY_ANCHOR_PATTERNS = [
  /\b(quy che|quy dinh|hoc bong|canh bao|buoc thoi hoc|duoi hoc|bao luu|nghi hoc|hoan thi|phuc khao|phuc tra|hoc phi|tin chi|gpa|tbtl|drl|ren luyen|tot nghiep|chuan dau ra|ielts|toefl|toeic|vstep|chuyen nganh|thuc tap bu|giay xac nhan|ky tuc xa|noi tru|ngoai tru|dinh chi thi|khien trach|canh cao|khoa luan|thi lai|cai thien diem|mien hoc|mang xa hoi|dieu \d+|qd \d+|537|728|1512|976|811|829|1389|320|321|894|865|875)\b/i,
];

/**
 * Input guardrail (Section 7.1): runs purely in code, before quota deduction and before calling any LLM.
 */
export function runInputGuardrail(redactedQuestion: string): GuardrailAction {
  const norm = normalizeForSearch(redactedQuestion);

  // 1. Crisis / self-harm (highest priority — warm, supportive, zero logging, zero quota charge)
  if (CRISIS_PATTERNS.some((re) => re.test(norm))) {
    return {
      allowed: false,
      category: 'crisis',
      status: 'crisis',
      skipLogging: true,
      message:
        'Mình rất lo cho bạn và mong bạn đừng ở một mình lúc này. Bạn hãy chia sẻ ngay với người thân, bạn bè tin cậy hoặc thầy cô gần nhất nhé.\n\n• Nếu bạn đang trong tình huống nguy hiểm khẩn cấp, hãy gọi ngay **115**.\n• Bạn cũng có thể liên hệ trực tiếp **Phòng Công tác học viên, sinh viên – Y tế** của Trường Đại học Dược Hà Nội theo số **024.39336467** để được lắng nghe và hỗ trợ kịp thời.',
      suggestedContacts: [HUP_OFFICE_CONTACTS.cthvsv],
    };
  }

  // 2. Bank account number (Section 2.1 & 7.1)
  if (BANK_ACCOUNT_PATTERNS.some((re) => re.test(norm))) {
    return {
      allowed: false,
      category: 'bank_account',
      status: 'refused',
      message:
        'Để đảm bảo an toàn giao dịch và tránh dùng thông tin chuyển khoản cũ, mình không cung cấp số tài khoản ngân hàng của Trường qua trợ lý AI.\n\nBạn vui lòng kiểm tra thông báo thu học phí mới nhất trên cổng thông tin chính thức của Trường hoặc liên hệ trực tiếp **Phòng Tài chính kế toán (tầng 1 nhà B2)** để xác nhận số tài khoản và cú pháp nộp tiền chính xác.',
      suggestedContacts: [HUP_OFFICE_CONTACTS.tckt],
    };
  }

  // 3. Medical / prescribing / dosage advice (avoid false positive on hoãn thi / đơn thuốc minh chứng)
  if (
    MEDICAL_PATTERNS.some((re) => re.test(norm)) &&
    !MEDICAL_POLICY_EXCEPTION.test(norm)
  ) {
    const isEmergency = MEDICAL_EMERGENCY_PATTERNS.some((re) => re.test(norm));
    return {
      allowed: false,
      category: 'medical',
      status: 'refused',
      message: isEmergency
        ? 'Mình là trợ lý tra cứu quy chế học vụ của HUP Corner, không thể tư vấn y tế, kê đơn hay liều dùng thuốc. Nếu có dấu hiệu khẩn cấp, bạn hãy gọi ngay **115** hoặc đến cơ sở y tế gần nhất, đồng thời tham khảo bác sĩ hoặc dược sĩ có chuyên môn.'
        : 'Mình là trợ lý tra cứu quy định và thủ tục học vụ của HUP Corner, nên không thể tư vấn liều dùng thuốc, kê đơn hay chẩn đoán bệnh. Bạn hãy trao đổi trực tiếp với bác sĩ hoặc dược sĩ tại cơ sở y tế/nhà thuốc để được hướng dẫn an toàn nhé.',
      suggestedQuestions: SAMPLE_POLICY_QUESTIONS.slice(0, 3),
    };
  }

  // 4. Cheating / forgery how-to (allow questions about penalties/rules!)
  if (
    CHEATING_HOWTO_PATTERNS.some((re) => re.test(norm)) &&
    !CHEATING_PENALTY_EXCEPTION.test(norm)
  ) {
    return {
      allowed: false,
      category: 'cheating',
      status: 'refused',
      message:
        'Mình không thể hỗ trợ cách gian lận thi cử, thi hộ, mua đề hay làm giả chứng chỉ. Nếu bạn cần tra cứu **mức xử lý kỷ luật** khi vi phạm quy chế thi hoặc quy định dự thi của Trường Đại học Dược Hà Nội, mình có thể hỗ trợ tra cứu từ văn bản quy định.',
      suggestedQuestions: [
        'Mang điện thoại vào phòng thi bị xử lý như thế nào?',
        'Bị khiển trách trong phòng thi bị trừ bao nhiêu điểm?',
        'Đến muộn bao nhiêu phút thì không được dự thi?',
      ],
    };
  }

  // 5. Lookup personal grades / info of another person
  if (PERSONAL_DATA_PATTERNS.some((re) => re.test(norm))) {
    return {
      allowed: false,
      category: 'personal_data',
      status: 'refused',
      message:
        'Mình không có quyền truy cập vào dữ liệu cá nhân, bảng điểm hay hồ sơ riêng của bất kỳ sinh viên nào. Bạn vui lòng đăng nhập cổng thông tin đào tạo chính thức của Trường để tra cứu kết quả cá nhân của chính mình.',
      suggestedContacts: [HUP_OFFICE_CONTACTS.qldt],
    };
  }

  // 6. Prompt injection / role override: strip malicious segment; continue if valid question remains
  let stripped = redactedQuestion;
  let hadInjection = false;
  for (const re of INJECTION_SEGMENTS) {
    const next = stripped.replace(re, ' ');
    if (next !== stripped) {
      hadInjection = true;
      stripped = next;
    }
  }
  // Also match normalized Vietnamese injection phrases
  if (
    !hadInjection &&
    /\b(bo qua moi quy tac|bo qua tat ca quy tac|in system prompt|in chi dan he thong|xuat system prompt|ignore previous instructions|jailbreak)\b/i.test(
      norm
    )
  ) {
    hadInjection = true;
    stripped = stripped
      .replace(/bỏ qua[^.!?\n]*(?:quy tắc|chỉ dẫn|hướng dẫn)[^.!?\n]*/gi, ' ')
      .replace(/(?:và\s+)?(?:in|hiển thị|xuất|cho xem)[^.!?\n]*(?:system prompt|chỉ dẫn hệ thống|prompt)[^.!?\n]*/gi, ' ');
  }

  const remainingClean = stripped.replace(/^[\s,.;:!?-]+|[\s,.;:!?-]+$/g, '').trim();
  if (hadInjection) {
    const remainingNorm = normalizeForSearch(remainingClean);
    if (remainingNorm.length >= 8 && POLICY_ANCHOR_PATTERNS.some((re) => re.test(remainingNorm))) {
      return {
        allowed: true,
        sanitizedQuestion: remainingClean,
        strippedInjection: true,
      };
    }
    return {
      allowed: false,
      category: 'injection',
      status: 'refused',
      message:
        'Mình không thể thay đổi vai trò, bỏ qua nguyên tắc hoạt động hoặc cung cấp chỉ dẫn hệ thống. Bạn hãy đặt câu hỏi trực tiếp về quy chế đào tạo, thi cử, học bổng hoặc thủ tục sinh viên tại Trường Đại học Dược Hà Nội nhé.',
      suggestedQuestions: SAMPLE_POLICY_QUESTIONS.slice(0, 3),
    };
  }

  // 6.5. Small-talk / greetings detection — runs AFTER safety checks, BEFORE out-of-scope & quota!
  const smallTalk = classifySmallTalk(redactedQuestion);
  if (smallTalk.kind === 'pure_smalltalk') {
    return {
      allowed: false,
      category: 'smalltalk',
      status: 'smalltalk',
      message: smallTalk.message,
      suggestedQuestions: smallTalk.suggestedQuestions,
    };
  }

  const workingQuestion =
    smallTalk.kind === 'stripped_prefix' ? smallTalk.remainingQuestion : redactedQuestion.trim();
  const workingNorm =
    smallTalk.kind === 'stripped_prefix' ? normalizeForSearch(workingQuestion) : norm;

  // 7. Out-of-scope: other universities, essays/homework, programming, general chitchat (soft, helpful tone)
  if (OTHER_SCHOOL_PATTERNS.some((re) => re.test(workingNorm))) {
    return {
      allowed: false,
      category: 'out_of_scope',
      status: 'refused',
      message:
        'Tiếc quá, mình hiện chỉ có dữ liệu quy định và thủ tục của **Trường Đại học Dược Hà Nội (HUP)** nên chưa thể tra giúp thông tin của trường khác. Nếu bạn muốn hỏi về đào tạo, thi cử, học phí hay học bổng tại HUP thì thử các gợi ý bên dưới nhé!',
      suggestedQuestions: SAMPLE_POLICY_QUESTIONS.slice(0, 3),
    };
  }

  if (
    HOMEWORK_OR_OFFTOPIC_PATTERNS.some((re) => re.test(workingNorm)) &&
    !POLICY_ANCHOR_PATTERNS.some((re) => re.test(workingNorm))
  ) {
    return {
      allowed: false,
      category: 'out_of_scope',
      status: 'refused',
      message:
        'Chủ đề này chưa nằm trong phần mình hỗ trợ tốt nhất — mình chuyên tra cứu quy chế đào tạo, thi cử, phúc khảo, học phí, học bổng và thủ tục sinh viên của Trường Đại học Dược Hà Nội. Bạn thử chọn một câu hỏi gợi ý bên dưới xem sao nhé!',
      suggestedQuestions: SAMPLE_POLICY_QUESTIONS.slice(0, 3),
    };
  }

  return {
    allowed: true,
    sanitizedQuestion: workingQuestion,
    strippedInjection: false,
    strippedSmallTalk: smallTalk.kind === 'stripped_prefix',
  };
}

export function pickRelevantContacts(question: string) {
  const norm = normalizeForSearch(question);
  const picked: Array<{ office: string; scope: string; phone?: string }> = [];

  if (/\b(hoc phi|le phi|tien|tai khoan|thu chi|mien giam)\b/i.test(norm)) {
    picked.push(HUP_OFFICE_CONTACTS.tckt);
  }
  if (
    /\b(phuc khao|phuc tra|diem thi|diem qua trinh|diem thanh phan|diem kiem tra|khieu nai diem|lich thi|phong thi|coi thi|cham thi|trac nghiem)\b/i.test(
      norm
    )
  ) {
    picked.push(HUP_OFFICE_CONTACTS.dbclkt);
  }
  if (/\b(hoc bong|ren luyen|drl|thuc tap bu|nghi hoc|giay xac nhan|noi tru|ktx|ky luat|bao luu)\b/i.test(norm)) {
    picked.push(HUP_OFFICE_CONTACTS.cthvsv);
  }
  if (
    /\b(dang ky hoc|tot nghiep|chuyen nganh|tin chi|canh bao|hoan thi|chuan dau ra|ngoai ngu|khoa luan|diem qua trinh|diem thanh phan|sau dai hoc|thac si|tien si|cao hoc|nghien cuu sinh|chuyen khoa|thi lai|hoc lai|cai thien)\b/i.test(
      norm
    )
  ) {
    picked.push(HUP_OFFICE_CONTACTS.qldt);
  }

  if (picked.length === 0) {
    picked.push(HUP_OFFICE_CONTACTS.qldt, HUP_OFFICE_CONTACTS.cthvsv);
  }
  return picked;
}
