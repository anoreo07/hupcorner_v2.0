import { NextResponse } from 'next/server';
import { getSeasonalConfigCached } from '@/lib/seasonal/server';
import { resolveActiveEvent } from '@/lib/seasonal/resolver';

export const dynamic = 'force-dynamic';

/**
 * Public read-only endpoint returning ONLY the currently active seasonal event.
 * Intentionally does NOT accept ?preview (admin preview is served strictly under /api/admin/events/preview).
 */
export async function GET() {
  try {
    const bundle = await getSeasonalConfigCached();
    const active = resolveActiveEvent(
      bundle.events,
      bundle.settings.global_mode,
      bundle.settings.manual_event_key,
      new Date()
    );

    return NextResponse.json(
      { active },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=0, s-maxage=15, stale-while-revalidate=15',
        },
      }
    );
  } catch {
    // Graceful fallback: no crash, normal UI without decorations
    return NextResponse.json(
      { active: null },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  }
}
