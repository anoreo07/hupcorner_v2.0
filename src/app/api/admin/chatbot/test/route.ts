import { NextRequest, NextResponse } from 'next/server';
import { getAuthToken } from '@/lib/auth-token';
import { isAdminRole } from '@/lib/auth-helpers';
import { executeChatbotAskPipeline } from '@/lib/chatbot/pipeline';
import { z } from 'zod';

export const runtime = 'nodejs';
export const maxDuration = 30;
export const dynamic = 'force-dynamic';

const testSchema = z.object({
  question: z.string().trim().min(2).max(500),
  include_draft: z.boolean().optional().default(false),
});

/**
 * Admin test console (Section 11):
 * - Does NOT consume personal daily quota
 * - Still counts against Google model quotas
 * - Can optionally include `draft` chunks for pre-approval verification
 */
export async function POST(req: NextRequest) {
  const token = await getAuthToken(req);
  if (!token || !isAdminRole((token as any).role)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = testSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Câu hỏi không hợp lệ (2–500 ký tự)' }, { status: 400 });
  }

  const result = await executeChatbotAskPipeline({
    question: parsed.data.question,
    actor: {
      tier: 'pharmacy_student',
      dailyLimit: 999,
      userId: String((token as any).id || 'admin'),
      isAdmin: true,
      isVerifiedPharmacyStudent: true,
      verificationStatus: 'APPROVED',
    },
    subjectKey: `admin:${String((token as any).id || 'admin')}`,
    ipHash: null,
    isAdminTest: true,
    includeDraftForAdmin: parsed.data.include_draft,
  });

  return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
}
