import { sectionMotion, ScanLine } from '@/components/ui3d/spatial/SpatialPrimitives';
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Upload,
  FileSearch,
  FileText,
  Target,
  Eye,
  Code,
  CheckCircle,
  AlertTriangle,
  Lightbulb,
  Sparkles,
  CircleCheck,
  CircleX,
  Cpu,
  Loader2,
  TrendingUp,
  ChevronDown,
  ChevronUp,
  History,
  RotateCcw,
  Calendar,
} from 'lucide-react';
import type { Student } from '@/generated/models/student-model';
import type { PlacementDrive } from '@/generated/models/placement-drive-model';
import { useResumeAnalyzer } from '@/context/resume-analyzer-context';
import { JOB_ROLE_REQUIREMENTS, SUPPORTED_CAREER_ROLES } from '@/lib/resume-analysis-service';
import { SpotlightCard } from '@/components/ui3d/PremiumComponents';
import { ReadinessScoreGauge3D } from '@/components/ui3d/DashboardShowcase3D';
import { ResumeTransformationStage3D, type ResumeStagePhase } from '@/components/ui3d/spatial/SpatialStage';

const containerVariants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.06 } },
} as const;

const itemVariants = sectionMotion;

export function StudentResumeAnalyzer({
  student,
  drives: _drives,
  onScoreCalculated,
}: {
  student: Student | undefined;
  drives: PlacementDrive[];
  onScoreCalculated?: (score: number, fileName: string, targetRole: string) => void;
}) {
  const {
    workspaceVersion,
    uploadedResumeId,
    fileName,
    storagePath,
    resumeText,
    workspaceRole,
    workspaceHistoryByRole,
    workspaceActiveRecord,
    isWorkspaceViewingHistory,
    analysisResult,
    analyzedFileName,
    hasNewUnanalyzedResume,
    isAnalyzing,
    analyzingRole,
    isUploading,
    analysisError,
    score,
    lastAnalyzedAt,
    uploadResume,
    setWorkspaceTargetRole,
    runAnalysis,
    selectWorkspaceHistoryRecord,
    returnToLatestWorkspaceAnalysis,
    clearAnalysisError,
  } = useResumeAnalyzer();

  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  // Reset local UI toggles whenever workspace resets (e.g. after logout or account switch)
  useEffect(() => {
    setIsPreviewOpen(false);
    setIsHistoryOpen(false);
  }, [workspaceVersion]);

  const roleHistory = workspaceRole ? workspaceHistoryByRole[workspaceRole] || [] : [];

  // Handle target role change (configures role for next analysis without triggering AI or loading history)
  const handleRoleChange = (newRole: string) => {
    setIsHistoryOpen(false);
    setWorkspaceTargetRole(newRole);
  };

  // Handle file upload (does not overwrite or clear saved role analyses)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadResume(file, student?.id);
    e.target.value = '';
  };

  // Explicit analysis trigger — only runs when user clicks "Analyze Resume"
  const analyzeResume = async () => {
    await runAnalysis(student?.id);
    if (onScoreCalculated && score !== null && fileName && workspaceRole) {
      onScoreCalculated(score, fileName, workspaceRole);
    }
  };

  const getScoreMatchLabel = (scoreVal: number) => {
    if (scoreVal >= 90) return 'Excellent Match';
    if (scoreVal >= 75) return 'Strong Match';
    if (scoreVal >= 60) return 'Moderate Match';
    if (scoreVal >= 40) return 'Needs Improvement';
    return 'Low Match';
  };

  const getScoreColor = (scoreVal: number) => {
    if (scoreVal >= 75) return 'text-primary';
    if (scoreVal >= 60) return 'text-accent-foreground';
    if (scoreVal >= 40) return 'text-amber-500 dark:text-amber-400';
    return 'text-destructive';
  };

  const getScoreBg = (scoreVal: number) => {
    if (scoreVal >= 75) return 'bg-primary/10';
    if (scoreVal >= 60) return 'bg-accent/10';
    if (scoreVal >= 40) return 'bg-amber-500/10';
    return 'bg-destructive/10';
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'bg-destructive text-destructive-foreground';
      case 'medium':
        return 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/30';
      default:
        return 'bg-secondary text-secondary-foreground';
    }
  };

  const displayMatchedSkills = analysisResult?.weightedSkills || [];
  const matchedSkillsList = displayMatchedSkills.filter((s) => s.status === 'matched');
  const partialSkillsCount = displayMatchedSkills.filter((s) => s.status === 'partial').length;
  const matchedCount = matchedSkillsList.length;
  const totalCount = displayMatchedSkills.length;
  const matchedWeight = matchedSkillsList.reduce((sum, s) => sum + s.weight, 0);
  const totalWeight = displayMatchedSkills.reduce((sum, s) => sum + s.weight, 0) || 100;
  const readinessScore = analysisResult?.score ?? 0;

  const missingSkills = displayMatchedSkills
    .filter((s) => s.status !== 'matched')
    .map((ms) => ({
      name: ms.name,
      weight: ms.weight,
      category: ms.category,
      priority: (ms.weight >= 15 ? 'high' : ms.weight >= 10 ? 'medium' : 'low') as 'high' | 'medium' | 'low',
    }));

  const improvements =
    analysisResult?.recommendations && analysisResult.recommendations.length > 0
      ? analysisResult.recommendations
      : analysisResult?.weaknesses && analysisResult.weaknesses.length > 0
      ? analysisResult.weaknesses
      : [`Focus on learning missing core skills for ${workspaceRole || 'your target role'}.`];

  const extractedSkills = (analysisResult?.matchedSkills || []).map((s) => ({
    name: s,
    category: 'Technical',
  }));

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" className="space-y-8">
      {/* 1. Header */}
      <motion.div variants={itemVariants} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">Resume Analyzer</h1>
          <p className="mt-1 text-muted-foreground">AI-powered role-fit and skill-gap analysis</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <Badge variant="outline" className="gap-1.5 px-3 py-1 bg-primary/5 text-primary border-primary/20 text-xs font-medium">
            <Cpu className="h-3.5 w-3.5" />
            AI Role Fit Analysis
          </Badge>
        </div>
      </motion.div>

      {/* 2. SECTION 1 — ANALYZER CONTROL PANEL */}
      <motion.div variants={itemVariants}>
        <Card className="pt-3d-card overflow-hidden rounded-2xl">
          <CardHeader className="p-5 border-b border-border/60 bg-gradient-to-r from-[#191D25] via-[#151920] to-[#191D25]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg pt-gradient-primary shadow-sm">
                  <Sparkles className="h-4 w-4" />
                </div>
                <CardTitle className="text-lg font-semibold text-card-foreground">Analyzer Control Panel</CardTitle>
              </div>
              <span className="text-xs text-muted-foreground hidden sm:inline-block">Configure resume &amp; target role</span>
            </div>
          </CardHeader>
          <CardContent className="p-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 items-stretch">
              {/* Left Column: Resume Document */}
              <div className="space-y-3 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-1.5">
                    <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                      <Upload className="h-4 w-4 text-primary" />
                      Resume Document
                    </label>
                    <span className="text-xs text-muted-foreground">PDF, DOCX, DOC (max 10MB)</span>
                  </div>

                  <div className="sp-dropzone relative flex flex-1 min-h-[145px] sm:min-h-[160px] flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-muted/10 p-5 transition-colors hover:border-primary/50 hover:bg-muted/20">
                    <ScanLine active={isUploading || isAnalyzing} />
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      onChange={handleFileUpload}
                      className="sr-only"
                      id="resume-upload"
                    />
                    {isUploading ? (
                      <div className="flex flex-col items-center justify-center py-4">
                        <Loader2 className="h-7 w-7 animate-spin text-primary" />
                        <p className="mt-2 text-xs font-medium text-muted-foreground">
                          Uploading to Supabase Storage...
                        </p>
                      </div>
                    ) : (
                      <label htmlFor="resume-upload" className="cursor-pointer text-center w-full py-2">
                        <Upload className="mx-auto h-8 w-8 text-muted-foreground/80 hover:text-primary transition-colors" />
                        <p className="mt-2 text-sm font-semibold text-foreground">
                          Click to upload or drag resume file
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Text layer will be extracted automatically
                        </p>
                      </label>
                    )}
                  </div>
                </div>

                {fileName && (
                  <div className="flex flex-wrap items-center gap-2 rounded-md bg-muted/40 px-3 py-2 border border-border">
                    <FileText className="h-4 w-4 text-primary shrink-0" />
                    <span className="text-xs font-medium text-foreground truncate max-w-[200px] sm:max-w-[260px]">
                      Selected: {fileName}
                    </span>
                    <Badge
                      variant="outline"
                      className="ml-auto text-xs bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 gap-1 shrink-0"
                    >
                      <CheckCircle className="h-3 w-3" />
                      {storagePath ? 'Uploaded to Storage' : 'Ready'}
                    </Badge>
                  </div>
                )}
              </div>

              {/* Right Column: Target Job Role */}
              <div className="space-y-3 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-0.5">
                    <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                      <Target className="h-4 w-4 text-primary" />
                      Select Target Role
                    </label>
                    <span className="text-xs text-muted-foreground">{SUPPORTED_CAREER_ROLES.length} supported roles</span>
                  </div>

                  <Select value={workspaceRole} onValueChange={handleRoleChange}>
                    <SelectTrigger className="h-10 w-full bg-background text-sm">
                      <SelectValue placeholder="Select target role" />
                    </SelectTrigger>
                    <SelectContent>
                      {SUPPORTED_CAREER_ROLES.map((roleKey) => {
                        const role = JOB_ROLE_REQUIREMENTS[roleKey];
                        return (
                          <SelectItem key={roleKey} value={roleKey} className="text-sm">
                            {role.title}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>

                  {workspaceRole && (
                    <div className="rounded-md bg-muted/30 p-3 space-y-2 border border-border/50">
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {JOB_ROLE_REQUIREMENTS[workspaceRole]?.description}
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {JOB_ROLE_REQUIREMENTS[workspaceRole]?.requiredSkills.map(
                          (skill: { name: string; weight: number; category: string }) => (
                            <Badge
                              key={skill.name}
                              variant="secondary"
                              className="text-xs px-2 py-0.5 font-normal bg-background/80 border border-border/40"
                            >
                              {skill.name} ({skill.weight}%)
                            </Badge>
                          )
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <Button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    analyzeResume();
                  }}
                  disabled={!uploadedResumeId || !resumeText || !workspaceRole || isAnalyzing}
                  className="w-full gap-2 font-semibold pt-gradient-primary border-0 shadow-md hover:shadow-lg mt-2 transition-all"
                  size="default"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Analyzing {analyzingRole || workspaceRole}...
                    </>
                  ) : (
                    <>
                      <FileSearch className="h-4 w-4" />
                      Analyze Resume
                    </>
                  )}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Error banner when latest analysis attempt failed (Scenario G — preserves saved analysis below) */}
      {analysisError && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Analysis failed</p>
              <p className="text-xs text-destructive/90">{analysisError}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button type="button" size="sm" variant="outline" onClick={clearAnalysisError}>
              Dismiss
            </Button>
            {uploadedResumeId && resumeText && (
              <Button type="button" size="sm" onClick={analyzeResume} disabled={isAnalyzing}>
                Retry Analysis
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Notice when newly selected/uploaded resume differs from the saved role analysis resume (Scenario F) */}
      {hasNewUnanalyzedResume && analysisResult && !isWorkspaceViewingHistory && (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs sm:text-sm text-amber-800 dark:text-amber-300"
        >
          <div className="flex items-start gap-2.5">
            <FileText className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>
              Showing your previous analysis for this role (from{' '}
              <strong className="font-semibold">{analyzedFileName || 'previous resume'}</strong>). Click{' '}
              <strong className="font-semibold">Analyze Resume</strong> to update the results using your newly selected resume ({fileName}).
            </span>
          </div>
        </div>
      )}

      {/* Historical snapshot notice when inspecting an earlier run from this session */}
      {isWorkspaceViewingHistory && workspaceActiveRecord && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-xs sm:text-sm">
          <div className="flex items-center gap-2 text-foreground">
            <History className="h-4 w-4 text-primary shrink-0" />
            <span>
              <strong className="font-semibold">Viewing Previous Analysis</strong> from{' '}
              {workspaceActiveRecord.file_name || 'Saved Resume'} (
              {lastAnalyzedAt ? new Date(lastAnalyzedAt).toLocaleString() : 'Previous run'})
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="gap-1.5 shrink-0"
            onClick={returnToLatestWorkspaceAnalysis}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Return to Latest Analysis
          </Button>
        </div>
      )}

      {/* 3. Conditional: ANALYZING ANIMATION vs BEFORE ANALYSIS 3D WORKSPACE vs ANALYSIS RESULTS */}
      {isAnalyzing ? (
        <motion.div variants={itemVariants}>
          <Card className="pt-3d-card overflow-hidden rounded-2xl border-white/15">
            <CardContent className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-6 h-60 sm:h-72">
                <ResumeTransformationStage3D
                  phase="analyzing"
                  fileName={fileName}
                  targetRole={analyzingRole || workspaceRole}
                  className="w-full h-full"
                />
              </div>
              <div className="lg:col-span-6 space-y-4 w-full text-center lg:text-left">
                <div className="inline-flex items-center gap-2 rounded-full bg-[#191D25] px-3 py-1 text-xs font-semibold text-[#FFE1A4] border border-[#F0C671]/35">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F0C671]" />
                  Evaluating Resume for {analyzingRole || workspaceRole}
                </div>
                <h3 className="font-display text-xl font-bold text-foreground">
                  Running AI Skill Extraction &amp; Weighted Role Matching
                </h3>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  {['Document Parsing', 'Skill Identification', 'Role Matching', 'Recommendations'].map((stage) => (
                    <div
                      key={stage}
                      className="rounded-xl border border-[#F3F5F8]/12 bg-[#090B0F] px-3 py-2 font-medium text-[#F3F5F8] flex items-center justify-center lg:justify-start gap-1.5"
                    >
                      <span className="h-2 w-2 rounded-full bg-[#F0C671] animate-pulse" />
                      {stage}
                    </div>
                  ))}
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#191D25]">
                  <div className="h-full w-1/2 rounded-full pt-gradient-cyan animate-pulse" />
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      ) : !analysisResult ? (
        /* BEFORE ANALYSIS STATE for current workspace */
        <motion.div variants={itemVariants}>
          <SpotlightCard className="overflow-hidden border border-white/14">
            <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-5 h-60 sm:h-68">
                <ResumeTransformationStage3D
                  phase={(uploadedResumeId ? 'uploaded' : 'idle') as ResumeStagePhase}
                  fileName={fileName}
                  targetRole={workspaceRole}
                  className="w-full h-full"
                />
              </div>
              <div className="lg:col-span-7 flex flex-col items-start text-left space-y-3">
                <Badge className="bg-[#191D25] text-[#FFE1A4] border border-[#F0C671]/35 gap-1.5">
                  <FileSearch className="h-3.5 w-3.5 text-[#F0C671]" />
                  AI Document Intelligence
                </Badge>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-foreground">
                  {uploadedResumeId && workspaceRole
                    ? `Ready for Analysis — ${workspaceRole}`
                    : uploadedResumeId
                    ? 'Select a Target Role'
                    : workspaceRole
                    ? `Ready for Analysis — ${workspaceRole}`
                    : 'Start a New Resume Analysis'}
                </h3>
                <p className="max-w-xl text-sm text-muted-foreground leading-relaxed">
                  {uploadedResumeId && workspaceRole
                    ? `Your resume "${fileName}" is selected. Target role is set to ${workspaceRole}. Click "Analyze Resume" above to evaluate your placement readiness score and identify key skill gaps.`
                    : uploadedResumeId
                    ? `Your resume "${fileName}" is uploaded. Select a target career role above and click "Analyze Resume" to evaluate your placement readiness score.`
                    : workspaceRole
                    ? `Target role is set to ${workspaceRole}. Upload a resume document and click "Analyze Resume" above to evaluate your role-fit score and skill gaps.`
                    : 'Upload your resume, select a target career role, and click "Analyze Resume" to evaluate your placement readiness score, skill gaps, and personalized recommendations.'}
                </p>
                <div className="pt-1 flex items-center gap-1.5 text-xs text-muted-foreground bg-[#090B0F] px-3 py-1.5 rounded-full border border-[#F3F5F8]/12">
                  <TrendingUp className="h-3.5 w-3.5 text-[#F0C671]" />
                  <span>Each career role maintains its own independent saved analysis • Zero false positives</span>
                </div>
              </div>
            </div>
          </SpotlightCard>
        </motion.div>
      ) : (
        /* AFTER ANALYSIS RESULTS */
        <div className="space-y-8">
          {/* SECTION 3: TOP RESULT AREA */}
          <motion.div variants={itemVariants}>
            <SpotlightCard className="overflow-hidden bg-gradient-to-br from-[#151920] via-[#101319] to-[#191D25] min-h-[170px] sm:min-h-[185px] flex items-center">
              <CardContent className="p-6 w-full">
                <div className="sp-analysis-summary grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  {/* Left: Role Fit Score */}
                  <div className="md:col-span-4 flex flex-col items-center justify-center text-center h-full border-b md:border-b-0 md:border-r border-border/60 pb-5 md:pb-0 md:pr-6">
                    <ReadinessScoreGauge3D
                      score={readinessScore}
                      hasAnalysis={true}
                      size={112}
                    />
                    <div className="mt-2.5 flex flex-col items-center justify-center text-center space-y-0.5 w-full">
                      <span className="text-xs font-medium text-muted-foreground flex items-center justify-center gap-1">
                        <Sparkles className="h-3.5 w-3.5 text-primary" />
                        Role Fit Score
                      </span>
                      <p className={cn('text-base font-semibold tracking-tight', getScoreColor(readinessScore))}>
                        {getScoreMatchLabel(readinessScore)}
                      </p>
                      <p className="text-xs text-muted-foreground font-medium truncate max-w-[200px] mx-auto">
                        {workspaceRole}
                      </p>
                    </div>
                  </div>

                  {/* Center: Skill Match Summary & Analyzed Resume Provenance */}
                  <div className="md:col-span-5 flex flex-col justify-center space-y-2.5 border-b md:border-b-0 md:border-r border-border/60 pb-5 md:pb-0 md:px-4">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-foreground">
                        {matchedCount} of {totalCount} Key Skills Matched
                      </span>
                      <span className="font-bold text-primary">{matchedWeight} / {totalWeight}%</span>
                    </div>
                    <Progress value={readinessScore} className="h-2.5 w-full bg-muted" />
                    <div className="space-y-1 text-xs text-muted-foreground leading-normal">
                      <p>
                        Evaluated for{' '}
                        <span className="font-medium text-foreground">
                          {JOB_ROLE_REQUIREMENTS[workspaceRole]?.title || workspaceRole}
                        </span>
                      </p>
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="inline-flex items-center gap-1 text-foreground font-medium">
                          <FileText className="h-3.5 w-3.5 text-primary" />
                          {analyzedFileName || 'Uploaded Resume'}
                        </span>
                        {lastAnalyzedAt && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            {new Date(lastAnalyzedAt).toLocaleDateString()}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Right: Quick Breakdown + History Toggle */}
                  <div className="md:col-span-3 flex flex-col items-center gap-3 md:pl-2">
                    <div className="flex w-full items-center justify-around text-center">
                      <div className="px-2 py-1">
                        <span className="block text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                          {matchedCount}
                        </span>
                        <span className="text-xs font-medium text-muted-foreground">Matched</span>
                      </div>
                      <div className="px-2 py-1">
                        <span className="block text-2xl font-bold text-destructive">
                          {missingSkills.length}
                        </span>
                        <span className="text-xs font-medium text-muted-foreground">Missing</span>
                      </div>
                      <div className="px-2 py-1">
                        <span className="block text-2xl font-bold text-muted-foreground">
                          {partialSkillsCount}
                        </span>
                        <span className="text-xs font-medium text-muted-foreground">Partial</span>
                      </div>
                    </div>

                    {roleHistory.length > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1.5 text-xs"
                        onClick={() => setIsHistoryOpen((prev) => !prev)}
                      >
                        <History className="h-3.5 w-3.5" />
                        {isHistoryOpen ? 'Hide History' : `View Analysis History (${roleHistory.length})`}
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </SpotlightCard>
          </motion.div>

          {/* Completed 3D Document + Cluster Assembly Preview */}
          <motion.div variants={itemVariants}>
            <ResumeTransformationStage3D
              phase="completed"
              fileName={analyzedFileName}
              targetRole={workspaceRole}
              readinessScore={readinessScore}
              matchedCount={matchedCount}
              missingCount={missingSkills.length}
              className="h-52 sm:h-60 w-full"
            />
          </motion.div>

          {/* Compact Role Analysis History Panel */}
          {isHistoryOpen && roleHistory.length > 0 && (
            <Card className="border border-border bg-card shadow-sm">
              <CardHeader className="p-4 border-b border-border/60 bg-muted/20">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <History className="h-4 w-4 text-primary" />
                    <CardTitle className="text-sm font-semibold">
                      Analysis History — {workspaceRole}
                    </CardTitle>
                  </div>
                  {isWorkspaceViewingHistory && (
                    <Button type="button" size="sm" variant="ghost" className="h-7 text-xs gap-1" onClick={returnToLatestWorkspaceAnalysis}>
                      <RotateCcw className="h-3 w-3" /> Return to Latest
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="p-4 space-y-2">
                {roleHistory.map((item, idx) => {
                  const isCurrentDisplayed = workspaceActiveRecord?.id
                    ? workspaceActiveRecord.id === item.id
                    : idx === 0 && !isWorkspaceViewingHistory;
                  return (
                    <div
                      key={item.id || `${item.resume_id}-${idx}`}
                      className={cn(
                        'flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border p-3 text-xs transition-colors',
                        isCurrentDisplayed ? 'border-primary/40 bg-primary/5' : 'border-border bg-muted/10'
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="h-4 w-4 text-primary shrink-0" />
                        <div className="min-w-0">
                          <p className="font-medium text-foreground truncate">
                            {item.file_name || 'Uploaded Resume'}
                            {idx === 0 && (
                              <Badge variant="secondary" className="ml-2 text-[10px] px-1.5 py-0">
                                Latest
                              </Badge>
                            )}
                          </p>
                          <p className="text-muted-foreground">
                            {item.analyzed_at
                              ? new Date(item.analyzed_at).toLocaleString()
                              : 'Saved analysis'}{' '}
                            • Status: {item.status}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <Badge variant="outline" className="font-semibold">
                          {item.score}%
                        </Badge>
                        {!isCurrentDisplayed && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => selectWorkspaceHistoryRecord(item)}
                          >
                            View
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}

          {/* SECTION 4: DETAILED SKILL ANALYSIS (2 Columns: Matched vs Skills to Develop) */}
          <motion.div variants={itemVariants} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left Column: Matched Skills */}
            <Card className="border border-border bg-card shadow-sm flex flex-col">
              <CardHeader className="p-5 border-b border-border/60 bg-muted/20">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CircleCheck className="h-4 w-4 text-emerald-500" />
                    <CardTitle className="text-base font-semibold text-foreground">Matched Skills</CardTitle>
                  </div>
                  <Badge variant="outline" className="text-xs bg-emerald-500/10 text-emerald-600 border-emerald-500/30">
                    {matchedSkillsList.length} Matched
                  </Badge>
                </div>
                <CardDescription className="text-xs text-muted-foreground">
                  Skills confirmed in {analyzedFileName || 'your resume'} with assigned weight
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 flex-1 space-y-2.5">
                {matchedSkillsList.length > 0 ? (
                  matchedSkillsList.map((skill) => (
                    <div
                      key={skill.name}
                      className="flex items-center justify-between p-3 rounded-md border border-emerald-500/20 bg-emerald-500/5 text-sm"
                    >
                      <div className="flex items-center gap-2.5 overflow-hidden mr-2">
                        <CircleCheck className="h-4 w-4 text-emerald-500 shrink-0" />
                        <div className="truncate">
                          <span className="font-medium text-foreground">{skill.name}</span>
                          <span className="text-xs text-muted-foreground ml-1.5">({skill.category})</span>
                          {skill.evidence && (
                            <p className="text-xs text-muted-foreground truncate italic mt-0.5">
                              "{skill.evidence}"
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs text-muted-foreground">Weight: {skill.weight}%</span>
                        <Badge className="text-xs px-2 py-0.5 bg-emerald-500 text-white dark:bg-emerald-600">
                          Matched
                        </Badge>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-8 text-center text-sm text-muted-foreground">
                    No core skills matched yet for {workspaceRole}.
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Right Column: Skills to Develop */}
            <Card className="border border-border bg-card shadow-sm flex flex-col">
              <CardHeader className="p-5 border-b border-border/60 bg-muted/20">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                    <CardTitle className="text-base font-semibold text-foreground">Skills to Develop</CardTitle>
                  </div>
                  <Badge variant="outline" className="text-xs bg-amber-500/10 text-amber-600 border-amber-500/30">
                    {missingSkills.length} Missing
                  </Badge>
                </div>
                <CardDescription className="text-xs text-muted-foreground">
                  Recommended skill gaps to prioritize for higher role suitability
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 flex-1 space-y-2.5">
                {missingSkills.length > 0 ? (
                  missingSkills.map((skill) => (
                    <div
                      key={skill.name}
                      className="flex items-center justify-between p-3 rounded-md border border-border bg-muted/20 text-sm"
                    >
                      <div className="flex items-center gap-2.5 overflow-hidden mr-2">
                        <CircleX className="h-4 w-4 text-destructive shrink-0" />
                        <div className="truncate">
                          <span className="font-medium text-foreground">{skill.name}</span>
                          <span className="text-xs text-muted-foreground ml-1.5">({skill.category})</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs text-muted-foreground">Weight: {skill.weight}%</span>
                        <Badge className={cn('text-xs px-2 py-0.5', getPriorityColor(skill.priority))}>
                          {skill.priority}
                        </Badge>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="flex items-center justify-center gap-2 p-6 text-sm text-emerald-600 bg-emerald-500/10 rounded-md border border-emerald-500/20 text-center">
                    <CircleCheck className="h-4 w-4" />
                    <span>Perfect Match! You have matched all required skills for this role.</span>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>

          {/* SECTION 5: ACTIONABLE RECOMMENDATIONS */}
          <motion.div variants={itemVariants}>
            <Card className="border border-border bg-card shadow-sm">
              <CardHeader className="p-5 border-b border-border/60 bg-muted/20">
                <div className="flex items-center gap-2">
                  <Lightbulb className="h-4 w-4 text-amber-500" />
                  <CardTitle className="text-base font-semibold text-foreground">Actionable Recommendations</CardTitle>
                </div>
                <CardDescription className="text-xs text-muted-foreground">
                  Targeted steps to boost your readiness score for {JOB_ROLE_REQUIREMENTS[workspaceRole]?.title || workspaceRole}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5">
                <ul className="space-y-2.5">
                  {improvements.map((improvement: string, index: number) => (
                    <li
                      key={index}
                      className="flex items-start gap-3 p-3 rounded-md bg-muted/20 border border-border/50 text-sm text-foreground"
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold mt-0.5">
                        {index + 1}
                      </span>
                      <p className="leading-relaxed">{improvement}</p>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </motion.div>

          {/* SECTION 6: RESUME INSIGHTS */}
          <motion.div variants={itemVariants}>
            <Card className="border border-border bg-card shadow-sm">
              <CardHeader className="p-5 border-b border-border/60 bg-muted/20">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Code className="h-4 w-4 text-primary" />
                    <CardTitle className="text-base font-semibold text-foreground">Resume Insights</CardTitle>
                  </div>
                  {resumeText && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setIsPreviewOpen(!isPreviewOpen)}
                      className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                    >
                      <Eye className="h-4 w-4" />
                      {isPreviewOpen ? 'Hide Extracted Text' : 'View Extracted Text'}
                      {isPreviewOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </Button>
                  )}
                </div>
                <CardDescription className="text-xs text-muted-foreground">
                  {extractedSkills.length} candidate skills detected in {analyzedFileName || 'your document'}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 space-y-4">
                <div className="flex flex-wrap gap-2">
                  {extractedSkills.map((skill) => (
                    <Badge
                      key={skill.name}
                      variant="secondary"
                      className="gap-1.5 text-xs py-1 px-2.5 bg-primary/5 text-primary hover:bg-primary/10 border border-primary/20 font-medium"
                    >
                      <CircleCheck className="h-3.5 w-3.5" />
                      {skill.name}
                    </Badge>
                  ))}
                  {extractedSkills.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                      No direct skills detected. Upload a detailed resume document.
                    </p>
                  )}
                </div>

                {isPreviewOpen && resumeText && (
                  <div className="pt-3 border-t border-border/50 space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Raw text layer extracted from {fileName}</span>
                      <span>{resumeText.length} characters</span>
                    </div>
                    <div className="max-h-48 overflow-y-auto rounded-md bg-muted/40 p-3.5 border border-border">
                      <pre className="whitespace-pre-wrap text-xs text-muted-foreground font-mono leading-relaxed">
                        {resumeText}
                      </pre>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
}
