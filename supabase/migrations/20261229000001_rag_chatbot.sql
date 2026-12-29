-- ============================================================
-- HUP Corner — RAG Policy Chatbot Schema (Append-Only Migration)
-- Date: 2026-12-29
-- Rules:
--   * Append-only: never modifies or drops existing tables/columns.
--   * Feature flag `enabled` defaults to FALSE on production until
--     admin approves OCR chunks and eval suite passes.
--   * RLS enabled on ALL new tables; NO anon/authenticated policies.
--   * Access restricted to server-side `service_role`.
-- ============================================================

BEGIN;

-- 1. Singleton configuration & kill switch
CREATE TABLE IF NOT EXISTS public.chatbot_config (
  id integer PRIMARY KEY CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT false,
  active_corpus_version integer NOT NULL DEFAULT 1,
  guest_ip_daily_cap integer NOT NULL DEFAULT 10 CHECK (guest_ip_daily_cap >= 1 AND guest_ip_daily_cap <= 500),
  system_prompt_version text NOT NULL DEFAULT 'v1.0',
  consent_version text NOT NULL DEFAULT 'v1.0',
  last_index_check_at timestamptz,
  last_index_snapshot jsonb DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text
);

INSERT INTO public.chatbot_config (id, enabled, active_corpus_version, guest_ip_daily_cap)
VALUES (1, false, 1, 10)
ON CONFLICT (id) DO NOTHING;

-- 2. Policy documents & sub-documents (only official HUP regulations — never user uploads)
CREATE TABLE IF NOT EXISTS public.chatbot_documents (
  doc_id text PRIMARY KEY,
  parent_doc_id text REFERENCES public.chatbot_documents(doc_id) ON DELETE SET NULL,
  title text NOT NULL,
  so_hieu text NOT NULL,
  ngay_ky text,
  source_type text NOT NULL CHECK (source_type IN ('text_pdf', 'scan_pdf', 'web', 'sub_document')),
  url_nguon text NOT NULL,
  page_url text,
  raw_file_path text,
  sha256 text,
  page_count integer,
  doi_tuong_ap_dung text DEFAULT 'Sinh viên trình độ đại học HUP',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'superseded', 'transitional')),
  superseded_by text,
  corpus_version integer NOT NULL DEFAULT 1,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chatbot_documents_status ON public.chatbot_documents (status);
CREATE INDEX IF NOT EXISTS idx_chatbot_documents_corpus_version ON public.chatbot_documents (corpus_version);

-- 3. Structured policy chunks (with optional 768-dim embedding array & OCR dual-pass review metadata)
CREATE TABLE IF NOT EXISTS public.chatbot_chunks (
  id text PRIMARY KEY,
  doc_id text NOT NULL REFERENCES public.chatbot_documents(doc_id) ON DELETE CASCADE,
  so_hieu text NOT NULL,
  ngay_ky text,
  chuong text,
  dieu text,
  khoan text,
  trang_pdf integer,
  page_image_path text,
  url_nguon text NOT NULL,
  doi_tuong_ap_dung text DEFAULT 'Sinh viên trình độ đại học HUP',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'superseded', 'transitional')),
  superseded_by text,
  content text NOT NULL,
  content_unaccent text NOT NULL,
  ocr_pass_1 text,
  ocr_pass_2 text,
  ocr_diffs jsonb DEFAULT '[]'::jsonb,
  content_hash text NOT NULL,
  embedding double precision[],
  embedding_model text,
  corpus_version integer NOT NULL DEFAULT 1,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chatbot_chunks_doc_id ON public.chatbot_chunks (doc_id);
CREATE INDEX IF NOT EXISTS idx_chatbot_chunks_status ON public.chatbot_chunks (status);
CREATE INDEX IF NOT EXISTS idx_chatbot_chunks_corpus_version ON public.chatbot_chunks (corpus_version);
CREATE INDEX IF NOT EXISTS idx_chatbot_chunks_dieu ON public.chatbot_chunks (dieu);
CREATE INDEX IF NOT EXISTS idx_chatbot_chunks_so_hieu ON public.chatbot_chunks (so_hieu);

