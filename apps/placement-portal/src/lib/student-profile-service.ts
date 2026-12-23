import { supabase, isSupabaseConfigured } from './supabase';
import { departmentToKey, type Student } from '../generated/models/student-model';
import type { User } from '@supabase/supabase-js';

const LOCAL_STORAGE_PROFILES_KEY = 'placement_portal_student_profiles';

export interface DBStudentRow {
  id: string;
  auth_user_id: string;
  student_id: string;
  full_name: string | null;
  email: string;
  roll_number: string | null;
  phone: string | null;
  department: string | null;
  year: string | null;
  cgpa: number | null;
  specialization?: string | null;
  section?: string | null;
  college_name?: string | null;
  created_at?: string;
  updated_at?: string;
}

function getLocalProfiles(): Record<string, Student> {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_PROFILES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLocalProfile(userId: string, profile: Student) {
  try {
    const profiles = getLocalProfiles();
    profiles[userId] = profile;
    localStorage.setItem(LOCAL_STORAGE_PROFILES_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore storage errors
  }
}

function mapDBRowToStudent(row: DBStudentRow, fallbackEmail: string): Student {
  // Authoritative academic classification is Department.
  // Normalize whatever was stored (raw department key, department name, or legacy specialization).
  const rawDept = row.department || row.specialization;
  const resolvedDeptKey = departmentToKey(rawDept);

  return {
    id: row.id || row.auth_user_id,
    name1: row.full_name || fallbackEmail.split('@')[0] || 'Student',
    rollNumber: row.roll_number || '',
    email: fallbackEmail || row.email || '',
    departmentKey: resolvedDeptKey,
    yearKey: (row.year as any) || 'YearKey3',
    cGPA: Number(row.cgpa) || 0.0,
    readinessScore: 0,
    roleKey: 'RoleKey0',
    phoneNumber: row.phone || '',
    branchOrSpecialization: row.specialization || undefined,
    section: row.section || undefined,
    collegeName: row.college_name || undefined,
  };
}

/**
 * Retrieves existing student profile for an authenticated user,
 * or automatically creates a new profile record if none exists.
 */
export async function getOrCreateStudentProfile(user: User): Promise<Student> {
  const defaultName =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.email?.split('@')[0] ||
    'Student';

  const avatarUrl =
    user.user_metadata?.avatar_url ||
    user.user_metadata?.picture ||
    undefined;

  const initialProfile: Student = {
    id: user.id,
    name1: defaultName,
    rollNumber: '',
    email: user.email || '',
    profileImage: avatarUrl,
    departmentKey: 'DepartmentKey0', // Computer Science
    yearKey: 'YearKey3', // 4th Year
    cGPA: 0.0,
    readinessScore: 0,
    roleKey: 'RoleKey0',
    phoneNumber: '',
  };

  if (!isSupabaseConfigured()) {
    const localProfiles = getLocalProfiles();
    if (!localProfiles[user.id]) {
      saveLocalProfile(user.id, initialProfile);
      return initialProfile;
    }
    return localProfiles[user.id];
  }

  try {
    // 1. Query Supabase students table for matching auth_user_id
    const { data, error } = await supabase
      .from('students')
      .select('*')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (data && !error) {
      const mapped = mapDBRowToStudent(data as DBStudentRow, user.email || data.email);
      if (avatarUrl && !mapped.profileImage) mapped.profileImage = avatarUrl;
      saveLocalProfile(user.id, mapped);
      return mapped;
    }

    // 2. Insert new profile if not found (e.g. user created before DB trigger)
    const newRecord = {
      auth_user_id: user.id,
      student_id: 'STU-' + user.id.substring(0, 8).toUpperCase(),
      full_name: defaultName,
      email: user.email || '',
      roll_number: '',
      phone: '',
      department: 'DepartmentKey0',
      year: 'YearKey3',
      cgpa: 0.0,
    };

    const { data: insertedData, error: insertError } = await supabase
      .from('students')
      .upsert([newRecord], { onConflict: 'auth_user_id', ignoreDuplicates: true })
      .select('*')
      .maybeSingle();

    if (!insertError && insertedData) {
      const mapped = mapDBRowToStudent(insertedData as DBStudentRow, user.email || insertedData.email);
      if (avatarUrl && !mapped.profileImage) mapped.profileImage = avatarUrl;
      saveLocalProfile(user.id, mapped);
      return mapped;
    }

    // 3. Re-query in case ignoreDuplicates suppressed returning the pre-existing or trigger-created row
    if (insertError || !insertedData) {
      const { data: existingData, error: retryError } = await supabase
        .from('students')
        .select('*')
        .eq('auth_user_id', user.id)
        .maybeSingle();

      if (existingData && !retryError) {
        const mapped = mapDBRowToStudent(existingData as DBStudentRow, user.email || existingData.email);
        if (avatarUrl && !mapped.profileImage) mapped.profileImage = avatarUrl;
        saveLocalProfile(user.id, mapped);
        return mapped;
      }
    }
  } catch (err) {
    console.warn('[StudentProfileService] Supabase profile query error, using local profile cache:', err);
  }

  // Fallback to local profile scoped by user.id
  const localProfiles = getLocalProfiles();
  if (!localProfiles[user.id]) {
    saveLocalProfile(user.id, initialProfile);
    return initialProfile;
  }
  return localProfiles[user.id];
}

/**
 * Updates an authenticated student's profile in Supabase.
 */
export async function updateStudentProfile(
  user: User,
  updates: Partial<Omit<Student, 'id' | 'email'>>
): Promise<Student> {
  const currentProfile = await getOrCreateStudentProfile(user);

  const updatedProfile: Student = {
    ...currentProfile,
    ...updates,
    email: user.email || currentProfile.email, // Email is strictly locked to auth user
  };

  // Save to local storage cache immediately
  saveLocalProfile(user.id, updatedProfile);

  if (isSupabaseConfigured()) {
    try {
      const dbUpdates: any = {
        full_name: updatedProfile.name1,
        roll_number: updatedProfile.rollNumber,
        phone: updatedProfile.phoneNumber || '',
        department: updatedProfile.departmentKey,
        year: updatedProfile.yearKey,
        cgpa: updatedProfile.cGPA,
        updated_at: new Date().toISOString(),
      };
      if (updatedProfile.branchOrSpecialization) dbUpdates.specialization = updatedProfile.branchOrSpecialization;
      if (updatedProfile.section) dbUpdates.section = updatedProfile.section;
      if (updatedProfile.collegeName) dbUpdates.college_name = updatedProfile.collegeName;

      await supabase
        .from('students')
        .update(dbUpdates)
        .eq('auth_user_id', user.id);
    } catch (err) {
      console.warn('[StudentProfileService] Supabase update notice:', err);
    }
  }

  return updatedProfile;
}
