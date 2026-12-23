-- ====================================================================
-- PlaceTrack Migration: Secure Registration Checks & Rate Limiting
-- Description:
--   1. Adds a private SECURITY DEFINER RPC (service_role only) to inspect
--      authoritative email existence and verification status in auth.users
--      across all roles (student/admin) without exposing auth.users to clients.
--   2. Adds a persistent auth_rate_limits table (RLS enabled, no public access)
--      and atomic consume_auth_rate_limit RPC (service_role only) for persistent
--      anti-enumeration and brute-force rate limiting across Edge isolates.
-- ====================================================================

CREATE OR REPLACE FUNCTION public.check_auth_email_status(p_email TEXT)
RETURNS TABLE (
  exists_in_auth BOOLEAN,
  is_verified BOOLEAN
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = auth, public
AS $$
  SELECT
    TRUE AS exists_in_auth,
    (u.email_confirmed_at IS NOT NULL) AS is_verified
  FROM auth.users u
  WHERE lower(btrim(u.email)) = lower(btrim(p_email))
    AND u.deleted_at IS NULL
  ORDER BY (u.email_confirmed_at IS NOT NULL) DESC, u.created_at ASC
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.check_auth_email_status(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_auth_email_status(TEXT) TO service_role;

CREATE TABLE IF NOT EXISTS public.auth_rate_limits (
  rate_key TEXT PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL DEFAULT now(),
  hit_count INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.auth_rate_limits ENABLE ROW LEVEL SECURITY;

-- Explicitly revoke direct client access; table is managed solely by service_role RPC.
REVOKE ALL ON TABLE public.auth_rate_limits FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.consume_auth_rate_limit(
  p_key TEXT,
  p_window_seconds INTEGER,
  p_max_hits INTEGER
)
RETURNS TABLE (
  allowed BOOLEAN,
  remaining INTEGER,
  retry_after_seconds INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := now();
  v_row public.auth_rate_limits%ROWTYPE;
  v_elapsed_seconds INTEGER;
  v_retry INTEGER;
BEGIN
  IF p_key IS NULL OR btrim(p_key) = '' OR p_window_seconds <= 0 OR p_max_hits <= 0 THEN
    RETURN QUERY SELECT FALSE, 0, GREATEST(p_window_seconds, 1);
    RETURN;
  END IF;

  INSERT INTO public.auth_rate_limits (rate_key, window_start, hit_count, updated_at)
  VALUES (p_key, v_now, 1, v_now)
  ON CONFLICT (rate_key) DO UPDATE
  SET
    hit_count = CASE
      WHEN EXTRACT(EPOCH FROM (v_now - public.auth_rate_limits.window_start)) >= p_window_seconds
        THEN 1
      ELSE public.auth_rate_limits.hit_count + 1
    END,
    window_start = CASE
      WHEN EXTRACT(EPOCH FROM (v_now - public.auth_rate_limits.window_start)) >= p_window_seconds
        THEN v_now
      ELSE public.auth_rate_limits.window_start
    END,
    updated_at = v_now
  RETURNING * INTO v_row;

  v_elapsed_seconds := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (v_now - v_row.window_start)))::INTEGER);
  v_retry := GREATEST(1, p_window_seconds - v_elapsed_seconds);

  IF v_row.hit_count > p_max_hits THEN
    RETURN QUERY SELECT FALSE, 0, v_retry;
  ELSE
    RETURN QUERY SELECT TRUE, GREATEST(0, p_max_hits - v_row.hit_count), 0;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_auth_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_auth_rate_limit(TEXT, INTEGER, INTEGER) TO service_role;
