import { unstable_cache } from 'next/cache';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { DEFAULT_SEASONAL_EVENTS } from './presets';
import {
  decorConfigSchema,
  SEASONAL_EVENT_KEYS,
  type SeasonalEventConfig,
  type SeasonalEventKey,
  type SeasonalGlobalMode,
  type SeasonalGlobalSettings,
} from './types';

export const SEASONAL_CACHE_TAG = 'seasonal-events';

export interface SeasonalConfigBundle {
  settings: SeasonalGlobalSettings;
  events: SeasonalEventConfig[];
  dbReady: boolean;
}

function normalizeEventRow(row: any, fallback: SeasonalEventConfig): SeasonalEventConfig {
  const parsedDecor = decorConfigSchema.safeParse({
    ...fallback.decor_config,
    ...(typeof row.decor_config === 'object' && row.decor_config ? row.decor_config : {}),
  });

  const tickerMessages = Array.isArray(row.ticker_messages)
    ? row.ticker_messages.filter((x: unknown): x is string => typeof x === 'string' && x.trim().length > 0)
    : fallback.ticker_messages;

  return {
    event_key: fallback.event_key,
    name: typeof row.name === 'string' && row.name.trim() ? row.name.trim() : fallback.name,
    enabled: typeof row.enabled === 'boolean' ? row.enabled : fallback.enabled,
    calendar_type: row.calendar_type === 'LUNAR' || row.calendar_type === 'SOLAR'
      ? row.calendar_type
      : fallback.calendar_type,
    start_day: Number.isInteger(row.start_day) ? row.start_day : fallback.start_day,
    start_month: Number.isInteger(row.start_month) ? row.start_month : fallback.start_month,
    start_year: Number.isInteger(row.start_year) ? row.start_year : null,
    end_day: Number.isInteger(row.end_day) ? row.end_day : fallback.end_day,
    end_month: Number.isInteger(row.end_month) ? row.end_month : fallback.end_month,
    end_year: Number.isInteger(row.end_year) ? row.end_year : null,
    repeat_yearly: typeof row.repeat_yearly === 'boolean' ? row.repeat_yearly : fallback.repeat_yearly,
    priority: Number.isInteger(row.priority) ? row.priority : fallback.priority,
    ticker_messages: tickerMessages,
    greeting: typeof row.greeting === 'string' ? row.greeting : fallback.greeting,
    accent_color: typeof row.accent_color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(row.accent_color)
      ? row.accent_color
      : fallback.accent_color,
    decor_config: parsedDecor.success ? parsedDecor.data : fallback.decor_config,
    scene: fallback.scene ? structuredClone(fallback.scene) : undefined,
    lunar_override_start: typeof row.lunar_override_start === 'string' ? row.lunar_override_start.slice(0, 10) : null,
    lunar_override_end: typeof row.lunar_override_end === 'string' ? row.lunar_override_end.slice(0, 10) : null,
    updated_by: typeof row.updated_by === 'string' ? row.updated_by : null,
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : null,
  };
}

function getFallbackBundle(): SeasonalConfigBundle {
  return {
    settings: {
      global_mode: 'AUTO',
      manual_event_key: null,
      updated_by: null,
      updated_at: null,
    },
    events: DEFAULT_SEASONAL_EVENTS.map((e) => structuredClone(e)),
    dbReady: false,
  };
}

async function fetchSeasonalConfigUncached(): Promise<SeasonalConfigBundle> {
  try {
    const supabaseAdmin = getSupabaseAdmin() as any;
    const [settingsRes, eventsRes] = await Promise.all([
      supabaseAdmin.from('seasonal_settings').select('*').eq('id', 1).maybeSingle(),
      supabaseAdmin.from('seasonal_events').select('*'),
    ]);

    if (settingsRes.error || eventsRes.error) {
      // Table not migrated yet (42P01 / PGRST205) or transient DB failure -> graceful preset fallback
      return getFallbackBundle();
    }

    const rawSettings = settingsRes.data;
    const mode: SeasonalGlobalMode =
      rawSettings?.global_mode === 'MANUAL' || rawSettings?.global_mode === 'OFF'
        ? rawSettings.global_mode
        : 'AUTO';
    const manualKey: SeasonalEventKey | null =
      rawSettings?.manual_event_key && SEASONAL_EVENT_KEYS.includes(rawSettings.manual_event_key)
        ? rawSettings.manual_event_key
        : null;

    const dbEventMap = new Map<string, any>();
    if (Array.isArray(eventsRes.data)) {
      for (const row of eventsRes.data) {
        if (row?.event_key) dbEventMap.set(row.event_key, row);
      }
    }

    const mergedEvents = DEFAULT_SEASONAL_EVENTS.map((preset) => {
      const dbRow = dbEventMap.get(preset.event_key);
      return dbRow ? normalizeEventRow(dbRow, preset) : structuredClone(preset);
    });

    return {
      settings: {
        global_mode: mode,
        manual_event_key: manualKey,
        updated_by: rawSettings?.updated_by ?? null,
        updated_at: rawSettings?.updated_at ?? null,
      },
      events: mergedEvents,
      dbReady: true,
    };
  } catch {
    return getFallbackBundle();
  }
}

export const getSeasonalConfigCached = unstable_cache(
  fetchSeasonalConfigUncached,
  ['seasonal-events-config-v1'],
  { revalidate: 30, tags: [SEASONAL_CACHE_TAG] }
);

export async function getSeasonalConfigFresh(): Promise<SeasonalConfigBundle> {
  return fetchSeasonalConfigUncached();
}
