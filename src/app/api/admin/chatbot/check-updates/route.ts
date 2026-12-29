import { NextRequest, NextResponse } from 'next/server';
import { getAuthToken } from '@/lib/auth-token';
import { isAdminRole } from '@/lib/auth-helpers';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

export const runtime = 'nodejs';
export const maxDuration = 30;
export const dynamic = 'force-dynamic';

const INDEX_PAGES = [
  'http://daotao.hup.edu.vn/Pages/QuyCheQuyDinh.aspx',
  'http://daotao.hup.edu.vn/Khaothi/Pages/default.aspx',
];

function extractTitles(html: string): string[] {
  const titles = new Set<string>();
  for (const m of html.matchAll(/<a[^>]+href=["'][^"']+\.aspx["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const t = m[1]
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
    if (t.length >= 12 && !/^KQ PHÚC KHẢO/i.test(t)) {
      titles.add(t);
    }
  }
  return Array.from(titles).sort();
}

async function runCheck(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get('authorization');
  const isCron = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);

  if (!isCron) {
    const token = await getAuthToken(req);
    if (!token || !isAdminRole((token as any).role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  const discovered: string[] = [];
  const errors: string[] = [];

  for (const url of INDEX_PAGES) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'HUP-Corner-Weekly-Index-Checker/1.0' },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) {
        errors.push(`${url}: HTTP ${res.status}`);
        continue;
      }
      const html = await res.text();
      discovered.push(...extractTitles(html));
    } catch (e: any) {
      errors.push(`${url}: ${e?.message || 'fetch error'}`);
    }
  }

  const uniqueTitles = Array.from(new Set(discovered)).sort();
  let newTitles: string[] = [];

  try {
    const supabase = getSupabaseAdmin();
    const { data: cfg } = await (supabase.from('chatbot_config') as any)
      .select('last_index_snapshot')
      .eq('id', 1)
      .maybeSingle();

    const prev = Array.isArray(cfg?.last_index_snapshot) ? (cfg.last_index_snapshot as string[]) : [];
    const prevSet = new Set(prev);
    newTitles = prev.length > 0 ? uniqueTitles.filter((t) => !prevSet.has(t)) : [];

    await (supabase.from('chatbot_config') as any)
      .update({
        last_index_check_at: new Date().toISOString(),
        last_index_snapshot: uniqueTitles,
      })
      .eq('id', 1);
  } catch {
    // non-fatal if DB not migrated
  }

  // IMPORTANT (Section 2.4): Notify admin ONLY — NEVER auto-ingest!
  return NextResponse.json({
    checked_at: new Date().toISOString(),
    total_titles_found: uniqueTitles.length,
    new_titles_count: newTitles.length,
    new_titles: newTitles,
    errors,
  });
}

export async function GET(req: NextRequest) {
  return runCheck(req);
}

export async function POST(req: NextRequest) {
  return runCheck(req);
}