-- 4. Corpus publication snapshots (publish / rollback without code edits)
CREATE TABLE IF NOT EXISTS public.chatbot_corpus_snapshots (
  version integer PRIMARY KEY,
  published_by text,
  summary text,
  approved_chunk_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.chatbot_corpus_snapshots (version, published_by, summary, approved_chunk_count)
VALUES (1, 'system', 'Initial policy corpus version', 0)
ON CONFLICT (version) DO NOTHING;

-- 5. Admin-managed conflict notes (Section 2.2)
CREATE TABLE IF NOT EXISTS public.conflict_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  topic_keywords text[] NOT NULL DEFAULT '{}'::text[],
  related_doc_ids text[] NOT NULL DEFAULT '{}'::text[],
  related_chunk_ids text[] NOT NULL DEFAULT '{}'::text[],
  note_text text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.conflict_notes (slug, title, topic_keywords, related_doc_ids, note_text, is_active)
VALUES (
  'han-phuc-khao-bai-thi-2026-2027',
  'Mâu thuẫn thời hạn nộp đơn phúc khảo bài thi kết thúc học phần',
  ARRAY['phúc khảo', 'phuc khao', 'phúc tra', 'phuc tra', 'hạn phúc khảo', 'nộp đơn phúc khảo'],
  ARRAY['qd-1512', 'tb-phuckhao-2627'],
  'Hai văn bản quy định thời hạn phúc khảo khác nhau: (1) Điều 13 QĐ 1512/QĐ-DHN (ký 31/12/2025) quy định thời hạn là 05 ngày làm việc kể từ ngày công bố điểm thi; (2) Thông báo phúc khảo năm học 2026-2027 (ngày 16/11/2026) ghi thời hạn là 07 ngày. Phải nêu đầy đủ cả hai mốc kèm ngày ban hành, khuyên sinh viên nộp theo mốc đến sớm hơn (05 ngày làm việc) để an toàn và liên hệ Phòng Đảm bảo chất lượng và Khảo thí để xác nhận.',
  true
)
ON CONFLICT (slug) DO NOTHING;

-- 6. Shared Google model quota & circuit breaker state (Pacific time RPD reset)
CREATE TABLE IF NOT EXISTS public.chatbot_model_usage (
  model_id text PRIMARY KEY,
  window_date_pt date NOT NULL,
  rpd_used integer NOT NULL DEFAULT 0,
  minute_bucket bigint NOT NULL DEFAULT 0,
  rpm_used integer NOT NULL DEFAULT 0,
  tpm_used integer NOT NULL DEFAULT 0,
  consecutive_failures integer NOT NULL DEFAULT 0,
  circuit_open_until timestamptz,
  disabled_until_reset boolean NOT NULL DEFAULT false,
  disabled_reason text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Daily user/guest quota & atomic reservations (Asia/Ho_Chi_Minh day)
CREATE TABLE IF NOT EXISTS public.chatbot_daily_quotas (
  subject_key text NOT NULL,
  quota_date_vn date NOT NULL,
  used_count integer NOT NULL DEFAULT 0,
  total_requests_today integer NOT NULL DEFAULT 0,
  minute_bucket bigint NOT NULL DEFAULT 0,
  minute_requests integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (subject_key, quota_date_vn)
);

CREATE TABLE IF NOT EXISTS public.chatbot_ip_daily_usage (
  ip_hash text NOT NULL,
  quota_date_vn date NOT NULL,
  used_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ip_hash, quota_date_vn)
);

CREATE TABLE IF NOT EXISTS public.chatbot_quota_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text UNIQUE,
  subject_key text NOT NULL,
  ip_hash text,
  is_guest boolean NOT NULL DEFAULT false,
  quota_date_vn date NOT NULL,
  status text NOT NULL DEFAULT 'RESERVED' CHECK (status IN ('RESERVED', 'COMMITTED', 'REFUNDED', 'EXPIRED')),
  cached_response jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '2 minutes'),
  finalized_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_chatbot_res_subject_date_status
  ON public.chatbot_quota_reservations (subject_key, quota_date_vn, status);
CREATE INDEX IF NOT EXISTS idx_chatbot_res_ip_date_status
  ON public.chatbot_quota_reservations (ip_hash, quota_date_vn, status);

