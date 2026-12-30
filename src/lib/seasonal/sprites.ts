/**
 * Sprite asset registry, native SVG pixel dimensions, zodiac & lucky-wish helpers.
 * All assets are served locally from /event-sprites/ (zero external network calls).
 */

export const SVG_SPRITE_DIMENSIONS: Record<string, { width: number; height: number }> = {
  'star-lantern': { width: 11, height: 12 },
  'banh-chung': { width: 10, height: 10 },
  mooncake: { width: 10, height: 8 },
  daisy: { width: 9, height: 10 },
  'dove-outline': { width: 12, height: 12 },
  'pho-outline': { width: 12, height: 12 },
  'hot-drink-outline': { width: 9, height: 12 },
  'ice-cream-outline': { width: 7, height: 12 },
  'sparkles-outline': { width: 9, height: 12 },
  'daisy-outline': { width: 11, height: 12 },
  'phoenix-flower': { width: 11, height: 11 },
  // Hanoi New Year Eve custom pixel SVGs
  'city-tile': { width: 160, height: 34 },
  'thap-rua': { width: 44, height: 40 },
  'khue-van-cac': { width: 36, height: 40 },
  'cau-long-bien': { width: 48, height: 26 },
  'party-hat': { width: 9, height: 9 },
  'digit-0': { width: 12, height: 16 },
  'digit-1': { width: 12, height: 16 },
  'digit-2': { width: 12, height: 16 },
  'digit-3': { width: 12, height: 16 },
  'digit-4': { width: 12, height: 16 },
  'digit-5': { width: 12, height: 16 },
  'digit-6': { width: 12, height: 16 },
  'digit-7': { width: 12, height: 16 },
  'digit-8': { width: 12, height: 16 },
  'digit-9': { width: 12, height: 16 },
};

const SVG_SPRITES = new Set([...Object.keys(SVG_SPRITE_DIMENSIONS), 'flag-vn']);

export function getSpriteSrc(name: string): string {
  const ext = SVG_SPRITES.has(name) ? 'svg' : 'png';
  return `/event-sprites/${name}.${ext}`;
}

export function isVectorSprite(name: string): boolean {
  return name === 'flag-vn';
}

/**
 * Native empty transparent bottom rows measured in source PNG sprites so ground props
 * and perched mobile mascots touch the exact bottom border with zero visual hover gap.
 */
export const SPRITE_BOTTOM_TRIM_PX: Record<string, number> = {
  lotus: 2,
  gift: 1,
  'glowing-star': 1,
  bicycle: 1,
  crab: 1,
  trumpet: 2,
  cake: 1,
  bell: 1,
};

export function getSpriteBottomTrim(name: string): number {
  return SPRITE_BOTTOM_TRIM_PX[name] ?? 0;
}

export function getSpriteNativeSize(name: string): { width: number; height: number } | null {
  return SVG_SPRITE_DIMENSIONS[name] ?? null;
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

/**
 * Picks a random index in [0, poolLength - 1] that never repeats `prevIndex` consecutively
 * (whenever poolLength > 1).
 */
export function pickNextLuckyWishIndex(
  poolLength: number,
  prevIndex: number | null,
  randomFn: () => number = Math.random
): number {
  if (poolLength <= 1) return 0;
  if (prevIndex === null || prevIndex < 0 || prevIndex >= poolLength) {
    return Math.floor(randomFn() * poolLength) % poolLength;
  }
  const offset = 1 + (Math.floor(randomFn() * (poolLength - 1)) % (poolLength - 1));
  return (prevIndex + offset) % poolLength;
}
