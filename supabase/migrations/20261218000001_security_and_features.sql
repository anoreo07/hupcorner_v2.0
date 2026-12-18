-- ============================================================
-- HUP Corner — Security Hardening & New Features Migration
-- ============================================================
-- 1. Tighten RLS & privileges on users, admin_auth, documents
-- 2. Add avatar_updated_at on users (7-day avatar change cooldown)
-- 3. Add telegram_bot_index on forum_threads (multi-bot image fix)
-- 4. Create feedback_replies table (Admin & User replies to feedback)
-- ============================================================

-- 1. Lock down public.users & public.admin_auth from direct anon/authenticated access
--    (All auth/profile operations run server-side via Next.js API routes using service_role)
DROP POLICY IF EXISTS "Users can read own data" ON public.users;
DROP POLICY IF EXISTS "Users can insert during registration" ON public.users;
DROP POLICY IF EXISTS "Users can update own data" ON public.users;

REVOKE ALL ON TABLE public.users FROM anon, authenticated;
GRANT ALL ON TABLE public.users TO service_role;

REVOKE ALL ON TABLE public.admin_auth FROM anon, authenticated;
GRANT ALL ON TABLE public.admin_auth TO service_role;

-- 2. Restrict direct anon SELECT on documents to APPROVED only
DROP POLICY IF EXISTS "Enable read access for all users" ON public.documents;
CREATE POLICY "Enable public read for approved documents"
  ON public.documents
  FOR SELECT
  USING (status = 'APPROVED');

-- 3. Add avatar_updated_at column to public.users for 7-day avatar change cooldown
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS avatar_updated_at timestamp with time zone;

-- 4. Add telegram_bot_index column to public.forum_threads for multi-bot image preview
ALTER TABLE public.forum_threads
  ADD COLUMN IF NOT EXISTS telegram_bot_index integer DEFAULT 1;

-- 5. Create feedback_replies table for Admin & User replies to site_reviews
CREATE TABLE IF NOT EXISTS public.feedback_replies (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    review_id uuid NOT NULL,
    user_id uuid,
    author_name text NOT NULL,
    author_role text DEFAULT 'USER' NOT NULL,
    is_admin boolean DEFAULT false NOT NULL,
    content text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT feedback_replies_pkey PRIMARY KEY (id),
    CONSTRAINT feedback_replies_review_id_fkey FOREIGN KEY (review_id) REFERENCES public.site_reviews(id) ON DELETE CASCADE,
    CONSTRAINT feedback_replies_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL
);

ALTER TABLE public.feedback_replies OWNER TO postgres;

CREATE INDEX IF NOT EXISTS idx_feedback_replies_review_id ON public.feedback_replies(review_id);
CREATE INDEX IF NOT EXISTS idx_feedback_replies_created_at ON public.feedback_replies(created_at ASC);

ALTER TABLE public.feedback_replies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable read access for all users" ON public.feedback_replies;
CREATE POLICY "Enable read access for all users"
  ON public.feedback_replies
  FOR SELECT
  USING (true);

REVOKE ALL ON TABLE public.feedback_replies FROM anon, authenticated;
GRANT SELECT ON TABLE public.feedback_replies TO anon, authenticated;
GRANT ALL ON TABLE public.feedback_replies TO service_role;

-- 6. Tighten site_reviews direct anon insert (all writes now go through /api/feedback)
DROP POLICY IF EXISTS "Enable insert for authenticated users only" ON public.site_reviews;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.site_reviews FROM anon, authenticated;
GRANT ALL ON TABLE public.site_reviews TO service_role;
