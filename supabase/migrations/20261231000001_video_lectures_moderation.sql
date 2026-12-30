-- Video lecture moderation support: user submissions require Admin approval before public display.
-- Existing lectures default to APPROVED so published lectures remain visible.

ALTER TABLE public.video_lectures
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'APPROVED'
    CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS uploader_name TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_video_lectures_status_created
  ON public.video_lectures (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_video_lectures_user_id
  ON public.video_lectures (user_id);

-- Tighten public read policy so direct client queries only ever see APPROVED video lectures
DROP POLICY IF EXISTS "Read video lectures" ON public.video_lectures;
CREATE POLICY "Read video lectures"
  ON public.video_lectures
  FOR SELECT
  USING (status = 'APPROVED');
