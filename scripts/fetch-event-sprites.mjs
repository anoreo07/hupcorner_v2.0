// Chạy: node scripts/fetch-event-sprites.mjs [thư mục đích]
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const OUT = process.argv[2] ?? "public/event-sprites";
const COMMIT = "091b027deb78b7944bb64656d0c5141f3c0b6fa2";
const BASE = `https://raw.githubusercontent.com/SerenityOS/serenity/${COMMIT}`;

const SPRITES = {
  dove: "U+1F54A", lotus: "U+1FAB7",
  bouquet: "U+1F490", hibiscus: "U+1F33A", sparkles: "U+2728",
  lantern: "U+1F3EE", "peach-blossom": "U+1F338", "apricot-blossom": "U+1F33C",
  "red-envelope": "U+1F9E7", firecracker: "U+1F9E8", kumquat: "U+1F34A",
  goldfish: "U+1F420",
  "zodiac-ty": "U+1F400", "zodiac-suu": "U+1F403", "zodiac-dan": "U+1F405",
  "zodiac-mao": "U+1F408", "zodiac-thin": "U+1F409", "zodiac-ti": "U+1F40D",
  "zodiac-ngo": "U+1F40E", "zodiac-mui": "U+1F410", "zodiac-than": "U+1F412",
  "zodiac-dau": "U+1F413", "zodiac-tuat": "U+1F415", "zodiac-hoi": "U+1F416",
  balloon: "U+1F388", "party-popper": "U+1F389", "confetti-ball": "U+1F38A",
  star: "U+2B50", "glowing-star": "U+1F31F",
  "christmas-tree": "U+1F384", santa: "U+1F385", reindeer: "U+1F98C",
  sled: "U+1F6F7", gift: "U+1F381", bell: "U+1F514", snowman: "U+26C4",
  snowflake: "U+2744",
  "full-moon": "U+1F315", rabbit: "U+1F407",
  sun: "U+1F31E", palm: "U+1F334", beach: "U+1F3D6", crab: "U+1F980",
  wave: "U+1F30A", watermelon: "U+1F349", "ice-cream": "U+1F366",
  dolphin: "U+1F42C",
  scarf: "U+1F9E3", "hot-drink": "U+2615", pho: "U+1F35C", bicycle: "U+1F6B2",
};

// Hình tự vẽ: mỗi ký tự là 1 pixel, "." là trong suốt.
const CUSTOM = {
  "star-lantern": {
    colors: { R: "#d7261e", Y: "#ffcf33", B: "#8a5a2b" },
    rows: [
      ".....R.....", ".....R.....", "....RYR....", "RRRRRYRRRRR",
      ".RYYYYYYYR.", "..RYYYYYR..", "..RYYYYYR..", ".RYYRRRYYR.",
      ".RRR.B.RRR.", "RR...B...RR", ".....B.....", ".....B.....",
    ],
  },
  "banh-chung": {
    colors: { G: "#3f8f3a", D: "#2f6f2c", L: "#e9dca0" },
    rows: [
      "GGGLGGLGGG", "GDGLGGLGDG", "GGGLGGLGGG", "LLLLLLLLLL", "GGGLGGLGGG",
      "GGDLGGLDGG", "LLLLLLLLLL", "GGGLGGLGGG", "GDGLGGLGDG", "GGGLGGLGGG",
    ],
  },
  mooncake: {
    colors: { O: "#b8651b", Y: "#eda63a", R: "#c8321f", B: "#8a4513" },
    rows: [
      "..OOOOOO..", ".OYOYYOYO.", "OYYOOOOYYO", "OYOYRRYOYO",
      "OYOYRRYOYO", "OOYYOOYYOO", "OBOBOBOBOB", ".BBBBBBBB.",
    ],
  },
  daisy: {
    colors: { W: "#c9d3e6", Y: "#f2b91d", G: "#4d8f3c" },
    rows: [
      "..W.W.W..", "...WWW...", ".WWYYYWW.", "...YYY...", ".WWYYYWW.",
      "...WWW...", "..W.W.W..", "....G....", ".GG.G....", "..GGG....",
    ],
  },
};

// Quốc kỳ vẽ bằng vector để đúng tỉ lệ 3:2 và ngôi sao đủ 5 cánh (bản pixel 10px bị méo sao).
const FLAG = `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="20" viewBox="0 0 30 20"><path fill="#da251d" d="M0 0h30v20H0z"/><path fill="#ff0" d="M15 4 11.47 14.85 20.71 8.15H9.29L18.53 14.85z"/></svg>\n`;

const get = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
};

await mkdir(OUT, { recursive: true });
for (const [name, code] of Object.entries(SPRITES)) {
  const png = await get(`${BASE}/Base/res/emoji/${encodeURIComponent(code)}.png`);
  if (png.toString("latin1", 1, 4) !== "PNG") throw new Error(`Không phải PNG: ${name}`);
  await writeFile(join(OUT, `${name}.png`), png);
}
await writeFile(join(OUT, "LICENSE-SerenityOS.txt"), await get(`${BASE}/LICENSE`));

for (const [name, { colors, rows }] of Object.entries(CUSTOM)) {
  const w = rows[0].length;
  if (rows.some((r) => r.length !== w)) throw new Error(`Lệch cột: ${name}`);
  const px = rows.flatMap((r, y) => [...r].flatMap((c, x) =>
    c === "." ? [] : [`<rect x="${x}" y="${y}" width="1" height="1" fill="${colors[c]}"/>`]));
  await writeFile(join(OUT, `${name}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${rows.length}" viewBox="0 0 ${w} ${rows.length}" shape-rendering="crispEdges">${px.join("")}</svg>\n`);
}
await writeFile(join(OUT, "flag-vn.svg"), FLAG);
console.log(`OK: ${Object.keys(SPRITES).length} PNG + ${Object.keys(CUSTOM).length + 1} SVG -> ${OUT}`);
