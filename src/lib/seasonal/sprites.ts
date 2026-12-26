/**
 * Sprite asset registry & zodiac helper for pixel event decorations.
 * All assets are served locally from /event-sprites/ (zero external network calls).
 */

const SVG_SPRITES = new Set([
  'star-lantern',
  'banh-chung',
  'mooncake',
  'daisy',
  'flag-vn',
]);

export function getSpriteSrc(name: string): string {
  const ext = SVG_SPRITES.has(name) ? 'svg' : 'png';
  return `/event-sprites/${name}.${ext}`;
}

export function isVectorSprite(name: string): boolean {
  return name === 'flag-vn';
}

export const ZODIAC_KEYS = [
  'ty',
  'suu',
  'dan',
  'mao',
  'thin',
  'ti',
  'ngo',
  'mui',
  'than',
  'dau',
  'tuat',
  'hoi',
] as const;

export type ZodiacKey = (typeof ZODIAC_KEYS)[number];

/**
 * Returns Vietnamese zodiac slug for a given lunar year.
 * Formula: ["ty","suu","dan","mao","thin","ti","ngo","mui","than","dau","tuat","hoi"][(namAm - 4) % 12]
 * Example: 2027 -> "mui" (Đinh Mùi).
 */
export function getVietnameseZodiacKey(lunarYear: number): ZodiacKey {
  const idx = (((lunarYear - 4) % 12) + 12) % 12;
  return ZODIAC_KEYS[idx];
}

export function getZodiacSpriteName(lunarYear: number): string {
  return `zodiac-${getVietnameseZodiacKey(lunarYear)}`;
}
