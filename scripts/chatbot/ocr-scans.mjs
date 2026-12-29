#!/usr/bin/env node
/**
 * Dual-pass OCR pipeline for HUP scanned policy PDFs (Section 3.2 & 3.3):
 * - Renders PDF pages to JPEG via `pdftoppm` into `public/policy-pages/<doc_id>/page-<n>.jpg`
 * - Runs TWO independent OCR passes via `gemini-3.5-flash-lite` (1-2 pages per call)
 * - Flags every discrepancy in numbers, dates, negations ("không"), and Article/clause numbers
 * - Outputs chunks strictly with status = "draft" (NEVER auto-approves; admin reviews in /admin/chatbot)
 *
 * Usage:
 *   GEMINI_API_KEY=... node scripts/chatbot/ocr-scans.mjs [--render-only] [--doc=qd-728]
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const RAW_DIR = join(ROOT, 'data', 'policies', 'raw');
const CORPUS_DIR = join(ROOT, 'data', 'policies', 'corpus');
const PAGES_DIR = join(ROOT, 'public', 'policy-pages');
const OCR_MODEL = 'gemini-3.5-flash-lite';

const SCAN_TARGETS = [
  { doc_id: 'qd-728', startPage: 1, endPage: 2, so_hieu: '728/QĐ-DHN', ngay_ky: '2025-01-01' },
  { doc_id: 'qd-1512', startPage: 2, endPage: 27, so_hieu: '1512/QĐ-DHN', ngay_ky: '2025-12-31' },
  { doc_id: 'qd-976', startPage: 1, endPage: 10, so_hieu: '976/QĐ-DHN', ngay_ky: '2026-07-31' },
  { doc_id: 'qd-811', startPage: 1, endPage: 3, so_hieu: '811/QĐ-DHN', ngay_ky: '2026-07-01' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stripAccents(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s.,/%-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sha256(str) {
  return createHash('sha256').update(str.normalize('NFC')).digest('hex');
}

function comparePasses(pass1, pass2) {
  const l1s = pass1.normalize('NFC').split('\n').map((s) => s.trim()).filter(Boolean);
  const l2s = pass2.normalize('NFC').split('\n').map((s) => s.trim()).filter(Boolean);
  const diffs = [];
  const max = Math.max(l1s.length, l2s.length);
  const grab = (s, re) => [...s.matchAll(re)].map((m) => m[0].toLowerCase().replace(/\s+/g, ' '));

  for (let i = 0; i < max; i++) {
    const a = l1s[i] || '';
    const b = l2s[i] || '';
    if (a === b) continue;

    for (const [kind, re] of [
      ['date', /\b\d{1,2}\/\d{1,2}(?:\/\d{4})?\b/g],
      ['article', /(?:^|[^\p{L}\p{N}])(?:điều|khoản|phụ lục)\s+\d+(?=$|[^\p{L}\p{N}])/giu],
      ['number', /\b\d+(?:[.,]\d+)?%?\b/g],
      ['negation', /(?:^|[^\p{L}\p{N}])(không|chưa|ngoại trừ|trừ trường hợp|cấm|bãi bỏ)(?=$|[^\p{L}\p{N}])/giu],
    ]) {
      const g1 = grab(a, re);
      const g2 = grab(b, re);
      if (g1.join('|') !== g2.join('|')) {
        diffs.push({
          kind,
          pass1: g1.join(', ') || '(trống)',
          pass2: g2.join(', ') || '(trống)',
          context: `Dòng ${i + 1}: "${a.slice(0, 120)}" vs "${b.slice(0, 120)}"`,
        });
      }
    }
    if (a.includes('[?]') || b.includes('[?]')) {
      diffs.push({
        kind: 'text',
        pass1: a.slice(0, 140),
        pass2: b.slice(0, 140),
        context: `Dòng ${i + 1}: có dấu [?] cần kiểm tra ảnh gốc`,
      });
    }
  }
  return diffs;
}

async function renderPages(docId, pdfPath, startPage, endPage) {
  const outDir = join(PAGES_DIR, docId);
  await mkdir(outDir, { recursive: true });
  const prefix = join(outDir, '_tmp');
  execFileSync('pdftoppm', [
    '-jpeg',
    '-jpegopt',
    'quality=78',
    '-r',
    '135',
    '-f',
    String(startPage),
    '-l',
    String(endPage),
    pdfPath,
    prefix,
  ]);
  const files = await readdir(outDir);
  const rendered = [];
  for (const f of files) {
    const m = f.match(/^_tmp-(\d+)\.jpg$/);
    if (!m) continue;
    const pageNum = Number.parseInt(m[1], 10);
    const targetName = `page-${pageNum}.jpg`;
    await rename(join(outDir, f), join(outDir, targetName));
    rendered.push({ page: pageNum, filePath: join(outDir, targetName), publicPath: `/policy-pages/${docId}/${targetName}` });
  }
  rendered.sort((a, b) => a.page - b.page);
  return rendered;
}

async function callGeminiOcr(apiKey, imagePath, passNumber) {
  const imgBase64 = (await readFile(imagePath)).toString('base64');
  const prompt =
    passNumber === 1
      ? 'Hãy chép NGUYÊN VĂN toàn bộ chữ, bảng biểu, số Điều, khoản, con số, ngày tháng trong trang văn bản tiếng Việt này. TUYỆT ĐỐI KHÔNG tóm tắt, không sửa câu chữ. Chuyển bảng sang Markdown giữ nguyên tên cột. Chỗ nào mờ hoặc không chắc chắn hãy ghi chính xác ký hiệu [?] ngay tại vị trí đó.'
      : 'Thực hiện đọc OCR độc lập lần 2 cho trang văn bản pháp quy tiếng Việt này. Chép nguyên văn từng ký tự, đặc biệt cẩn trọng với mọi con số, ngày tháng, từ phủ định ("không", "chưa", "trừ") và số Điều/khoản. Chuyển bảng sang Markdown. Ghi [?] nếu mờ/không chắc. Không tóm tắt.';

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${OCR_MODEL}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              { inlineData: { mimeType: 'image/jpeg', data: imgBase64 } },
            ],
          },
        ],
        generationConfig: {
          temperature: passNumber === 1 ? 0 : 0.1,
          thinkingConfig: { thinkingLevel: 'LOW', includeThoughts: false },
        },
      }),
      signal: AbortSignal.timeout(45000),
    }
  );

  const json = await res.json();
  if (!res.ok) {
    throw new Error(`Gemini OCR HTTP ${res.status}: ${json?.error?.message || JSON.stringify(json)}`);
  }
  return (json?.candidates?.[0]?.content?.parts || [])
    .map((p) => p.text || '')
    .join('\n')
    .trim();
}

async function main() {
  const renderOnly = process.argv.includes('--render-only');
  const docFilterArg = process.argv.find((a) => a.startsWith('--doc='));
  const docFilter = docFilterArg ? docFilterArg.split('=')[1] : null;
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!renderOnly && !apiKey) {
    console.error('Thiếu GEMINI_API_KEY. Hãy đặt biến môi trường GEMINI_API_KEY hoặc chạy với --render-only để tạo ảnh trang trước.');
    process.exit(1);
  }

  const manifest = JSON.parse(await readFile(join(RAW_DIR, 'manifest.json'), 'utf8'));
  const targets = docFilter ? SCAN_TARGETS.filter((t) => t.doc_id === docFilter) : SCAN_TARGETS;
  const draftChunks = [];

  for (const target of targets) {
    const meta = manifest.items?.[target.doc_id];
    if (!meta) {
      console.warn(`[SKIP] Missing raw PDF for ${target.doc_id}`);
      continue;
    }
    console.log(`[RENDER] ${target.doc_id} pages ${target.startPage}..${target.endPage}`);
    const rendered = await renderPages(
      target.doc_id,
      join(RAW_DIR, `${target.doc_id}.pdf`),
      target.startPage,
      target.endPage
    );
    console.log(`  Rendered ${rendered.length} page images into public/policy-pages/${target.doc_id}/`);

    if (renderOnly) continue;

    for (const pg of rendered) {
      console.log(`  [OCR 2-pass] ${target.doc_id} page ${pg.page}...`);
      const pass1 = await callGeminiOcr(apiKey, pg.filePath, 1);
      await sleep(4500); // Stay cleanly under 15 RPM free-tier limit
      const pass2 = await callGeminiOcr(apiKey, pg.filePath, 2);
      await sleep(4500);

      const diffs = comparePasses(pass1, pass2);
      const content = `[${meta.title} | ${target.so_hieu} (${target.ngay_ky}) | Trang PDF ${pg.page}]\n${pass1}`;
      draftChunks.push({
        id: `${target.doc_id}-p${pg.page}`,
        doc_id: target.doc_id,
        title: meta.title,
        so_hieu: target.so_hieu,
        ngay_ky: target.ngay_ky,
        chuong: null,
        dieu: `Trang ${pg.page}`,
        khoan: null,
        trang_pdf: pg.page,
        page_image_path: pg.publicPath,
        url_nguon: meta.source_url,
        doi_tuong_ap_dung: 'Sinh viên trình độ đại học HUP',
        status: 'draft', // MUST stay draft until human admin approves!
        superseded_by: null,
        content,
        content_unaccent: stripAccents(content),
        ocr_pass_1: pass1,
        ocr_pass_2: pass2,
        ocr_diffs: diffs,
        content_hash: sha256(content),
        corpus_version: 1,
      });
      console.log(`    Page ${pg.page}: ${diffs.length} flagged diff(s)`);
    }
  }

  if (!renderOnly) {
    await mkdir(CORPUS_DIR, { recursive: true });
    const outPath = join(CORPUS_DIR, 'ocr-drafts.json');
    await writeFile(outPath, JSON.stringify(draftChunks, null, 2), 'utf8');
    console.log(`\nSaved ${draftChunks.length} DRAFT OCR chunks to ${outPath}.`);
    console.log('Next: sync to DB (`node scripts/chatbot/sync-corpus-to-db.mjs`) and review in /admin/chatbot.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
