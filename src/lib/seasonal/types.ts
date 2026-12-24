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
