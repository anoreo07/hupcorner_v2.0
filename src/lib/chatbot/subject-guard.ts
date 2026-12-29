import type { PolicyChunk } from './types';
import { normalizeForSearch } from './text-utils';

export interface ConfusableSubjectMember {
  id: string;
  label: string;
  /** Whole-phrase triggers in normalized unaccented lowercase for detecting the user's question target. */
  questionTriggers: readonly string[];
  /** Whole-phrase triggers in normalized unaccented lowercase for detecting what a policy chunk / source covers. */
  sourceTriggers: readonly string[];
}

export interface ConfusableSubjectGroup {
  groupId:
    | 'score_type'
    | 'warning_vs_discipline'
    | 'scholarship_type'
    | 'retake_type'
    | 'education_level';
  groupLabel: string;
  /** Broad terms (e.g., "khiếu nại điểm", "học bổng") that indicate a general multi-type question when no specific member is named. */
  broadTriggers: readonly string[];
  members: readonly ConfusableSubjectMember[];
}

/**
 * Code-enforced confusable subject groups (with Vietnamese synonyms):
 * 1. điểm quá trình / điểm thi / điểm rèn luyện
 * 2. cảnh báo học tập / kỷ luật cảnh cáo
 * 3. học bổng khuyến khích / tân sinh viên / khó khăn
 * 4. thi lại / học lại / thi cải thiện
 * 5. đại học / sau đại học
 */
