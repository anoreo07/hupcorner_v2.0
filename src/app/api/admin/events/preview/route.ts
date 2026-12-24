import { NextRequest, NextResponse } from 'next/server';
import { getAuthToken } from '@/lib/auth-token';
import { isAdminRole } from '@/lib/auth-helpers';
import { getSeasonalConfigFresh } from '@/lib/seasonal/server';
import { buildResolvedPayload } from '@/lib/seasonal/resolver';
import { SEASONAL_EVENT_KEYS, type SeasonalEventKey } from '@/lib/seasonal/types';

export const dynamic = 'force-dynamic';

const PRIVATE_NO_STORE = { 'Cache-Control': 'private, no-store' };

/**
 * Dedicated Admin-only preview endpoint.
 * Strictly validates admin JWT and returns private, no-store response so non-admins never see previews.
 */
export async function GET(req: NextRequest) {
  const token = await getAuthToken(req);
  if (!token || !isAdminRole((token as any).role)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: PRIVATE_NO_STORE });
  }

  const eventKey = req.nextUrl.searchParams.get('event') as SeasonalEventKey | null;
  if (!eventKey || !SEASONAL_EVENT_KEYS.includes(eventKey)) {
    return NextResponse.json({ error: 'Invalid event key' }, { status: 400, headers: PRIVATE_NO_STORE });
  }

  try {
    const bundle = await getSeasonalConfigFresh();
    const target = bundle.events.find((e) => e.event_key === eventKey);
    if (!target) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404, headers: PRIVATE_NO_STORE });
    }

    const active = buildResolvedPayload(target, new Date(), { isPreview: true });
    return NextResponse.json({ active }, { status: 200, headers: PRIVATE_NO_STORE });
  } catch (err) {
    console.error('GET /api/admin/events/preview error:', err);
    return NextResponse.json(
      { error: 'Không thể tải xem trước sự kiện' },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}
