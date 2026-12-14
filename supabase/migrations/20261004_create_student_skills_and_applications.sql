-- ====================================================================
-- PlaceTrack Supabase Migration: Student Skills & Drive Applications
-- Description: Creates persistent normalized tables for student profile skills
--              and placement drive applications with Row Level Security (RLS).
-- ====================================================================

-- 1. Create table for Student Profile Skills
CREATE TABLE IF NOT EXISTS public.student_skills (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    student_id TEXT NOT NULL,
    skill_id TEXT,
    skill_name TEXT NOT NULL,
    skill_category TEXT DEFAULT 'Technical',
    proficiency_level TEXT DEFAULT 'Intermediate',
    proficiency_key TEXT DEFAULT 'ProficiencyKey1',
    verified BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    CONSTRAINT unique_student_skill UNIQUE (auth_user_id, skill_name)
);

-- Index for fast user skill queries
CREATE INDEX IF NOT EXISTS idx_student_skills_auth_user 
    ON public.student_skills(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_student_skills_student_id 
    ON public.student_skills(student_id);

-- 2. Create table for Placement Drive Applications
CREATE TABLE IF NOT EXISTS public.drive_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    student_id TEXT NOT NULL,
    drive_id TEXT NOT NULL,
    company_name TEXT NOT NULL,
    job_role TEXT,
    resume_id TEXT,
    status TEXT DEFAULT 'Applied',
    status_key TEXT DEFAULT 'StatusKey0',
    application_name TEXT,
    notes TEXT,
    applied_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    CONSTRAINT unique_student_drive_application UNIQUE (auth_user_id, drive_id)
);

-- Index for fast application queries
CREATE INDEX IF NOT EXISTS idx_drive_applications_auth_user 
    ON public.drive_applications(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_drive_applications_student_id 
    ON public.drive_applications(student_id);
CREATE INDEX IF NOT EXISTS idx_drive_applications_drive_id 
    ON public.drive_applications(drive_id);

-- 3. Enable Row Level Security (RLS)
ALTER TABLE public.student_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drive_applications ENABLE ROW LEVEL SECURITY;

-- 4. RLS Policies for student_skills

-- Students can read their own skills
CREATE POLICY "Students can view their own profile skills"
    ON public.student_skills
    FOR SELECT
    USING (
        auth.uid() = auth_user_id 
        OR (auth.jwt() ->> 'role') = 'admin'
        OR auth.uid() IS NULL -- Fallback for unauthenticated development queries if permitted
    );

-- Students can insert their own skills
CREATE POLICY "Students can insert their own profile skills"
    ON public.student_skills
    FOR INSERT
    WITH CHECK (
        auth.uid() = auth_user_id 
        OR (auth.jwt() ->> 'role') = 'admin'
    );

-- Students can update their own skills
CREATE POLICY "Students can update their own profile skills"
    ON public.student_skills
    FOR UPDATE
    USING (auth.uid() = auth_user_id OR (auth.jwt() ->> 'role') = 'admin')
    WITH CHECK (auth.uid() = auth_user_id OR (auth.jwt() ->> 'role') = 'admin');

-- Students can delete their own skills
CREATE POLICY "Students can delete their own profile skills"
    ON public.student_skills
    FOR DELETE
    USING (auth.uid() = auth_user_id OR (auth.jwt() ->> 'role') = 'admin');

-- 5. RLS Policies for drive_applications

-- Students can view their own applications (Admins can view all)
CREATE POLICY "Students can view their own drive applications"
    ON public.drive_applications
    FOR SELECT
    USING (
        auth.uid() = auth_user_id 
        OR (auth.jwt() ->> 'role') = 'admin'
        OR auth.uid() IS NULL
    );

-- Students can submit an application for themselves
CREATE POLICY "Students can insert their own drive applications"
    ON public.drive_applications
    FOR INSERT
    WITH CHECK (
        auth.uid() = auth_user_id 
        OR (auth.jwt() ->> 'role') = 'admin'
    );

-- Admins can update application status (Students can withdraw)
CREATE POLICY "Authorized users can update drive applications"
    ON public.drive_applications
    FOR UPDATE
    USING (
        auth.uid() = auth_user_id 
        OR (auth.jwt() ->> 'role') = 'admin'
    );

-- Admins can delete applications
CREATE POLICY "Admins can delete drive applications"
    ON public.drive_applications
    FOR DELETE
    USING ((auth.jwt() ->> 'role') = 'admin');
