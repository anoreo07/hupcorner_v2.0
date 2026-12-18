-- ============================================================
-- HUP Corner — Personal User Notifications
-- ============================================================
-- Stores per-user notifications for:
--   - Pharmacy student verification status (PENDING / APPROVED / REJECTED)
--   - Document moderation status (APPROVED / REJECTED)
--   - Forum interactions (likes & comments on user's threads)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.user_notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    type text NOT NULL,
    title text NOT NULL,
    message text NOT NULL,
    link text,
    is_read boolean DEFAULT false NOT NULL,
    actor_name text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT user_notifications_pkey PRIMARY KEY (id),
    CONSTRAINT user_notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE
);

ALTER TABLE public.user_notifications OWNER TO postgres;

CREATE INDEX IF NOT EXISTS idx_user_notifications_user_created
  ON public.user_notifications(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_notifications_user_unread
  ON public.user_notifications(user_id, is_read);

ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.user_notifications FROM anon, authenticated;
GRANT ALL ON TABLE public.user_notifications TO service_role;
