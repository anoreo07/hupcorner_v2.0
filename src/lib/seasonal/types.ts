import { z } from 'zod';

export const SEASONAL_EVENT_KEYS = [
  'christmas',
  'new_year',
  'lunar_new_year',
  'summer',
  'winter',
  'mid_autumn',
  'reunification',
  'national_day',
] as const;

export type SeasonalEventKey = (typeof SEASONAL_EVENT_KEYS)[number];
export type SeasonalGlobalMode = 'AUTO' | 'MANUAL' | 'OFF';
export type SeasonalCalendarType = 'SOLAR' | 'LUNAR';
export type SeasonalEventStatus = 'ACTIVE' | 'UPCOMING' | 'ENDED' | 'DISABLED';

export type ScenePropAnchor = 'left' | 'center' | 'right';
export type SceneActorMotion = 'walk' | 'hop' | 'fly' | 'sideways' | 'drift';

export interface SceneProp {
  sprite: string;
  anchor: ScenePropAnchor;
  scale: 2 | 3 | 4;
  /** Vertical placement in topbar stage: 'ground' touches bottom edge, 'sky' floats near top */
  placement?: 'ground' | 'sky';
  hideOnMobile?: boolean;
  flagpole?: boolean;
  flagHeight?: number;
  pixelSteam?: boolean;
  glow?: boolean;
  glowOnFullMoon?: boolean;
}

export interface SceneActor {
  sprite: string;
  motion: SceneActorMotion;
  count: number;
  draggable: boolean;
  speed?: number;
  /** Optional trailing sprites moving together as one linked convoy (e.g. reindeer -> sled -> santa) */
  convoy?: string[];
  /** Keep clear of center/left flagpole zone for solemn national holidays */
  avoidFlagZone?: ScenePropAnchor;
  /** Keep ground patrol strictly inside clear lane between standing prop clusters */
  avoidGroundProps?: boolean;
  /** Interactive button action on click (<5px drag movement), e.g. opening the lucky wish card */
  interactiveAction?: 'lucky-envelope';
  /** Per-instance CSS filter tints (e.g. multi-colored balloons without extra images) */
  tintFilters?: string[];
  /** Restrict air/drift motion to the upper half of the topbar stage */
  upperHalfOnly?: boolean;
}

export interface SceneMobileClockMascot {
  sprite: string;
  motion: 'bounce' | 'walk' | 'hop' | 'sideways' | 'static';
  hat?: string;
  flagpole?: boolean;
  rightCompanion?: {
    sprite: string;
    interactiveAction?: 'lucky-envelope';
  };
}

export interface SceneClockTopDecor {
  leftSprite: string;
  rightSprite: string;
  rightHat?: string;
  jumpOnMidnight?: boolean;
}

export interface SceneFallingConfig {
  kind: 'snow' | 'blossoms' | 'confetti-pixel' | 'sprite-sparse';
  sprites?: string[];
  density: number;
  opacity?: number;
}

export interface SceneFireworksConfig {
  colors: string[];
  /** Specific solar dates (VN time) when hero fireworks run */
  dates: Array<{ month: number; day: number }>;
  /** 'classic' = existing 4px radial burst; 'hanoi-newyear' = 5px grid pooled ring/willow/star + pill rocket */
  mode?: 'classic' | 'hanoi-newyear';
  rocketSprite?: string;
  scheduleByPhase?: boolean;
  clickToLaunch?: boolean;
}

export interface SceneLogoAccent {
  sprite: string;
  kind: 'santa-hat' | 'hat-pixel' | 'beside-pixel' | 'beside-vector';
}

export type GarlandPatternItem =
  | { kind: 'sprite'; sprite: string }
  | { kind: 'bulb'; color: string };

export interface SceneShootingStarConfig {
  sprite: string;
  minIntervalMs: number;
  maxIntervalMs: number;
}

export interface SceneWishModalConfig {
  eventName: string;
  badgeLabel: string;
  title: string;
  anotherButtonLabel: string;
  triggerAriaLabel: string;
  wishes: string[];
}

export interface SceneHeroSkylineConfig {
  /** Single-boolean kill-switch to quickly disable the New Year skyline & midnight celebration if needed */
  enabled: boolean;
  cityTile: string;
  bridge: {
    sprite: string;
    spans: number;
  };
  landmarks: Array<{
    sprite: string;
    leftPercent: number;
    showOnMobile?: boolean;
  }>;
  yearBoard: {
    desktopScale: 4 | 5;
    mobileScale: 2 | 3;
  };
  characters: {
    pacingCat: { sprite: string; hat: string; draggable: boolean };
    band: {
      catSprite: string;
      hat: string;
      trumpetSprite: string;
      drumSprite: string;
      notesSprite: string;
      draggable: boolean;
    };
    partyProps: {
      testTubeSprite: string;
      cakeSprite: string;
      giftSprite: string;
      giftInteractive: boolean;
    };
    owl: { sprite: string };
  };
}

