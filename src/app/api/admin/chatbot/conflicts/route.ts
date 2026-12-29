import { NextRequest, NextResponse } from 'next/server';
import { getAuthToken } from '@/lib/auth-token';
import { isAdminRole } from '@/lib/auth-helpers';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { z } from 'zod';

const conflictSchema = z.object({
  id: z.string().uuid().optional(),
  slug: z.string().trim().min(2).max(120),
  title: z.string().trim().min(3).max(250),
  topic_keywords: z.array(z.string().trim().min(1)).min(1),
  related_doc_ids: z.array(z.string().trim().min(1)).default([]),
  related_chunk_ids: z.array(z.string().trim().min(1)).default([]),
  note_text: z.string().trim().min(10).max(2000),
  is_active: z.boolean().default(true),
});

async function requireAdmin(req: NextRequest) {
  const token = await getAuthToken(req);
  if (!token || !isAdminRole((token as any).role)) return null;
  return token;
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = conflictSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Dữ liệu ghi chú mâu thuẫn không hợp lệ' }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await (supabase.from('conflict_notes') as any)
    .upsert(
      {
        ...parsed.data,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'slug' }
    )
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true, note: data }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

  const supabase = getSupabaseAdmin();
  const { error } = await (supabase.from('conflict_notes') as any).delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
