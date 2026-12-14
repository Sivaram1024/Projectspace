import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { useAuth } from '@/context/auth-context';
import { toast } from 'sonner';
import { uploadResumeToSupabase, validateResumeFile } from '@/lib/resume-storage-service';
import { extractTextFromFile } from '@/lib/resume-parser-service';
import {
  analyzeResumeWithBackend,
  getLatestResumeAnalysis,
  JOB_ROLE_REQUIREMENTS,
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

export interface ResumeAnalyzerSessionData {
  resumeId: string;
  fileName: string;
  storagePath: string;
  resumeText: string;
  targetRole: string;
  analysisId?: string;
  score?: number;
  analysisResult?: AnalysisResult | null;
  lastAnalyzedAt?: string;
}

interface ResumeAnalyzerContextType {
  uploadedResumeId: string;
  fileName: string;
  storagePath: string;
  resumeText: string;
  selectedRole: string;
  analysisResult: AnalysisResult | null;
  isAnalyzing: boolean;
  isUploading: boolean;
  score: number | null;
  lastAnalyzedAt: string | null;
  hasAnalysis: boolean;
  uploadResume: (file: File, studentId?: string) => Promise<boolean>;
  setTargetRole: (role: string) => Promise<void>;
  runAnalysis: (studentId?: string) => Promise<void>;
  clearAnalysis: () => void;
  restoreSessionForRole: (role: string) => Promise<void>;
}

const ResumeAnalyzerContext = createContext<ResumeAnalyzerContextType | undefined>(undefined);

const getSessionStorageKey = (userId: string) => `placetrack_resume_analyzer_session_${userId}`;

function loadSessionFromLocalStorage(userId: string): ResumeAnalyzerSessionData | null {
  if (typeof localStorage === 'undefined' || !userId) return null;
  try {
    const raw = localStorage.getItem(getSessionStorageKey(userId));
    if (!raw) return null;
    return JSON.parse(raw) as ResumeAnalyzerSessionData;
  } catch (err) {
    console.warn('[ResumeAnalyzerState] Corrupted session in localStorage:', err);
    return null;
  }
}

function saveSessionToLocalStorage(userId: string, data: ResumeAnalyzerSessionData): void {
  if (typeof localStorage === 'undefined' || !userId) return;
  try {
    localStorage.setItem(getSessionStorageKey(userId), JSON.stringify(data));
    console.log(`[ResumeAnalyzerState] Saved session to localStorage for user "${userId}"`);
  } catch (err) {
    console.warn('[ResumeAnalyzerState] Failed to save session to localStorage:', err);
  }
}

export function ResumeAnalyzerProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();

  const [uploadedResumeId, setUploadedResumeId] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [storagePath, setStoragePath] = useState<string>('');
  const [resumeText, setResumeText] = useState<string>('');
  const [selectedRole, setSelectedRoleState] = useState<string>('Software Engineer');
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [score, setScore] = useState<number | null>(null);
  const [lastAnalyzedAt, setLastAnalyzedAt] = useState<string | null>(null);

  const initialRestoredForUser = useRef<string | null>(null);

  // Convert ResumeAnalysisRecord to AnalysisResult
  const recordToAnalysisResult = useCallback((record: ResumeAnalysisRecord, role: string): AnalysisResult => {
    const roleConfig = JOB_ROLE_REQUIREMENTS[role] || JOB_ROLE_REQUIREMENTS['Software Engineer'];
    const weightedSkills: WeightedSkill[] = (roleConfig?.requiredSkills || []).map(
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

    return {
      score: record.score,
      matchedSkills: record.skills || [],
      missingSkills: record.missing_skills || [],
      weightedSkills,
      strengths: record.strengths || [],
      weaknesses: record.weaknesses || [],
      recommendations: record.recommendations || [],
      analysisData: record.analysis_data,
      analyzedAt: record.analyzed_at,
      status: record.status,
    };
  }, []);

  // Restore completed analysis from Supabase/cache for a specific role and resume
  const restoreCompletedAnalysis = useCallback(
    async (userId: string, role: string, resumeId: string): Promise<boolean> => {
      console.log(`[ResumeRestore] Attempting restore for userId="${userId}", role="${role}", resumeId="${resumeId}"`);
      try {
        const { record } = await getLatestResumeAnalysis(userId, role, resumeId);
        if (record && record.status === 'completed') {
          const parsed = recordToAnalysisResult(record, role);
          setAnalysisResult(parsed);
          setScore(parsed.score);
          setLastAnalyzedAt(parsed.analyzedAt || new Date().toISOString());
          console.log(`[ResumeRestore] Restored analysis: ${parsed.score}% for role "${role}" (resume: ${resumeId})`);
          return true;
        }
      } catch (err: any) {
        console.warn('[ResumeRestore] Error restoring analysis:', err?.message);
      }

      setAnalysisResult(null);
      setScore(null);
      setLastAnalyzedAt(null);
      console.log(`[ResumeRestore] No existing analysis found for "${role}". Showing "No Analysis Yet".`);
      return false;
    },
    [recordToAnalysisResult]
  );

  // Restore session when user changes or application initializes (e.g. on F5 refresh)
  useEffect(() => {
    if (!user) {
      initialRestoredForUser.current = null;
      setUploadedResumeId('');
      setFileName('');
      setStoragePath('');
      setResumeText('');
      setSelectedRoleState('Software Engineer');
      setAnalysisResult(null);
      setScore(null);
      setLastAnalyzedAt(null);
      return;
    }

    if (initialRestoredForUser.current === user.id) {
      return; // Already initialized for this user session
    }

    initialRestoredForUser.current = user.id;
    console.log(`[ResumeAnalyzerState] Initializing session for user "${user.id}"`);

    const localSession = loadSessionFromLocalStorage(user.id);
    if (localSession) {
      console.log(`[ResumeAnalyzerState] Found local session: file="${localSession.fileName}", role="${localSession.targetRole}", resumeId="${localSession.resumeId}"`);
      setUploadedResumeId(localSession.resumeId || '');
      setFileName(localSession.fileName || '');
      setStoragePath(localSession.storagePath || '');
      setResumeText(localSession.resumeText || '');
      const activeRole = localSession.targetRole || 'Software Engineer';
      setSelectedRoleState(activeRole);

      if (localSession.resumeId) {
        // Query Supabase for the authoritative analysis result
        restoreCompletedAnalysis(user.id, activeRole, localSession.resumeId);
      }
    }
  }, [user, restoreCompletedAnalysis]);

  // Set target role and restore its analysis if one exists (or set to null)
  const setTargetRole = useCallback(
    async (newRole: string) => {
      setSelectedRoleState(newRole);
      console.log(`[ResumeAnalyzerState] Target role switched to "${newRole}"`);

      if (user && uploadedResumeId) {
        await restoreCompletedAnalysis(user.id, newRole, uploadedResumeId);

        saveSessionToLocalStorage(user.id, {
          resumeId: uploadedResumeId,
          fileName,
          storagePath,
          resumeText,
          targetRole: newRole,
          score: score || undefined,
          lastAnalyzedAt: lastAnalyzedAt || undefined,
        });
      } else {
        setAnalysisResult(null);
        setScore(null);
      }
    },
    [user, uploadedResumeId, fileName, storagePath, resumeText, score, lastAnalyzedAt, restoreCompletedAnalysis]
  );

  // Upload resume handler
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

      setFileName(file.name);
      setIsUploading(true);
      // Reset previous analysis state when new file is uploaded
      setAnalysisResult(null);
      setScore(null);
      setLastAnalyzedAt(null);

      try {
        console.log(`[ResumeAnalyzerState] Uploading file "${file.name}" for role "${selectedRole}"`);
        const record = await uploadResumeToSupabase(user, file, selectedRole, studentId);
        setStoragePath(record.storage_path);
        const newResumeId = record.id || '';
        setUploadedResumeId(newResumeId);

        // Extract text layer
        const extractedText = await extractTextFromFile(file);
        setResumeText(extractedText);

        // Save session metadata
        saveSessionToLocalStorage(user.id, {
          resumeId: newResumeId,
          fileName: file.name,
          storagePath: record.storage_path,
          resumeText: extractedText,
          targetRole: selectedRole,
          score: undefined,
          analysisResult: null,
        });

        toast.success('Resume uploaded successfully! Ready for analysis.');
        console.log(`[ResumeAnalyzerState] Resume uploaded and stored with ID "${newResumeId}". Ready for explicit analysis.`);
        return true;
      } catch (err: any) {
        console.error('[ResumeAnalyzerState] Upload error:', err);
        toast.error(err?.message || 'Failed to upload resume file.');
        return false;
      } finally {
        setIsUploading(false);
      }
    },
    [user, selectedRole]
  );

  // Run explicit analysis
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

      if (!selectedRole) {
        toast.error('Please select a target role.');
        return;
      }

      if (isAnalyzing) return; // Prevent duplicate concurrent requests

      setIsAnalyzing(true);
      console.log(`[ResumeAnalysis] Starting explicit analysis: role="${selectedRole}", resumeId="${uploadedResumeId}"`);

      try {
        const record = await analyzeResumeWithBackend({
          userId: user.id,
          studentId,
          resumeId: uploadedResumeId,
          storagePath,
          resumeText,
          targetRole: selectedRole,
          fileName: fileName || 'Resume.pdf',
        });

        const parsedResult = recordToAnalysisResult(record, selectedRole);
        setAnalysisResult(parsedResult);
        setScore(parsedResult.score);
        const now = new Date().toISOString();
        setLastAnalyzedAt(now);

        // Update persistent session
        saveSessionToLocalStorage(user.id, {
          resumeId: uploadedResumeId,
          fileName,
          storagePath,
          resumeText,
          targetRole: selectedRole,
          analysisId: record.id,
          score: parsedResult.score,
          analysisResult: parsedResult,
          lastAnalyzedAt: now,
        });

        toast.success(`Analysis Complete: ${parsedResult.score}% Role Fit Score for ${selectedRole}`);
        console.log(`[ResumeAnalysis] Analysis completed successfully with score ${parsedResult.score}%`);
      } catch (err: any) {
        console.error('[ResumeAnalysis] Analysis error:', err);
        toast.error(err?.message || 'Failed to analyze resume.');
      } finally {
        setIsAnalyzing(false);
      }
    },
    [user, uploadedResumeId, resumeText, selectedRole, storagePath, fileName, isAnalyzing, recordToAnalysisResult]
  );

  const clearAnalysis = useCallback(() => {
    setAnalysisResult(null);
    setScore(null);
    setLastAnalyzedAt(null);
  }, []);

  const restoreSessionForRole = useCallback(
    async (role: string) => {
      if (user && uploadedResumeId) {
        await restoreCompletedAnalysis(user.id, role, uploadedResumeId);
      }
    },
    [user, uploadedResumeId, restoreCompletedAnalysis]
  );

  return (
    <ResumeAnalyzerContext.Provider
      value={{
        uploadedResumeId,
        fileName,
        storagePath,
        resumeText,
        selectedRole,
        analysisResult,
        isAnalyzing,
        isUploading,
        score,
        lastAnalyzedAt,
        hasAnalysis: analysisResult !== null && score !== null,
        uploadResume,
        setTargetRole,
        runAnalysis,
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
