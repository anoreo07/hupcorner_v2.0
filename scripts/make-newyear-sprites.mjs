// Chạy: node scripts/make-newyear-sprites.mjs [thư mục đích]
// Tạo hình pixel riêng cho Tết Dương lịch và tải thêm emoji SerenityOS (BSD 2-Clause).
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const OUT = process.argv[2] ?? "public/event-sprites";
const BASE = "https://raw.githubusercontent.com/SerenityOS/serenity/091b027deb78b7944bb64656d0c5141f3c0b6fa2/Base/res/emoji";
const EMOJI = {
  "cat-orange": "U+1F408", "cat-black": "U+1F408_U+200D_U+2B1B", trumpet: "U+1F3BA",
  drum: "U+1F941", "music-notes": "U+1F3B6", "test-tube": "U+1F9EA", pill: "U+1F48A",
  owl: "U+1F989", "mantel-clock": "U+1F570", "shooting-star": "U+1F320",
  cake: "U+1F382", "party-face": "U+1F973", gift: "U+1F381", bell: "U+1F514",
};

// Bảng vẽ pixel tối giản: lưu màu theo tọa độ, xuất SVG gộp theo hàng.
function canvas(w, h) {
  const g = Array.from({ length: h }, () => Array(w).fill(null));
  const px = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) g[y][x] = c; };
  const rect = (x, y, rw, rh, c) => { for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) px(x + i, y + j, c); };
  const svg = () => {
    let s = "";
    g.forEach((row, y) => { for (let x = 0; x < w;) { const c = row[x]; let n = 1; while (x + n < w && row[x + n] === c) n++; if (c) s += `<path fill="${c}" d="M${x} ${y}h${n}v1h-${n}z"/>`; x += n; } });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${s}</svg>\n`;
  };
  return { px, rect, svg };
}
const files = {};
const WALL = "#d6d0c2", WALL2 = "#c6bfae", INK = "#8f8776", LIT = "#eab52c", DIM = "#b3ab99", RED = "#d23b2f";

// Dãy nhà phố nối liền được theo chiều ngang (160x34).
{
  const c = canvas(160, 34);
  const B = [[0, 14, 16], [14, 10, 24], [24, 16, 13], [40, 9, 28], [49, 13, 18], [62, 11, 22], [73, 17, 12], [90, 10, 26], [100, 14, 15], [114, 9, 21], [123, 15, 11], [138, 10, 25], [148, 12, 17]];
  B.forEach(([x, w, h], i) => {
    const y = 34 - h; c.rect(x, y, w, h, i % 2 ? WALL2 : WALL); c.rect(x, y, w, 1, INK);
    if (i % 3 === 0) { c.rect(x + 2, y - 3, 4, 3, INK); }
    if (i % 4 === 1) c.rect(x + (w >> 1), y - 5, 1, 5, INK);
    for (let yy = y + 3, r = 0; yy < 32; yy += 4, r++) for (let xx = x + 2, k = 0; xx < x + w - 2; xx += 3, k++) c.rect(xx, yy, 1, 2, (r * 5 + k * 3 + i) % 4 === 0 ? LIT : DIM);
  });
  files["city-tile"] = c.svg();
}
// Tháp Rùa trên gò cỏ (44x40).
{
  const c = canvas(44, 40);
  c.rect(2, 37, 40, 3, "#8fae7c"); c.rect(6, 35, 32, 2, "#a7c094");
  const tier = (x, y, w, h, n) => {
    c.rect(x, y, w, h, WALL); c.rect(x - 1, y, w + 2, 1, INK); c.rect(x, y + 1, w, 1, WALL2);
    const gap = w / n; for (let i = 0; i < n; i++) { const ax = Math.round(x + gap * i + gap / 2 - 1); c.rect(ax, y + 4, 3, h - 4, LIT); c.px(ax + 1, y + 3, LIT); c.px(ax, y + 4, INK); c.px(ax + 2, y + 4, INK); }
  };
  tier(8, 25, 28, 10, 5); tier(12, 16, 20, 9, 3); tier(17, 9, 10, 7, 1);
  c.rect(15, 8, 14, 1, INK); c.rect(17, 7, 10, 1, INK); c.rect(19, 6, 6, 1, INK); c.px(14, 7, INK); c.px(29, 7, INK); c.rect(21, 4, 2, 2, INK);
  c.px(21, 2, LIT); c.px(22, 2, LIT); c.px(21, 3, LIT); c.px(22, 3, LIT);
  files["thap-rua"] = c.svg();
}
// Khuê Văn Các (36x40).
{
  const c = canvas(36, 40);
  c.rect(3, 38, 30, 2, INK); c.rect(5, 36, 26, 2, WALL2);
  for (const x of [7, 13, 20, 26]) c.rect(x, 24, 3, 12, WALL);
  c.rect(5, 22, 26, 2, INK); c.rect(8, 12, 20, 10, RED); c.rect(9, 13, 18, 8, "#b52f25");
  const sun = [".LLLL.", "LLLLLL", "LLLLLL", "LLLLLL", "LLLLLL", ".LLLL."];
  sun.forEach((r, j) => [...r].forEach((ch, i) => ch === "L" && c.px(15 + i, 14 + j, LIT)));
  for (const [x, y] of [[13, 13], [22, 13], [13, 20], [22, 20], [12, 17], [23, 17]]) c.px(x, y, LIT);
  const roof = (y, x, w) => { c.rect(x, y, w, 1, INK); c.rect(x + 2, y - 1, w - 4, 1, INK); c.rect(x + 4, y - 2, w - 8, 1, INK); c.px(x - 1, y - 1, INK); c.px(x + w, y - 1, INK); };
  roof(11, 4, 28); roof(7, 8, 20); c.rect(12, 8, 12, 2, RED); c.rect(16, 3, 4, 2, INK); c.px(17, 2, LIT); c.px(18, 2, LIT);
  files["khue-van-cac"] = c.svg();
}
// Một nhịp cầu Long Biên, nối liền được (48x26).
{
  const c = canvas(48, 26);
  c.rect(0, 18, 48, 2, INK); c.rect(21, 20, 6, 6, WALL2); c.rect(20, 20, 8, 1, INK);
  const top = (x) => Math.round(16 - 13 * Math.sin((Math.PI * x) / 47));
  for (let x = 0; x < 48; x++) { c.px(x, top(x), INK); c.px(x, top(x) + 1, INK); }
  for (let x = 6; x < 46; x += 6) for (let y = top(x) + 2; y < 18; y++) c.px(x, y, DIM);
  for (let x = 6; x < 42; x += 6) for (let i = 0; i < 6; i++) { const a = top(x) + 2, b = 17; c.px(x + i, Math.round(x < 24 ? b - ((b - a) * i) / 6 : a + ((b - a) * i) / 6), DIM); }
  for (let x = 6; x < 46; x += 12) c.px(x, top(x), LIT);
  files["cau-long-bien"] = c.svg();
}
// Chữ số bảng đèn 9x13, mỗi số một file để ghép năm bất kỳ.
{
  const F = ["01110100011001110101110011000101110", "00100011000010000100001000010001110", "01110100010000100010001000100011111", "11111000100010000010000011000101110", "00010001100101010010111110001000010", "11111100001111000001000011000101110", "00110010001000011110100011000101110", "11111000010001000100010000100001000", "01110100011000101110100011000101110", "01110100011000101111000010001001100"];
  F.forEach((bits, d) => {
    const c = canvas(12, 16); c.rect(0, 0, 12, 16, "#161616");
    [...bits].forEach((b, i) => c.rect(1 + (i % 5) * 2, 1 + Math.floor(i / 5) * 2, 2, 2, b === "1" ? "#ffc933" : "#26231c"));
    [...bits].forEach((b, i) => b === "1" && c.px(1 + (i % 5) * 2, 1 + Math.floor(i / 5) * 2, "#fff1b8"));
    files[`digit-${d}`] = c.svg();
  });
}
// Mũ tiệc (9x9) để đội cho nhân vật và logo.
{
  const c = canvas(9, 9);
  ["....Y....", "...YYY...", "....R....", "...RRR...", "...YRR...", "..RRYRR..", "..RRRYR..", ".RYRRRRY.", ".WWWWWWW."].forEach((r, y) => [...r].forEach((k, x) => k !== "." && c.px(x, y, { Y: "#ffc933", R: "#d23b2f", W: "#c9b98f" }[k])));
  files["party-hat"] = c.svg();
}

await mkdir(OUT, { recursive: true });
for (const [n, s] of Object.entries(files)) await writeFile(join(OUT, `${n}.svg`), s);
for (const [n, code] of Object.entries(EMOJI)) {
  const r = await fetch(`${BASE}/${encodeURIComponent(code)}.png`);
  if (!r.ok) throw new Error(`${r.status} ${n}`);
  await writeFile(join(OUT, `${n}.png`), Buffer.from(await r.arrayBuffer()));
}
console.log(`OK: ${Object.keys(files).length} SVG + ${Object.keys(EMOJI).length} PNG -> ${OUT}`);
