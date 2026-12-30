import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isAdminRole } from '@/lib/auth-helpers';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !isAdminRole((session.user as any)?.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const statusParam = (searchParams.get('status') || '').toUpperCase();
    const supabase = getSupabaseAdmin() as any;

    let query = supabase
      .from('video_lectures')
      .select('*, majors(id, name, code)')
      .order('created_at', { ascending: false });

    if (['PENDING', 'APPROVED', 'REJECTED'].includes(statusParam)) {
      query = query.eq('status', statusParam);
    }

    const { data, error } = await query;

    if (error) {
      if (error.code === '42703') {
        const legacy = await supabase
          .from('video_lectures')
          .select('*, majors(id, name, code)')
          .order('created_at', { ascending: false });
        const rows = (legacy.data || []).map((row: any) => ({ ...row, status: row.status || 'APPROVED' }));
        return NextResponse.json(rows, { headers: { 'Cache-Control': 'no-store' } });
      }
      console.error('Admin fetch video lectures error:', error);
      return NextResponse.json({ error: 'Không thể tải danh sách bài giảng' }, { status: 500 });
    }

    return NextResponse.json(data || [], { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Admin GET video lectures error:', error);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
