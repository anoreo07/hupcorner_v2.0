import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { getTopUploaders } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const SUBJECT_COVERAGE_THRESHOLD = 0.3;

export async function GET() {
  try {
    const supabaseAdmin = getSupabaseAdmin() as any;

    const [topUploaders, docsRes] = await Promise.all([
      getTopUploaders(5).catch(() => []),
      supabaseAdmin
        .from('documents')
        .select('subject_name')
        .eq('status', 'APPROVED')
        .neq('document_type', 'OUTLINE'),
    ]);

    const rows: Array<{ subject_name: string | null }> = Array.isArray(docsRes.data)
      ? docsRes.data
      : [];

    const totalApproved = rows.length;
    const subjectCounts = new Map<string, { displayName: string; count: number }>();
    let withSubjectCount = 0;

    for (const row of rows) {
      const raw = row.subject_name?.trim();
      if (!raw) continue;
      withSubjectCount += 1;
      const normalized = raw.toLowerCase();
      const existing = subjectCounts.get(normalized);
      if (existing) {
        existing.count += 1;
      } else {
        subjectCounts.set(normalized, { displayName: raw, count: 1 });
      }
    }

    const subjectCoverageRatio = totalApproved > 0 ? withSubjectCount / totalApproved : 0;
    const sortedSubjects = Array.from(subjectCounts.values())
      .map((entry) => ({ name: entry.displayName, count: entry.count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'vi'));

    const showSubjectFeatures =
      subjectCoverageRatio >= SUBJECT_COVERAGE_THRESHOLD && sortedSubjects.length > 0;

    return NextResponse.json(
      {
        topUploaders,
        totalApproved,
        withSubjectCount,
        subjectCoverageRatio,
        showSubjectFeatures,
        topSubjects: showSubjectFeatures ? sortedSubjects.slice(0, 8) : [],
        allSubjects: showSubjectFeatures
          ? [...sortedSubjects].sort((a, b) => a.name.localeCompare(b.name, 'vi'))
          : [],
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=60',
        },
      }
    );
  } catch (err: any) {
    console.error('GET /api/documents/catalog-meta error:', err);
    return NextResponse.json(
      {
        topUploaders: [],
        totalApproved: 0,
        withSubjectCount: 0,
        subjectCoverageRatio: 0,
        showSubjectFeatures: false,
        topSubjects: [],
        allSubjects: [],
      },
      { status: 200 }
    );
  }
}
