#!/usr/bin/env node
/**
 * Tải một lần 7 nguồn văn bản quy chế chính thức của Trường Đại học Dược Hà Nội (HUP)
 * - Giữ nguyên http:// cho daotao.hup.edu.vn (https trả 404).
 * - Đọc link từ thẻ <a> trên trang chỉ mục và trang con (không tự ghép URL có dấu).
 * - Giãn cách >= 2.2 giây giữa mỗi lần tải.
 * - Lưu file gốc vào data/policies/raw/ kèm SHA-256 trong manifest.json.
 */
import { createHash } from 'node:crypto';
import { mkdir, writeFile, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

const OUT_DIR = join(process.cwd(), 'data', 'policies', 'raw');
const MANIFEST_PATH = join(OUT_DIR, 'manifest.json');
const DELAY_MS = 2200;
const UA = 'HUP-Corner-Policy-Fetcher/1.0 (+https://hupcorner.vercel.app)';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SOURCES = [
  {
    id: 'sotay-2025',
    indexUrl: 'http://daotao.hup.edu.vn/Pages/QuyCheQuyDinh.aspx',
    titleMatch: /Những điều cần biết đối với sinh viên\s*-\s*Năm 2025/i,
    kind: 'text_pdf',
    so_hieu: 'Sổ tay sinh viên 2025',
    ngay_ky: '2025-10-01',
    ext: 'pdf',
  },
  {
    id: 'qd-728',
    indexUrl: 'http://daotao.hup.edu.vn/Pages/QuyCheQuyDinh.aspx',
    titleMatch: /Quyết định sửa đổi Điều 11 Quy chế đào tạo trình độ đại học/i,
    kind: 'scan_pdf',
    so_hieu: '728/QĐ-DHN',
    ngay_ky: '2025-01-01',
    ext: 'pdf',
  },
  {
    id: 'qd-1512',
    indexUrl: 'http://daotao.hup.edu.vn/Pages/QuyCheQuyDinh.aspx',
    titleMatch: /Quy định hoạt động kiểm tra đánh giá kết quả học tập của người học \(trình độ đại học\) 2025/i,
    kind: 'scan_pdf',
    so_hieu: '1512/QĐ-DHN',
    ngay_ky: '2025-12-31',
    ext: 'pdf',
  },
  {
    id: 'qd-976',
    indexUrl: 'http://daotao.hup.edu.vn/Pages/QuyCheQuyDinh.aspx',
    titleMatch: /Quy định công nhận văn bằng chứng chỉ làm căn cứ xét đạt chuẩn đầu ra tiếng Anh đối với người học 2026/i,
    kind: 'scan_pdf',
    so_hieu: '976/QĐ-DHN',
    ngay_ky: '2026-07-31',
    ext: 'pdf',
  },
  {
    id: 'qd-811',
    indexUrl: 'http://daotao.hup.edu.vn/Pages/QuyCheQuyDinh.aspx',
    titleMatch: /Quyết định Ban hành Quy định tạm thời về Chính sách Học bổng tân sinh viên tài năng/i,
    kind: 'scan_pdf',
    so_hieu: '811/QĐ-DHN',
    ngay_ky: '2026-07-01',
    ext: 'pdf',
  },
  {
    id: 'tb-phuckhao-2627',
    indexUrl: 'http://daotao.hup.edu.vn/Khaothi/Pages/default.aspx',
    titleMatch: /Thông báo về việc thực hiện phúc khảo bài thi kết thúc học phần của sinh viên năm học 2026-2027/i,
    kind: 'text_pdf',
    so_hieu: 'TB Phúc khảo 2026-2027',
    ngay_ky: '2026-11-16',
    ext: 'pdf',
  },
  {
    id: 'ts-2026',
    directUrl: 'https://tuyensinh.hup.edu.vn/noidung/1250/THONG-TIN-TUYEN-SINH-DAI-HOC-NAM-2026-HINH-THUC-CHINH-QUY',
    title: 'Thông tin tuyển sinh đại học năm 2026 hình thức chính quy',
    kind: 'web',
    so_hieu: 'Tuyển sinh 2026',
    ngay_ky: '2026-04-03',
    ext: 'html',
  },
];

function extractAnchors(html, baseUrl) {
  const results = [];
  for (const m of html.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const rawHref = m[1].trim();
    const text = m[2]
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:')) continue;
    let absUrl;
    try {
      absUrl = new URL(rawHref, baseUrl).toString();
    } catch {
      continue;
    }
    results.push({ href: rawHref, url: absUrl, text });
  }
  return results;
}

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return await res.text();
}

