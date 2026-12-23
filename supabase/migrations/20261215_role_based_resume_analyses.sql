-- ====================================================================
-- PlaceTrack Migration: Role-Based Resume Analysis Retrieval Indexes
-- Description: Adds composite indexes on public.resume_analyses for fast
--              per-user, per-role latest analysis and history queries.
--              Non-destructive: preserves all existing records & RLS.
-- ====================================================================

CREATE INDEX IF NOT EXISTS idx_resume_analyses_user_role_status_analyzed
  ON public.resume_analyses (auth_user_id, target_role, status, analyzed_at DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_resume_analyses_user_resume_role
  ON public.resume_analyses (auth_user_id, resume_id, target_role);
