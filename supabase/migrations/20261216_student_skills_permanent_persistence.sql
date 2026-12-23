-- ====================================================================
-- PlaceTrack Migration: Permanent Student Profile Skills Persistence
-- Description:
--   1. Adds normalized_skill_name for case-insensitive duplicate prevention.
--   2. Replaces case-sensitive unique constraint safely.
--   3. Adds fast ordered index on (auth_user_id, created_at ASC).
--   4. Removes insecure unauthenticated SELECT fallback (auth.uid() IS NULL)
--      and enforces strict per-user RLS ownership via auth.uid().
-- ====================================================================

ALTER TABLE public.student_skills
  ADD COLUMN IF NOT EXISTS normalized_skill_name TEXT
  GENERATED ALWAYS AS (lower(btrim(skill_name))) STORED;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'unique_student_skill'
      AND conrelid = 'public.student_skills'::regclass
  ) THEN
    ALTER TABLE public.student_skills DROP CONSTRAINT unique_student_skill;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'unique_student_normalized_skill'
      AND conrelid = 'public.student_skills'::regclass
  ) THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.student_skills
      GROUP BY auth_user_id, normalized_skill_name
      HAVING COUNT(*) > 1
    ) THEN
      ALTER TABLE public.student_skills
        ADD CONSTRAINT unique_student_normalized_skill
        UNIQUE (auth_user_id, normalized_skill_name);
    END IF;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_student_skills_auth_user_created
  ON public.student_skills (auth_user_id, created_at ASC);

ALTER TABLE public.student_skills ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Students can view their own profile skills" ON public.student_skills;
CREATE POLICY "Students can view their own profile skills"
  ON public.student_skills
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = auth_user_id
    OR (auth.jwt() ->> 'role') = 'admin'
  );

DROP POLICY IF EXISTS "Students can insert their own profile skills" ON public.student_skills;
CREATE POLICY "Students can insert their own profile skills"
  ON public.student_skills
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (auth.uid() = auth_user_id AND COALESCE(verified, false) = false)
    OR (auth.jwt() ->> 'role') = 'admin'
  );

DROP POLICY IF EXISTS "Students can update their own profile skills" ON public.student_skills;
CREATE POLICY "Students can update their own profile skills"
  ON public.student_skills
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = auth_user_id
    OR (auth.jwt() ->> 'role') = 'admin'
  )
  WITH CHECK (
    auth.uid() = auth_user_id
    OR (auth.jwt() ->> 'role') = 'admin'
  );

DROP POLICY IF EXISTS "Students can delete their own profile skills" ON public.student_skills;
CREATE POLICY "Students can delete their own profile skills"
  ON public.student_skills
  FOR DELETE
  TO authenticated
  USING (
    auth.uid() = auth_user_id
    OR (auth.jwt() ->> 'role') = 'admin'
  );
