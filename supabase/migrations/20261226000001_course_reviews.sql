-- ============================================================================
-- HUP Corner — Course Reviews & Content Moderation Reports
-- Additive migration ONLY (does not modify existing tables or old migrations)
-- ============================================================================
-- Security model:
--   - All reads/writes go through Next.js API routes using service_role.
--   - RLS enabled on both tables; NO policies for anon/authenticated.
--   - Prevents direct leakage of user_id on anonymous reviews via anon key.
-- ============================================================================

-- 1. Course Reviews table
CREATE TABLE IF NOT EXISTS public.course_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  user_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  semester TEXT NOT NULL CHECK (semester IN ('HK1', 'HK2', 'HK_HE')),
  academic_year TEXT NOT NULL CHECK (academic_year ~ '^[0-9]{4}-[0-9]{4}$'),
  content_html TEXT NOT NULL,
  content_text TEXT NOT NULL,
  is_anonymous BOOLEAN NOT NULL DEFAULT TRUE,
  author_name TEXT NULL,
  status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('PUBLISHED', 'HIDDEN')),
  report_count INTEGER NOT NULL DEFAULT 0 CHECK (report_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast subject review listing (newest first), filtering, and ownership checks
CREATE INDEX IF NOT EXISTS idx_course_reviews_subject_created
  ON public.course_reviews (subject_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_course_reviews_subject_semester_year
  ON public.course_reviews (subject_id, semester, academic_year);

CREATE INDEX IF NOT EXISTS idx_course_reviews_user_id
  ON public.course_reviews (user_id)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_course_reviews_status
  ON public.course_reviews (status);

-- 2. Course Review Reports table (moderation for inappropriate reviews)
CREATE TABLE IF NOT EXISTS public.course_review_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id UUID NOT NULL REFERENCES public.course_reviews(id) ON DELETE CASCADE,
  reporter_user_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  reason TEXT NOT NULL CHECK (reason IN (
    'INAPPROPRIATE_LANGUAGE',
    'FALSE_INFO',
    'PERSONAL_ATTACK',
    'SPAM',
    'OTHER'
  )),
  details TEXT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'REVIEWED', 'DISMISSED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_course_review_reports_review_id
  ON public.course_review_reports (review_id);

CREATE INDEX IF NOT EXISTS idx_course_review_reports_status_created
  ON public.course_review_reports (status, created_at DESC);

-- 3. Strict Row Level Security: protect anonymous reviewer user_id & report metadata
ALTER TABLE public.course_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_review_reports ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.course_reviews FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.course_review_reports FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.course_reviews TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.course_review_reports TO service_role;
