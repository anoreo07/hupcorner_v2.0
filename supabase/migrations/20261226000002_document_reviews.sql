-- ============================================================================
-- HUP Corner — Dedicated Document Reviews Table
-- Separates document ratings/reviews completely from public.site_reviews
-- Additive migration (preserves & migrates existing document reviews cleanly)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.document_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  user_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  content TEXT NOT NULL DEFAULT '',
  user_name TEXT NULL,
  is_anonymous BOOLEAN NOT NULL DEFAULT TRUE,
  ip_address TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_document_reviews_doc_created
  ON public.document_reviews (document_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_document_reviews_doc_ip_created
  ON public.document_reviews (document_id, ip_address, created_at DESC);

-- Strict RLS: all reads/writes go through Next.js API routes via service_role
ALTER TABLE public.document_reviews ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.document_reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.document_reviews TO service_role;

-- Migrate existing document reviews previously stored inside site_reviews
-- with title prefix 'Đánh giá: <document.title>'
INSERT INTO public.document_reviews (
  id,
  document_id,
  rating,
  content,
  user_name,
  is_anonymous,
  ip_address,
  created_at
)
SELECT
  sr.id,
  matched_doc.id,
  LEAST(5, GREATEST(1, sr.rating)),
  CASE WHEN sr.content = 'Không có nhận xét' THEN '' ELSE COALESCE(sr.content, '') END,
  sr.user_name,
  COALESCE(sr.is_anonymous, TRUE),
  sr.ip_address,
  sr.created_at
FROM public.site_reviews sr
JOIN LATERAL (
  SELECT d.id
  FROM public.documents d
  WHERE sr.title = 'Đánh giá: ' || d.title
  ORDER BY d.created_at ASC
  LIMIT 1
) matched_doc ON TRUE
ON CONFLICT (id) DO NOTHING;

-- Remove migrated document reviews from site_reviews so site_reviews holds ONLY website feedback
DELETE FROM public.site_reviews
WHERE id IN (SELECT id FROM public.document_reviews);
