#!/usr/bin/env node
/**
 * Deterministic ingestion pipeline for text-based official HUP policy sources:
 * - sotay-2025.pdf (split into official sub-documents with Section 2.1 rules)
 * - tb-phuckhao-2627.pdf (2 pages, text PDF)
 * - ts-2026.html (Section 10 tuition "dự kiến" + official contact only)
 *
 * Outputs:
 * - data/policies/corpus/documents.json
 * - data/policies/corpus/chunks.json
 * - Optional: --sync-db (upserts to Supabase; embeds changed content_hash via gemini-embedding-2 if GEMINI_API_KEY is set)
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const RAW_DIR = join(ROOT, 'data', 'policies', 'raw');
const CORPUS_DIR = join(ROOT, 'data', 'policies', 'corpus');
const MANIFEST_PATH = join(RAW_DIR, 'manifest.json');

function nfc(str) {
  return String(str || '')
    .normalize('NFC')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/\r\n/g, '\n');
}

function stripAccents(str) {
  return nfc(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[–—−]/g, '-')
    .replace(/[^\p{L}\p{N}\s.,/%-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hashContent(str) {
  return createHash('sha256').update(nfc(str)).digest('hex');
}

function cleanPageText(rawPage) {
  const lines = nfc(rawPage).split('\n');
  // Drop standalone printed page number on the first non-empty line
  const cleaned = [];
  let droppedPageNum = false;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!droppedPageNum && trimmed === '') continue;
    if (!droppedPageNum && /^\d{1,3}$/.test(trimmed)) {
      droppedPageNum = true;
      continue;
    }
    droppedPageNum = true;
    cleaned.push(trimmed);
  }

  // Rejoin soft-wrapped lines while preserving headings, bullets, articles, clauses
  const joined = [];
  for (const line of cleaned) {
    if (!line) {
      if (joined.length && joined[joined.length - 1] !== '') joined.push('');
      continue;
    }
    const isStructural =
      /^(Chương\s+[IVX0-9]+|Điều\s+\d+\.|Mục\s+\d+|PHẦN\s+|I\.|II\.|III\.|IV\.|V\.|VI\.|\d+\.\s|\d+\.\d+\.|[a-zđ]\)|[-•+*]\s|Bảng\s+\d+|QUY\s+(CHẾ|ĐỊNH)|Lưu ý:|Ghi chú:|\|)/i.test(
        line
      );
    if (
      !isStructural &&
      joined.length > 0 &&
      joined[joined.length - 1] !== '' &&
      !/[:.;?!]$/.test(joined[joined.length - 1])
    ) {
      joined[joined.length - 1] = `${joined[joined.length - 1]} ${line}`.replace(/\s+/g, ' ');
    } else {
      joined.push(line);
    }
  }

  return joined
    .join('\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Reconstructed clean Markdown tables for broken pdftotext tables in sotay-2025 (Section 3.1)
const CLEAN_TABLE_QD738 = [
  'Bảng quy đổi tương đương các chứng chỉ tiếng Anh quốc tế (QĐ 738/QĐ-DHN, bổ sung QĐ 748/QĐ-DHN):',
  '| Đối tượng áp dụng | CEFR | IELTS | TOEIC Nghe-Đọc | TOEIC Nói-Viết | TOEFL iBT | Cambridge English PET/APTIS ESOL | Khung NLNN 6 bậc VN |',
  '|---|---|---|---|---|---|---|---|',
  '| SV ĐHCQ các ngành đào tạo | B1 | 4.5 | 550 | 240 | 45 | B1 | Bậc 3 |',
  '| SV ĐHCQ chất lượng cao | B2 | 5.5 | 785 | 310 | 55 | B2 | Bậc 4 |',
].join('\n');

const CLEAN_TABLE_QD537_BANG1 = [
  'Bảng 1. Thời gian đào tạo và thời gian tối đa hoàn thành chương trình (QĐ 537/QĐ-DHN, Điều 2):',
  '| TT | Đào tạo trình độ đại học | Thời gian khóa học chuẩn (năm học) | Thời gian tối đa (năm học) | Thời gian tối đa đối với đối tượng ưu tiên (*) (năm học) |',
  '|---|---|---|---|---|',
  '| 1 | Chương trình đào tạo Dược sĩ (ngành Dược học) | 5 | 8 | 10 |',
  '| 2 | Chương trình đào tạo Cử nhân (4 năm: Hóa dược, Hóa học, Công nghệ sinh học) | 4 | 6 | 8 |',
  '| 3 | Chương trình đào tạo liên thông với người có văn bằng đại học khác theo quy định | 2 - 3 | 3 - 5 | 4 - 6 |',
  'Ghi chú: (*) là đối tượng được hưởng chính sách ưu tiên theo quy định tại Quy chế tuyển sinh Đại học hệ chính quy tại năm tuyển sinh.',
].join('\n');

const CLEAN_TABLE_QD537_BANG6 = [
  'Bảng 6. Quy đổi điểm học phần từ thang điểm 10 sang thang điểm chữ và thang điểm 4:',
  '| Điểm học phần thang điểm 10 | Điểm quy đổi sang thang điểm chữ | Điểm quy đổi sang thang điểm 4 |',
  '|---|---|---|',
  '| 9,0 - 10 | A1 | 4,00 |',
  '| 8,5 - 8,9 | A2 | 3,75 |',
  '| 8,0 - 8,4 | B1 | 3,50 |',
  '| 7,0 - 7,9 | B2 | 3,00 |',
  '| 6,6 - 6,9 | C1 | 2,75 |',
  '| 6,2 - 6,5 | C2 | 2,50 |',
  '| 5,8 - 6,1 | C3 | 2,25 |',
  '| 5,5 - 5,7 | C4 | 2,00 |',
  '| 5,1 - 5,4 | D1 | 1,75 |',
  '| 4,7 - 5,0 | D2 | 1,50 |',
  '| 4,3 - 4,6 | D3 | 1,25 |',
  '| 4,0 - 4,2 | D4 | 1,00 |',
  '| 2,1 - 3,9 | F1 | 0,50 |',
  '| 0 - 2,0 | F2 | 0 |',
].join('\n');

const CLEAN_TABLE_QD875 = [
  'Bảng quy đổi chứng chỉ tiếng Anh quốc tế miễn học và công nhận điểm học phần Tiếng Anh 1, Tiếng Anh 2 (QĐ 875/QĐ-DHN):',
  '| CEFR | IELTS | TOEIC Đọc-Nghe | TOEIC Nói-Viết | TOEFL iBT | ĐHCQ đại trà - Tiếng Anh 1 | ĐHCQ đại trà - Tiếng Anh 2 | ĐHCQ CLC - Tiếng Anh 1 | ĐHCQ CLC - Tiếng Anh 2 |',
  '|---|---|---|---|---|---|---|---|---|',
  '| C2 | 8.0 - 9.0 | >= 950 | >= 380 | >= 101 | 10.0 | 10.0 | 10.0 | 10.0 |',
  '| C1 | 7.5 | 910 - 945 | 335 - 375 | >= 101 | 10.0 | 10.0 | 10.0 | 9.5 |',
  '| C1 | 7.0 | 850 - 905 | 315 - 330 | 94 - 100 | 10.0 | 9.5 | 9.5 | 9.0 |',
  '| B2 | 6.5 | 800 - 845 | 290 - 310 | 71 - 93 | 9.5 | 9.0 | 9.0 | 8.5 |',
  '| B2 | 6.0 | 730 - 795 | 275 - 285 | 56 - 70 | 9.0 | 8.5 | 8.5 | 8.0 |',
  '| B2 | 5.5 | 600 - 725 | 255 - 270 | 46 - 55 | 8.5 | 8.0 | 8.0 | 7.5 |',
  '| B1 | 5.0 | 450 - 595 | 240 - 250 | 41 - 45 | 8.0 | 7.5 | Không quy đổi điểm | Không quy đổi điểm |',
].join('\n');

function estimateTokens(str) {
  return Math.ceil(str.length / 3.5);
}

/**
 * Splits a regulation text into structured chunks by Điều (and by khoản if an Article > 550 tokens).
 * Keeps tables intact and prefixes every chunk with document name, so_hieu, chapter, and article.
 */
