import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getAuthToken } from '@/lib/auth-token';
import { isAdminRole } from '@/lib/auth-helpers';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { getSeasonalConfigFresh, SEASONAL_CACHE_TAG } from '@/lib/seasonal/server';
import { getDefaultEventByKey } from '@/lib/seasonal/presets';
import { getEventStatus, getVietnamDateParts, resolveActiveEvent } from '@/lib/seasonal/resolver';
import {
  SEASONAL_EVENT_KEYS,
  seasonalEventUpdateSchema,
  seasonalSettingsUpdateSchema,
  type SeasonalEventKey,
} from '@/lib/seasonal/types';

export const dynamic = 'force-dynamic';

const PRIVATE_NO_STORE = { 'Cache-Control': 'private, no-store' };

async function requireAdmin(req: NextRequest) {
  const token = await getAuthToken(req);
  if (!token || !isAdminRole((token as any).role)) {
    return null;
  }
  return token;
}

export async function GET(req: NextRequest) {
  const token = await requireAdmin(req);
  if (!token) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: PRIVATE_NO_STORE });
  }

  try {
    const now = new Date();
    const vn = getVietnamDateParts(now);
    const bundle = await getSeasonalConfigFresh();
    const active = resolveActiveEvent(
      bundle.events,
      bundle.settings.global_mode,
      bundle.settings.manual_event_key,
      now
    );

    const eventsWithStatus = bundle.events.map((ev) => {
      const statusInfo = getEventStatus(ev, now);
      return {
        ...ev,
        computed_status: statusInfo.status,
        days_until_start: statusInfo.daysUntilStart,
        resolved_window: statusInfo.activeWindow
          ? {
              start: statusInfo.activeWindow.startIso,
              end: statusInfo.activeWindow.endIso,
              displayYear: statusInfo.activeWindow.displayYear,
            }
          : null,
      };
    });

    return NextResponse.json(
      {
        dbReady: bundle.dbReady,
        vnToday: vn.isoDate,
        settings: bundle.settings,
        activeEventKey: active?.event.event_key ?? null,
        events: eventsWithStatus,
      },
      { headers: PRIVATE_NO_STORE }
    );
  } catch (err) {
    console.error('GET /api/admin/events error:', err);
    return NextResponse.json(
      { error: 'Không thể tải cấu hình mùa sự kiện' },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}

export async function PUT(req: NextRequest) {
  const token = await requireAdmin(req);
  if (!token) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: PRIVATE_NO_STORE });
  }

  const adminActor = (token as any).name || (token as any).email || 'admin';
  const supabaseAdmin = getSupabaseAdmin() as any;

  try {
    const body = await req.json();

    // Case 1: Update global mode settings
    if (body?.kind === 'settings') {
      const parsed = seasonalSettingsUpdateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: 'Dữ liệu chế độ toàn cục không hợp lệ', details: parsed.error.flatten() },
          { status: 400, headers: PRIVATE_NO_STORE }
        );
      }

      const { global_mode, manual_event_key } = parsed.data;
      if (global_mode === 'MANUAL' && !manual_event_key) {
        return NextResponse.json(
          { error: 'Vui lòng chọn một sự kiện khi bật chế độ thủ công' },
          { status: 400, headers: PRIVATE_NO_STORE }
        );
      }

      const { error } = await supabaseAdmin.from('seasonal_settings').upsert({
        id: 1,
        global_mode,
        manual_event_key: global_mode === 'MANUAL' ? manual_event_key : null,
        updated_by: adminActor,
        updated_at: new Date().toISOString(),
      });

      if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') {
          return NextResponse.json(
            { error: 'Bảng seasonal_settings chưa tồn tại. Vui lòng chạy file SQL migration 20261224000001_seasonal_events.sql trước.' },
            { status: 503, headers: PRIVATE_NO_STORE }
          );
        }
        return NextResponse.json({ error: error.message }, { status: 500, headers: PRIVATE_NO_STORE });
      }

      revalidateTag(SEASONAL_CACHE_TAG);
      return NextResponse.json({ success: true }, { headers: PRIVATE_NO_STORE });
    }

    // Case 2: Update an individual event
    const parsedEvent = seasonalEventUpdateSchema.safeParse(body);
    if (!parsedEvent.success) {
      return NextResponse.json(
        { error: 'Dữ liệu sự kiện không hợp lệ', details: parsedEvent.error.flatten() },
        { status: 400, headers: PRIVATE_NO_STORE }
      );
    }

    const ev = parsedEvent.data;
    const { error } = await supabaseAdmin.from('seasonal_events').upsert({
      event_key: ev.event_key,
      name: ev.name,
      enabled: ev.enabled,
      calendar_type: ev.calendar_type,
      start_day: ev.start_day,
      start_month: ev.start_month,
      start_year: ev.repeat_yearly ? null : ev.start_year ?? null,
      end_day: ev.end_day,
      end_month: ev.end_month,
      end_year: ev.repeat_yearly ? null : ev.end_year ?? null,
      repeat_yearly: ev.repeat_yearly,
      priority: ev.priority,
      ticker_messages: ev.ticker_messages,
      greeting: ev.greeting,
      accent_color: ev.accent_color,
      decor_config: ev.decor_config,
      lunar_override_start: ev.calendar_type === 'LUNAR' ? ev.lunar_override_start ?? null : null,
      lunar_override_end: ev.calendar_type === 'LUNAR' ? ev.lunar_override_end ?? null : null,
      updated_by: adminActor,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json(
          { error: 'Bảng seasonal_events chưa tồn tại. Vui lòng chạy file SQL migration 20261224000001_seasonal_events.sql trước.' },
          { status: 503, headers: PRIVATE_NO_STORE }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500, headers: PRIVATE_NO_STORE });
    }

    revalidateTag(SEASONAL_CACHE_TAG);
    return NextResponse.json({ success: true }, { headers: PRIVATE_NO_STORE });
  } catch (err) {
    console.error('PUT /api/admin/events error:', err);
    return NextResponse.json(
      { error: 'Không thể lưu cấu hình sự kiện' },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}

export async function POST(req: NextRequest) {
  const token = await requireAdmin(req);
  if (!token) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: PRIVATE_NO_STORE });
  }

  try {
    const body = await req.json();
    if (body?.action !== 'reset' || !SEASONAL_EVENT_KEYS.includes(body?.event_key)) {
      return NextResponse.json({ error: 'Yêu cầu khôi phục không hợp lệ' }, { status: 400, headers: PRIVATE_NO_STORE });
    }

    const key = body.event_key as SeasonalEventKey;
    const preset = getDefaultEventByKey(key);
    const adminActor = (token as any).name || (token as any).email || 'admin';
    const supabaseAdmin = getSupabaseAdmin() as any;

    const { error } = await supabaseAdmin.from('seasonal_events').upsert({
      event_key: preset.event_key,
      name: preset.name,
      enabled: preset.enabled,
      calendar_type: preset.calendar_type,
      start_day: preset.start_day,
      start_month: preset.start_month,
      start_year: preset.start_year,
      end_day: preset.end_day,
      end_month: preset.end_month,
      end_year: preset.end_year,
      repeat_yearly: preset.repeat_yearly,
      priority: preset.priority,
      ticker_messages: preset.ticker_messages,
      greeting: preset.greeting,
      accent_color: preset.accent_color,
      decor_config: preset.decor_config,
      lunar_override_start: null,
      lunar_override_end: null,
      updated_by: adminActor,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json(
          { error: 'Bảng seasonal_events chưa tồn tại. Vui lòng chạy SQL migration trước.' },
          { status: 503, headers: PRIVATE_NO_STORE }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500, headers: PRIVATE_NO_STORE });
    }

    revalidateTag(SEASONAL_CACHE_TAG);
    return NextResponse.json({ success: true, event: preset }, { headers: PRIVATE_NO_STORE });
  } catch (err) {
    console.error('POST /api/admin/events error:', err);
    return NextResponse.json(
      { error: 'Không thể khôi phục mặc định' },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}
