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

function normalizeSkillName(name: string): string {
  return name.trim().toLowerCase();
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
  if (isSupabaseConfigured()) {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user?.id) return session.user.id;
    } catch {
      // Continue to sync fallback
    }
  }
  return getActiveAuthUserIdSync();
}

function getLocalSkillsStore(): Record<string, StudentSkill[]> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(LOCAL_STORAGE_SKILLS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLocalSkillsStore(store: Record<string, StudentSkill[]>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(LOCAL_STORAGE_SKILLS_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

function mapDBRowToStudentSkill(row: any): StudentSkill {
  return {
    id: row.id,
    studentSkillName: row.skill_name ? `${row.student_id || row.auth_user_id} - ${row.skill_name}` : (row.id || 'Skill'),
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
   * Retrieve all StudentSkill records for the authenticated student.
   * Supabase PostgreSQL is the single authoritative source of truth.
   * Throws on Supabase retrieval errors so the UI never silently wipes skills.
   */
  static async getAll(_options?: IOperationOptions, explicitUserId?: string): Promise<StudentSkill[]> {
    const activeUserId = explicitUserId || (await getActiveAuthUserId());
    if (!activeUserId || activeUserId === 'anonymous') {
      return [];
    }

    const store = getLocalSkillsStore();
    const cachedUserSkills = store[activeUserId] || [];

    if (!isSupabaseConfigured() || !isValidUUID(activeUserId)) {
      return cachedUserSkills;
    }

    const { data, error } = await supabase
      .from('student_skills')
      .select('*')
      .eq('auth_user_id', activeUserId)
      .order('created_at', { ascending: true });

    if (error) {
      throw new Error(`Unable to load your saved skills: ${error.message}`);
    }

    const mappedSkills = (data || []).map(mapDBRowToStudentSkill);
    store[activeUserId] = mappedSkills;
    saveLocalSkillsStore(store);
    return mappedSkills;
  }

  /**
   * Create and permanently persist a new StudentSkill in Supabase.
   * Rejects empty names, prevents case-insensitive duplicates, and throws on DB failure.
   */
  static async create(record: Omit<StudentSkill, 'id'>, explicitUserId?: string): Promise<StudentSkill> {
    const activeUserId = explicitUserId || (await getActiveAuthUserId());
    if (!activeUserId || activeUserId === 'anonymous') {
      throw new Error('Authentication required to save skills.');
    }

    const skillName = record.skill?.name1?.trim();
    if (!skillName) {
      throw new Error('Skill name cannot be empty.');
    }

    const normalized = normalizeSkillName(skillName);
    const studentId = record.student?.id || activeUserId;

    // Offline / demo fallback mode (non-UUID demo user or unconfigured Supabase)
    if (!isSupabaseConfigured() || !isValidUUID(activeUserId)) {
      const store = getLocalSkillsStore();
      const currentList = store[activeUserId] || [];
      const isDuplicate = currentList.some(
        (s) => normalizeSkillName(s.skill?.name1 || '') === normalized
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
        verified: false,
      };

      store[activeUserId] = [...currentList, newSkill];
      saveLocalSkillsStore(store);
      return newSkill;
    }

    // Authoritative Supabase persistence
    const { data: existingRows, error: checkError } = await supabase
      .from('student_skills')
      .select('id, skill_name')
      .eq('auth_user_id', activeUserId);

    if (checkError) {
      throw new Error('Unable to save your skill. Please try again.');
    }

    const duplicate = (existingRows || []).some(
      (r: { skill_name?: string }) => normalizeSkillName(r.skill_name || '') === normalized
    );
    if (duplicate) {
      throw new Error(`Skill "${skillName}" is already added to your profile`);
    }

    const newId = generateUUID();
    const now = new Date().toISOString();
    const proficiencyKey = record.proficiencyKey || 'ProficiencyKey1';

    const dbRow = {
      id: newId,
      auth_user_id: activeUserId,
      student_id: studentId,
      skill_id: record.skill?.id || newId,
      skill_name: skillName,
      skill_category: 'Technical',
      proficiency_key: proficiencyKey,
      proficiency_level: StudentSkillProficiencyKeyToLabel[proficiencyKey] || 'Intermediate',
      verified: false, // Self-reported student skills always start unverified
      created_at: now,
      updated_at: now,
    };

    const { data, error } = await supabase
      .from('student_skills')
      .insert([dbRow])
      .select('*')
      .single();

    if (error || !data) {
      if (error?.code === '23505') {
        throw new Error(`Skill "${skillName}" is already added to your profile`);
      }
      throw new Error('Unable to save your skill. Please try again.');
    }

    const persisted = mapDBRowToStudentSkill(data);
    const store = getLocalSkillsStore();
    const currentList = store[activeUserId] || [];
    store[activeUserId] = [...currentList.filter((s) => s.id !== persisted.id), persisted];
    saveLocalSkillsStore(store);
    return persisted;
  }

  /**
   * Update an existing StudentSkill proficiency in Supabase.
   * Throws on DB failure so stale UI state never diverges from Supabase.
   */
  static async update(
    id: string,
    changedFields: Partial<Omit<StudentSkill, 'id'>>,
    explicitUserId?: string
  ): Promise<StudentSkill> {
    const activeUserId = explicitUserId || (await getActiveAuthUserId());
    if (!activeUserId || activeUserId === 'anonymous') {
      throw new Error('Authentication required to update skills.');
    }

    if (!isSupabaseConfigured() || !isValidUUID(activeUserId)) {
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
      return updatedSkill;
    }

    const dbUpdates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };
    if (changedFields.proficiencyKey) {
      dbUpdates.proficiency_key = changedFields.proficiencyKey;
      dbUpdates.proficiency_level =
        StudentSkillProficiencyKeyToLabel[changedFields.proficiencyKey] || 'Intermediate';
    }

    const { data, error } = await supabase
      .from('student_skills')
      .update(dbUpdates)
      .eq('id', id)
      .eq('auth_user_id', activeUserId)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error('Unable to update skill proficiency. Please try again.');
    }

    const persisted = mapDBRowToStudentSkill(data);
    const store = getLocalSkillsStore();
    const currentList = store[activeUserId] || [];
    store[activeUserId] = currentList.map((s) => (s.id === id ? persisted : s));
    saveLocalSkillsStore(store);
    return persisted;
  }

  /**
   * Delete a StudentSkill by ID from Supabase, enforcing auth_user_id ownership.
   * Throws on DB failure so deleted skills never vanish falsely or reappear unexpectedly.
   */
  static async delete(id: string, explicitUserId?: string): Promise<void> {
    const activeUserId = explicitUserId || (await getActiveAuthUserId());
    if (!activeUserId || activeUserId === 'anonymous') {
      throw new Error('Authentication required to delete skills.');
    }

    if (!isSupabaseConfigured() || !isValidUUID(activeUserId)) {
      const store = getLocalSkillsStore();
      const currentList = store[activeUserId] || [];
      store[activeUserId] = currentList.filter((s) => s.id !== id);
      saveLocalSkillsStore(store);
      return;
    }

    const { data, error } = await supabase
      .from('student_skills')
      .delete()
      .eq('id', id)
      .eq('auth_user_id', activeUserId)
      .select('id');

    if (error || !data || data.length === 0) {
      throw new Error('Unable to remove skill. Please try again.');
    }

    const store = getLocalSkillsStore();
    const currentList = store[activeUserId] || [];
    store[activeUserId] = currentList.filter((s) => s.id !== id);
    saveLocalSkillsStore(store);
  }

  /**
   * Retrieve a single StudentSkill by ID.
   */
  static async get(id: string, explicitUserId?: string): Promise<StudentSkill> {
    const activeUserId = explicitUserId || (await getActiveAuthUserId());

    if (isSupabaseConfigured() && isValidUUID(activeUserId)) {
      const { data, error } = await supabase
        .from('student_skills')
        .select('*')
        .eq('id', id)
        .eq('auth_user_id', activeUserId)
        .maybeSingle();

      if (error) {
        throw new Error(`Failed to fetch skill: ${error.message}`);
      }
      if (data) {
        return mapDBRowToStudentSkill(data);
      }
    }

    const store = getLocalSkillsStore();
    const currentList = store[activeUserId] || [];
    const local = currentList.find((s) => s.id === id);
    if (local) return local;

    throw new Error(`Student skill record with id ${id} not found`);
  }
}