function splitRegulationByArticles({
  doc,
  pagesWithNumbers,
  supersededArticles = {},
  corpusVersion = 1,
}) {
  // Build a combined text with page markers `<<<PAGE:N>>>` so each chunk retains exact PDF page
  const combined = pagesWithNumbers
    .map(({ page, text }) => `<<<PAGE:${page}>>>\n${text}`)
    .join('\n\n');

  const chunks = [];
  // Find all `Điều N.` headings
  const articleRegex = /(?:^|\n)(Điều\s+(\d+)\.\s*[^\n]*)/g;
  const matches = [...combined.matchAll(articleRegex)];

  if (matches.length === 0) {
    const cleanText = combined.replace(/<<<PAGE:\d+>>>\n?/g, '').trim();
    if (!cleanText) return chunks;
    const content = `[${doc.title} | ${doc.so_hieu}${doc.ngay_ky ? ` (${doc.ngay_ky})` : ''}]\n${cleanText}`;
    chunks.push({
      id: `${doc.doc_id}-full-1`,
      doc_id: doc.doc_id,
      title: doc.title,
      so_hieu: doc.so_hieu,
      ngay_ky: doc.ngay_ky || null,
      chuong: null,
      dieu: null,
      khoan: null,
      trang_pdf: pagesWithNumbers[0]?.page || null,
      page_image_path: pagesWithNumbers[0]?.page
        ? `/policy-pages/${doc.parent_doc_id || doc.doc_id}/page-${pagesWithNumbers[0].page}.png`
        : null,
      url_nguon: doc.url_nguon,
      doi_tuong_ap_dung: doc.doi_tuong_ap_dung || 'Sinh viên trình độ đại học HUP',
      status: doc.status,
      superseded_by: doc.superseded_by || null,
      content,
      content_unaccent: stripAccents(content),
      content_hash: hashContent(content),
      corpus_version: corpusVersion,
    });
    return chunks;
  }

  let currentChapter = null;

  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const articleNum = Number.parseInt(m[2], 10);
    const articleHeading = m[1].trim();
    const startIdx = m.index + (m[0].startsWith('\n') ? 1 : 0);
    const endIdx = i + 1 < matches.length ? matches[i + 1].index : combined.length;

    // Look backward before this article for the latest Chương heading
    const prevRegion = combined.slice(i === 0 ? 0 : matches[i - 1].index, startIdx);
    const chapterMatches = [...prevRegion.matchAll(/(?:^|\n)(Chương\s+[IVX0-9]+[^\n]*(?:\n[A-ZÀ-Ỹ\s,&-]{6,})?)/g)];
    if (chapterMatches.length > 0) {
      currentChapter = chapterMatches[chapterMatches.length - 1][1]
        .replace(/<<<PAGE:\d+>>>/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    const rawSlice = combined.slice(startIdx, endIdx);
    // Find PDF page where this article begins
    const precedingText = combined.slice(0, startIdx);
    const pageMarksBefore = [...precedingText.matchAll(/<<<PAGE:(\d+)>>>/g)];
    const startPage =
      pageMarksBefore.length > 0
        ? Number.parseInt(pageMarksBefore[pageMarksBefore.length - 1][1], 10)
        : pagesWithNumbers[0]?.page || null;

    let articleBody = rawSlice.replace(/<<<PAGE:\d+>>>\n?/g, '').trim();
    // Trim trailing chapter header belonging to next article (case-sensitive!)
    // and trailing signature block ("HIỆU TRƯỞNG" in ALL CAPS only, never mid-sentence "Hiệu trưởng")
    articleBody = articleBody
      .replace(/\n(?:Chương|CHƯƠNG)\s+[IVX0-9]+(?:\.|\s*\n)[\s\S]{0,160}$/, '')
      .replace(/\n(?:KT\.\s*)?HIỆU TRƯỞNG\s*(?:\n|$)[\s\S]*$/, '')
      .trim();

    const supInfo = supersededArticles[articleNum];
    const chunkStatus = supInfo ? supInfo.status : doc.status;
    const chunkSupersededBy = supInfo ? supInfo.superseded_by : doc.superseded_by || null;

    const headerPrefix = [
      doc.title,
      doc.so_hieu + (doc.ngay_ky ? ` (${doc.ngay_ky})` : ''),
      currentChapter,
      articleHeading,
    ]
      .filter(Boolean)
      .join(' | ');

    // Split long articles (> 550 tokens) by top-level numbered clauses (`1. `, `2. `), keeping tables intact
    if (estimateTokens(articleBody) > 580 && !articleBody.includes('|---|')) {
      const clauseParts = articleBody.split(/(?=\n\d+\.\s+)/);
      const intro = clauseParts[0].trim();
      let buffer = intro;
      let partIdx = 1;
      let firstClause = null;

      const flush = (khoanLabel) => {
        const text = `[${headerPrefix}]\n${buffer.trim()}`;
        chunks.push({
          id: `${doc.doc_id}-d${articleNum}-p${partIdx}`,
          doc_id: doc.doc_id,
          title: doc.title,
          so_hieu: doc.so_hieu,
          ngay_ky: doc.ngay_ky || null,
          chuong: currentChapter,
          dieu: `Điều ${articleNum}`,
          khoan: khoanLabel,
          trang_pdf: startPage,
          page_image_path: startPage
            ? `/policy-pages/${doc.parent_doc_id || doc.doc_id}/page-${startPage}.png`
            : null,
          url_nguon: doc.url_nguon,
          doi_tuong_ap_dung: doc.doi_tuong_ap_dung || 'Sinh viên trình độ đại học HUP',
          status: chunkStatus,
          superseded_by: chunkSupersededBy,
          content: text,
          content_unaccent: stripAccents(text),
          content_hash: hashContent(text),
          corpus_version: corpusVersion,
        });
        partIdx += 1;
      };

      for (let c = 1; c < clauseParts.length; c++) {
        const clause = clauseParts[c].trim();
        const kMatch = clause.match(/^(\d+)\./);
        const kNum = kMatch ? kMatch[1] : String(c);
        if (estimateTokens(`${buffer}\n${clause}`) > 520 && buffer !== intro) {
          flush(firstClause ? `Khoản ${firstClause}` : null);
          buffer = `${articleHeading}\n${clause}`;
          firstClause = kNum;
        } else {
          if (!firstClause) firstClause = kNum;
          buffer = `${buffer}\n${clause}`;
        }
      }
      if (buffer.trim()) {
        flush(firstClause ? `Khoản ${firstClause}` : null);
      }
    } else {
      const text = `[${headerPrefix}]\n${articleBody}`;
      chunks.push({
        id: `${doc.doc_id}-d${articleNum}`,
        doc_id: doc.doc_id,
        title: doc.title,
        so_hieu: doc.so_hieu,
        ngay_ky: doc.ngay_ky || null,
        chuong: currentChapter,
        dieu: `Điều ${articleNum}`,
        khoan: null,
        trang_pdf: startPage,
        page_image_path: startPage
          ? `/policy-pages/${doc.parent_doc_id || doc.doc_id}/page-${startPage}.png`
          : null,
        url_nguon: doc.url_nguon,
        doi_tuong_ap_dung: doc.doi_tuong_ap_dung || 'Sinh viên trình độ đại học HUP',
        status: chunkStatus,
        superseded_by: chunkSupersededBy,
        content: text,
        content_unaccent: stripAccents(text),
        content_hash: hashContent(text),
        corpus_version: corpusVersion,
      });
    }
  }

  return chunks;
}

function makeManualChunk({
  id,
  doc,
  chuong = null,
  dieu = null,
  khoan = null,
  trang_pdf = null,
  status = null,
  superseded_by = null,
  body,
  corpusVersion = 1,
}) {
  const header = [
    doc.title,
    doc.so_hieu + (doc.ngay_ky ? ` (${doc.ngay_ky})` : ''),
    chuong,
    dieu,
  ]
    .filter(Boolean)
    .join(' | ');
  const content = `[${header}]\n${body.trim()}`;
  return {
    id,
    doc_id: doc.doc_id,
    title: doc.title,
    so_hieu: doc.so_hieu,
    ngay_ky: doc.ngay_ky || null,
    chuong,
    dieu,
    khoan,
    trang_pdf,
    page_image_path: trang_pdf
      ? `/policy-pages/${doc.parent_doc_id || doc.doc_id}/page-${trang_pdf}.png`
      : null,
    url_nguon: doc.url_nguon,
    doi_tuong_ap_dung: doc.doi_tuong_ap_dung || 'Sinh viên trình độ đại học HUP',
    status: status || doc.status,
    superseded_by: superseded_by || doc.superseded_by || null,
    content,
    content_unaccent: stripAccents(content),
    content_hash: hashContent(content),
    corpus_version: corpusVersion,
  };
}

async function main() {
  const manifest = JSON.parse(await readFile(MANIFEST_PATH, 'utf8'));
  const items = manifest.items || {};
  await mkdir(CORPUS_DIR, { recursive: true });

  const sotayMeta = items['sotay-2025'];
  const tbMeta = items['tb-phuckhao-2627'];
  const tsMeta = items['ts-2026'];

  if (!sotayMeta || !tbMeta || !tsMeta) {
    throw new Error('Missing raw policy files. Run `node scripts/chatbot/fetch-policies.mjs` first.');
  }

  const sotayUrl = sotayMeta.source_url;
  const sotayPagesRaw = execFileSync('pdftotext', [join(RAW_DIR, 'sotay-2025.pdf'), '-'], {
    maxBuffer: 25 * 1024 * 1024,
  })
    .toString('utf8')
    .split('\f');

  const getPage = (p) => cleanPageText(sotayPagesRaw[p - 1] || '');

  const documents = [];
  const chunks = [];

  // Register parent handbook + 4 scan PDFs (metadata only; OCR chunks come from Stage 3)
  documents.push({
    doc_id: 'sotay-2025',
    parent_doc_id: null,
    title: 'Những điều cần biết đối với sinh viên - Năm 2025',
    so_hieu: 'Sổ tay sinh viên 2025',
    ngay_ky: '2025-10-01',
    source_type: 'text_pdf',
    url_nguon: sotayUrl,
    page_url: sotayMeta.page_url,
    raw_file_path: sotayMeta.file,
    sha256: sotayMeta.sha256,
    page_count: 116,
    doi_tuong_ap_dung: 'Sinh viên Trường Đại học Dược Hà Nội',
    status: 'approved',
    corpus_version: 1,
  });

  for (const scanId of ['qd-728', 'qd-1512', 'qd-976', 'qd-811']) {
    const m = items[scanId];
    if (!m) continue;
    documents.push({
      doc_id: scanId,
      parent_doc_id: null,
      title: m.title,
      so_hieu: m.so_hieu,
      ngay_ky: m.ngay_ky,
      source_type: 'scan_pdf',
      url_nguon: m.source_url,
      page_url: m.page_url,
      raw_file_path: m.file,
      sha256: m.sha256,
      page_count: scanId === 'qd-728' ? 2 : scanId === 'qd-1512' ? 38 : scanId === 'qd-976' ? 10 : 4,
      doi_tuong_ap_dung: 'Sinh viên trình độ đại học HUP',
      status: 'draft', // Awaits OCR + admin review (Section 3.3)
      corpus_version: 1,
      notes: 'PDF scan — cần chạy scripts/chatbot/ocr-scans.mjs và admin duyệt trước khi bật production.',
    });
  }

  // ------------------------------------------------------------
  // A. Handbook general info & offices (PDF P4, P9-14)
  // ------------------------------------------------------------
  const handbookDoc = {
    doc_id: 'sotay-2025-quydinhchung',
    parent_doc_id: 'sotay-2025',
    title: 'Sổ tay sinh viên 2025 — Thông tin phòng ban & Quy định chung',
    so_hieu: 'Sổ tay sinh viên 2025',
    ngay_ky: '2025-10-01',
    source_type: 'sub_document',
    url_nguon: sotayUrl,
    page_url: sotayMeta.page_url,
    status: 'approved',
    corpus_version: 1,
  };
  documents.push(handbookDoc);

  // Contacts & offices (P4 + P9-P11)
  chunks.push(
    makeManualChunk({
      id: 'sotay-2025-lien-he-chung',
      doc: handbookDoc,
      chuong: 'Giới thiệu chung & Phòng chức năng',
      dieu: 'Thông tin liên hệ Trường Đại học Dược Hà Nội',
      trang_pdf: 4,
      body: getPage(4).slice(0, 1200),
    })
  );
  for (const p of [9, 10, 11, 12]) {
    const txt = getPage(p);
    if (txt.length > 80) {
      chunks.push(
        makeManualChunk({
          id: `sotay-2025-phong-ban-p${p}`,
          doc: handbookDoc,
          chuong: 'Giới thiệu về một số phòng chức năng',
          dieu: `Phòng chức năng (trang PDF ${p})`,
          trang_pdf: p,
          body: txt,
        })
      );
    }
  }

  // Mục 1-4 (P15-P16)
  chunks.push(
    makeManualChunk({
      id: 'sotay-2025-muc-1-3',
      doc: handbookDoc,
      chuong: 'Một số quy định chung',
      dieu: 'Mục 1-3: Thẻ sinh viên, nội quy giảng đường & phòng thí nghiệm',
      trang_pdf: 15,
      body: getPage(15),
    })
  );

  // Mục 4 & 5 (P16-P17: Nghỉ học & Thực tập bù/lại: 80.000 đ/bài, 07 ngày)
  const p16 = getPage(16);
  const p17 = getPage(17);
  const p17BeforeMuc6 = p17.split(/6\.\s*Quy định về thi hết học phần/i)[0] || p17;
  const p17FromMuc6 = p17.includes('6. Quy định về thi hết học phần')
    ? '6. Quy định về thi hết học phần' + p17.split(/6\.\s*Quy định về thi hết học phần/i)[1]
    : '';

  chunks.push(
    makeManualChunk({
      id: 'sotay-2025-muc-4-5-thuc-tap-bu',
      doc: handbookDoc,
      chuong: 'Một số quy định chung',
      dieu: 'Mục 4 & Mục 5: Quy định về nghỉ học, thực tập bù, thực tập lại',
      trang_pdf: 17,
      body: `${p16}\n\n${p17BeforeMuc6}`,
    })
  );

  // Mục 6 on P17-P18: Split out superseded QĐ 750 exam discipline paragraph (Section 2.1)
  const p18 = getPage(18);
  const p18Parts = p18.split(/(?=- Các trường hợp vi phạm quy chế thi sẽ bị xử lý theo Điều 38)/i);
  const p18Before750 = p18Parts[0] || '';
  const p18Rest = p18Parts[1] || '';
  const p18After750Parts = p18Rest.split(/(?=\* Đăng kí thi và danh sách thi:)/i);
  const p18Superseded750 = p18After750Parts[0] || '';
  const p18DangKyThi = p18After750Parts[1] || '';

  chunks.push(
    makeManualChunk({
      id: 'sotay-2025-muc-6-quy-dinh-thi-chung',
      doc: handbookDoc,
      chuong: 'Một số quy định chung',
      dieu: 'Mục 6: Quy định chung về thi hết học phần (đến muộn, thẻ SV, nội quy phòng thi)',
      trang_pdf: 17,
      body: `${p17FromMuc6}\n\n${p18Before750}`,
    })
  );

  if (p18Superseded750.trim()) {
    chunks.push(
      makeManualChunk({
        id: 'sotay-2025-muc-6-vipham-750-superseded',
        doc: handbookDoc,
        chuong: 'Một số quy định chung',
        dieu: 'Mục 6: Xử lý vi phạm quy chế thi (bản cũ theo QĐ 750/2023)',
        trang_pdf: 18,
        status: 'superseded',
        superseded_by: 'qd-1512',
        body: p18Superseded750,
      })
    );
  }

  // P19: Split Đăng ký thi + Hoãn thi (approved) from Công bố điểm & Phúc khảo (superseded — Section 2.1)
  const p19 = getPage(19);
  const p19Split = p19.split(/(?=\* Công bố và theo dõi kết quả thi:)/i);
  const p19HoanThi = p19Split[0] || p19;
  const p19SupersededCongBo = p19Split[1] || '';

  chunks.push(
    makeManualChunk({
      id: 'sotay-2025-muc-6-dang-ky-hoan-thi',
      doc: handbookDoc,
      chuong: 'Một số quy định chung',
      dieu: 'Mục 6: Đăng ký thi và Hoãn thi (ốm, lý do sức khỏe)',
      trang_pdf: 19,
      body: `${p18DangKyThi}\n\n${p19HoanThi}`,
    })
  );

  // P20: Split superseded Phúc khảo from Mục 7 (giấy xác nhận SV) & Mục 8 (tài chính)
  const p20 = getPage(20);
  const p20SplitMuc7 = p20.split(/(?=7\.\s*Nhận\/trả các giấy tờ xác nhận sinh viên)/i);
  const p20SupersededPhucKhao = p20SplitMuc7[0] || '';
  const p20FromMuc7 = p20SplitMuc7[1] || '';

  if (p19SupersededCongBo.trim() || p20SupersededPhucKhao.trim()) {
    chunks.push(
      makeManualChunk({
        id: 'sotay-2025-muc-6-phuckhao-superseded',
        doc: handbookDoc,
        chuong: 'Một số quy định chung',
        dieu: 'Mục 6: Công bố điểm thi và Phúc khảo (bản cũ trong Sổ tay 2025)',
        trang_pdf: 19,
        status: 'superseded',
        superseded_by: 'qd-1512,tb-phuckhao-2627',
        body: `${p19SupersededCongBo}\n\n${p20SupersededPhucKhao}`,
      })
    );
  }

  const p20SplitMuc8 = p20FromMuc7.split(/(?=8\.\s*Quy định về tài chính)/i);
  const muc7Text = p20SplitMuc8[0] || '';
  const muc8P20 = p20SplitMuc8[1] || '';

  if (muc7Text.trim()) {
    chunks.push(
      makeManualChunk({
        id: 'sotay-2025-muc-7-giay-xac-nhan',
        doc: handbookDoc,
        chuong: 'Một số quy định chung',
        dieu: 'Mục 7: Nhận/trả các giấy tờ xác nhận sinh viên',
        trang_pdf: 20,
        body: muc7Text,
      })
    );
  }

  // P21: Keep deadline & schedule of Phòng TCKT, STRICTLY EXCLUDE bank account section (Section 2.1!)
  const p21 = getPage(21);
  const p21SafePart = p21.split(/Thông tin tài khoản để sinh viên chuyển khoản/i)[0] || '';
  const p21FinanceText = p21SafePart
    .split(/(?=\* Hình thức và thời gian thu các khoản:)/i)[1] || '';

  chunks.push(
    makeManualChunk({
      id: 'sotay-2025-muc-8-tai-chinh-hoc-phi',
      doc: handbookDoc,
      chuong: 'Một số quy định chung',
      dieu: 'Mục 8: Quy định về tài chính và hạn đóng học phí (theo Sổ tay 2025)',
      trang_pdf: 20,
      body: `${muc8P20.split(/- Thu tiền điện sử dụng điều hòa/i)[0]}\n\n${p21FinanceText}`,
    })
  );

  // P47 (mục 6 only — stop strictly before II. CHƯƠNG TRÌNH ĐÀO TẠO SAU ĐẠI HỌC!)
  const p47 = getPage(47);
  const p47DacThu = p47.split(/II\.\s*CHƯƠNG TRÌNH ĐÀO TẠO SAU ĐẠI HỌC/i)[0] || '';
  if (p47DacThu.trim().length > 50) {
    chunks.push(
      makeManualChunk({
        id: 'sotay-2025-hoc-phan-dac-thu-nganh',
        doc: handbookDoc,
        chuong: 'Chương trình đào tạo đại học',
        dieu: 'Danh mục học phần đặc thù ngành trình độ đại học',
        trang_pdf: 47,
        body: p47DacThu,
      })
    );
  }
  // Note: PDF pages 47 (mục II) through 49 (Sau đại học) are intentionally NOT ingested (Section 2.1).

  // ------------------------------------------------------------
  // B. QĐ 738/2020 (bổ sung QĐ 748/2023) — Chuẩn tiếng Anh đầu ra (PDF P31-P32) -> `transitional`
  // ------------------------------------------------------------
  const qd738Doc = {
    doc_id: 'qd-738',
    parent_doc_id: 'sotay-2025',
    title: 'Quy định về Chuẩn tiếng Anh đầu ra đối với sinh viên đại học hệ chính quy (chuyển tiếp)',
    so_hieu: '738/QĐ-DHN (bổ sung 748/QĐ-DHN)',
    ngay_ky: '2020-09-18',
    source_type: 'sub_document',
    url_nguon: sotayUrl,
    page_url: sotayMeta.page_url,
    doi_tuong_ap_dung: 'Nhóm chuyển tiếp theo Điều 16 QĐ 976/QĐ-DHN (hoàn thành chương trình theo kế hoạch chuẩn năm học 2026-2027 trở về trước)',
    status: 'transitional',
    superseded_by: 'qd-976',
    corpus_version: 1,
  };
  documents.push(qd738Doc);

  const p31Qd738 = getPage(31).split(/(?=VI\.\s*Ngoại ngữ)/i)[1] || getPage(31);
  const p32BeforeTable = getPage(32).split(/Cambridge/i)[0] || '';
  const p32LuuY = getPage(32).split(/(?=Lưu ý:)/i)[1] || '';

  chunks.push(
    makeManualChunk({
      id: 'qd-738-chuan-tieng-anh-chuyen-tiep',
      doc: qd738Doc,
      chuong: 'Chuẩn đầu ra Ngoại ngữ (áp dụng cho nhóm chuyển tiếp theo Điều 16 QĐ 976/QĐ-DHN)',
      dieu: 'Mục 1-4: Chuẩn tiếng Anh đầu ra và bảng quy đổi chứng chỉ quốc tế',
      trang_pdf: 31,
      status: 'transitional',
      superseded_by: 'qd-976',
      body: `${p31Qd738}\n\n${p32BeforeTable}\n\n${CLEAN_TABLE_QD738}\n\n${p32LuuY}`,
    })
  );

  // ------------------------------------------------------------
  // C. Sub-documents inside sotay-2025 (PDF P51–P116)
  // ------------------------------------------------------------
  const makePageRange = (start, end, transformMap = {}) => {
    const arr = [];
    for (let p = start; p <= end; p++) {
      let text = getPage(p);
      if (transformMap[p]) text = transformMap[p](text);
      arr.push({ page: p, text });
    }
    return arr;
  };

  // 1) QĐ 537/QĐ-DHN (22/05/2025) — PDF P51–P72 (before Mục 2 QĐ 875)
  const qd537Doc = {
    doc_id: 'qd-537',
    parent_doc_id: 'sotay-2025',
    title: 'Quy chế đào tạo trình độ đại học của Trường Đại học Dược Hà Nội',
    so_hieu: '537/QĐ-DHN',
    ngay_ky: '2025-05-22',
    source_type: 'sub_document',
    url_nguon: sotayUrl,
    page_url: sotayMeta.page_url,
    status: 'approved',
    corpus_version: 1,
  };
  documents.push(qd537Doc);

  const qd537Pages = makePageRange(51, 72, {
    52: (txt) => {
      const before = txt.split(/Bảng 1\.\s*Thời gian đào tạo/i)[0] || '';
      const after = txt.split(/(?=Điều 3\.\s*Phương thức tổ chức đào tạo)/i)[1] || '';
      return `${before.trim()}\n\n${CLEAN_TABLE_QD537_BANG1}\n\n${after.trim()}`;
    },
    62: (txt) => {
      // Replace broken Bảng 6 with clean Markdown table
      const before = txt.split(/Bảng 6\./i)[0] || '';
      const after = txt.split(/(?=3\.\s*Những điểm chữ không được quy định)/i)[1] || '';
      return `${before.trim()}\n\n${CLEAN_TABLE_QD537_BANG6}\n\n${after.trim()}`;
    },
    72: (txt) => txt.split(/2\.\s*Quy định miễn học và công nhận điểm học phần tiếng Anh/i)[0] || '',
  });
  chunks.push(
    ...splitRegulationByArticles({
      doc: qd537Doc,
      pagesWithNumbers: qd537Pages,
      supersededArticles: {
        11: { status: 'superseded', superseded_by: 'qd-728' }, // Section 2.1: Điều 11 cũ -> superseded!
      },
    })
  );

  // 2) QĐ 875/QĐ-DHN (22/09/2022) — PDF P72–P73 (Miễn học tiếng Anh)
  const qd875Doc = {
    doc_id: 'qd-875',
    parent_doc_id: 'sotay-2025',
    title: 'Quy định miễn học và công nhận điểm học phần tiếng Anh cho sinh viên có chứng chỉ tiếng Anh quốc tế',
    so_hieu: '875/QĐ-DHN',
    ngay_ky: '2022-09-22',
    source_type: 'sub_document',
    url_nguon: sotayUrl,
    page_url: sotayMeta.page_url,
    status: 'approved',
    corpus_version: 1,
  };
  documents.push(qd875Doc);

  const p72Qd875 =
    getPage(72).split(/(?=1\.\s*Để phù hợp với việc thay đổi chương trình chi tiết)/i)[1] || '';
  const p72Qd875Intro = p72Qd875.split(/Điểm học phần được công nhận/i)[0] || '';
  const p73Qd875After =
    getPage(73)
      .split(/(?=2\.\s*Sinh viên có nhu cầu được miễn học)/i)[1]
      ?.split(/3\.\s*Quy định chuyển ngành/i)[0]
      ?.replace(/HIỆU TRƯỞNG[\s\S]*$/i, '') || '';

  chunks.push(
    makeManualChunk({
      id: 'qd-875-mien-hoc-tieng-anh',
      doc: qd875Doc,
      dieu: 'Mục 1-3: Miễn học và công nhận điểm học phần Tiếng Anh 1, Tiếng Anh 2',
      trang_pdf: 72,
      body: `${p72Qd875Intro.trim()}\n\n${CLEAN_TABLE_QD875}\n\n${p73Qd875After.trim()}`,
    })
  );

  // 3) QĐ 1389/QĐ-DHN (20/12/2024) — PDF P73–P78 (Chuyển ngành, chuyển CTĐT)
  const qd1389Doc = {
    doc_id: 'qd-1389',
    parent_doc_id: 'sotay-2025',
    title: 'Quy định chuyển ngành, chuyển chương trình đào tạo trình độ đại học',
    so_hieu: '1389/QĐ-DHN',
    ngay_ky: '2024-12-20',
    source_type: 'sub_document',
    url_nguon: sotayUrl,
    page_url: sotayMeta.page_url,
    status: 'approved',
    corpus_version: 1,
  };
  documents.push(qd1389Doc);
  chunks.push(
    ...splitRegulationByArticles({
      doc: qd1389Doc,
      pagesWithNumbers: makePageRange(73, 78, {
        73: (txt) => txt.split(/(?=3\.\s*Quy định chuyển ngành)/i)[1] || txt,
      }),
    })
  );

  // 4) QĐ 320/QĐ-DHN (12/05/2017) — PDF P79–P88 (Công tác sinh viên)
  const qd320Doc = {
    doc_id: 'qd-320',
    parent_doc_id: 'sotay-2025',
    title: 'Quy định công tác sinh viên Trường Đại học Dược Hà Nội',
    so_hieu: '320/QĐ-DHN',
    ngay_ky: '2017-05-12',
    source_type: 'sub_document',
    url_nguon: sotayUrl,
    page_url: sotayMeta.page_url,
    status: 'approved',
    corpus_version: 1,
  };
  documents.push(qd320Doc);
  chunks.push(
    ...splitRegulationByArticles({
      doc: qd320Doc,
      pagesWithNumbers: makePageRange(79, 88),
    })
  );

  // 5) QĐ 321/QĐ-DHN (12/05/2017, sửa đổi theo QĐ 481/2019) — PDF P89–P96 (Điểm rèn luyện)
  const qd321Doc = {
    doc_id: 'qd-321',
    parent_doc_id: 'sotay-2025',
    title: 'Quy định đánh giá kết quả rèn luyện của sinh viên Trường Đại học Dược Hà Nội',
    so_hieu: '321/QĐ-DHN (sửa đổi theo 481/QĐ-DHN)',
    ngay_ky: '2017-05-12',
    source_type: 'sub_document',
    url_nguon: sotayUrl,
    page_url: sotayMeta.page_url,
    status: 'approved',
    corpus_version: 1,
  };
  documents.push(qd321Doc);
  chunks.push(
    ...splitRegulationByArticles({
      doc: qd321Doc,
      pagesWithNumbers: makePageRange(89, 96),
    })
  );

  // 6) QĐ 894/QĐ-DHN (02/11/2017) — PDF P97–P103 (Nội trú, ngoại trú)
  const qd894Doc = {
    doc_id: 'qd-894',
    parent_doc_id: 'sotay-2025',
    title: 'Quy định về công tác sinh viên nội trú, ngoại trú Trường Đại học Dược Hà Nội',
    so_hieu: '894/QĐ-DHN',
    ngay_ky: '2017-11-02',
    source_type: 'sub_document',
    url_nguon: sotayUrl,
    page_url: sotayMeta.page_url,
    status: 'approved',
    corpus_version: 1,
  };
  documents.push(qd894Doc);
  chunks.push(
    ...splitRegulationByArticles({
      doc: qd894Doc,
      pagesWithNumbers: makePageRange(97, 103, {
        103: (txt) => txt.split(/7\.\s*Quy tắc ứng xử trên mạng xã hội/i)[0] || txt,
      }),
    })
  );

  // 7) QĐ 865/QĐ-DHN (09/11/2021) — PDF P103–P107 (Ứng xử mạng xã hội)
  const qd865Doc = {
    doc_id: 'qd-865',
    parent_doc_id: 'sotay-2025',
    title: 'Quy tắc ứng xử trên mạng xã hội của viên chức, người lao động và người học',
    so_hieu: '865/QĐ-DHN',
    ngay_ky: '2021-11-09',
    source_type: 'sub_document',
    url_nguon: sotayUrl,
    page_url: sotayMeta.page_url,
    status: 'approved',
    corpus_version: 1,
  };
  documents.push(qd865Doc);
  chunks.push(
    ...splitRegulationByArticles({
      doc: qd865Doc,
      pagesWithNumbers: makePageRange(103, 107, {
        103: (txt) => txt.split(/(?=7\.\s*Quy tắc ứng xử trên mạng xã hội)/i)[1] || '',
        107: (txt) => txt.split(/8\.\s*Quy định về chính sách học bổng/i)[0] || txt,
      }),
    })
  );

  // 8) QĐ 829/QĐ-DHN (21/08/2025) — PDF P107–P116 (Chính sách học bổng)
  const qd829Doc = {
    doc_id: 'qd-829',
    parent_doc_id: 'sotay-2025',
    title: 'Quy định về chính sách học bổng cho sinh viên Trường Đại học Dược Hà Nội',
    so_hieu: '829/QĐ-DHN',
    ngay_ky: '2025-08-21',
    source_type: 'sub_document',
    url_nguon: sotayUrl,
    page_url: sotayMeta.page_url,
    status: 'approved',
    corpus_version: 1,
  };
  documents.push(qd829Doc);
  chunks.push(
    ...splitRegulationByArticles({
      doc: qd829Doc,
      pagesWithNumbers: makePageRange(107, 116, {
        107: (txt) => txt.split(/(?=8\.\s*Quy định về chính sách học bổng)/i)[1] || '',
      }),
    })
  );

  // ------------------------------------------------------------
  // D. tb-phuckhao-2627.pdf (16/11/2026) — Text PDF, 2 pages
  // ------------------------------------------------------------
  const tbDoc = {
    doc_id: 'tb-phuckhao-2627',
    parent_doc_id: null,
    title: 'Thông báo về việc thực hiện phúc khảo bài thi kết thúc học phần của sinh viên năm học 2026-2027',
    so_hieu: 'TB Phúc khảo 2026-2027 (16/11/2026)',
    ngay_ky: '2026-11-16',
    source_type: 'text_pdf',
    url_nguon: tbMeta.source_url,
    page_url: tbMeta.page_url,
    raw_file_path: tbMeta.file,
    sha256: tbMeta.sha256,
    page_count: 2,
    doi_tuong_ap_dung: 'Sinh viên đại học năm học 2026-2027',
    status: 'approved',
    corpus_version: 1,
  };
  documents.push(tbDoc);

  const tbPages = execFileSync('pdftotext', [join(RAW_DIR, 'tb-phuckhao-2627.pdf'), '-'])
    .toString('utf8')
    .split('\f')
    .map((p) => cleanPageText(p))
    .filter(Boolean);

  tbPages.forEach((txt, idx) => {
    chunks.push(
      makeManualChunk({
        id: `tb-phuckhao-2627-p${idx + 1}`,
        doc: tbDoc,
        dieu: idx === 0 ? 'Mục 1-4: Thời hạn, lệ phí và quy trình đăng ký phúc khảo 2026-2027' : 'Mục 5: Lưu ý các học phần không nhận phúc khảo online',
        trang_pdf: idx + 1,
        body: txt,
      })
    );
  });

  // ------------------------------------------------------------
  // E. ts-2026.html (03/04/2026) — Tuition ("dự kiến") & contacts only
  // ------------------------------------------------------------
  const tsDoc = {
    doc_id: 'ts-2026',
    parent_doc_id: null,
    title: 'Thông tin tuyển sinh đại học năm 2026 hình thức chính quy (Học phí dự kiến & Liên hệ)',
    so_hieu: 'Thông tin Tuyển sinh 2026',
    ngay_ky: '2026-04-03',
    source_type: 'web',
    url_nguon: tsMeta.source_url,
    page_url: tsMeta.page_url,
    raw_file_path: tsMeta.file,
    sha256: tsMeta.sha256,
    page_count: 1,
    doi_tuong_ap_dung: 'Thí sinh và sinh viên tuyển sinh năm 2026-2027',
    status: 'approved',
    corpus_version: 1,
  };
  documents.push(tsDoc);

  const tsHtml = await readFile(join(RAW_DIR, 'ts-2026.html'), 'utf8');
  const tsPlain = nfc(
    tsHtml
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, '\n')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\n{2,}/g, '\n')
  );
  const tuitionStart = tsPlain.search(/10\.\s*Thông tin về học phí/i);
  const tuitionEnd = tsPlain.search(/11\.\s*Thông tin về tuyển sinh/i);
  const tuitionText =
    tuitionStart >= 0 && tuitionEnd > tuitionStart
      ? tsPlain
          .slice(tuitionStart, tuitionEnd)
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .join('\n')
      : '';

  if (tuitionText) {
    chunks.push(
      makeManualChunk({
        id: 'ts-2026-hoc-phi-du-kien',
        doc: tsDoc,
        chuong: 'Mục 10: Thông tin về học phí năm học 2026-2027 (MỨC DỰ KIẾN)',
        dieu: 'Mục 10: Học phí dự kiến năm học 2026-2027',
        trang_pdf: null,
        body: `Lưu ý quan trọng: Các mức học phí năm học 2026-2027 dưới đây là mức DỰ KIẾN theo Thông tin tuyển sinh ngày 03/4/2026.\n\n${tuitionText}`,
      })
    );
  }

  // Write deterministic JSON corpus
  await writeFile(join(CORPUS_DIR, 'documents.json'), JSON.stringify(documents, null, 2), 'utf8');
  await writeFile(join(CORPUS_DIR, 'chunks.json'), JSON.stringify(chunks, null, 2), 'utf8');

  // Verify zero bank account number leakage!
  const leakedBank = chunks.filter((c) => /1600\.?2888\.?66/i.test(c.content));
  if (leakedBank.length > 0) {
    throw new Error(`SECURITY VIOLATION: Bank account leaked in chunks: ${leakedBank.map((c) => c.id).join(', ')}`);
  }

  const byStatus = chunks.reduce((acc, c) => {
    acc[c.status] = (acc[c.status] || 0) + 1;
    return acc;
  }, {});

  console.log(`Ingested ${documents.length} documents and ${chunks.length} chunks into data/policies/corpus/`);
  console.log('Chunks by status:', byStatus);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
