import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const feedbackSchema = z.object({
  log_id: z.string().uuid(),
  feedback: z.enum(['helpful', 'incorrect']),
  reason: z.string().trim().max(400).nullable().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = feedbackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Dữ liệu phản hồi không hợp lệ' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await (supabase.from('chatbot_logs') as any)
      .update({
        feedback: parsed.data.feedback,
        feedback_reason: parsed.data.reason || null,
      })
      .eq('id', parsed.data.log_id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 });
  }
}
