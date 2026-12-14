import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import type { StudentSkill, StudentSkillProficiencyKey } from '../models/student-skill-model';
import { StudentSkillProficiencyKeyToLabel } from '../models/student-skill-model';
import type { IOperationOptions } from '@microsoft/power-apps/data';

const LOCAL_STORAGE_SKILLS_KEY = 'placetrack_student_skills_v2';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function isValidUUID(val?: string | null): boolean {
  return Boolean(val && UUID_REGEX.test(val));
}

function getActiveAuthUserIdSync(): string {
  if (typeof localStorage !== 'undefined') {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
          const val = localStorage.getItem(key);
          if (val) {
            const parsed = JSON.parse(val);
            if (parsed?.user?.id) return parsed.user.id;
          }
        }
      }
      const demo = localStorage.getItem('placetrack_demo_auth_user');
      if (demo) {
        const parsed = JSON.parse(demo);
        if (parsed?.id) return parsed.id;
      }
    } catch {
      // Ignore parsing errors
    }
  }
  return 'anonymous';
}

async function getActiveAuthUserId(): Promise<string> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user?.id) return session.user.id;
  } catch {
    // Continue to sync fallback
  }
  return getActiveAuthUserIdSync();
}

function getLocalSkillsStore(): Record<string, StudentSkill[]> {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_SKILLS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLocalSkillsStore(store: Record<string, StudentSkill[]>): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_SKILLS_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

function mapDBRowToStudentSkill(row: any): StudentSkill {
  return {
    id: row.id,
    studentSkillName: row.skill_name ? `${row.student_id} - ${row.skill_name}` : (row.id || 'Skill'),
    proficiencyKey: (row.proficiency_key as StudentSkillProficiencyKey) || 'ProficiencyKey1',
    skill: {
      id: row.skill_id || row.id,
      name1: row.skill_name || 'Technical Skill',
    },
    student: {
      id: row.student_id || row.auth_user_id || 'student',
      name1: row.student_id || 'Student',
    },
    verified: Boolean(row.verified),
  };
}

export class StudentSkillService {
  static getActiveAuthUserIdSync(): string {
    return getActiveAuthUserIdSync();
  }

  /**
   * Retrieve all StudentSkill records for the active student.
   * Supabase PostgreSQL is the authoritative source, backed by user-scoped persistent cache.
   */
  static async getAll(_options?: IOperationOptions): Promise<StudentSkill[]> {
    const activeUserId = await getActiveAuthUserId();
    const store = getLocalSkillsStore();
    const cachedUserSkills = store[activeUserId] || [];

    if (!isSupabaseConfigured()) {
      return cachedUserSkills;
    }

    try {
      let query = supabase.from('student_skills').select('*');
      if (activeUserId && activeUserId !== 'anonymous') {
        query = query.or(`auth_user_id.eq.${activeUserId},student_id.eq.${activeUserId}`);
      }

      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        const mappedSkills = data.map(mapDBRowToStudentSkill);
        // Persist to user-scoped cache to guarantee instant F5 recovery
        store[activeUserId] = mappedSkills;
        saveLocalSkillsStore(store);
        return mappedSkills;
      }
      if (error) {
        console.warn('[StudentSkillService] Notice: Supabase query returned:', error.message);
      }
    } catch (err) {
      console.warn('[StudentSkillService] Supabase network error, serving persisted cache:', err);
    }

    return cachedUserSkills;
  }

  /**
   * Create and persist a new StudentSkill in Supabase and local cache.
   */
  static async create(record: Omit<StudentSkill, 'id'>): Promise<StudentSkill> {
    const activeUserId = await getActiveAuthUserId();
    const studentId = record.student?.id || activeUserId;
    const skillName = record.skill?.name1?.trim();

    if (!skillName) {
      throw new Error('Skill name cannot be empty');
    }

    // Check duplicate skill entry for this student
    const store = getLocalSkillsStore();
    const currentList = store[activeUserId] || [];
    const isDuplicate = currentList.some(
      (s) => s.skill?.name1?.toLowerCase() === skillName.toLowerCase()
    );

    if (isDuplicate) {
      throw new Error(`Skill "${skillName}" is already added to your profile`);
    }

    const newId = generateUUID();
    const newSkill: StudentSkill = {
      id: newId,
      studentSkillName: record.studentSkillName || `${record.student?.name1 || 'Student'} - ${skillName}`,
      proficiencyKey: record.proficiencyKey || 'ProficiencyKey1',
      skill: {
        id: record.skill?.id || generateUUID(),
        name1: skillName,
      },
      student: {
        id: studentId,
        name1: record.student?.name1 || 'Student',
      },
      verified: Boolean(record.verified),
    };

    // Update local cache immediately
    store[activeUserId] = [...currentList, newSkill];
    saveLocalSkillsStore(store);

    // Persist to Supabase if configured
    if (isSupabaseConfigured()) {
      try {
        const authUserId = isValidUUID(activeUserId) ? activeUserId : null;
        const dbRow = {
          id: newId,
          auth_user_id: authUserId,
          student_id: studentId,
          skill_id: newSkill.skill.id,
          skill_name: skillName,
          skill_category: 'Technical',
          proficiency_key: newSkill.proficiencyKey,
          proficiency_level: StudentSkillProficiencyKeyToLabel[newSkill.proficiencyKey] || 'Intermediate',
          verified: newSkill.verified,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };

        const { data, error } = await supabase
          .from('student_skills')
          .insert([dbRow])
          .select('*')
          .maybeSingle();

        if (data && !error) {
          const persisted = mapDBRowToStudentSkill(data);
          store[activeUserId] = store[activeUserId].map((s) => (s.id === newId ? persisted : s));
          saveLocalSkillsStore(store);
          return persisted;
        }

        if (error) {
          console.warn('[StudentSkillService] Supabase insert notice (persisted in local cache):', error.message);
        }
      } catch (err) {
        console.warn('[StudentSkillService] Failed to insert to Supabase, retained in cache:', err);
      }
    }

    return newSkill;
  }

  /**
   * Update an existing StudentSkill (e.g. changing proficiency).
   */
  static async update(
    id: string,
    changedFields: Partial<Omit<StudentSkill, 'id'>>
  ): Promise<StudentSkill> {
    const activeUserId = await getActiveAuthUserId();
    const store = getLocalSkillsStore();
    const currentList = store[activeUserId] || [];
    const existingIndex = currentList.findIndex((s) => s.id === id);

    if (existingIndex === -1) {
      throw new Error(`Student skill record with id ${id} not found`);
    }

    const updatedSkill: StudentSkill = {
      ...currentList[existingIndex],
      ...changedFields,
    };

    currentList[existingIndex] = updatedSkill;
    store[activeUserId] = currentList;
    saveLocalSkillsStore(store);

    if (isSupabaseConfigured()) {
      try {
        const dbUpdates: Record<string, any> = {
          updated_at: new Date().toISOString(),
        };
        if (changedFields.proficiencyKey) {
          dbUpdates.proficiency_key = changedFields.proficiencyKey;
          dbUpdates.proficiency_level = StudentSkillProficiencyKeyToLabel[changedFields.proficiencyKey];
        }
        if (changedFields.verified !== undefined) {
          dbUpdates.verified = changedFields.verified;
        }

        await supabase
          .from('student_skills')
          .update(dbUpdates)
          .eq('id', id);
      } catch (err) {
        console.warn('[StudentSkillService] Supabase update notice:', err);
      }
    }

    return updatedSkill;
  }

  /**
   * Delete a StudentSkill by ID.
   */
  static async delete(id: string): Promise<void> {
    const activeUserId = await getActiveAuthUserId();
    const store = getLocalSkillsStore();
    const currentList = store[activeUserId] || [];
    store[activeUserId] = currentList.filter((s) => s.id !== id);
    saveLocalSkillsStore(store);

    if (isSupabaseConfigured()) {
      try {
        await supabase
          .from('student_skills')
          .delete()
          .eq('id', id);
      } catch (err) {
        console.warn('[StudentSkillService] Supabase delete notice:', err);
      }
    }
  }

  /**
   * Retrieve a single StudentSkill by ID.
   */
  static async get(id: string): Promise<StudentSkill> {
    const activeUserId = await getActiveAuthUserId();
    const store = getLocalSkillsStore();
    const currentList = store[activeUserId] || [];
    const local = currentList.find((s) => s.id === id);
    if (local) return local;

    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('student_skills')
          .select('*')
          .eq('id', id)
          .maybeSingle();

        if (data && !error) {
          return mapDBRowToStudentSkill(data);
        }
      } catch (err) {
        console.warn('[StudentSkillService] Supabase get error:', err);
      }
    }

    throw new Error(`Student skill record with id ${id} not found`);
  }
}
