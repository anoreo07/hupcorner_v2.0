// Chạy: node scripts/make-event-sprites-v2.mjs [thư mục đích]
// Hình có viền dựa trên emoji SerenityOS (BSD 2-Clause); hoa cúc và hoa phượng là hình tự vẽ.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const OUT = process.argv[2] ?? "public/event-sprites";

// Mỗi ký tự là 1 pixel, "." là trong suốt.
const SPRITES = {
  "dove-outline": {
    colors: {"A": "#000000", "B": "#4b5563", "C": "#6a803d", "D": "#b0b0b0", "E": "#e0e0e0", "F": "#ffc433"},
    rows: [
      "............",
      ".......B..B.",
      ".B....BDBBEB",
      "BCBBBBDDDEEB",
      "BCBEEEDDEEEB",
      "BFFEAEDEEEB.",
      "BCBEEEEEEBB.",
      ".B.BEEEEEEEB",
      "...BEEEEEEEB",
      "....BEEEEEEB",
      ".....BBBEEB.",
      "........BB.."
    ],
  },
  "pho-outline": {
    colors: {"A": "#5b4636", "B": "#6b2d08", "C": "#7a3c16", "D": "#8f563b", "E": "#99e550", "F": "#b99c8d", "G": "#d8d8d8", "H": "#ddaf64", "I": "#efcb90", "J": "#ffffff"},
    rows: [
      ".........AA.",
      "....AAAAAIIA",
      "..AAGGIIIAA.",
      ".AGGJDHHHHHA",
      "AGJBEFFDBJGA",
      "AGBECEEBCBGA",
      "AGGGEEBCGGGA",
      "AGJJGGGGJJGA",
      ".AGJJJJJJGA.",
      ".AGGJJJJGGA.",
      "..AAGGGGAA..",
      "....AAAA...."
    ],
  },
  "hot-drink-outline": {
    colors: {"A": "#6b4a4a", "B": "#cdc7c7", "C": "#dccccc", "D": "#e05b5b", "E": "#ffffff"},
    rows: [
      ".........",
      "..B..B...",
      ".B..B....",
      ".AAAAA...",
      "ACCCCCAA.",
      "ACDCDCCCA",
      "ACDDDCACA",
      "ACCDCCCCA",
      "ACCCCCAA.",
      ".ACCCAAA.",
      "AEEEEEEEA",
      ".AAAAAAA."
    ],
  },
  "ice-cream-outline": {
    colors: {"A": "#7a5230", "B": "#d5ad5b", "C": "#e4e0d4", "D": "#e9e5d9", "E": "#eac67c"},
    rows: [
      ".AA....",
      "ADDA...",
      ".ACDA..",
      ".ADCDA.",
      ".ADCCA.",
      "ADDCCDA",
      "ABBEBBA",
      "AEEEEEA",
      ".ABEBA.",
      ".ABEBA.",
      ".ABEBA.",
      "..AAA.."
    ],
  },
  "sparkles-outline": {
    colors: {"A": "#a16207", "B": "#c8c749", "C": "#f8f735"},
    rows: [
      "..A......",
      ".ACA.....",
      "ACCCAA...",
      ".ACAACA..",
      "..AABCBA.",
      "..ACCCCCA",
      "...ABCBA.",
      "...AACA..",
      "..ACAA...",
      ".ACCCA...",
      "..ACA....",
      "...A....."
    ],
  },
  "daisy-outline": {
    colors: {"A": "#4b5f8a", "B": "#4d8f3c", "C": "#f2b91d", "D": "#ffffff"},
    rows: [
      "...A.A.A...",
      "..ADADADA..",
      "..AADDDAA..",
      ".ADDCCCDDA.",
      "..AACCCAA..",
      ".ADDCCCDDA.",
      "..AADDDAA..",
      "..ADADADA..",
      "..AAABAA...",
      ".ABBABA....",
      "..ABBBA....",
      "...AAA....."
    ],
  },
  "phoenix-flower": {
    colors: {"R": "#e5301b", "D": "#a81c10", "W": "#ffe9b8", "Y": "#ffc72e"},
    rows: [
      "....WWW....",
      "....WRW....",
      ".RR.WRW.RR.",
      "RRRRDWDRRRR",
      "RRRRYDYRRRR",
      ".RRDDYDDRR.",
      "...RDYDR...",
      "..RRRDRRR..",
      ".RRRR.RRRR.",
      ".RRR...RRR.",
      "..R.....R.."
    ],
  },
};

await mkdir(OUT, { recursive: true });
for (const [name, { colors, rows }] of Object.entries(SPRITES)) {
  const w = rows[0].length;
  if (rows.some((r) => r.length !== w)) throw new Error(`Lệch cột: ${name}`);
  const px = rows.flatMap((r, y) => [...r].flatMap((c, x) =>
    c === "." ? [] : [`<rect x="${x}" y="${y}" width="1" height="1" fill="${colors[c]}"/>`]));
  await writeFile(join(OUT, `${name}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${rows.length}" viewBox="0 0 ${w} ${rows.length}" shape-rendering="crispEdges">${px.join("")}</svg>\n`);
}
console.log(`OK: ${Object.keys(SPRITES).length} SVG -> ${OUT}`);
