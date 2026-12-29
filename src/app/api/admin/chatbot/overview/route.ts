import { NextRequest, NextResponse } from 'next/server';
import { getAuthToken } from '@/lib/auth-token';
import { isAdminRole } from '@/lib/auth-helpers';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { CHATBOT_MODELS, EMBEDDING_MODEL_CONFIG, getPacificDateString } from '@/lib/chatbot/config';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const patchOverviewSchema = z.object({
  enabled: z.boolean().optional(),
  guest_ip_daily_cap: z.number().int().min(1).max(500).optional(),
  publish_new_version_summary: z.string().trim().min(2).max(300).optional(),
  rollback_to_version: z.number().int().min(1).optional(),
});

async function requireAdmin(req: NextRequest) {
  const token = await getAuthToken(req);
  if (!token || !isAdminRole((token as any).role)) return null;
  return token;
}

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const todayPt = getPacificDateString(new Date());

  try {
    const supabase = getSupabaseAdmin();
    const [
      { data: cfg, error: cfgErr },
      { data: usageRows },
      { data: recentLogs },
      { data: snapshots },
      { data: conflictNotes },
    ] = await Promise.all([
      (supabase.from('chatbot_config') as any).select('*').eq('id', 1).maybeSingle(),
      (supabase.from('chatbot_model_usage') as any).select('*'),
      (supabase.from('chatbot_logs') as any)
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500),
      (supabase.from('chatbot_corpus_snapshots') as any)
        .select('*')
        .order('version', { ascending: false })
        .limit(20),
      (supabase.from('conflict_notes') as any).select('*').order('created_at', { ascending: false }),
    ]);

    if (cfgErr) {
      throw cfgErr;
    }

    const usageMap = new Map<string, any>((usageRows || []).map((u: any) => [u.model_id, u]));
    const allModels = [
      ...CHATBOT_MODELS.map((m) => ({ id: m.id, label: m.label, rpm: m.rpm, tpm: m.tpm, rpd: m.rpd })),
      {
        id: EMBEDDING_MODEL_CONFIG.id,
        label: 'Gemini Embedding 2 (768d)',
        rpm: EMBEDDING_MODEL_CONFIG.rpm,
        tpm: EMBEDDING_MODEL_CONFIG.tpm,
        rpd: EMBEDDING_MODEL_CONFIG.rpd,
      },
    ];

    const modelQuotas = allModels.map((m) => {
      const row = usageMap.get(m.id);
      const isToday = row && String(row.window_date_pt).slice(0, 10) === todayPt;
      return {
        model_id: m.id,
        label: m.label,
        rpd_limit: m.rpd,
        rpm_limit: m.rpm,
        tpm_limit: m.tpm,
        rpd_used: isToday ? Number(row.rpd_used) || 0 : 0,
        rpm_used: isToday ? Number(row.rpm_used) || 0 : 0,
        tpm_used: isToday ? Number(row.tpm_used) || 0 : 0,
        consecutive_failures: row ? Number(row.consecutive_failures) || 0 : 0,
        circuit_open_until: row?.circuit_open_until || null,
        disabled_until_reset: isToday ? Boolean(row?.disabled_until_reset) : false,
        disabled_reason: isToday ? row?.disabled_reason || null : null,
      };
    });

    const logs = Array.isArray(recentLogs) ? recentLogs : [];
    const byTier = { guest: 0, user: 0, pharmacy_student: 0, admin_test: 0 };
    let fallbackCount = 0;
    let notFoundCount = 0;
    let totalClaims = 0;
    let droppedClaims = 0;

    for (const l of logs) {
      if (l.user_tier in byTier) (byTier as any)[l.user_tier] += 1;
      if (
        l.status === 'fallback_excerpts' ||
        (Array.isArray(l.fallback_models_tried) && l.fallback_models_tried.length > 1)
      ) {
        fallbackCount += 1;
      }
      if (String(l.status || '').startsWith('not_found')) notFoundCount += 1;
      totalClaims += Number(l.total_claims) || 0;
      droppedClaims += Number(l.dropped_claims) || 0;
    }

    const totalLogs = logs.length;
    const incorrectFeedback = logs.filter((l: any) => l.feedback === 'incorrect').slice(0, 30);
    const notFoundQuestions = logs
      .filter((l: any) => String(l.status || '').startsWith('not_found'))
      .slice(0, 30);

    return NextResponse.json(
      {
        db_ready: true,
        config: cfg || {
          enabled: false,
          active_corpus_version: 1,
          guest_ip_daily_cap: 10,
          system_prompt_version: 'v1.0',
        },
        pacific_date: todayPt,
        model_quotas: modelQuotas,
        metrics: {
          total_queries: totalLogs,
          by_tier: byTier,
          fallback_rate: totalLogs > 0 ? Number(((fallbackCount / totalLogs) * 100).toFixed(1)) : 0,
          not_found_rate: totalLogs > 0 ? Number(((notFoundCount / totalLogs) * 100).toFixed(1)) : 0,
          dropped_claim_rate:
            totalClaims > 0 ? Number(((droppedClaims / totalClaims) * 100).toFixed(1)) : 0,
        },
        incorrect_feedback: incorrectFeedback,
        not_found_questions: notFoundQuestions,
        snapshots: snapshots || [],
        conflict_notes: conflictNotes || [],
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch {
    return NextResponse.json(
      {
        db_ready: false,
        config: {
          enabled: false,
          active_corpus_version: 1,
          guest_ip_daily_cap: 10,
          system_prompt_version: 'v1.0',
        },
        pacific_date: todayPt,
        model_quotas: CHATBOT_MODELS.map((m) => ({
          model_id: m.id,
          label: m.label,
          rpd_limit: m.rpd,
          rpm_limit: m.rpm,
          tpm_limit: m.tpm,
          rpd_used: 0,
          rpm_used: 0,
          tpm_used: 0,
          consecutive_failures: 0,
          circuit_open_until: null,
          disabled_until_reset: false,
          disabled_reason: null,
        })),
        metrics: {
          total_queries: 0,
          by_tier: { guest: 0, user: 0, pharmacy_student: 0, admin_test: 0 },
          fallback_rate: 0,
          not_found_rate: 0,
          dropped_claim_rate: 0,
        },
        incorrect_feedback: [],
        not_found_questions: [],
        snapshots: [],
        conflict_notes: [],
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await req.json().catch(() => null);
    const parsed = patchOverviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Dữ liệu cấu hình không hợp lệ' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const adminName = String((admin as any).email || (admin as any).name || 'admin');
    const patch: Record<string, any> = {
      updated_at: new Date().toISOString(),
      updated_by: adminName,
    };

    if (parsed.data.enabled !== undefined) patch.enabled = parsed.data.enabled;
    if (parsed.data.guest_ip_daily_cap !== undefined) {
      patch.guest_ip_daily_cap = parsed.data.guest_ip_daily_cap;
    }

    if (parsed.data.publish_new_version_summary) {
      const { data: cfg } = await (supabase.from('chatbot_config') as any)
        .select('active_corpus_version')
        .eq('id', 1)
        .maybeSingle();
      const nextVersion = (Number(cfg?.active_corpus_version) || 1) + 1;
      const { count } = await (supabase.from('chatbot_chunks') as any)
        .select('id', { count: 'exact', head: true })
        .in('status', ['approved', 'transitional']);

      await (supabase.from('chatbot_corpus_snapshots') as any).insert({
        version: nextVersion,
        published_by: adminName,
        summary: parsed.data.publish_new_version_summary,
        approved_chunk_count: count || 0,
      });
      patch.active_corpus_version = nextVersion;
    } else if (parsed.data.rollback_to_version !== undefined) {
      const { data: snap } = await (supabase.from('chatbot_corpus_snapshots') as any)
        .select('version')
        .eq('version', parsed.data.rollback_to_version)
        .maybeSingle();
      if (!snap) {
        return NextResponse.json({ error: 'Không tìm thấy phiên bản corpus này' }, { status: 404 });
      }
      patch.active_corpus_version = parsed.data.rollback_to_version;
    }

    const { data, error } = await (supabase.from('chatbot_config') as any)
      .update(patch)
      .eq('id', 1)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, config: data });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 });
  }
}