export const CONFUSABLE_SUBJECT_GROUPS: readonly ConfusableSubjectGroup[] = [
  {
    groupId: 'score_type',
    groupLabel: 'loại điểm',
    broadTriggers: ['khieu nai diem', 'sai diem', 'thac mac diem', 'sua diem', 'xem lai diem'],
    members: [
      {
        id: 'diem_qua_trinh',
        label: 'điểm quá trình',
        questionTriggers: [
          'diem qua trinh',
          'diem thanh phan',
          'diem kiem tra thuong xuyen',
          'diem kttx',
          'kiem tra thuong xuyen',
          'diem giua ky',
          'diem chuyen can',
          'diem danh gia qua trinh',
          'diem thuong xuyen',
          'diem kiem tra qua trinh',
        ],
        sourceTriggers: [
          'diem qua trinh',
          'diem thanh phan',
          'diem kiem tra thuong xuyen',
          'diem kttx',
          'kiem tra thuong xuyen',
          'diem giua ky',
          'diem chuyen can',
          'diem danh gia qua trinh',
          'danh gia qua trinh',
          'diem thuong xuyen',
        ],
      },
      {
        id: 'diem_thi',
        label: 'điểm thi kết thúc học phần',
        questionTriggers: [
          'diem thi ket thuc hoc phan',
          'diem thi ket thuc',
          'diem thi cuoi ky',
          'diem thi hoc phan',
          'diem bai thi',
          'diem thi',
          'phuc khao bai thi',
          'phuc khao diem thi',
          'phuc tra bai thi',
          'phuc khao',
          'phuc tra',
        ],
        sourceTriggers: [
          'diem thi ket thuc hoc phan',
          'diem thi ket thuc',
          'diem thi cuoi ky',
          'diem thi hoc phan',
          'diem bai thi',
          'diem thi',
          'phuc khao',
          'phuc tra',
          'bai thi ket thuc',
          'thi ket thuc hoc phan',
        ],
      },
      {
        id: 'diem_ren_luyen',
        label: 'điểm rèn luyện',
        questionTriggers: [
          'diem ren luyen',
          'ket qua ren luyen',
          'danh gia ren luyen',
          'danh gia ket qua ren luyen',
          'drl',
        ],
        sourceTriggers: [
          'diem ren luyen',
          'ket qua ren luyen',
          'danh gia ren luyen',
          'danh gia ket qua ren luyen',
          'drl',
        ],
      },
    ],
  },
  {
    groupId: 'warning_vs_discipline',
    groupLabel: 'cảnh báo học tập / kỷ luật cảnh cáo',
    broadTriggers: ['canh bao va canh cao', 'canh bao hay canh cao'],
    members: [
      {
        id: 'canh_bao_hoc_tap',
        label: 'cảnh báo học tập',
        questionTriggers: [
          'canh bao hoc tap',
          'canh bao ket qua hoc tap',
          'canh bao hoc vu',
          'bi canh bao',
        ],
        sourceTriggers: [
          'canh bao hoc tap',
          'canh bao ket qua hoc tap',
          'canh bao hoc vu',
          'canh bao ket qua',
        ],
      },
      {
        id: 'ky_luat_canh_cao',
        label: 'kỷ luật cảnh cáo',
        questionTriggers: [
          'ky luat canh cao',
          'hinh thuc canh cao',
          'bi canh cao',
          'muc canh cao',
          'canh cao',
        ],
        sourceTriggers: [
          'ky luat canh cao',
          'hinh thuc canh cao',
          'bi canh cao',
          'muc canh cao',
          'canh cao',
        ],
      },
    ],
  },
  {
    groupId: 'scholarship_type',
    groupLabel: 'loại học bổng',
    broadTriggers: ['cac loai hoc bong', 'hoc bong cua truong', 'chinh sach hoc bong'],
    members: [
      {
        id: 'hoc_bong_khuyen_khich',
        label: 'học bổng khuyến khích học tập',
        questionTriggers: [
          'hoc bong khuyen khich hoc tap',
          'hoc bong khuyen khich',
          'hbkkht',
          'hoc bong kkht',
          'hoc bong loai gioi',
          'hoc bong loai kha',
          'hoc bong loai xuat sac',
        ],
        sourceTriggers: [
          'hoc bong khuyen khich hoc tap',
          'hoc bong khuyen khich',
          'hbkkht',
          'hb kkht',
          'khuyen khich hoc tap',
        ],
      },
      {
        id: 'hoc_bong_tan_sinh_vien',
        label: 'học bổng tân sinh viên',
        questionTriggers: [
          'hoc bong tan sinh vien',
          'tan sinh vien tai nang',
          'hoc bong tai nang',
          'hoc bong thu khoa',
          'hoc bong cho tan sinh vien',
          'hoc bong danh cho tan sinh vien',
        ],
        sourceTriggers: [
          'hoc bong tan sinh vien',
          'tan sinh vien tai nang',
          'hoc bong tai nang',
          'hoc bong thu khoa',
          'cho tan sinh vien',
        ],
      },
      {
        id: 'hoc_bong_kho_khan',
        label: 'học bổng hỗ trợ sinh viên có hoàn cảnh khó khăn',
        questionTriggers: [
          'hoc bong kho khan',
          'hoc bong hoan canh kho khan',
          'hoc bong ho tro',
          'hoc bong vuot kho',
          'hoc bong tro cap',
          'hoan canh kho khan',
          'sinh vien kho khan',
        ],
        sourceTriggers: [
          'hoc bong ho tro cho sinh vien kho khan',
          'hoc bong ho tro',
          'hoan canh kho khan',
          'sinh vien kho khan',
          'tro cap kho khan',
        ],
      },
    ],
  },
  {
    groupId: 'retake_type',
    groupLabel: 'hình thức thi lại / học lại / thi cải thiện',
    broadTriggers: ['thi lai hay hoc lai', 'hoc lai va thi lai'],
    members: [
      {
        id: 'thi_lai',
        label: 'thi lại',
        questionTriggers: [
          'thi lai',
          'thi ky phu',
          'thi lan 2',
          'thi lan hai',
          'ky thi phu',
          'du thi lan 2',
        ],
        sourceTriggers: [
          'thi lai',
          'thi ky phu',
          'ky thi phu',
          'thi lan 2',
          'thi lan hai',
          'du thi lan 2',
        ],
      },
      {
        id: 'hoc_lai',
        label: 'học lại',
        questionTriggers: [
          'hoc lai',
          'dang ky hoc lai',
          'hoc phi hoc lai',
          'hoc lai hoc phan',
          'hoc lai mon',
        ],
        sourceTriggers: ['hoc lai', 'dang ky hoc lai', 'hoc phi hoc lai'],
      },
      {
        id: 'thi_cai_thien',
        label: 'thi cải thiện điểm',
        questionTriggers: [
          'thi cai thien',
          'hoc cai thien',
          'cai thien diem',
          'nang diem',
          'hoc lai cai thien',
        ],
        sourceTriggers: ['thi cai thien', 'hoc cai thien', 'cai thien diem'],
      },
    ],
  },
  {
    groupId: 'education_level',
    groupLabel: 'trình độ đào tạo',
    broadTriggers: [],
    members: [
      {
        id: 'dai_hoc',
        label: 'trình độ đại học',
        questionTriggers: [
          'trinh do dai hoc',
          'he dai hoc',
          'bac dai hoc',
          'sinh vien dai hoc',
          'dao tao dai hoc',
          'dai hoc chinh quy',
        ],
        sourceTriggers: [
          'trinh do dai hoc',
          'he dai hoc',
          'bac dai hoc',
          'sinh vien dai hoc',
          'dao tao dai hoc',
          'dai hoc chinh quy',
          'dhcq',
        ],
      },
      {
        id: 'sau_dai_hoc',
        label: 'sau đại học',
        questionTriggers: [
          'sau dai hoc',
          'thac si',
          'tien si',
          'cao hoc',
          'nghien cuu sinh',
          'chuyen khoa i',
          'chuyen khoa ii',
          'ck1',
          'ck2',
          'cki',
          'ckii',
          'duoc si chuyen khoa',
          'bac si noi tru',
        ],
        sourceTriggers: [
          'dao tao sau dai hoc',
          'trinh do sau dai hoc',
          'quy che sau dai hoc',
          'trinh do thac si',
          'trinh do tien si',
          'thac si',
          'tien si',
          'cao hoc',
          'nghien cuu sinh',
          'chuyen khoa i',
          'chuyen khoa ii',
          'duoc si chuyen khoa',
          'bac si noi tru',
        ],
      },
    ],
  },
];