export interface EventScene {
  props: SceneProp[];
  actors: SceneActor[];
  garland?: string[];
  garlandStyle?: 'sprites' | 'bulbs-with-sprites' | 'pennant-vn' | 'hibiscus-pennant' | 'pattern';
  garlandPattern?: GarlandPatternItem[];
  shootingStar?: SceneShootingStarConfig;
  tickerSeparator?: 'default' | 'snowflake-gold';
  falling?: SceneFallingConfig;
  fireworks?: SceneFireworksConfig;
  cardCorner?: string;
  logoAccent?: SceneLogoAccent;
  clockSnow?: boolean;
  clockTopDecor?: SceneClockTopDecor;
  countdownOnDec31?: boolean;
  countdownMode?: 'compact' | 'boxes';
  heroSkyline?: SceneHeroSkylineConfig;
  wishModal?: SceneWishModalConfig;
  emptyMascot?: string;
  emptyMascotHat?: string;
  /** Mobile (<768px) mascot perched on the top edge of the "Giờ Hà Nội" card */
  mobileClockMascot?: SceneMobileClockMascot;
  /** Dynamic lunar flags resolved by resolver (zero event-name checks in components) */
  useZodiacActor?: boolean;
  addGoldfishOnKitchenGodDay?: boolean;
}

export const decorConfigSchema = z.object({
  logoAccessory: z.boolean().default(true),
  particles: z.boolean().default(true),
  particleDensity: z.number().min(10).max(120).default(45),
  particleSpeed: z.number().min(0.2).max(3).default(1),
  particleSize: z.number().min(0.5).max(2.5).default(1),
  headerGarland: z.boolean().default(true),
  tickerSnow: z.boolean().default(true),
  tickerOverride: z.boolean().default(true),
  footerDecor: z.boolean().default(true),
  clockDecor: z.boolean().default(true),
  screenFrost: z.boolean().default(false),
  luckyEnvelope: z.boolean().default(false),
  luckyWishes: z.array(z.string().trim().min(1).max(200)).max(30).optional(),
  confettiOnceDaily: z.boolean().default(false),
  countdownToNewYear: z.boolean().default(false),
});

export type SeasonalDecorConfig = z.infer<typeof decorConfigSchema>;

export interface SeasonalEventConfig {
  event_key: SeasonalEventKey;
  name: string;
  enabled: boolean;
  calendar_type: SeasonalCalendarType;
  start_day: number;
  start_month: number;
  start_year: number | null;
  end_day: number;
  end_month: number;
  end_year: number | null;
  repeat_yearly: boolean;
  priority: number;
  ticker_messages: string[];
  greeting: string;
  accent_color: string;
  decor_config: SeasonalDecorConfig;
  scene?: EventScene;
  lunar_override_start: string | null; // YYYY-MM-DD optional override for current cycle
  lunar_override_end: string | null;   // YYYY-MM-DD optional override for current cycle
  updated_by?: string | null;
  updated_at?: string | null;
}

export interface SeasonalGlobalSettings {
  global_mode: SeasonalGlobalMode;
  manual_event_key: SeasonalEventKey | null;
  updated_by?: string | null;
  updated_at?: string | null;
}

export interface ResolvedSeasonalEvent {
  event: SeasonalEventConfig;
  resolvedScene?: EventScene;
  fireworksActiveToday?: boolean;
  showDec31Countdown?: boolean;
  zodiacKey?: string;
  resolvedTickerMessages: string[];
  resolvedGreeting: string;
  vnYear: number;
  vnDateIso: string; // YYYY-MM-DD
  isPreview?: boolean;
}

export interface VietnamDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  isoDate: string; // YYYY-MM-DD
}

export const seasonalEventUpdateSchema = z.object({
  event_key: z.enum(SEASONAL_EVENT_KEYS),
  name: z.string().trim().min(1).max(120),
  enabled: z.boolean(),
  calendar_type: z.enum(['SOLAR', 'LUNAR']),
  start_day: z.number().int().min(1).max(31),
  start_month: z.number().int().min(1).max(12),
  start_year: z.number().int().min(2000).max(2100).nullable().optional(),
  end_day: z.number().int().min(1).max(31),
  end_month: z.number().int().min(1).max(12),
  end_year: z.number().int().min(2000).max(2100).nullable().optional(),
  repeat_yearly: z.boolean(),
  priority: z.number().int().min(0).max(1000),
  ticker_messages: z.array(z.string().trim().min(1).max(160)).max(12),
  greeting: z.string().trim().max(240),
  accent_color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Màu nhấn phải là mã hex hợp lệ (VD: #D43B2C)'),
  decor_config: decorConfigSchema,
  lunar_override_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  lunar_override_end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export const seasonalSettingsUpdateSchema = z.object({
  global_mode: z.enum(['AUTO', 'MANUAL', 'OFF']),
  manual_event_key: z.enum(SEASONAL_EVENT_KEYS).nullable().optional(),
});
