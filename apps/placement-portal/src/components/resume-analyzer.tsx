import { useState } from 'react';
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
} from 'lucide-react';
import type { Student } from '@/generated/models/student-model';
import type { PlacementDrive } from '@/generated/models/placement-drive-model';
import { useResumeAnalyzer } from '@/context/resume-analyzer-context';
import { JOB_ROLE_REQUIREMENTS } from '@/lib/resume-analysis-service';

const containerVariants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.06 } },
} as const;

const itemVariants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.25, 0.46, 0.45, 0.94] } },
} as const;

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
    uploadedResumeId,
    fileName,
    storagePath,
    resumeText,
    selectedRole,
    analysisResult,
    isAnalyzing,
    isUploading,
    score,
    uploadResume,
    setTargetRole,
    runAnalysis,
  } = useResumeAnalyzer();

  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // Handle target role change
  const handleRoleChange = async (newRole: string) => {
    await setTargetRole(newRole);
  };

  // Handle file upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadResume(file, student?.id);
  };

  // Explicit analysis trigger — only runs when user clicks "Analyze Resume"
  const analyzeResume = async () => {
    await runAnalysis(student?.id);
    if (onScoreCalculated && score !== null && fileName) {
      onScoreCalculated(score, fileName, selectedRole);
    }
  };

  // Score interpretation category based strictly on calculated score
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
      : [`Focus on learning missing core skills for ${selectedRole}.`];

  const extractedSkills = (analysisResult?.matchedSkills || []).map((s) => ({
    name: s,
    category: 'Technical',
  }));

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" className="space-y-8">
      {/* 1. Header (Standardized with PlaceTrack pages) */}
      <motion.div variants={itemVariants} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">Resume Analyzer</h1>
          <p className="mt-1 text-muted-foreground">AI-powered role-fit and skill-gap analysis</p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Badge variant="outline" className="gap-1.5 px-3 py-1 bg-primary/5 text-primary border-primary/20 text-xs font-medium">
            <Cpu className="h-3.5 w-3.5" />
            AI Role Fit Analysis
          </Badge>
        </div>
      </motion.div>

      {/* 2. SECTION 1 — ANALYZER CONTROL PANEL (Unified 2-Column Card with Standardized Typography) */}
      <motion.div variants={itemVariants}>
        <Card className="overflow-hidden border border-border bg-card shadow-sm">
          <CardHeader className="p-5 border-b border-border/60 bg-muted/20">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <CardTitle className="text-lg font-semibold text-card-foreground">Analyzer Control Panel</CardTitle>
              </div>
              <span className="text-xs text-muted-foreground hidden sm:inline-block">Configure resume & target role</span>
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

                  <div className="flex flex-1 min-h-[145px] sm:min-h-[160px] flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-muted/10 p-5 transition-colors hover:border-primary/50 hover:bg-muted/20">
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      onChange={handleFileUpload}
                      className="hidden"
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
                  <div className="flex items-center gap-2 rounded-md bg-muted/40 px-3 py-2 border border-border">
                    <FileText className="h-4 w-4 text-primary shrink-0" />
                    <span className="text-xs font-medium text-foreground truncate max-w-[200px] sm:max-w-[260px]">
                      {fileName}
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
                    <span className="text-xs text-muted-foreground">11 supported roles</span>
                  </div>

                  <Select value={selectedRole} onValueChange={handleRoleChange}>
                    <SelectTrigger className="h-10 w-full bg-background text-sm">
                      <SelectValue placeholder="Select target role" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(JOB_ROLE_REQUIREMENTS).map(([key, role]) => (
                        <SelectItem key={key} value={key} className="text-sm">
                          {role.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {selectedRole && (
                    <div className="rounded-md bg-muted/30 p-3 space-y-2 border border-border/50">
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {JOB_ROLE_REQUIREMENTS[selectedRole]?.description}
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {JOB_ROLE_REQUIREMENTS[selectedRole]?.requiredSkills.map(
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
                  disabled={!uploadedResumeId || !resumeText || !selectedRole || isAnalyzing}
                  className="w-full gap-2 font-medium shadow-sm mt-2"
                  size="default"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Analyzing Resume...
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

      {/* 3. Conditional: BEFORE ANALYSIS STATE vs ANALYSIS RESULTS */}
      {!analysisResult ? (
        /* BEFORE ANALYSIS STATE (Standardized empty state) */
        <motion.div variants={itemVariants}>
          <Card className="flex min-h-[220px] flex-col items-center justify-center border border-dashed border-border bg-muted/10 p-8 text-center rounded-lg shadow-sm">
            <div className="rounded-full bg-primary/10 p-3">
              <FileSearch className="h-6 w-6 text-primary" />
            </div>
            <h3 className="mt-3 font-display text-lg font-semibold text-foreground">
              {uploadedResumeId ? 'Ready for Analysis' : 'No Analysis Yet'}
            </h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground leading-relaxed">
              {uploadedResumeId
                ? `Your resume "${fileName}" is uploaded. Target role is set to ${selectedRole}. Click "Analyze Resume" above to evaluate your placement readiness score and identify key skill gaps.`
                : `Upload your resume, select a target role, and click "Analyze Resume" to calculate your role-fit score.`}
            </p>
            <div className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground bg-background px-3 py-1.5 rounded-full border border-border/60">
              <TrendingUp className="h-3.5 w-3.5 text-primary" />
              <span>Scores are mathematically weighted based on matched requirements • Zero false positives</span>
            </div>
          </Card>
        </motion.div>
      ) : (
        /* AFTER ANALYSIS RESULTS */
        <div className="space-y-8">
          {/* SECTION 3: TOP RESULT AREA (Analysis Overview - Standardized Typography Hierarchy) */}
          <motion.div variants={itemVariants}>
            <Card className="overflow-hidden border border-border bg-gradient-to-br from-card to-primary/5 shadow-sm min-h-[170px] sm:min-h-[185px] flex items-center">
              <CardContent className="p-6 w-full">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  {/* Left: Role Fit Score (Vertical Centered Layout: Circle on Top, Centered Text Below) */}
                  <div className="md:col-span-4 flex flex-col items-center justify-center text-center h-full border-b md:border-b-0 md:border-r border-border/60 pb-5 md:pb-0 md:pr-6">
                    <div
                      className={cn(
                        'flex h-20 w-20 sm:h-22 sm:w-22 shrink-0 items-center justify-center rounded-full border-[3.5px] border-current shadow-sm mx-auto',
                        getScoreBg(readinessScore),
                        getScoreColor(readinessScore)
                      )}
                    >
                      <span className="font-display text-3xl font-bold tracking-tight">
                        {readinessScore}%
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-col items-center justify-center text-center space-y-0.5 w-full">
                      <span className="text-xs font-medium text-muted-foreground flex items-center justify-center gap-1">
                        <Sparkles className="h-3.5 w-3.5 text-primary" />
                        Role Fit Score
                      </span>
                      <p className={cn('text-base font-semibold tracking-tight', getScoreColor(readinessScore))}>
                        {getScoreMatchLabel(readinessScore)}
                      </p>
                      <p className="text-xs text-muted-foreground font-medium truncate max-w-[200px] mx-auto">
                        {selectedRole}
                      </p>
                    </div>
                  </div>

                  {/* Center: Skill Match Summary & Progress (Vertically Centered) */}
                  <div className="md:col-span-5 flex flex-col justify-center space-y-2.5 border-b md:border-b-0 md:border-r border-border/60 pb-5 md:pb-0 md:px-4">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-foreground">
                        {matchedCount} of {totalCount} Key Skills Matched
                      </span>
                      <span className="font-bold text-primary">{matchedWeight} / {totalWeight}%</span>
                    </div>
                    <Progress value={readinessScore} className="h-2.5 w-full bg-muted" />
                    <p className="text-xs text-muted-foreground leading-normal">
                      Evaluated against requirements for{' '}
                      <span className="font-medium text-foreground">
                        {JOB_ROLE_REQUIREMENTS[selectedRole]?.title || selectedRole}
                      </span>
                    </p>
                  </div>

                  {/* Right: Quick Breakdown (Vertically Centered) */}
                  <div className="md:col-span-3 flex items-center justify-around text-center md:pl-2">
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
                        0
                      </span>
                      <span className="text-xs font-medium text-muted-foreground">Partial</span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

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
                  Skills confirmed in your resume with assigned weight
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
                    No core skills matched yet for {selectedRole}.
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
                  Targeted steps to boost your readiness score for {JOB_ROLE_REQUIREMENTS[selectedRole]?.title || selectedRole}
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

          {/* SECTION 6: RESUME INSIGHTS (Unified Extracted Skills + Collapsible Preview) */}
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
                  {extractedSkills.length} candidate skills detected in your document
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 space-y-4">
                {/* Extracted Skills Cloud */}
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

                {/* Collapsible Resume Text Preview */}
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
