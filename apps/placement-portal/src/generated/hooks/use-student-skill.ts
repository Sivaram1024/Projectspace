import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/auth-context";
import { StudentSkillService } from "../services/student-skill-service";
import type { StudentSkill } from "../models/student-skill-model";
import type { IOperationOptions } from '@microsoft/power-apps/data';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Retrieve all StudentSkill records for the currently authenticated student.
 * Keyed strictly by authenticated user ID (`["student-skills", userId]`).
 */
export function useStudentSkillList(options?: IOperationOptions) {
  const { user } = useAuth();
  const userId = user?.id || '';
  return useQuery({
    queryKey: ["student-skills", userId, options],
    queryFn: () => StudentSkillService.getAll(options, userId),
    enabled: Boolean(userId),
    staleTime: 5 * 60 * 1000,
    cacheTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });
}

/**
 * Retrieve a single StudentSkill record by its unique identifier.
 */
export function useStudentSkill(id: string) {
  const { user } = useAuth();
  const userId = user?.id || '';
  return useQuery({
    queryKey: ["studentSkill", userId, id],
    queryFn: () => StudentSkillService.get(id, userId),
    enabled: Boolean(userId) && !!id && UUID_REGEX.test(id),
  });
}

/**
 * Create a new StudentSkill record in Supabase and update the user-scoped cache.
 */
export function useCreateStudentSkill() {
  const client = useQueryClient();
  const { user } = useAuth();
  const userId = user?.id || '';
  return useMutation({
    mutationFn: (data: Omit<StudentSkill, "id">) => StudentSkillService.create(data, userId),
    onSuccess: (created) => {
      client.setQueryData<StudentSkill[]>(["student-skills", userId, undefined], (prev = []) => {
        if (prev.some((s) => s.id === created.id)) return prev;
        return [...prev, created];
      });
      client.invalidateQueries({ queryKey: ["student-skills", userId] });
    },
  });
}

/**
 * Update an existing StudentSkill proficiency in Supabase and update the user-scoped cache.
 */
export function useUpdateStudentSkill() {
  const client = useQueryClient();
  const { user } = useAuth();
  const userId = user?.id || '';
  return useMutation({
    mutationFn: ({
      id,
      changedFields,
    }: {
      id: string;
      changedFields: Partial<Omit<StudentSkill, "id">>;
    }) => StudentSkillService.update(id, changedFields, userId),
    onSuccess: (updated, variables) => {
      client.setQueryData<StudentSkill[]>(["student-skills", userId, undefined], (prev = []) =>
        prev.map((s) => (s.id === variables.id ? updated : s))
      );
      client.invalidateQueries({ queryKey: ["student-skills", userId] });
      client.invalidateQueries({ queryKey: ["studentSkill", userId, variables.id] });
    },
  });
}

/**
 * Delete a StudentSkill record by its unique identifier from Supabase and update the user-scoped cache.
 */
export function useDeleteStudentSkill() {
  const client = useQueryClient();
  const { user } = useAuth();
  const userId = user?.id || '';
  return useMutation({
    mutationFn: (id: string) => StudentSkillService.delete(id, userId),
    onSuccess: (_data, id) => {
      client.setQueryData<StudentSkill[]>(["student-skills", userId, undefined], (prev = []) =>
        prev.filter((s) => s.id !== id)
      );
      client.invalidateQueries({ queryKey: ["student-skills", userId] });
      client.invalidateQueries({ queryKey: ["studentSkill", userId, id] });
    },
  });
}

/** Data source type for this table — drives InMemoryDataBanner visibility. */
export const StudentSkill_DATA_SOURCE_TYPE = 'InMemory' as const;

export { StudentSkillSchema, CreateStudentSkillSchema, UpdateStudentSkillSchema } from "../validators/student-skill-validator";
export type { StudentSkillInput, CreateStudentSkillInput, UpdateStudentSkillInput } from "../validators/student-skill-validator";
