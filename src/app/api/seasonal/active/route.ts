import { NextResponse } from 'next/server';
import { getSeasonalConfigCached } from '@/lib/seasonal/server';
import { resolveActiveEvent } from '@/lib/seasonal/resolver';

export const dynamic = 'force-dynamic';

/**
 * Public read-only endpoint returning ONLY the currently active seasonal event
 * alongside `serverTimeMs` for one-shot client clock-offset synchronization.
 * Intentionally does NOT accept ?preview (admin preview is served strictly under /api/admin/events/preview).
 */
export async function GET() {
  try {
    const nowMs = Date.now();
    const bundle = await getSeasonalConfigCached();
    const active = resolveActiveEvent(
      bundle.events,
      bundle.settings.global_mode,
      bundle.settings.manual_event_key,
      new Date(nowMs)
    );

    return NextResponse.json(
      { active, serverTimeMs: nowMs },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch {
    // Graceful fallback: no crash, normal UI without decorations
    return NextResponse.json(
      { active: null, serverTimeMs: Date.now() },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  }
}
