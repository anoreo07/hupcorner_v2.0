import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/auth-helpers';

export const dynamic = 'force-dynamic';

/**
 * Lightweight endpoint to verify which document IDs (e.g., from browser localStorage
 * "Xem gần đây") still exist and remain APPROVED, so deleted documents are pruned automatically.
 */
export async function GET(req: NextRequest) {
  try {
    const rawIds = req.nextUrl.searchParams.get('ids') || '';
    const uniqueIds = Array.from(
      new Set(
        rawIds
          .split(',')
          .map((s) => s.trim())
          .filter((s) => isValidUuid(s))
      )
    ).slice(0, 20);

    if (uniqueIds.length === 0) {
      return NextResponse.json(
        { existingIds: [] },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const supabaseAdmin = getSupabaseAdmin() as any;
    const { data, error } = await supabaseAdmin
      .from('documents')
      .select('id')
      .in('id', uniqueIds)
      .eq('status', 'APPROVED');

    if (error) {
      console.error('[validate-ids] DB error:', error);
      return NextResponse.json(
        { error: 'Không thể kiểm tra danh sách tài liệu' },
        { status: 500, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const existingIds = Array.isArray(data) ? data.map((row: any) => String(row.id)) : [];
    return NextResponse.json(
      { existingIds },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[validate-ids] error:', err);
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