async function fetchBuffer(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

async function fileExists(p) {
  try {
    const s = await stat(p);
    return s.size > 0;
  } catch {
    return false;
  }
}

async function main() {
  const force = process.argv.includes('--force');
  await mkdir(OUT_DIR, { recursive: true });

  let existingManifest = { fetched_at: null, items: {} };
  try {
    existingManifest = JSON.parse(await readFile(MANIFEST_PATH, 'utf8'));
  } catch {
    // fresh manifest
  }

  const indexHtmlCache = new Map();
  const manifestItems = { ...(existingManifest.items || {}) };

  for (const src of SOURCES) {
    const outFile = join(OUT_DIR, `${src.id}.${src.ext}`);
    if (!force && (await fileExists(outFile)) && manifestItems[src.id]?.sha256) {
      console.log(`[SKIP] ${src.id} already downloaded (${manifestItems[src.id].bytes} bytes)`);
      continue;
    }

    if (src.kind === 'web') {
      console.log(`[FETCH WEB] ${src.id} <- ${src.directUrl}`);
      const buf = await fetchBuffer(src.directUrl);
      await writeFile(outFile, buf);
      manifestItems[src.id] = {
        id: src.id,
        title: src.title,
        so_hieu: src.so_hieu,
        ngay_ky: src.ngay_ky,
        kind: src.kind,
        page_url: src.directUrl,
        source_url: src.directUrl,
        file: `data/policies/raw/${src.id}.${src.ext}`,
        bytes: buf.length,
        sha256: sha256(buf),
        fetched_at: new Date().toISOString(),
      };
      console.log(`  OK: ${buf.length} bytes, sha256=${manifestItems[src.id].sha256.slice(0, 16)}...`);
      await sleep(DELAY_MS);
      continue;
    }

    // Fetch index page (cached per indexUrl)
    let indexHtml = indexHtmlCache.get(src.indexUrl);
    if (!indexHtml) {
      console.log(`[INDEX] ${src.indexUrl}`);
      indexHtml = await fetchText(src.indexUrl);
      indexHtmlCache.set(src.indexUrl, indexHtml);
      await sleep(DELAY_MS);
    }

    const indexAnchors = extractAnchors(indexHtml, src.indexUrl);
    const matched = indexAnchors.find((a) => src.titleMatch.test(a.text));
    if (!matched) {
      console.error(`[ERROR] Cannot find link for ${src.id} on ${src.indexUrl}`);
      continue;
    }

    console.log(`[SUBPAGE] ${src.id}: "${matched.text}" -> ${matched.url}`);
    const subHtml = await fetchText(matched.url);
    await sleep(DELAY_MS);

    const subAnchors = extractAnchors(subHtml, matched.url);
    const pdfAnchor = subAnchors.find((a) => /\.pdf(\?|$)/i.test(a.url) || /\.pdf(\?|$)/i.test(a.href));
    if (!pdfAnchor) {
      console.error(`[ERROR] No PDF link found on subpage ${matched.url}`);
      console.error('  Anchors found:', subAnchors.filter((a) => /file|tai|doc|pdf|attachment/i.test(a.url + a.text)).slice(0, 5));
      continue;
    }

    console.log(`[DOWNLOAD PDF] ${src.id} <- ${pdfAnchor.url}`);
    const buf = await fetchBuffer(pdfAnchor.url);
    if (buf.subarray(0, 4).toString('latin1') !== '%PDF') {
      throw new Error(`Downloaded file for ${src.id} is not a valid PDF (header: ${buf.subarray(0, 16).toString('latin1')})`);
    }
    await writeFile(outFile, buf);
    manifestItems[src.id] = {
      id: src.id,
      title: matched.text,
      so_hieu: src.so_hieu,
      ngay_ky: src.ngay_ky,
      kind: src.kind,
      page_url: matched.url,
      source_url: pdfAnchor.url,
      file: `data/policies/raw/${src.id}.${src.ext}`,
      bytes: buf.length,
      sha256: sha256(buf),
      fetched_at: new Date().toISOString(),
    };
    console.log(`  OK: ${buf.length} bytes, sha256=${manifestItems[src.id].sha256.slice(0, 16)}...`);
    await sleep(DELAY_MS);
  }

  await writeFile(
    MANIFEST_PATH,
    JSON.stringify({ fetched_at: new Date().toISOString(), items: manifestItems }, null, 2),
    'utf8'
  );
  console.log(`\nManifest saved to ${MANIFEST_PATH} (${Object.keys(manifestItems).length}/${SOURCES.length} sources).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