-- Atomic reservation RPC: prevents race conditions on concurrent requests at the last ask
CREATE OR REPLACE FUNCTION public.chatbot_reserve_quota(
  p_subject_key text,
  p_quota_date_vn date,
  p_daily_limit integer,
  p_is_guest boolean,
  p_ip_hash text,
  p_ip_daily_cap integer,
  p_idempotency_key text,
  p_minute_bucket bigint,
  p_max_per_minute integer DEFAULT 5,
  p_max_total_per_day integer DEFAULT 30
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_existing_res public.chatbot_quota_reservations%ROWTYPE;
  v_quota public.chatbot_daily_quotas%ROWTYPE;
  v_active_reserved integer;
  v_ip_used integer := 0;
  v_ip_reserved integer := 0;
  v_new_id uuid;
BEGIN
  -- Serialize per subject_key (and per ip_hash for guests)
  PERFORM pg_advisory_xact_lock(hashtext('chatbot_subject:' || p_subject_key || ':' || p_quota_date_vn::text));
  IF p_is_guest AND p_ip_hash IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext('chatbot_ip:' || p_ip_hash || ':' || p_quota_date_vn::text));
  END IF;

  -- 1. Idempotency check
  IF p_idempotency_key IS NOT NULL AND length(trim(p_idempotency_key)) > 0 THEN
    SELECT * INTO v_existing_res
    FROM public.chatbot_quota_reservations
    WHERE idempotency_key = p_idempotency_key
    LIMIT 1;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'DUPLICATE_REQUEST',
        'reservation_id', v_existing_res.id,
        'reservation_status', v_existing_res.status,
        'cached_response', v_existing_res.cached_response
      );
    END IF;
  END IF;

  -- 2. Auto-expire stale reservations (> 2 minutes)
  UPDATE public.chatbot_quota_reservations
  SET status = 'EXPIRED', finalized_at = now()
  WHERE subject_key = p_subject_key
    AND quota_date_vn = p_quota_date_vn
    AND status = 'RESERVED'
    AND expires_at < now();

  IF p_is_guest AND p_ip_hash IS NOT NULL THEN
    UPDATE public.chatbot_quota_reservations
    SET status = 'EXPIRED', finalized_at = now()
    WHERE ip_hash = p_ip_hash
      AND quota_date_vn = p_quota_date_vn
      AND status = 'RESERVED'
      AND expires_at < now();
  END IF;

  -- 3. Ensure daily quota row exists
  INSERT INTO public.chatbot_daily_quotas (
    subject_key, quota_date_vn, used_count, total_requests_today, minute_bucket, minute_requests
  )
  VALUES (p_subject_key, p_quota_date_vn, 0, 0, p_minute_bucket, 0)
  ON CONFLICT (subject_key, quota_date_vn) DO NOTHING;

  SELECT * INTO v_quota
  FROM public.chatbot_daily_quotas
  WHERE subject_key = p_subject_key AND quota_date_vn = p_quota_date_vn
  FOR UPDATE;

  -- Reset per-minute counter on new minute bucket
  IF v_quota.minute_bucket <> p_minute_bucket THEN
    v_quota.minute_bucket := p_minute_bucket;
    v_quota.minute_requests := 0;
  END IF;

  -- 4. Anti-abuse rate caps (5 req/min & 30 req/day for ALL request types)
  IF v_quota.minute_requests >= p_max_per_minute THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'RATE_LIMIT_MINUTE',
      'used', v_quota.used_count,
      'limit', p_daily_limit
    );
  END IF;

  IF v_quota.total_requests_today >= p_max_total_per_day THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'RATE_LIMIT_DAILY_TOTAL',
      'used', v_quota.used_count,
      'limit', p_daily_limit
    );
  END IF;

  -- Count active in-flight reservations
  SELECT count(*) INTO v_active_reserved
  FROM public.chatbot_quota_reservations
  WHERE subject_key = p_subject_key
    AND quota_date_vn = p_quota_date_vn
    AND status = 'RESERVED'
    AND expires_at >= now();

  -- 5. Daily user/guest quota check
  IF (v_quota.used_count + v_active_reserved) >= p_daily_limit THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'DAILY_QUOTA_EXCEEDED',
      'used', v_quota.used_count + v_active_reserved,
      'limit', p_daily_limit
    );
  END IF;

  -- 6. Guest IP daily cap check
  IF p_is_guest AND p_ip_hash IS NOT NULL THEN
    INSERT INTO public.chatbot_ip_daily_usage (ip_hash, quota_date_vn, used_count)
    VALUES (p_ip_hash, p_quota_date_vn, 0)
    ON CONFLICT (ip_hash, quota_date_vn) DO NOTHING;

    SELECT used_count INTO v_ip_used
    FROM public.chatbot_ip_daily_usage
    WHERE ip_hash = p_ip_hash AND quota_date_vn = p_quota_date_vn
    FOR UPDATE;

    SELECT count(*) INTO v_ip_reserved
    FROM public.chatbot_quota_reservations
    WHERE ip_hash = p_ip_hash
      AND quota_date_vn = p_quota_date_vn
      AND is_guest = true
      AND status = 'RESERVED'
      AND expires_at >= now();

    IF (v_ip_used + v_ip_reserved) >= p_ip_daily_cap THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'GUEST_IP_CAP_EXCEEDED',
        'used', v_quota.used_count,
        'limit', p_daily_limit
      );
    END IF;
  END IF;

  -- Increment total/minute anti-abuse counters immediately
  UPDATE public.chatbot_daily_quotas
  SET
    total_requests_today = total_requests_today + 1,
    minute_bucket = v_quota.minute_bucket,
    minute_requests = v_quota.minute_requests + 1,
    updated_at = now()
  WHERE subject_key = p_subject_key AND quota_date_vn = p_quota_date_vn;

  -- Create reservation
  INSERT INTO public.chatbot_quota_reservations (
    idempotency_key, subject_key, ip_hash, is_guest, quota_date_vn, status, expires_at
  )
  VALUES (
    NULLIF(trim(COALESCE(p_idempotency_key, '')), ''),
    p_subject_key,
    p_ip_hash,
    p_is_guest,
    p_quota_date_vn,
    'RESERVED',
    now() + interval '2 minutes'
  )
  RETURNING id INTO v_new_id;

  RETURN jsonb_build_object(
    'allowed', true,
    'reservation_id', v_new_id,
    'used', v_quota.used_count,
    'reserved', v_active_reserved + 1,
    'limit', p_daily_limit
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.chatbot_commit_quota(
  p_reservation_id uuid,
  p_cached_response jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_res public.chatbot_quota_reservations%ROWTYPE;
  v_used integer := 0;
BEGIN
  SELECT * INTO v_res
  FROM public.chatbot_quota_reservations
  WHERE id = p_reservation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('committed', false, 'reason', 'NOT_FOUND');
  END IF;

  IF v_res.status <> 'RESERVED' THEN
    SELECT used_count INTO v_used
    FROM public.chatbot_daily_quotas
    WHERE subject_key = v_res.subject_key AND quota_date_vn = v_res.quota_date_vn;
    RETURN jsonb_build_object('committed', false, 'status', v_res.status, 'used', COALESCE(v_used, 0));
  END IF;

  UPDATE public.chatbot_quota_reservations
  SET status = 'COMMITTED', cached_response = p_cached_response, finalized_at = now()
  WHERE id = p_reservation_id;

  UPDATE public.chatbot_daily_quotas
  SET used_count = used_count + 1, updated_at = now()
  WHERE subject_key = v_res.subject_key AND quota_date_vn = v_res.quota_date_vn
  RETURNING used_count INTO v_used;

  IF v_res.is_guest AND v_res.ip_hash IS NOT NULL THEN
    INSERT INTO public.chatbot_ip_daily_usage (ip_hash, quota_date_vn, used_count)
    VALUES (v_res.ip_hash, v_res.quota_date_vn, 1)
    ON CONFLICT (ip_hash, quota_date_vn)
    DO UPDATE SET used_count = public.chatbot_ip_daily_usage.used_count + 1, updated_at = now();
  END IF;

  RETURN jsonb_build_object('committed', true, 'used', COALESCE(v_used, 0));
END;
$$;

CREATE OR REPLACE FUNCTION public.chatbot_refund_quota(
  p_reservation_id uuid,
  p_cached_response jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_res public.chatbot_quota_reservations%ROWTYPE;
  v_used integer := 0;
BEGIN
  SELECT * INTO v_res
  FROM public.chatbot_quota_reservations
  WHERE id = p_reservation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('refunded', false, 'reason', 'NOT_FOUND');
  END IF;

  IF v_res.status = 'RESERVED' THEN
    UPDATE public.chatbot_quota_reservations
    SET status = 'REFUNDED', cached_response = p_cached_response, finalized_at = now()
    WHERE id = p_reservation_id;
  END IF;

  SELECT used_count INTO v_used
  FROM public.chatbot_daily_quotas
  WHERE subject_key = v_res.subject_key AND quota_date_vn = v_res.quota_date_vn;

  RETURN jsonb_build_object('refunded', true, 'used', COALESCE(v_used, 0));
END;
$$;

-- 8. Answer cache keyed by normalized question + corpus_version
CREATE TABLE IF NOT EXISTS public.chatbot_cache (
  cache_key text NOT NULL,
  corpus_version integer NOT NULL,
  response_json jsonb NOT NULL,
  model_used text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  PRIMARY KEY (cache_key, corpus_version)
);

CREATE INDEX IF NOT EXISTS idx_chatbot_cache_expires ON public.chatbot_cache (expires_at);

-- 9. User privacy/AI consent log (Section 8)
CREATE TABLE IF NOT EXISTS public.chatbot_consents (
  subject_key text NOT NULL,
  consent_version text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (subject_key, consent_version)
);

-- 10. User-owned chat history (deletable by user)
CREATE TABLE IF NOT EXISTS public.chatbot_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_key text NOT NULL,
  title text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chatbot_conversations_subject ON public.chatbot_conversations (subject_key, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.chatbot_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.chatbot_conversations(id) ON DELETE CASCADE,
  subject_key text NOT NULL,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content_redacted text NOT NULL,
  payload jsonb,
  log_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chatbot_messages_conv ON public.chatbot_messages (conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_chatbot_messages_subject ON public.chatbot_messages (subject_key);

-- 11. Redacted audit & telemetry logs (30-day retention, NO raw IP, NO unredacted PII)
CREATE TABLE IF NOT EXISTS public.chatbot_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_tier text NOT NULL CHECK (user_tier IN ('guest', 'user', 'pharmacy_student', 'admin_test')),
  question_redacted text NOT NULL,
  retrieved_chunk_ids text[] NOT NULL DEFAULT '{}'::text[],
  model_used text,
  fallback_models_tried text[] NOT NULL DEFAULT '{}'::text[],
  from_cache boolean NOT NULL DEFAULT false,
  status text NOT NULL,
  total_claims integer NOT NULL DEFAULT 0,
  dropped_claims integer NOT NULL DEFAULT 0,
  verification_passed boolean NOT NULL DEFAULT true,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  latency_ms integer NOT NULL DEFAULT 0,
  corpus_version integer NOT NULL DEFAULT 1,
  system_prompt_version text NOT NULL DEFAULT 'v1.0',
  feedback text CHECK (feedback IN ('helpful', 'incorrect')),
  feedback_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days')
);

CREATE INDEX IF NOT EXISTS idx_chatbot_logs_created ON public.chatbot_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chatbot_logs_status ON public.chatbot_logs (status);
CREATE INDEX IF NOT EXISTS idx_chatbot_logs_feedback ON public.chatbot_logs (feedback) WHERE feedback IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_chatbot_logs_expires ON public.chatbot_logs (expires_at);

-- Cleanup helper for 30-day log retention & expired cache
CREATE OR REPLACE FUNCTION public.chatbot_cleanup_expired()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_logs integer;
  v_cache integer;
BEGIN
  DELETE FROM public.chatbot_logs WHERE expires_at < now();
  GET DIAGNOSTICS v_logs = ROW_COUNT;

  DELETE FROM public.chatbot_cache WHERE expires_at < now();
  GET DIAGNOSTICS v_cache = ROW_COUNT;

  RETURN jsonb_build_object('deleted_logs', v_logs, 'deleted_cache', v_cache);
END;
$$;

-- 12. Enable RLS on ALL new tables with ZERO anon/authenticated policies (service_role only)
ALTER TABLE public.chatbot_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chatbot_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chatbot_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chatbot_corpus_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conflict_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chatbot_model_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chatbot_daily_quotas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chatbot_ip_daily_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chatbot_quota_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chatbot_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chatbot_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chatbot_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chatbot_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chatbot_logs ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.chatbot_config,
  public.chatbot_documents,
  public.chatbot_chunks,
  public.chatbot_corpus_snapshots,
  public.conflict_notes,
  public.chatbot_model_usage,
  public.chatbot_daily_quotas,
  public.chatbot_ip_daily_usage,
  public.chatbot_quota_reservations,
  public.chatbot_cache,
  public.chatbot_consents,
  public.chatbot_conversations,
  public.chatbot_messages,
  public.chatbot_logs
TO service_role;

GRANT EXECUTE ON FUNCTION
  public.chatbot_reserve_quota(text, date, integer, boolean, text, integer, text, bigint, integer, integer),
  public.chatbot_commit_quota(uuid, jsonb),
  public.chatbot_refund_quota(uuid, jsonb),
  public.chatbot_cleanup_expired()
TO service_role;

COMMIT;