function phraseMatches(normText: string, phrase: string): boolean {
  if (!normText || !phrase) return false;
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, 'u');
  return re.test(normText);
}

/**
 * Strips incidental administrative office names (e.g. "Phòng Sau đại học" in merger history)
 * so undergraduate docs mentioning those offices are NOT misclassified as Sau đại học rules.
 */
function sanitizeTextForSourceSubjectCheck(rawText: string): string {
  return normalizeForSearch(rawText)
    .replace(/\bphong\s+sau\s+dai\s+hoc\b/g, ' ')
    .replace(/\bphong\s+dao\s+tao\s+sau\s+dai\s+hoc\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface SubjectConstraint {
  groupId: ConfusableSubjectGroup['groupId'];
  subjectIds: string[];
  labels: string[];
}

export interface QuestionSubjectAnalysis {
  constraints: SubjectConstraint[];
  primarySubjectLabel: string | null;
  isBroadQuestion: boolean;
}

/**
 * Detects whether a user question specifies one (or more) specific member(s)
 * inside any of the 5 confusable subject groups, or is a broad/general question.
 */
export function detectSubjectsInQuestion(question: string): QuestionSubjectAnalysis {
  const norm = normalizeForSearch(question);
  const constraints: SubjectConstraint[] = [];
  let isBroadQuestion = false;

  for (const group of CONFUSABLE_SUBJECT_GROUPS) {
    const matchedIds: string[] = [];
    const matchedLabels: string[] = [];

    for (const member of group.members) {
      if (member.questionTriggers.some((tr) => phraseMatches(norm, tr))) {
        matchedIds.push(member.id);
        matchedLabels.push(member.label);
      }
    }

    if (matchedIds.length > 0) {
      constraints.push({
        groupId: group.groupId,
        subjectIds: matchedIds,
        labels: matchedLabels,
      });
    } else if (group.broadTriggers.some((tr) => phraseMatches(norm, tr))) {
      isBroadQuestion = true;
    }
  }

  // Prefer the most specific non-level label (e.g. "điểm quá trình" over "trình độ đại học")
  const preferredConstraint =
    constraints.find((c) => c.groupId !== 'education_level') || constraints[0];
  const primarySubjectLabel = preferredConstraint
    ? preferredConstraint.labels.join(' và ')
    : null;

  return {
    constraints,
    primarySubjectLabel,
    isBroadQuestion,
  };
}

/**
 * Detects all confusable subject IDs present in a text (chunk content, claim text, or doi_tuong_nguon).
 */
export function detectSubjectsInText(
  rawText: string,
  mode: 'question' | 'source' = 'source'
): Map<ConfusableSubjectGroup['groupId'], Set<string>> {
  const norm =
    mode === 'source'
      ? sanitizeTextForSourceSubjectCheck(rawText)
      : normalizeForSearch(rawText);
  const result = new Map<ConfusableSubjectGroup['groupId'], Set<string>>();

  for (const group of CONFUSABLE_SUBJECT_GROUPS) {
    const hits = new Set<string>();
    for (const member of group.members) {
      const triggers = mode === 'source' ? member.sourceTriggers : member.questionTriggers;
      if (triggers.some((tr) => phraseMatches(norm, tr))) {
        hits.add(member.id);
      }
    }
    if (hits.size > 0) {
      result.set(group.groupId, hits);
    }
  }

  return result;
}

/**
 * Checks whether a policy chunk is compatible with the user's requested confusable subject(s).
 * When the user explicitly names a specific subject (e.g., "điểm quá trình" or "sau đại học"),
 * ONLY chunks that actually address that subject are accepted — chunks about sibling subjects
 * (e.g., "điểm rèn luyện" or "trình độ đại học") are strictly rejected.
 */
export function isChunkCompatibleWithSubjects(
  chunk: PolicyChunk,
  analysis: QuestionSubjectAnalysis
): { compatible: boolean; reason?: string } {
  if (analysis.constraints.length === 0) return { compatible: true };

  const headerText = [chunk.title, chunk.chuong, chunk.dieu, chunk.khoan, chunk.doi_tuong_ap_dung]
    .filter(Boolean)
    .join(' ');
  const fullText = `${headerText} ${chunk.content}`;
  const chunkSubjects = detectSubjectsInText(fullText, 'source');
  const headerSubjects = detectSubjectsInText(headerText, 'source');

  for (const constraint of analysis.constraints) {
    const groupHits = chunkSubjects.get(constraint.groupId);
    const hasRequested = Boolean(
      groupHits && constraint.subjectIds.some((id) => groupHits.has(id))
    );

    if (constraint.groupId === 'education_level') {
      const asksSauDaiHocOnly =
        constraint.subjectIds.includes('sau_dai_hoc') &&
        !constraint.subjectIds.includes('dai_hoc');
      if (asksSauDaiHocOnly) {
        const headerLevel = headerSubjects.get('education_level');
        const headerSaysDaiHocOnly =
          Boolean(headerLevel?.has('dai_hoc')) && !headerLevel?.has('sau_dai_hoc');
        if (!hasRequested || headerSaysDaiHocOnly) {
          return {
            compatible: false,
            reason: `chunk ${chunk.id} is not scoped to sau_dai_hoc`,
          };
        }
      }

      const asksDaiHocOnly =
        constraint.subjectIds.includes('dai_hoc') &&
        !constraint.subjectIds.includes('sau_dai_hoc');
      if (asksDaiHocOnly) {
        const chunkSaysSauDaiHocOnly =
          Boolean(groupHits?.has('sau_dai_hoc')) && !groupHits?.has('dai_hoc');
        if (chunkSaysSauDaiHocOnly) {
          return {
            compatible: false,
            reason: `chunk ${chunk.id} is scoped to sau_dai_hoc, not dai_hoc`,
          };
        }
      }
      continue;
    }

    // For score_type, warning_vs_discipline, scholarship_type, retake_type:
    // If question explicitly asks for a specific subject in the group, chunk MUST mention it!
    if (!hasRequested) {
      return {
        compatible: false,
        reason: `chunk ${chunk.id} does not cover requested ${constraint.groupId} [${constraint.subjectIds.join(',')}]`,
      };
    }

    // Extra guard for scholarship_type: "học bổng tân sinh viên" (QĐ 811 tài năng)
    // vs QĐ 829 Điều 9 ("HB KKHT cho tân sinh viên của chương trình liên kết")
    if (
      constraint.groupId === 'scholarship_type' &&
      constraint.subjectIds.includes('hoc_bong_tan_sinh_vien') &&
      !constraint.subjectIds.includes('hoc_bong_khuyen_khich')
    ) {
      const normHeader = normalizeForSearch(headerText);
      const isLinkedProgramHbkkht =
        normHeader.includes('chuong trinh lien ket') &&
        /(hb\s*kkht|khuyen khich)/i.test(normHeader);
      if (isLinkedProgramHbkkht) {
        return {
          compatible: false,
          reason: `chunk ${chunk.id} is HBKKHT for linked program, not general tân sinh viên scholarship`,
        };
      }
    }
  }

  return { compatible: true };
}

/**
 * Checks whether the model's declared `doi_tuong_hoi` and a claim's `doi_tuong_nguon`
 * (plus the claim text itself) are consistent with each other and with the question.
 */
export function checkClaimSubjectMatch(params: {
  question: string;
  doiTuongHoi?: string | null;
  doiTuongNguon?: string | null;
  claimText: string;
}): { ok: boolean; reason?: string } {
  const { question, doiTuongHoi, doiTuongNguon, claimText } = params;
  const qAnalysis = detectSubjectsInQuestion(question);

  const hoiSubjects = detectSubjectsInText(
    `${question} ${doiTuongHoi || ''}`,
    'question'
  );
  const nguonSubjects = doiTuongNguon
    ? detectSubjectsInText(doiTuongNguon, 'source')
    : new Map<ConfusableSubjectGroup['groupId'], Set<string>>();
  const nguonQStyle = doiTuongNguon
    ? detectSubjectsInText(doiTuongNguon, 'question')
    : new Map<ConfusableSubjectGroup['groupId'], Set<string>>();

  // Merge source + question trigger hits for doi_tuong_nguon (handles short labels like "điểm rèn luyện" or "sau đại học")
  for (const [gId, set] of nguonQStyle.entries()) {
    const existing = nguonSubjects.get(gId) || new Set<string>();
    for (const item of set) existing.add(item);
    nguonSubjects.set(gId, existing);
  }

  // 1. Check declared doi_tuong_hoi vs doi_tuong_nguon across every confusable group.
  //    (Skip if question is broad/general like "khiếu nại điểm thế nào?" where multiple sibling types should be listed.)
  if (!qAnalysis.isBroadQuestion) {
    for (const group of CONFUSABLE_SUBJECT_GROUPS) {
      const asked = hoiSubjects.get(group.groupId);
      const sourced = nguonSubjects.get(group.groupId);
      if (asked && asked.size > 0 && sourced && sourced.size > 0) {
        const overlaps = Array.from(asked).some((id) => sourced.has(id));
        if (!overlaps) {
          return {
            ok: false,
            reason: `subject mismatch in ${group.groupId}: asked [${Array.from(asked).join(',')}] vs source [${Array.from(sourced).join(',')}]`,
          };
        }
      }
    }
  }

  // 2. Check claim text against question's explicit confusable constraints
  if (qAnalysis.constraints.length > 0) {
    const claimSubjects = detectSubjectsInText(claimText, 'question');
    for (const constraint of qAnalysis.constraints) {
      const claimHits = claimSubjects.get(constraint.groupId);
      if (claimHits && claimHits.size > 0) {
        const mentionsTarget = constraint.subjectIds.some((id) => claimHits.has(id));
        if (!mentionsTarget) {
          return {
            ok: false,
            reason: `claim text talks about sibling subject [${Array.from(claimHits).join(',')}] instead of [${constraint.subjectIds.join(',')}]`,
          };
        }
      }
    }
  }

  return { ok: true };
}

/**
 * Formats the standard subject-aware `not_found` message requested in Section 3:
 * "Mình chưa tìm thấy quy định về [đối tượng] trong các văn bản hiện có..."
 */
export function buildSubjectNotFoundMessage(
  question: string,
  modelDoiTuongHoi?: string | null
): string {
  const analysis = detectSubjectsInQuestion(question);
  const subjectLabel =
    analysis.primarySubjectLabel ||
    (modelDoiTuongHoi && modelDoiTuongHoi.trim().length >= 2 ? modelDoiTuongHoi.trim() : null);

  if (subjectLabel) {
    return `Mình chưa tìm thấy quy định về **${subjectLabel}** trong các văn bản hiện có của Trường Đại học Dược Hà Nội. Để có thông tin chính xác nhất, bạn vui lòng liên hệ trực tiếp phòng chức năng phụ trách bên dưới nhé.`;
  }

  return 'Mình chưa tìm thấy quy định phù hợp cho nội dung này trong các văn bản hiện có của Trường Đại học Dược Hà Nội. Để chắc chắn, bạn vui lòng liên hệ trực tiếp phòng chức năng phụ trách bên dưới nhé.';
}
