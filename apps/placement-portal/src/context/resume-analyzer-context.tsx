import React, { createContext, useContext, useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/auth-context';
import { toast } from 'sonner';
import { uploadResumeToSupabase, validateResumeFile } from '@/lib/resume-storage-service';
import { extractTextFromFile } from '@/lib/resume-parser-service';
import {
  analyzeResumeWithBackend,
  buildLatestRoleAnalysesMap,
  buildRoleHistoryMap,
  getAllUserResumeAnalyses,
  JOB_ROLE_REQUIREMENTS,
  normalizeTargetRole,
  SUPPORTED_CAREER_ROLES,
  type ResumeAnalysisRecord,
  type WeightedSkill,
} from '@/lib/resume-analysis-service';

export interface AnalysisResult {
  score: number;
  matchedSkills: string[];
  missingSkills: string[];
  weightedSkills?: WeightedSkill[];
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  analysisData?: any;
  analyzedAt?: string;
  status?: string;
}

export interface WorkspaceSessionSnapshot {
  resumeId: string;
  fileName: string;
  storagePath: string;
  resumeText: string;
  workspaceRole: string;
  workspaceAnalysesByRole: Partial<Record<string, ResumeAnalysisRecord>>;
  workspaceHistoryByRole: Partial<Record<string, ResumeAnalysisRecord[]>>;
}

interface ResumeAnalyzerContextType {
  // Permanent role-based analysis records (used by Dashboard & Skill Gap Analysis)
  selectedRole: string;
  analysesByRole: Partial<Record<string, ResumeAnalysisRecord>>;
  historyByRole: Partial<Record<string, ResumeAnalysisRecord[]>>;
  activeRoleRecord: ResumeAnalysisRecord | null;
  viewingHistoryRecord: ResumeAnalysisRecord | null;
  isViewingHistory: boolean;
  isRestoringAnalyses: boolean;
  analysesLoadError: string | null;
  setTargetRole: (role: string) => Promise<void>;
  selectHistoryRecord: (record: ResumeAnalysisRecord) => void;
  returnToLatestAnalysis: () => void;
  refetchAnalyses: () => Promise<void>;

  // Temporary Resume Analyzer workspace (reset on logout & account switches)
  workspaceVersion: number;
  workspaceRole: string;
  uploadedResumeId: string;
  fileName: string;
  storagePath: string;
  resumeText: string;
  workspaceAnalysesByRole: Partial<Record<string, ResumeAnalysisRecord>>;
  workspaceHistoryByRole: Partial<Record<string, ResumeAnalysisRecord[]>>;
  workspaceActiveRecord: ResumeAnalysisRecord | null;
  workspaceViewingHistoryRecord: ResumeAnalysisRecord | null;
  isWorkspaceViewingHistory: boolean;
  analysisResult: AnalysisResult | null;
  analyzedResumeId: string | null;
  analyzedFileName: string | null;
  hasNewUnanalyzedResume: boolean;
  isAnalyzing: boolean;
  analyzingRole: string | null;
  isUploading: boolean;
  analysisError: string | null;
  score: number | null;
  lastAnalyzedAt: string | null;
  hasAnalysis: boolean;
  uploadResume: (file: File, studentId?: string) => Promise<boolean>;
  setWorkspaceTargetRole: (role: string) => void;
  runAnalysis: (studentId?: string) => Promise<void>;
  selectWorkspaceHistoryRecord: (record: ResumeAnalysisRecord) => void;
  returnToLatestWorkspaceAnalysis: () => void;
  clearAnalysisError: () => void;
  resetResumeAnalyzerWorkspace: () => void;

  // Backward-compatible helpers
  clearAnalysis: () => void;
  restoreSessionForRole: (role: string) => Promise<void>;
}

const ResumeAnalyzerContext = createContext<ResumeAnalyzerContextType | undefined>(undefined);

const WORKSPACE_SESSION_STORAGE_PREFIX = 'placetrack_resume_workspace_v1_';
const LEGACY_DRAFT_LOCAL_STORAGE_PREFIX = 'placetrack_resume_draft_v4_';

const getWorkspaceSessionStorageKey = (userId: string) => `${WORKSPACE_SESSION_STORAGE_PREFIX}${userId}`;

export function clearAllResumeWorkspaceStorage(specificUserId?: string): void {
  if (typeof sessionStorage !== 'undefined') {
    try {
      if (specificUserId) {
        sessionStorage.removeItem(getWorkspaceSessionStorageKey(specificUserId));
      } else {
        const keysToRemove: string[] = [];
        for (let i = 0; i < sessionStorage.length; i++) {
          const key = sessionStorage.key(i);
          if (key && key.startsWith(WORKSPACE_SESSION_STORAGE_PREFIX)) {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach((key) => sessionStorage.removeItem(key));
      }
    } catch {
      // Ignore storage access errors
    }
  }

  // Clean up any legacy localStorage drafts so prior login sessions never leak into Resume Analyzer
  if (typeof localStorage !== 'undefined') {
    try {
      const legacyKeys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(LEGACY_DRAFT_LOCAL_STORAGE_PREFIX)) {
          legacyKeys.push(key);
        }
      }
      legacyKeys.forEach((key) => localStorage.removeItem(key));
    } catch {
      // Ignore storage access errors
    }
  }
}

function loadWorkspaceFromSessionStorage(userId: string): WorkspaceSessionSnapshot | null {
  if (typeof sessionStorage === 'undefined' || !userId) return null;
  try {
    const raw = sessionStorage.getItem(getWorkspaceSessionStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkspaceSessionSnapshot;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveWorkspaceToSessionStorage(userId: string, data: WorkspaceSessionSnapshot): void {
  if (typeof sessionStorage === 'undefined' || !userId) return;
  try {
    sessionStorage.setItem(getWorkspaceSessionStorageKey(userId), JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeWorkspaceRole(rawRole?: string | null): string {
  if (!rawRole || !rawRole.trim()) return '';
  const canonical = normalizeTargetRole(rawRole);
  return SUPPORTED_CAREER_ROLES.includes(canonical) ? canonical : '';
}

export function recordToAnalysisResult(record: ResumeAnalysisRecord, role: string): AnalysisResult {
  const savedWeighted = Array.isArray(record.analysis_data?.weightedSkills)
    ? (record.analysis_data!.weightedSkills as WeightedSkill[])
    : null;

  let weightedSkills: WeightedSkill[];
  if (savedWeighted && savedWeighted.length > 0) {
    weightedSkills = savedWeighted;
  } else {
    const roleConfig = JOB_ROLE_REQUIREMENTS[role] || JOB_ROLE_REQUIREMENTS['Software Engineer'];
    weightedSkills = (roleConfig?.requiredSkills || []).map(
      (req: { name: string; weight: number; category: string }) => {
        const isMatched = (record.skills || []).some(
          (s) => s.toLowerCase().trim() === req.name.toLowerCase().trim()
        );
        return {
          name: req.name,
          category: req.category,
          weight: req.weight,
          status: isMatched ? 'matched' : 'missing',
        };
      }
    );
  }

  return {
    score: Number(record.score) || 0,
    matchedSkills: record.skills || [],
    missingSkills: record.missing_skills || [],
    weightedSkills,
    strengths: record.strengths || [],
    weaknesses: record.weaknesses || [],
    recommendations: record.recommendations || [],
    analysisData: record.analysis_data,
    analyzedAt: record.analyzed_at || record.created_at,
    status: record.status,
  };
}

export function ResumeAnalyzerProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const qc = useQueryClient();

  // Dashboard & Skill Gap Analysis persistent role selection (defaults to Software Engineer)
  const [selectedRole, setSelectedRoleState] = useState<string>('Software Engineer');
  const [viewingHistoryRecord, setViewingHistoryRecord] = useState<ResumeAnalysisRecord | null>(null);

  // Temporary Resume Analyzer workspace state (always starts fresh on new login; cleared on logout)
  const [workspaceVersion, setWorkspaceVersion] = useState<number>(0);
  const [workspaceRole, setWorkspaceRoleState] = useState<string>('');
  const [uploadedResumeId, setUploadedResumeId] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [storagePath, setStoragePath] = useState<string>('');
  const [resumeText, setResumeText] = useState<string>('');
  const [workspaceAnalysesByRole, setWorkspaceAnalysesByRole] = useState<
    Partial<Record<string, ResumeAnalysisRecord>>
  >({});
  const [workspaceHistoryByRole, setWorkspaceHistoryByRole] = useState<
    Partial<Record<string, ResumeAnalysisRecord[]>>
  >({});
  const [workspaceViewingHistoryRecord, setWorkspaceViewingHistoryRecord] =
    useState<ResumeAnalysisRecord | null>(null);
  const [analyzingRole, setAnalyzingRole] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const activeUserIdRef = useRef<string | null>(null);
  const initialRestoredForUser = useRef<string | null>(null);
  const workspaceGenerationRef = useRef<number>(0);
  const requestSeqByRoleRef = useRef<Record<string, number>>({});
  const inFlightRolesRef = useRef<Set<string>>(new Set());

  const userId = user?.id || '';

  // Authoritative TanStack Query loading all permanent completed analyses for the authenticated student
  const analysesQuery = useQuery<ResumeAnalysisRecord[]>({
    queryKey: ['resume-analyses', userId],
    queryFn: () => getAllUserResumeAnalyses(userId),
    enabled: Boolean(userId),
    staleTime: 5 * 60 * 1000,
    cacheTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  const allAnalyses = analysesQuery.data || [];

  const analysesByRole = useMemo(
    () => buildLatestRoleAnalysesMap(allAnalyses),
    [allAnalyses]
  );

  const historyByRole = useMemo(
    () => buildRoleHistoryMap(allAnalyses),
    [allAnalyses]
  );

  // Centralized workspace reset — wipes temporary Resume Analyzer state without touching Supabase records
  const resetResumeAnalyzerWorkspace = useCallback(() => {
    workspaceGenerationRef.current += 1;
    requestSeqByRoleRef.current = {};
    inFlightRolesRef.current.clear();

    setUploadedResumeId('');
    setFileName('');
    setStoragePath('');
    setResumeText('');
    setWorkspaceRoleState('');
    setWorkspaceAnalysesByRole({});
    setWorkspaceHistoryByRole({});
    setWorkspaceViewingHistoryRecord(null);
    setAnalyzingRole(null);
    setIsUploading(false);
    setAnalysisError(null);
    setSelectedRoleState('Software Engineer');
    setViewingHistoryRecord(null);
    setWorkspaceVersion((v) => v + 1);

    clearAllResumeWorkspaceStorage();
  }, []);

  // Synchronize workspace lifecycle with authenticated user changes (never resets on TOKEN_REFRESHED)
  useEffect(() => {
    const prevUserId = activeUserIdRef.current;
    activeUserIdRef.current = userId || null;

    if (!userId) {
      initialRestoredForUser.current = null;
      resetResumeAnalyzerWorkspace();
      return;
    }

    // Account switched directly while mounted
    if (prevUserId && prevUserId !== userId) {
      initialRestoredForUser.current = null;
      resetResumeAnalyzerWorkspace();
    }

    if (initialRestoredForUser.current === userId) {
      return;
    }

    initialRestoredForUser.current = userId;
    setViewingHistoryRecord(null);
    setWorkspaceViewingHistoryRecord(null);
    setAnalysisError(null);

    // Restore ONLY current-tab same-session workspace snapshot if the user did not log out
    const snapshot = loadWorkspaceFromSessionStorage(userId);
    if (snapshot) {
      setUploadedResumeId(snapshot.resumeId || '');
      setFileName(snapshot.fileName || '');
      setStoragePath(snapshot.storagePath || '');
      setResumeText(snapshot.resumeText || '');
      setWorkspaceRoleState(normalizeWorkspaceRole(snapshot.workspaceRole));
      setWorkspaceAnalysesByRole(snapshot.workspaceAnalysesByRole || {});
      setWorkspaceHistoryByRole(snapshot.workspaceHistoryByRole || {});
    } else {
      setUploadedResumeId('');
      setFileName('');
      setStoragePath('');
      setResumeText('');
      setWorkspaceRoleState('');
      setWorkspaceAnalysesByRole({});
      setWorkspaceHistoryByRole({});
    }
  }, [userId, resetResumeAnalyzerWorkspace]);

  // Persist current-session workspace snapshot in sessionStorage (wiped on logout or tab/browser close)
  const persistWorkspaceSnapshot = useCallback(
    (
      targetUserId: string,
      next: {
        resumeId?: string;
        fileName?: string;
        storagePath?: string;
        resumeText?: string;
        workspaceRole?: string;
        workspaceAnalysesByRole?: Partial<Record<string, ResumeAnalysisRecord>>;
        workspaceHistoryByRole?: Partial<Record<string, ResumeAnalysisRecord[]>>;
      }
    ) => {
      if (!targetUserId) return;
      saveWorkspaceToSessionStorage(targetUserId, {
        resumeId: next.resumeId ?? uploadedResumeId,
        fileName: next.fileName ?? fileName,
        storagePath: next.storagePath ?? storagePath,
        resumeText: next.resumeText ?? resumeText,
        workspaceRole: next.workspaceRole ?? workspaceRole,
        workspaceAnalysesByRole: next.workspaceAnalysesByRole ?? workspaceAnalysesByRole,
        workspaceHistoryByRole: next.workspaceHistoryByRole ?? workspaceHistoryByRole,
      });
    },
    [
      uploadedResumeId,
      fileName,
      storagePath,
      resumeText,
      workspaceRole,
      workspaceAnalysesByRole,
      workspaceHistoryByRole,
    ]
  );

  // Dashboard & Skill Gap Analysis permanent role record selection
  const latestRoleRecord = analysesByRole[selectedRole] || null;
  const displayedRecord =
    viewingHistoryRecord &&
    normalizeTargetRole(viewingHistoryRecord.target_role) === selectedRole
      ? viewingHistoryRecord
      : latestRoleRecord;

  const isViewingHistory = Boolean(
    viewingHistoryRecord &&
      normalizeTargetRole(viewingHistoryRecord.target_role) === selectedRole &&
      latestRoleRecord &&
      viewingHistoryRecord.id !== latestRoleRecord.id
  );

  // Resume Analyzer temporary workspace active record (strictly scoped to current session)
  const latestWorkspaceRoleRecord = workspaceRole
    ? workspaceAnalysesByRole[workspaceRole] || null
    : null;

  const workspaceActiveRecord =
    workspaceViewingHistoryRecord &&
    workspaceRole &&
    normalizeTargetRole(workspaceViewingHistoryRecord.target_role) === workspaceRole
      ? workspaceViewingHistoryRecord
      : latestWorkspaceRoleRecord;

  const isWorkspaceViewingHistory = Boolean(
    workspaceViewingHistoryRecord &&
      workspaceRole &&
      normalizeTargetRole(workspaceViewingHistoryRecord.target_role) === workspaceRole &&
      latestWorkspaceRoleRecord &&
      workspaceViewingHistoryRecord.id !== latestWorkspaceRoleRecord.id
  );

  const analysisResult = useMemo(
    () =>
      workspaceActiveRecord && workspaceRole
        ? recordToAnalysisResult(workspaceActiveRecord, workspaceRole)
        : null,
    [workspaceActiveRecord, workspaceRole]
  );

  const score = workspaceActiveRecord ? Number(workspaceActiveRecord.score) : null;
  const lastAnalyzedAt =
    workspaceActiveRecord?.analyzed_at || workspaceActiveRecord?.created_at || null;
  const analyzedResumeId = workspaceActiveRecord?.resume_id || null;
  const analyzedFileName = workspaceActiveRecord?.file_name || null;

  const hasNewUnanalyzedResume = Boolean(
    uploadedResumeId &&
      latestWorkspaceRoleRecord &&
      latestWorkspaceRoleRecord.resume_id &&
      latestWorkspaceRoleRecord.resume_id !== uploadedResumeId
  );

  // Set target role for Dashboard & Skill Gap Analysis (reads saved Supabase records)
  const setTargetRole = useCallback(async (newRole: string) => {
    const canonical = normalizeTargetRole(newRole);
    setSelectedRoleState(canonical);
    setViewingHistoryRecord(null);
  }, []);

  // Set target role for Resume Analyzer workspace ONLY (never auto-populates old historical results)
  const setWorkspaceTargetRole = useCallback(
    (newRole: string) => {
      const canonical = normalizeWorkspaceRole(newRole);
      setWorkspaceRoleState(canonical);
      setWorkspaceViewingHistoryRecord(null);
      setAnalysisError(null);

      if (userId) {
        persistWorkspaceSnapshot(userId, { workspaceRole: canonical });
      }
    },
    [userId, persistWorkspaceSnapshot]
  );

  // Upload resume ONLY updates the temporary workspace resume draft; never erases or overwrites saved role analyses
  const uploadResume = useCallback(
    async (file: File, studentId?: string): Promise<boolean> => {
      if (!user) {
        toast.error('Authentication required to upload resume.');
        return false;
      }

      const validation = validateResumeFile(file);
      if (!validation.valid) {
        toast.error(validation.error || 'Invalid file format or size.');
        return false;
      }

      const startedUserId = user.id;
      const startedGeneration = workspaceGenerationRef.current;

      setIsUploading(true);
      setAnalysisError(null);

      try {
        const record = await uploadResumeToSupabase(
          user,
          file,
          workspaceRole || 'Software Engineer',
          studentId
        );
        const extractedText = await extractTextFromFile(file);

        // Discard upload outcome if user logged out or switched accounts mid-upload
        if (
          workspaceGenerationRef.current !== startedGeneration ||
          activeUserIdRef.current !== startedUserId
        ) {
          return false;
        }

        const newResumeId = record.id || '';
        setFileName(file.name);
        setStoragePath(record.storage_path);
        setUploadedResumeId(newResumeId);
        setResumeText(extractedText);

        persistWorkspaceSnapshot(startedUserId, {
          resumeId: newResumeId,
          fileName: file.name,
          storagePath: record.storage_path,
          resumeText: extractedText,
        });

        toast.success('Resume uploaded! Select a target role and click "Analyze Resume" to evaluate.');
        return true;
      } catch (err: any) {
        console.error('[ResumeAnalyzerState] Upload error:', err);
        if (
          workspaceGenerationRef.current === startedGeneration &&
          activeUserIdRef.current === startedUserId
        ) {
          toast.error(err?.message || 'Failed to upload resume file.');
        }
        return false;
      } finally {
        if (workspaceGenerationRef.current === startedGeneration) {
          setIsUploading(false);
        }
      }
    },
    [user, workspaceRole, persistWorkspaceSnapshot]
  );

  // Explicit analysis trigger — captures workspaceRole, resumeId, and workspace generation at start
  const runAnalysis = useCallback(
    async (studentId?: string): Promise<void> => {
      if (!user) {
        toast.error('User authentication session required.');
        return;
      }

      if (!uploadedResumeId) {
        toast.error('Please upload your resume before running the analysis.');
        return;
      }

      if (!resumeText || resumeText.trim().length === 0) {
        toast.error('Please upload a resume file with readable textual content.');
        return;
      }

      const requestedRole = normalizeWorkspaceRole(workspaceRole);
      if (!requestedRole) {
        toast.error('Please select a target role.');
        return;
      }

      const requestedUserId = user.id;
      const startedGeneration = workspaceGenerationRef.current;
      const requestedResumeId = uploadedResumeId;
      const requestedStoragePath = storagePath;
      const requestedResumeText = resumeText;
      const requestedFileName = fileName || 'Resume.pdf';

      // Prevent duplicate concurrent requests for the same role
      if (inFlightRolesRef.current.has(requestedRole)) {
        return;
      }

      inFlightRolesRef.current.add(requestedRole);
      const nextSeq = (requestSeqByRoleRef.current[requestedRole] || 0) + 1;
      requestSeqByRoleRef.current[requestedRole] = nextSeq;

      setAnalyzingRole(requestedRole);
      setAnalysisError(null);
      setWorkspaceViewingHistoryRecord(null);

      try {
        const savedRecord = await analyzeResumeWithBackend({
          userId: requestedUserId,
          studentId,
          resumeId: requestedResumeId,
          storagePath: requestedStoragePath,
          resumeText: requestedResumeText,
          targetRole: requestedRole,
          fileName: requestedFileName,
        });

        // Ignore delayed or stale responses if workspace was reset (logout/account change) or superseded
        if (
          workspaceGenerationRef.current !== startedGeneration ||
          activeUserIdRef.current !== requestedUserId ||
          requestSeqByRoleRef.current[requestedRole] !== nextSeq
        ) {
          return;
        }

        // Update current-session Resume Analyzer workspace state
        const nextWorkspaceAnalyses: Partial<Record<string, ResumeAnalysisRecord>> = {
          ...workspaceAnalysesByRole,
          [requestedRole]: savedRecord,
        };
        const existingRoleHist = workspaceHistoryByRole[requestedRole] || [];
        const nextWorkspaceHistory: Partial<Record<string, ResumeAnalysisRecord[]>> = {
          ...workspaceHistoryByRole,
          [requestedRole]: [
            savedRecord,
            ...existingRoleHist.filter((item) => !(savedRecord.id && item.id === savedRecord.id)),
          ],
        };

        setWorkspaceAnalysesByRole(nextWorkspaceAnalyses);
        setWorkspaceHistoryByRole(nextWorkspaceHistory);

        persistWorkspaceSnapshot(requestedUserId, {
          workspaceRole: requestedRole,
          workspaceAnalysesByRole: nextWorkspaceAnalyses,
          workspaceHistoryByRole: nextWorkspaceHistory,
        });

        // Update TanStack Query cache immediately for Dashboard & Skill Gap Analysis
        qc.setQueryData<ResumeAnalysisRecord[]>(
          ['resume-analyses', requestedUserId],
          (prev = []) => {
            const filtered = prev.filter(
              (r) =>
                !(savedRecord.id && r.id === savedRecord.id) &&
                !(
                  !savedRecord.id &&
                  r.resume_id === savedRecord.resume_id &&
                  normalizeTargetRole(r.target_role) === requestedRole
                )
            );
            return [savedRecord, ...filtered];
          }
        );

        qc.setQueryData(['latest-role-analysis', requestedUserId, requestedRole], savedRecord);
        qc.invalidateQueries({ queryKey: ['resume-analyses', requestedUserId] });
        qc.invalidateQueries({ queryKey: ['latest-role-analysis', requestedUserId, requestedRole] });
        qc.invalidateQueries({ queryKey: ['role-analysis-history', requestedUserId, requestedRole] });

        toast.success(`Analysis Complete: ${savedRecord.score}% Role Fit Score for ${requestedRole}`);
      } catch (err: any) {
        console.error('[ResumeAnalysis] Analysis error:', err);
        if (
          workspaceGenerationRef.current === startedGeneration &&
          activeUserIdRef.current === requestedUserId
        ) {
          const message =
            err?.message || 'Failed to analyze resume. Your previous saved results remain preserved.';
          setAnalysisError(message);
          toast.error(message);
        }
      } finally {
        if (workspaceGenerationRef.current === startedGeneration) {
          inFlightRolesRef.current.delete(requestedRole);
          setAnalyzingRole((prev) => (prev === requestedRole ? null : prev));
        }
      }
    },
    [
      user,
      uploadedResumeId,
      resumeText,
      workspaceRole,
      storagePath,
      fileName,
      workspaceAnalysesByRole,
      workspaceHistoryByRole,
      persistWorkspaceSnapshot,
      qc,
    ]
  );

  const selectHistoryRecord = useCallback((record: ResumeAnalysisRecord) => {
    setViewingHistoryRecord(record);
  }, []);

  const returnToLatestAnalysis = useCallback(() => {
    setViewingHistoryRecord(null);
  }, []);

  const selectWorkspaceHistoryRecord = useCallback((record: ResumeAnalysisRecord) => {
    setWorkspaceViewingHistoryRecord(record);
  }, []);

  const returnToLatestWorkspaceAnalysis = useCallback(() => {
    setWorkspaceViewingHistoryRecord(null);
  }, []);

  const clearAnalysisError = useCallback(() => {
    setAnalysisError(null);
  }, []);

  const refetchAnalyses = useCallback(async () => {
    if (userId) {
      await qc.invalidateQueries({ queryKey: ['resume-analyses', userId] });
    }
  }, [qc, userId]);

  const clearAnalysis = useCallback(() => {
    setViewingHistoryRecord(null);
    setWorkspaceViewingHistoryRecord(null);
  }, []);

  const restoreSessionForRole = useCallback(
    async (role: string) => {
      await setTargetRole(role);
    },
    [setTargetRole]
  );

  return (
    <ResumeAnalyzerContext.Provider
      value={{
        selectedRole,
        analysesByRole,
        historyByRole,
        activeRoleRecord: displayedRecord,
        viewingHistoryRecord,
        isViewingHistory,
        isRestoringAnalyses: analysesQuery.isLoading && allAnalyses.length === 0,
        analysesLoadError:
          analysesQuery.error instanceof Error ? analysesQuery.error.message : null,
        setTargetRole,
        selectHistoryRecord,
        returnToLatestAnalysis,
        refetchAnalyses,

        workspaceVersion,
        workspaceRole,
        uploadedResumeId,
        fileName,
        storagePath,
        resumeText,
        workspaceAnalysesByRole,
        workspaceHistoryByRole,
        workspaceActiveRecord,
        workspaceViewingHistoryRecord,
        isWorkspaceViewingHistory,
        analysisResult,
        analyzedResumeId,
        analyzedFileName,
        hasNewUnanalyzedResume,
        isAnalyzing: Boolean(analyzingRole),
        analyzingRole,
        isUploading,
        analysisError,
        score,
        lastAnalyzedAt,
        hasAnalysis: Boolean(workspaceActiveRecord && workspaceActiveRecord.status === 'completed'),
        uploadResume,
        setWorkspaceTargetRole,
        runAnalysis,
        selectWorkspaceHistoryRecord,
        returnToLatestWorkspaceAnalysis,
        clearAnalysisError,
        resetResumeAnalyzerWorkspace,

        clearAnalysis,
        restoreSessionForRole,
      }}
    >
      {children}
    </ResumeAnalyzerContext.Provider>
  );
}

export function useResumeAnalyzer() {
  const context = useContext(ResumeAnalyzerContext);
  if (!context) {
    throw new Error('useResumeAnalyzer must be used within a ResumeAnalyzerProvider');
  }
  return context;
}
