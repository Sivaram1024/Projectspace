import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import type { DriveApplication, DriveApplicationStatusKey } from '../models/drive-application-model';
import { DriveApplicationStatusKeyToLabel } from '../models/drive-application-model';
import type { IOperationOptions } from '@microsoft/power-apps/data';

const LOCAL_STORAGE_APPLICATIONS_KEY = 'placetrack_drive_applications_v2';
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

function getLocalApplicationsStore(): Record<string, DriveApplication[]> {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_APPLICATIONS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLocalApplicationsStore(store: Record<string, DriveApplication[]>): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_APPLICATIONS_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

function mapDBRowToDriveApplication(row: any): DriveApplication {
  return {
    id: row.id,
    applicationName: row.application_name || `${row.company_name || 'Placement'} Application`,
    appliedAt: row.applied_at || new Date().toISOString(),
    placementDrive: {
      id: row.drive_id,
      companyName: row.company_name || 'Placement Drive',
    },
    statusKey: (row.status_key as DriveApplicationStatusKey) || 'StatusKey0',
    student: {
      id: row.student_id || row.auth_user_id || 'student',
      name1: row.student_id || 'Student',
    },
  };
}

export class DriveApplicationService {
  static getActiveAuthUserIdSync(): string {
    return getActiveAuthUserIdSync();
  }

  /**
   * Retrieve all DriveApplication records for the authenticated student.
   * Supabase PostgreSQL is the authoritative source, backed by user-scoped persistent cache.
   */
  static async getAll(_options?: IOperationOptions): Promise<DriveApplication[]> {
    const activeUserId = await getActiveAuthUserId();
    const store = getLocalApplicationsStore();
    const cachedUserApps = store[activeUserId] || [];

    if (!isSupabaseConfigured()) {
      return cachedUserApps;
    }

    try {
      let query = supabase.from('drive_applications').select('*');
      if (activeUserId && activeUserId !== 'anonymous') {
        query = query.or(`auth_user_id.eq.${activeUserId},student_id.eq.${activeUserId}`);
      }

      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        const mappedApps = data.map(mapDBRowToDriveApplication);
        // Persist to user-scoped cache so applications survive F5 refresh instantly
        store[activeUserId] = mappedApps;
        saveLocalApplicationsStore(store);
        return mappedApps;
      }

      if (error) {
        console.warn('[DriveApplicationService] Notice: Supabase query returned:', error.message);
      }
    } catch (err) {
      console.warn('[DriveApplicationService] Supabase network error, serving persisted cache:', err);
    }

    return cachedUserApps;
  }

  /**
   * Submit and persist a new placement drive application.
   * Enforces uniqueness on (student_id, drive_id).
   */
  static async create(record: Omit<DriveApplication, 'id'>): Promise<DriveApplication> {
    const activeUserId = await getActiveAuthUserId();
    const studentId = record.student?.id || activeUserId;
    const driveId = record.placementDrive?.id;
    const companyName = record.placementDrive?.companyName || 'Placement Drive';

    if (!driveId) {
      throw new Error('Placement drive ID is required');
    }

    // Check duplicate application
    const store = getLocalApplicationsStore();
    const currentList = store[activeUserId] || [];
    const isAlreadyApplied = currentList.some(
      (app) => app.placementDrive?.id === driveId
    );

    if (isAlreadyApplied) {
      throw new Error(`You have already submitted an application to ${companyName}`);
    }

    const newId = generateUUID();
    const newApplication: DriveApplication = {
      id: newId,
      applicationName: record.applicationName || `${record.student?.name1 || 'Student'} - ${companyName}`,
      appliedAt: record.appliedAt || new Date().toISOString(),
      placementDrive: {
        id: driveId,
        companyName,
      },
      statusKey: record.statusKey || 'StatusKey0',
      student: {
        id: studentId,
        name1: record.student?.name1 || 'Student',
      },
    };

    // Update local cache immediately
    store[activeUserId] = [newApplication, ...currentList];
    saveLocalApplicationsStore(store);

    // Persist to Supabase if configured
    if (isSupabaseConfigured()) {
      try {
        const authUserId = isValidUUID(activeUserId) ? activeUserId : null;
        const dbRow = {
          id: newId,
          auth_user_id: authUserId,
          student_id: studentId,
          drive_id: driveId,
          company_name: companyName,
          status: DriveApplicationStatusKeyToLabel[newApplication.statusKey] || 'Applied',
          status_key: newApplication.statusKey,
          application_name: newApplication.applicationName,
          applied_at: newApplication.appliedAt,
          updated_at: new Date().toISOString(),
        };

        const { data, error } = await supabase
          .from('drive_applications')
          .insert([dbRow])
          .select('*')
          .maybeSingle();

        if (data && !error) {
          const persisted = mapDBRowToDriveApplication(data);
          store[activeUserId] = store[activeUserId].map((a) => (a.id === newId ? persisted : a));
          saveLocalApplicationsStore(store);
          return persisted;
        }

        if (error) {
          console.warn('[DriveApplicationService] Supabase insert notice (persisted in local cache):', error.message);
        }
      } catch (err) {
        console.warn('[DriveApplicationService] Failed to insert application to Supabase, retained in cache:', err);
      }
    }

    return newApplication;
  }

  /**
   * Update an existing DriveApplication status.
   */
  static async update(
    id: string,
    changedFields: Partial<Omit<DriveApplication, 'id'>>
  ): Promise<DriveApplication> {
    const activeUserId = await getActiveAuthUserId();
    const store = getLocalApplicationsStore();
    const currentList = store[activeUserId] || [];
    const existingIndex = currentList.findIndex((a) => a.id === id);

    if (existingIndex === -1) {
      throw new Error(`Drive application record with id ${id} not found`);
    }

    const updatedApp: DriveApplication = {
      ...currentList[existingIndex],
      ...changedFields,
    };

    currentList[existingIndex] = updatedApp;
    store[activeUserId] = currentList;
    saveLocalApplicationsStore(store);

    if (isSupabaseConfigured()) {
      try {
        const dbUpdates: Record<string, any> = {
          updated_at: new Date().toISOString(),
        };
        if (changedFields.statusKey) {
          dbUpdates.status_key = changedFields.statusKey;
          dbUpdates.status = DriveApplicationStatusKeyToLabel[changedFields.statusKey] || 'Applied';
        }

        await supabase
          .from('drive_applications')
          .update(dbUpdates)
          .eq('id', id);
      } catch (err) {
        console.warn('[DriveApplicationService] Supabase update notice:', err);
      }
    }

    return updatedApp;
  }

  /**
   * Delete or withdraw an application by ID.
   */
  static async delete(id: string): Promise<void> {
    const activeUserId = await getActiveAuthUserId();
    const store = getLocalApplicationsStore();
    const currentList = store[activeUserId] || [];
    store[activeUserId] = currentList.filter((a) => a.id !== id);
    saveLocalApplicationsStore(store);

    if (isSupabaseConfigured()) {
      try {
        await supabase
          .from('drive_applications')
          .delete()
          .eq('id', id);
      } catch (err) {
        console.warn('[DriveApplicationService] Supabase delete notice:', err);
      }
    }
  }

  /**
   * Retrieve a single DriveApplication by ID.
   */
  static async get(id: string): Promise<DriveApplication> {
    const activeUserId = await getActiveAuthUserId();
    const store = getLocalApplicationsStore();
    const currentList = store[activeUserId] || [];
    const local = currentList.find((a) => a.id === id);
    if (local) return local;

    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('drive_applications')
          .select('*')
          .eq('id', id)
          .maybeSingle();

        if (data && !error) {
          return mapDBRowToDriveApplication(data);
        }
      } catch (err) {
        console.warn('[DriveApplicationService] Supabase get error:', err);
      }
    }

    throw new Error(`Drive application record with id ${id} not found`);
  }
}
