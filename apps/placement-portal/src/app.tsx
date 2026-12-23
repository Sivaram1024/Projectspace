import { sectionMotion, SpatialMotion, ScanLine } from '@/components/ui3d/spatial/SpatialPrimitives';
import { useEffect, useState, useRef } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { Provider as JotaiProvider } from 'jotai';
import { motion, AnimatePresence } from 'framer-motion';
import { queryClient } from '@/lib/query-client';
import { Toaster } from '@/components/ui/sonner';
import { toast } from 'sonner';
import ErrorBoundary from '@/components/system/error-boundary';
import { PersistentLaptopShell } from '@/components/workspace/PersistentLaptopShell';
import { InMemoryDataBanner } from '@/generated/components/in-memory-data-banner';
import { HAS_IN_MEMORY_TABLES, useStudentList, useSkillList, useStudentSkillList, usePlacementDriveList, useNotificationList, useEligibilityCriteriaList, useDriveRequirementList, useDriveApplicationList, useUpdateStudent, useCreateStudentSkill, useUpdateStudentSkill, useDeleteStudentSkill, useCreateDriveApplication, useCreatePlacementDrive, useCreateEligibilityCriteria, useCreateDriveRequirement, useUpdatePlacementDrive, useUpdateEligibilityCriteria, useDeleteDriveRequirement } from '@/generated/hooks';
import { StudentDepartmentKeyToLabel, StudentYearKeyToLabel, StudentRoleKeyToLabel, normalizeDepartment, DEPARTMENTS, type Department, type StudentDepartmentKey, type StudentYearKey } from '@/generated/models/student-model';
import { StudentSkillProficiencyKeyToLabel, type StudentSkillProficiencyKey } from '@/generated/models/student-skill-model';
import { PlacementDriveStatusKeyToLabel, type PlacementDriveStatusKey } from '@/generated/models/placement-drive-model';
import { SkillCategoryKeyToLabel } from '@/generated/models/skill-model';
import { DriveRequirementMinimumProficiencyKeyToLabel, type DriveRequirementMinimumProficiencyKey } from '@/generated/models/drive-requirement-model';
import type { Student } from '@/generated/models/student-model';
import type { Skill } from '@/generated/models/skill-model';
import type { StudentSkill } from '@/generated/models/student-skill-model';
import type { PlacementDrive } from '@/generated/models/placement-drive-model';
import type { Notification } from '@/generated/models/notification-model';
import type { EligibilityCriteria } from '@/generated/models/eligibility-criteria-model';
import type { DriveRequirement } from '@/generated/models/drive-requirement-model';
import type { DriveApplication } from '@/generated/models/drive-application-model';
import { AuthProvider, useAuth } from '@/context/auth-context';
import { ResumeAnalyzerProvider, useResumeAnalyzer } from '@/context/resume-analyzer-context';
import { PlaceTrackLogo } from '@/components/auth/placetrack-logo';
import { PlaceTrackIllustration, EmptyStateIllustration } from '@/components/ui3d/CareerIllustrations';
import { AnimatedMetricCard, AnimatedProgressRing, GlassCard, Responsive3DScene, SpotlightCard, StudioRenderPanel, TiltedCard, TremorAnalyticsBarChart } from '@/components/ui3d/PremiumComponents';
import { DashboardShowcase3D, ReadinessScoreGauge3D } from '@/components/ui3d/DashboardShowcase3D';
import { PortalSectionStage3D } from '@/components/ui3d/spatial/SpatialStage';
import { useMotionAndViewport } from '@/components/ui3d/use-reduced-motion-visibility';
import { getOrCreateStudentProfile, updateStudentProfile } from '@/lib/student-profile-service';
import { getLatestResumeScore, getLatestResumeAnalysis, saveResumeAnalysis, JOB_ROLE_REQUIREMENTS, SUPPORTED_CAREER_ROLES, type ResumeAnalysisRecord, type WeightedSkill } from '@/lib/resume-analysis-service';
import { evaluatePlacementEligibility, type EligibilityResult } from '@/lib/placement-eligibility-service';
import { cn } from '@/lib/utils';
const ASSET_BASE = import.meta.env.BASE_URL;

function hasSupabaseAuthHash(): boolean {
  if (typeof window === 'undefined') return false;
  const rawHash = window.location.hash;
  if (!rawHash || rawHash.startsWith('#/')) return false;
  return /(?:^#|&)(?:access_token|refresh_token|error|error_description|type)=/i.test(rawHash);
}

function getAppRoutePath(): string {
  if (typeof window === 'undefined') return '/';
  const rawHash = window.location.hash;
  if (rawHash.startsWith('#/')) {
    return rawHash.slice(1).split('?')[0].toLowerCase() || '/';
  }
  const path = window.location.pathname.toLowerCase();
  if (path.endsWith('/reset-password')) return '/reset-password';
  if (path.endsWith('/index.html')) return '/';
  return path || '/';
}

function setAppRoutePath(
  targetPath: string,
  state?: Record<string, unknown>,
  replace = false
): void {
  if (typeof window === 'undefined') return;
  if (hasSupabaseAuthHash()) return;
  const normalized = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
  const nextHash = `#${normalized}`;
  if (window.location.hash === nextHash) return;
  try {
    if (replace) {
      window.history.replaceState(state ?? null, '', nextHash);
    } else {
      window.history.pushState(state ?? null, '', nextHash);
    }
  } catch {
    window.location.hash = nextHash;
  }
}

// Student Applied Drives
function StudentAppliedDrives({
  student,
  drives,
  applications,
  eligibilityCriteria,
  isLoading = false,
  onNavigate,
}: {
  student: Student | undefined;
  drives: PlacementDrive[];
  applications: DriveApplication[];
  eligibilityCriteria: EligibilityCriteria[];
  isLoading?: boolean;
  onNavigate?: (view: View) => void;
}) {
  const { user } = useAuth();
  const { analysesByRole } = useResumeAnalyzer();
  const savedRoleChartData = Object.entries(analysesByRole)
    .filter(([, rec]) => rec && rec.status === 'completed')
    .map(([roleKey, rec]) => ({
      name: roleKey.replace(' Engineer', ' Eng').replace(' Developer', ' Dev'),
      score: Number(rec?.score || 0),
    }));
  const studentId = student?.id || user?.id;

  // Filter applications specifically for the active authenticated student
  const myApplications = applications.filter((a: DriveApplication) => {
    return (
      (studentId && a.student?.id === studentId) ||
      (user?.id && a.student?.id === user.id)
    );
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Status mapping
  const statusLabels: Record<string, string> = {
    'StatusKey0': 'Applied',
    'StatusKey1': 'Shortlisted',
    'StatusKey2': 'Interview Scheduled',
    'StatusKey3': 'Selected',
    'StatusKey4': 'Rejected',
    'StatusKey5': 'Withdrawn',
  };

  const getStatusBadgeStyle = (statusKey: string) => {
    switch (statusKey) {
      case 'StatusKey3': return 'bg-primary text-primary-foreground'; // Selected
      case 'StatusKey1': return 'bg-accent text-accent-foreground'; // Shortlisted
      case 'StatusKey2': return 'bg-secondary text-secondary-foreground'; // Interview Scheduled
      case 'StatusKey4': return 'bg-destructive text-destructive-foreground'; // Rejected
      case 'StatusKey5': return 'bg-muted text-muted-foreground border border-border'; // Withdrawn
      default: return 'bg-primary/10 text-primary border border-primary/20'; // Applied
    }
  };

  const getStatusIcon = (statusKey: string) => {
    switch (statusKey) {
      case 'StatusKey3': return <CheckCircle className="h-4 w-4" />;
      case 'StatusKey1': return <Star className="h-4 w-4" />;
      case 'StatusKey2': return <Calendar className="h-4 w-4" />;
      case 'StatusKey4': return <XCircle className="h-4 w-4" />;
      default: return <CircleCheck className="h-4 w-4" />;
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 md:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-36 w-full rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  // Filter applications
  const filteredApplications = myApplications.filter((app: DriveApplication) => {
    const drive = drives.find((d: PlacementDrive) => d.id === app.placementDrive?.id);
    const query = searchQuery.toLowerCase().trim();

    // Status filter
    if (statusFilter !== 'all' && app.statusKey !== statusFilter) return false;

    // Search filter
    if (!query) return true;
    const companyName = (drive?.companyName || app.placementDrive?.companyName || '').toLowerCase();
    const jobRole = (drive?.jobRole || '').toLowerCase();
    return companyName.includes(query) || jobRole.includes(query);
  });

  // Sort by application date (most recent first)
  const sortedApplications = [...filteredApplications].sort((a: DriveApplication, b: DriveApplication) => {
    const dateA = a.appliedAt ? new Date(a.appliedAt).getTime() : 0;
    const dateB = b.appliedAt ? new Date(b.appliedAt).getTime() : 0;
    return dateB - dateA;
  });

  // Stats
  const totalApplications = myApplications.length;
  const selectedCount = myApplications.filter((a: DriveApplication) => a.statusKey === 'StatusKey3').length;
  const shortlistedCount = myApplications.filter((a: DriveApplication) => a.statusKey === 'StatusKey1' || a.statusKey === 'StatusKey2').length;
  const pendingCount = myApplications.filter((a: DriveApplication) => a.statusKey === 'StatusKey0' || !a.statusKey).length;

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" className="space-y-8">
      <motion.div variants={itemVariants} className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">Applied Drives</h1>
          <p className="mt-1 text-muted-foreground">Track all your placement applications and official statuses in real-time</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="px-3 py-1.5 gap-2 text-xs font-medium">
            <Briefcase className="h-3.5 w-3.5 text-primary" />
            <span>{totalApplications} Active Applications</span>
          </Badge>
        </div>
      </motion.div>

      <motion.div variants={itemVariants}>
        <PortalSectionStage3D
          variant="applied"
          eyebrow="Application Milestones"
          title="Career Progress Pipeline"
          subtitle="Live tracking of your submitted campus applications and status updates"
          heightClass="h-36 sm:h-40"
        />
      </motion.div>

      {/* Stats Cards */}
      <motion.div variants={itemVariants} className="grid gap-4 md:grid-cols-4">
        <AnimatedMetricCard icon={Briefcase} value={totalApplications} label="Total Applications" tone="indigo" />
        <AnimatedMetricCard icon={CheckCircle} value={selectedCount} label="Selected" tone="emerald" />
        <AnimatedMetricCard icon={Star} value={shortlistedCount} label="Shortlisted / Interview" tone="cyan" />
        <AnimatedMetricCard icon={CircleCheck} value={pendingCount} label="Pending Review" tone="amber" />
      </motion.div>

      {/* Filters */}
      <motion.div variants={itemVariants} className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by company or role..."
            className="pl-9"
            value={searchQuery}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value)}
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="StatusKey0">Applied</SelectItem>
            <SelectItem value="StatusKey1">Shortlisted</SelectItem>
            <SelectItem value="StatusKey2">Interview Scheduled</SelectItem>
            <SelectItem value="StatusKey3">Selected</SelectItem>
            <SelectItem value="StatusKey4">Rejected</SelectItem>
            <SelectItem value="StatusKey5">Withdrawn</SelectItem>
          </SelectContent>
        </Select>
      </motion.div>

      {/* Applications List */}
      <motion.div variants={itemVariants}>
        <Card>
          <CardContent className="p-6">
            <div className="space-y-4">
              {sortedApplications.map((application: DriveApplication) => {
                const drive = drives.find((d: PlacementDrive) => d.id === application.placementDrive?.id);
                const criteria = eligibilityCriteria.find((c: EligibilityCriteria) => c.placementDrive?.id === drive?.id);

                return (
                  <div
                    key={application.id}
                    className="pt-3d-card rounded-2xl p-5 sm:p-6"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      {/* Drive Info */}
                      <div className="flex items-start gap-4 min-w-0 flex-1">
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FFE1A4] via-[#F0C671] to-[#C39340] text-[#090B0F] shadow-md shadow-black/35">
                          <Building2 className="h-7 w-7" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-display text-lg font-semibold text-card-foreground truncate">
                            {drive?.companyName || application.placementDrive?.companyName || 'Campus Recruitment Drive'}
                          </h3>
                          <p className="text-sm font-medium text-primary truncate">
                            {drive?.jobRole || 'Placement Role'}
                          </p>
                          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
                            {drive?.packageLPA && (
                              <div className="flex items-center gap-1.5">
                                <IndianRupee className="h-3.5 w-3.5" />
                                <span>{drive.packageLPA} LPA</span>
                              </div>
                            )}
                            {drive?.location && (
                              <div className="flex items-center gap-1.5">
                                <MapPin className="h-3.5 w-3.5" />
                                <span>{drive.location}</span>
                              </div>
                            )}
                            {drive?.driveDate && (
                              <div className="flex items-center gap-1.5">
                                <Calendar className="h-3.5 w-3.5" />
                                <span>Drive: {new Date(drive.driveDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Status & Applied Date */}
                      <div className="flex flex-col items-start gap-3 lg:items-end lg:text-right">
                        <Badge className={cn('gap-1.5 px-3 py-1.5', getStatusBadgeStyle(application.statusKey))}>
                          {getStatusIcon(application.statusKey)}
                          {statusLabels[application.statusKey] || 'Applied'}
                        </Badge>
                        <div className="text-sm text-muted-foreground">
                          <p>Applied on: <span className="font-medium text-card-foreground">{application.appliedAt ? new Date(application.appliedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Date unknown'}</span></p>
                        </div>
                      </div>
                    </div>

                    {/* Recruitment Journey Timeline (Strictly reflects actual DB statusKey) */}
                    {application.statusKey !== 'StatusKey4' && application.statusKey !== 'StatusKey5' && (() => {
                      const stageIdx =
                        application.statusKey === 'StatusKey3' ? 3 :
                          application.statusKey === 'StatusKey2' ? 2 :
                            application.statusKey === 'StatusKey1' ? 1 : 0;
                      const stages = ['Applied', 'Shortlisted', 'Interview', 'Selected'];
                      return (
                        <div className="mt-5 rounded-xl bg-[#090B0F] border border-[#F3F5F8]/12 px-4 py-3">
                          <div className="grid grid-cols-4 gap-2 relative">
                            {stages.map((stage, idx) => {
                              const completed = idx <= stageIdx;
                              const isCurrent = idx === stageIdx;
                              return (
                                <div key={stage} className="flex flex-col items-center text-center relative">
                                  <div
                                    className={cn(
                                      'h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-all',
                                      completed
                                        ? 'bg-gradient-to-br from-[#FFE1A4] via-[#F0C671] to-[#C39340] border-[#FFE1A4] text-[#090B0F] shadow-sm'
                                        : 'bg-[#151920] border-[#F3F5F8]/15 text-muted-foreground',
                                      isCurrent && 'ring-4 ring-[#F0C671]/25'
                                    )}
                                  >
                                    {completed ? <CheckCircle className="h-3.5 w-3.5" /> : idx + 1}
                                  </div>
                                  <span className={cn('mt-1.5 text-[11px] font-medium', completed ? 'text-foreground' : 'text-muted-foreground')}>
                                    {stage}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Additional Drive Details */}
                    <div className="mt-4 pt-4 border-t border-border">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
                        <div>
                          <p className="text-muted-foreground">Drive Status</p>
                          <p className="font-medium text-card-foreground">{drive?.statusKey ? PlacementDriveStatusKeyToLabel[drive.statusKey] : 'Active'}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Openings</p>
                          <p className="font-medium text-card-foreground">{drive?.openings || 'Not specified'} positions</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Min CGPA Required</p>
                          <p className="font-medium text-card-foreground">{criteria?.minimumCGPA ? criteria.minimumCGPA.toFixed(1) : 'None'}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Application Deadline</p>
                          <p className="font-medium text-card-foreground">{drive?.applicationDeadline ? new Date(drive.applicationDeadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Open'}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {sortedApplications.length === 0 && (
                <EmptyStateIllustration
                  concept="recruitment"
                  imageSrc={`${ASSET_BASE}assets/3d/placement-kit-3d.jpg`}
                  title={searchQuery || statusFilter !== 'all' ? 'No matching applications found' : 'No drives applied yet'}
                  description={
                    searchQuery || statusFilter !== 'all'
                      ? 'Try adjusting your search query or status filter to see other applications.'
                      : 'Explore active campus recruitment drives, verify your academic eligibility and skills match, and submit your application.'
                  }
                  action={
                    searchQuery || statusFilter !== 'all' ? (
                      <Button variant="outline" onClick={() => { setSearchQuery(''); setStatusFilter('all'); }}>
                        Clear Filters
                      </Button>
                    ) : onNavigate ? (
                      <Button className="gap-2 pt-gradient-primary border-0" onClick={() => onNavigate('student-drives')}>
                        <Building2 className="h-4 w-4" /> Explore Placement Drives
                      </Button>
                    ) : undefined
                  }
                />
              )}
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  );
}

import { SidebarProvider, SidebarTrigger, Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import {
  LayoutDashboard, User, Briefcase, TrendingUp, Bell, Users, BarChart3, Settings, GraduationCap, CheckCircle, AlertTriangle, XCircle, Sparkles, Building2, Calendar, IndianRupee, Code, FileText, Target, Plus, Search, ChevronRight, ChevronDown, ChevronUp, Award, BookOpen, Lightbulb, ArrowUpRight, Trash2, Upload, FileSearch, Zap, CircleCheck, CircleX, CheckCircle2, Star, Cpu, LogOut, Shield, UserCircle, Lock, Loader2, Phone, History, RotateCcw
} from 'lucide-react';
import { FileUser, MapPin } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { StudentResumeAnalyzer } from '@/components/resume-analyzer';
import { AdminManageDrives } from '@/components/admin-manage-drives';
import { LoginPortal } from '@/components/auth/login-portal';
import { ResetPasswordPage } from '@/components/auth/reset-password-page';

type View = 'student-dashboard' | 'student-profile' | 'student-drives' | 'student-skills' | 'student-resume-analyzer' | 'student-applied-drives' | 'student-notifications' |
  'admin-dashboard' | 'admin-drives' | 'admin-students' | 'admin-analytics' | 'admin-notifications' | 'admin-settings';

type UserRole = 'student' | 'admin';

const containerVariants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.08 } },
} as const;

const itemVariants = sectionMotion;

function getReadinessStatus(score: number, hasAnalysis: boolean = true) {
  if (!hasAnalysis) return { label: 'Not Analyzed Yet', color: 'bg-muted text-muted-foreground font-medium' };
  if (score >= 80) return { label: 'High Readiness', color: 'bg-primary text-primary-foreground' };
  if (score >= 60) return { label: 'Moderate Readiness', color: 'bg-accent text-accent-foreground' };
  if (score >= 40) return { label: 'Developing', color: 'bg-secondary text-secondary-foreground' };
  return { label: 'Needs Focus', color: 'bg-destructive text-destructive-foreground' };
}

// Sidebar Navigation
function AppSidebar({ role, currentView, onNavigate }: { role: UserRole; currentView: View; onNavigate: (view: View) => void }) {
  const { reducedMotion } = useMotionAndViewport();
  const studentNavItems = [
    { title: 'Dashboard', view: 'student-dashboard' as View, icon: LayoutDashboard },
    { title: 'My Profile', view: 'student-profile' as View, icon: User },
    { title: 'Placement Drives', view: 'student-drives' as View, icon: Briefcase },
    { title: 'Skill Analysis', view: 'student-skills' as View, icon: TrendingUp },
    { title: 'Resume Analyzer', view: 'student-resume-analyzer' as View, icon: FileSearch },
    { title: 'Applied Drives', view: 'student-applied-drives' as View, icon: FileUser },
    { title: 'Notifications', view: 'student-notifications' as View, icon: Bell },
  ];
  const adminNavItems = [
    { title: 'Dashboard', view: 'admin-dashboard' as View, icon: LayoutDashboard },
    { title: 'Manage Drives', view: 'admin-drives' as View, icon: Briefcase },
    { title: 'Students', view: 'admin-students' as View, icon: Users },
    { title: 'Analytics', view: 'admin-analytics' as View, icon: BarChart3 },
    { title: 'Notifications', view: 'admin-notifications' as View, icon: Bell },
    { title: 'Settings', view: 'admin-settings' as View, icon: Settings },
  ];
  const navItems = role === 'admin' ? adminNavItems : studentNavItems;

  return (
    <Sidebar className="border-r border-sidebar-border bg-sidebar text-sidebar-foreground shadow-xl">
      <SidebarHeader className="border-b border-sidebar-border px-5 py-4 bg-gradient-to-br from-[#0C0E12] via-[#181D25] to-[#0C0E12]">
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            onNavigate(role === 'admin' ? 'admin-dashboard' : 'student-dashboard');
          }}
          className="flex flex-col items-start gap-1 text-left transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F0C671] rounded-lg p-1"
        >
          <PlaceTrackLogo variant="light" size="sm" />
          <span className="pl-11 text-[11px] font-medium tracking-wide text-[#F0C671]/90">
            {role === 'admin' ? 'Admin Control Portal' : 'Student Career Portal'}
          </span>
        </button>
      </SidebarHeader>
      <SidebarContent className="px-3 py-4">
        <SidebarGroup>
          <SidebarGroupLabel className="px-3 text-[10px] font-semibold uppercase tracking-widest text-[#B2B9C5]">
            Workspace Navigation
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="mt-2 space-y-1.5">
              {navItems.map((item) => {
                const isActive = currentView === item.view;
                return (
                  <SidebarMenuItem key={item.view}>
                    <SidebarMenuButton
                      aria-current={isActive ? 'page' : undefined}
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(item.view);
                      }}
                      className={cn(
                        'relative w-full justify-start gap-3 rounded-xl px-3.5 py-2.5 font-medium transition-all duration-200 overflow-hidden',
                        isActive
                          ? 'text-[#090B0F] shadow-lg shadow-black/35 font-semibold'
                          : 'text-[#F3F5F8]/78 hover:bg-[#F3F5F8]/6 hover:text-[#FFE1A4] hover:translate-x-0.5'
                      )}
                    >
                      {isActive && (
                        <motion.span
                          layoutId={reducedMotion ? undefined : 'sidebar-active-pill'}
                          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                          className="absolute inset-0 rounded-xl pt-gradient-primary"
                          aria-hidden="true"
                        />
                      )}
                      <item.icon className={cn('relative z-10 h-[18px] w-[18px]', isActive ? 'text-[#090B0F]' : 'text-[#F0C671]')} />
                      <span className="relative z-10">{item.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}

// Student Dashboard
function StudentDashboard({
  student,
  drives,
  studentSkills,
  notifications,
  skills,
  eligibilityCriteria,
  driveRequirements,
  applications,
  onNavigate,
  selectedTargetRole = 'Software Engineer',
  onSelectTargetRole,
  latestAnalysis = null,
  isAnalysisLoading = false,
}: {
  student: Student | undefined;
  drives: PlacementDrive[];
  studentSkills: StudentSkill[];
  notifications: Notification[];
  skills: Skill[];
  eligibilityCriteria: EligibilityCriteria[];
  driveRequirements: DriveRequirement[];
  applications: DriveApplication[];
  onNavigate: (view: View) => void;
  selectedTargetRole?: string;
  onSelectTargetRole?: (role: string) => void;
  latestAnalysis?: ResumeAnalysisRecord | null;
  isAnalysisLoading?: boolean;
}) {
  const { user } = useAuth();
  const { analysesByRole } = useResumeAnalyzer();
  const savedRoleChartData = Object.entries(analysesByRole)
    .filter(([, rec]) => rec && rec.status === 'completed')
    .map(([roleKey, rec]) => ({
      name: roleKey.replace(' Engineer', ' Eng').replace(' Developer', ' Dev'),
      score: Number(rec?.score || 0),
    }));
  const hasAnalysis = Boolean(latestAnalysis && latestAnalysis.status === 'completed');
  const readinessScore = hasAnalysis ? (latestAnalysis?.score || 0) : 0;
  const status = getReadinessStatus(readinessScore, hasAnalysis);
  const mySkills = studentSkills.filter(
    (ss: StudentSkill) => ss.student?.id === student?.id || (user?.id && ss.student?.id === user.id)
  );
  const activeDrives = drives.filter((d: PlacementDrive) => d.statusKey === 'StatusKey1');
  const upcomingDrives = drives.filter((d: PlacementDrive) => d.statusKey === 'StatusKey0');
  const allActive = [...activeDrives, ...upcomingDrives].slice(0, 5);
  // Comprehensive eligibility check function
  const checkDriveEligibility = (drive: PlacementDrive) => {
    if (!student) return { eligible: false, reasons: ['Not logged in'] };
    const reasons: string[] = [];
    const criteria = eligibilityCriteria.find((c: EligibilityCriteria) => c.placementDrive?.id === drive.id);

    if (criteria) {
      // Check CGPA
      if (student.cGPA < criteria.minimumCGPA) {
        reasons.push(`CGPA ${student.cGPA} below ${criteria.minimumCGPA}`);
      }
      // Check Department
      const studentDept = StudentDepartmentKeyToLabel[student.departmentKey] || 'Computer Science';
      if (criteria.allowedDepartments !== 'All') {
        const allowedList = criteria.allowedDepartments.split(',').map((d: string) => normalizeDepartment(d.trim()));
        if (!allowedList.includes(studentDept) && !criteria.allowedDepartments.includes(studentDept)) {
          reasons.push('Department not eligible');
        }
      }
      // Check Year
      if (criteria.allowedYears && criteria.allowedYears !== 'All') {
        const studentYear = StudentYearKeyToLabel[student.yearKey];
        if (!criteria.allowedYears.includes(studentYear)) {
          reasons.push(`${studentYear} not allowed`);
        }
      }
    }

    // Check required mandatory skills
    const requiredSkills = driveRequirements
      .filter((r: DriveRequirement) => r.placementDrive?.id === drive.id && r.isMandatory)
      .map((r: DriveRequirement) => r.skill?.id);
    const mySkillIds = new Set(mySkills.map((ss: StudentSkill) => ss.skill?.id));
    const missingMandatorySkills = requiredSkills.filter((skillId) => skillId && !mySkillIds.has(skillId));
    if (missingMandatorySkills.length > 0) {
      const missingNames = missingMandatorySkills
        .map((skillId) => skills.find((s: Skill) => s.id === skillId)?.name1)
        .filter(Boolean);
      if (missingNames.length > 0) {
        reasons.push(`Missing: ${missingNames.slice(0, 2).join(', ')}${missingNames.length > 2 ? '...' : ''}`);
      }
    }

    return { eligible: reasons.length === 0, reasons };
  };

  const eligibleDrives = allActive.filter((drive: PlacementDrive) => {
    return checkDriveEligibility(drive).eligible;
  });
  const myApplicationIds = applications.filter((a: DriveApplication) => a.student?.id === student?.id).map((a: DriveApplication) => a.placementDrive?.id);
  const unreadNotifications = notifications.filter((n: Notification) => !n.isRead && (!n.student || n.student.id === student?.id));

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" className="space-y-8">
      {/* CalmCore-inspired 5-Object PlaceTrack 3D Hero Stage */}
      <motion.div variants={itemVariants}>
        <DashboardShowcase3D
          metrics={{
            studentName: student?.name1?.split(' ')[0] || 'Student',
            selectedRole: selectedTargetRole,
            readinessScore,
            hasAnalysis,
            analyzedFileName: latestAnalysis?.file_name || null,
            analyzedRolesCount: savedRoleChartData.length,
            totalRolesCount: SUPPORTED_CAREER_ROLES.length,
            eligibleDrivesCount: eligibleDrives.length,
            totalActiveDrivesCount: allActive.length,
            applicationsCount: myApplicationIds.length,
            skillsCount: mySkills.length,
            matchedSkillsCount: hasAnalysis ? (latestAnalysis?.skills?.length || 0) : 0,
            missingSkillsCount: hasAnalysis ? (latestAnalysis?.missing_skills?.length || 0) : 0,
          }}
          onNavigate={onNavigate}
        />
      </motion.div>

      {/* Bento Analytics Row */}
      <motion.div variants={itemVariants} className="grid gap-6 lg:grid-cols-12">
        <SpotlightCard className="lg:col-span-7 overflow-hidden">
          <div className="p-6 sm:p-7 h-full flex flex-col justify-between">
            {isAnalysisLoading ? (
              <div className="space-y-4 py-2">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-6 w-48" />
                  <Skeleton className="h-9 w-52" />
                </div>
                <Skeleton className="h-16 w-32 mt-4" />
                <Skeleton className="h-4 w-full mt-4" />
                <Skeleton className="h-4 w-72 mt-2" />
              </div>
            ) : (
              <div className="flex flex-col gap-6 h-full justify-between">
                <div className="flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F0C671]/15 text-[#F0C671]">
                      <Sparkles className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="font-display text-lg font-semibold text-[#F3F5F8]">Placement Readiness Score</h2>
                      <p className="text-xs text-[#B2B9C5]">Select a career role to view saved analysis results</p>
                    </div>
                  </div>
                  {onSelectTargetRole && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-[#B2B9C5] whitespace-nowrap">Target Role:</span>
                      <Select value={selectedTargetRole} onValueChange={onSelectTargetRole}>
                        <SelectTrigger className="h-9 w-full sm:w-64 bg-[#090B0F] text-[#F3F5F8] border-[#F3F5F8]/14">
                          <SelectValue placeholder="Select role" />
                        </SelectTrigger>
                        <SelectContent>
                          {SUPPORTED_CAREER_ROLES.map((roleKey) => (
                            <SelectItem key={roleKey} value={roleKey}>
                              {roleKey}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-6">
                  <ReadinessScoreGauge3D
                    score={readinessScore}
                    hasAnalysis={hasAnalysis}
                    size={128}
                  />
                  <div className="flex-1 space-y-3">
                    <Progress value={hasAnalysis ? readinessScore : 0} className="h-3" />
                    <p className="text-sm text-[#B2B9C5] leading-relaxed">
                      {hasAnalysis
                        ? `Latest AI analysis for ${selectedTargetRole} • ${latestAnalysis?.file_name || 'Uploaded Resume'} ${latestAnalysis?.analyzed_at ? `(${new Date(latestAnalysis.analyzed_at).toLocaleDateString()})` : ''}`
                        : `Not analyzed yet for ${selectedTargetRole}. Upload a resume in the Resume Analyzer to evaluate your score.`}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </SpotlightCard>

        {/* Saved Role Comparison Bento Card */}
        <SpotlightCard className="lg:col-span-5 overflow-hidden">
          <div className="p-6 sm:p-7 h-full flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="font-display text-base font-semibold text-[#F3F5F8]">Role Readiness Analytics</h3>
                <p className="text-xs text-[#B2B9C5]">Saved Supabase scores across analyzed roles</p>
              </div>
              <Badge variant="outline" className="text-xs font-medium bg-[#151920] text-[#FFE1A4] border-[#F0C671]/35">
                {savedRoleChartData.length} / {SUPPORTED_CAREER_ROLES.length} Roles
              </Badge>
            </div>
            {savedRoleChartData.length > 0 ? (
              <TremorAnalyticsBarChart data={savedRoleChartData} height={165} />
            ) : (
              <TiltedCard className="flex-1 flex flex-col items-center justify-center py-2 text-center">
                <PlaceTrackIllustration concept="analytics" className="w-40 h-28 pt-float-gentle" />
                <p className="mt-2 text-xs text-[#B2B9C5] max-w-[260px]">
                  Analyze your resume for one or more roles to compare real readiness scores here.
                </p>
              </TiltedCard>
            )}
          </div>
        </SpotlightCard>
      </motion.div>

      <motion.div variants={itemVariants} className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <AnimatedMetricCard icon={Target} value={eligibleDrives.length} label="Eligible Drives" sublabel={`Out of ${allActive.length} active`} tone="gold" onClick={() => onNavigate('student-drives')} />
        <AnimatedMetricCard icon={Briefcase} value={myApplicationIds.length} label="Applications" sublabel="Submitted" tone="cyan" onClick={() => onNavigate('student-applied-drives')} />
        <AnimatedMetricCard icon={Code} value={mySkills.length} label="Skills Added" sublabel="Keep improving" tone="emerald" onClick={() => onNavigate('student-profile')} />
        <AnimatedMetricCard icon={Bell} value={unreadNotifications.length} label="Unread Alerts" sublabel="Stay updated" tone="rose" onClick={() => onNavigate('student-notifications')} />
      </motion.div>

      <div className="grid gap-6 lg:grid-cols-2">
        <motion.div variants={itemVariants}>
          <Card className="pt-3d-card rounded-2xl">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-lg">Upcoming Drives</CardTitle>
                <CardDescription>Browse placement opportunities</CardDescription>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={(e) => { e.preventDefault(); onNavigate('student-drives'); }}>View All</Button>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {allActive.slice(0, 4).map((drive: PlacementDrive) => {
                  const eligibility = checkDriveEligibility(drive);
                  const isEligible = eligibility.eligible;
                  return (
                    <div
                      key={drive.id}
                      className={cn(
                        'rounded-xl border p-5 bg-[#090B0F]/80 transition-colors hover:bg-[#242933]',
                        isEligible
                          ? 'border-[#F0C671]/35 hover:border-[#F0C671]/60'
                          : 'border-destructive/30 hover:border-destructive/55'
                      )}
                    >
                      <div className="flex items-start gap-4">
                        <div
                          className={cn(
                            'flex h-14 w-14 shrink-0 items-center justify-center rounded-xl shadow-sm',
                            isEligible ? 'bg-[#F0C671]/14' : 'bg-destructive/12'
                          )}
                        >
                          <Building2 className={cn('h-7 w-7', isEligible ? 'text-[#F0C671]' : 'text-destructive')} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <h4 className="font-display text-base font-semibold leading-tight text-[#F3F5F8]">
                                {drive.companyName}
                              </h4>
                              <p className="mt-1 text-sm text-[#B2B9C5] leading-snug">
                                {drive.jobRole}
                              </p>
                            </div>
                            <Badge
                              className={cn(
                                'shrink-0 px-3 py-1 border-0',
                                isEligible
                                  ? 'pt-gradient-primary'
                                  : 'bg-destructive text-destructive-foreground'
                              )}
                            >
                              {isEligible ? 'Eligible' : 'Not Eligible'}
                            </Badge>
                          </div>
                          {!isEligible && eligibility.reasons.length > 0 && (
                            <p className="mt-2 text-xs text-destructive leading-snug">
                              {eligibility.reasons[0]}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="mt-4 flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-[#B2B9C5]" />
                        <span className="text-sm text-[#B2B9C5]">
                          {drive.driveDate ? new Date(drive.driveDate).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }) : 'Date TBD'}
                        </span>
                      </div>
                    </div>
                  );
                })}
                {allActive.length === 0 && (
                  <p className="py-8 text-center text-sm text-[#B2B9C5]">No upcoming drives available</p>
                )}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={itemVariants}>
          <Card className="pt-3d-card rounded-2xl h-full">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-lg">Recent Notifications</CardTitle>
                <CardDescription>Stay informed about updates</CardDescription>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={(e) => { e.preventDefault(); onNavigate('student-notifications'); }}>View All</Button>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {unreadNotifications.slice(0, 3).map((n: Notification) => (
                  <div key={n.id} className="flex items-start gap-3 rounded-xl border border-[#F3F5F8]/12 bg-[#090B0F]/80 p-4 transition-colors hover:bg-[#242933]">
                    <div className="mt-0.5 rounded-full bg-[#F0C671]/15 p-2"><Bell className="h-4 w-4 text-[#F0C671]" /></div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-[#F3F5F8]">{n.title}</p>
                      <p className="mt-1 text-xs text-[#B2B9C5]">{n.createdAt ? new Date(n.createdAt).toLocaleDateString() : 'Recently'}</p>
                    </div>
                  </div>
                ))}
                {unreadNotifications.length === 0 && <p className="py-6 text-center text-sm text-[#B2B9C5]">No unread notifications</p>}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </motion.div>
  );
}

// Student Profile
function StudentProfile({
  student,
  studentSkills,
  skills,
  skillsLoading = false,
  skillsError = null,
  onRetrySkills,
  onProfileUpdated,
  onNavigate,
}: {
  student: Student | undefined;
  studentSkills: StudentSkill[];
  skills: Skill[];
  skillsLoading?: boolean;
  skillsError?: unknown;
  onRetrySkills?: () => void;
  onProfileUpdated?: (updated: Student) => void;
  onNavigate?: (view: View) => void;
}) {
  const { user } = useAuth();
  const { analysesByRole } = useResumeAnalyzer();
  const savedRoleChartData = Object.entries(analysesByRole)
    .filter(([, rec]) => rec && rec.status === 'completed')
    .map(([roleKey, rec]) => ({
      name: roleKey.replace(' Engineer', ' Eng').replace(' Developer', ' Dev'),
      score: Number(rec?.score || 0),
    }));
  const { fileName, selectedRole, activeRoleRecord } = useResumeAnalyzer();
  const hasAnalysis = Boolean(activeRoleRecord && activeRoleRecord.status === 'completed');
  const score = hasAnalysis ? Number(activeRoleRecord?.score || 0) : null;
  const profileResumeName = activeRoleRecord?.file_name || fileName || 'No resume uploaded';
  const mySkills = studentSkills.filter(
    (ss: StudentSkill) => ss.student?.id === student?.id || (user?.id && ss.student?.id === user.id)
  );
  const [isAddingSkill, setIsAddingSkill] = useState(false);
  const [selectedSkillId, setSelectedSkillId] = useState('');
  const [selectedProficiency, setSelectedProficiency] = useState<StudentSkillProficiencyKey>('ProficiencyKey1');
  const [isSaving, setIsSaving] = useState(false);
  const isSubmittingSkillRef = useRef(false);

  // Controlled form state for student profile (Authoritative academic classification: Department)
  const [name1, setName1] = useState(student?.name1 || '');
  const [rollNumber, setRollNumber] = useState(student?.rollNumber || '');
  const [cGPA, setCGPA] = useState(student?.cGPA !== undefined && student?.cGPA > 0 ? student.cGPA.toString() : '');
  const [phoneNumber, setPhoneNumber] = useState(student?.phoneNumber || '');
  const [departmentKey, setDepartmentKey] = useState<StudentDepartmentKey>(student?.departmentKey || 'DepartmentKey0');
  const [yearKey, setYearKey] = useState<StudentYearKey>(student?.yearKey || 'YearKey3');

  const createSkill = useCreateStudentSkill();
  const updateSkill = useUpdateStudentSkill();
  const deleteSkill = useDeleteStudentSkill();
  const [editingSkillId, setEditingSkillId] = useState<string | null>(null);
  const [deletingSkillId, setDeletingSkillId] = useState<string | null>(null);
  const [isAddingSkillLoading, setIsAddingSkillLoading] = useState(false);
  const [customSkillName, setCustomSkillName] = useState('');
  const [isCustomSkill, setIsCustomSkill] = useState(false);

  // Sync state whenever student record is updated or refetched from backend
  useEffect(() => {
    if (student) {
      setName1(student.name1 || '');
      setRollNumber(student.rollNumber || '');
      setCGPA(student.cGPA !== undefined && student.cGPA > 0 ? student.cGPA.toString() : '');
      setPhoneNumber(student.phoneNumber || '');
      if (student.departmentKey) setDepartmentKey(student.departmentKey);
      if (student.yearKey) setYearKey(student.yearKey);
    }
  }, [student]);

  // Dynamic Profile Completion calculation based strictly on active required profile fields
  const calculateProfileCompletion = () => {
    let completed = 0;
    if (name1?.trim()) completed += 15;
    if (rollNumber?.trim()) completed += 15;
    if (user?.email || student?.email) completed += 15;
    if (phoneNumber?.trim()) completed += 15;
    if (cGPA && parseFloat(cGPA) > 0) completed += 15;
    if (departmentKey) completed += 15;
    if (yearKey) completed += 10;
    return Math.min(100, completed);
  };

  const profileCompletion = calculateProfileCompletion();

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name1.trim()) {
      toast.error('Full Name is required');
      return;
    }
    const numCgpa = parseFloat(cGPA) || 0.0;
    if (isNaN(numCgpa) || numCgpa < 0 || numCgpa > 10) {
      toast.error('Please enter a valid CGPA between 0.0 and 10.0');
      return;
    }

    setIsSaving(true);
    try {
      if (user) {
        const updated = await updateStudentProfile(user, {
          name1: name1.trim(),
          rollNumber: rollNumber.trim(),
          cGPA: numCgpa,
          phoneNumber: phoneNumber.trim(),
          departmentKey,
          yearKey,
        });
        if (onProfileUpdated) {
          onProfileUpdated(updated);
        }
      }
      toast.success('Profile updated successfully in Supabase!');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update profile. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const mySkillIds = new Set(mySkills.map((ss: StudentSkill) => ss.skill?.id));
  const mySkillNamesNormalized = new Set(
    mySkills.map((ss: StudentSkill) => (ss.skill?.name1 || '').trim().toLowerCase()).filter(Boolean)
  );
  const availableSkills = skills.filter(
    (s: Skill) => !mySkillIds.has(s.id) && !mySkillNamesNormalized.has((s.name1 || '').trim().toLowerCase())
  );

  const handleAddSkill = async () => {
    if (!student || isSubmittingSkillRef.current || isAddingSkillLoading) return;
    const finalSkillName = (
      isCustomSkill ? customSkillName : (skills.find((s: Skill) => s.id === selectedSkillId)?.name1 || '')
    ).trim();

    if (!finalSkillName) {
      toast.error('Please select or enter a skill name');
      return;
    }
    const alreadyExists = mySkills.some(
      (s) => (s.skill?.name1 || '').trim().toLowerCase() === finalSkillName.toLowerCase()
    );
    if (alreadyExists) {
      toast.error(`Skill "${finalSkillName}" is already in your profile`);
      return;
    }

    isSubmittingSkillRef.current = true;
    setIsAddingSkillLoading(true);
    try {
      await createSkill.mutateAsync({
        studentSkillName: `${student.name1} - ${finalSkillName}`,
        student: { id: student.id, name1: student.name1 },
        skill: { id: selectedSkillId || finalSkillName.toLowerCase().replace(/\s+/g, '-'), name1: finalSkillName },
        proficiencyKey: selectedProficiency,
        verified: false,
      });
      toast.success('Skill added successfully.');
      setIsAddingSkill(false);
      setSelectedSkillId('');
      setCustomSkillName('');
      setIsCustomSkill(false);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to save your skill. Please try again.');
    } finally {
      isSubmittingSkillRef.current = false;
      setIsAddingSkillLoading(false);
    }
  };

  const handleUpdateProficiency = async (skillId: string, newProf: StudentSkillProficiencyKey) => {
    setEditingSkillId(skillId);
    try {
      await updateSkill.mutateAsync({
        id: skillId,
        changedFields: { proficiencyKey: newProf },
      });
      toast.success('Skill proficiency updated.');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to update skill proficiency. Please try again.');
    } finally {
      setEditingSkillId(null);
    }
  };

  const handleDeleteSkill = async (skillId: string, _skillName: string) => {
    setDeletingSkillId(skillId);
    try {
      await deleteSkill.mutateAsync(skillId);
      toast.success('Skill removed successfully.');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to remove skill. Please try again.');
    } finally {
      setDeletingSkillId(null);
    }
  };

  const currentDepartmentLabel = StudentDepartmentKeyToLabel[departmentKey] || 'Computer Science';

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" className="space-y-8">
      {/* 1. Digital Career Portfolio Header */}
      <motion.div variants={itemVariants}>
        <div className="pt-gradient-hero relative overflow-hidden rounded-2xl p-6 sm:p-7 shadow-xl shadow-black/50">
          <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#F0C671]/16 blur-3xl" aria-hidden="true" />
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-4 sm:gap-5">
              <div className="flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FFE1A4] via-[#F0C671] to-[#C39340] font-display text-2xl sm:text-3xl font-bold text-[#090B0F] shadow-lg">
                {(name1 || student?.name1 || 'S').charAt(0).toUpperCase()}
              </div>
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-[#090B0F]/85 text-[#FFE1A4] border border-[#F0C671]/35 text-xs">
                    ID: {user?.id.substring(0, 8).toUpperCase() || 'STU-AUTH'}
                  </Badge>
                  <Badge className="bg-[#222730] text-[#F0C671] border border-[#F3F5F8]/14 text-xs">
                    {currentDepartmentLabel}
                  </Badge>
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F3F5F8] truncate">
                  {name1 || student?.name1 || 'Student Career Portfolio'}
                </h1>
                <p className="text-xs sm:text-sm text-[#B2B9C5]">
                  Manage your academic credentials, CGPA, and permanent Supabase-verified technical skills.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0 self-start md:self-auto">
              <div className="flex items-center gap-3 rounded-2xl border border-[#F3F5F8]/14 bg-[#090B0F]/85 px-4 py-3 backdrop-blur-md">
                <AnimatedProgressRing
                  value={profileCompletion}
                  size={68}
                  strokeWidth={7}
                  color={profileCompletion >= 80 ? 'emerald' : 'gold'}
                  centerLabel={<span className="font-display text-base font-bold text-[#F3F5F8]">{profileCompletion}%</span>}
                />
                <div className="text-xs text-[#F3F5F8]">
                  <p className="font-semibold">Portfolio Ready</p>
                  <p className="text-[#B2B9C5]">CGPA: {cGPA || 'N/A'}</p>
                </div>
              </div>
              <div className="hidden xl:block w-56 shrink-0">
                <PortalSectionStage3D variant="profile" heightClass="h-32" />
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* 2. Personal & Academic Information Card */}
      <motion.div variants={itemVariants}>
        <Card className="border border-border bg-card shadow-sm">
          <CardHeader className="p-5 border-b border-border/60 bg-muted/20">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg font-semibold text-card-foreground">Academic &amp; Personal Details</CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  Directly synchronized with your authenticated Supabase record
                </CardDescription>
              </div>
              <Badge variant="outline" className="text-xs bg-primary/5 text-primary border-primary/20">
                {currentDepartmentLabel}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-6">
            <form onSubmit={handleSaveProfile} className="space-y-6">
              <div className="grid gap-6 md:grid-cols-2">
                {/* Row 1, Col 1: Full Name */}
                <div className="space-y-2">
                  <Label htmlFor="profile-name" className="text-sm font-medium text-foreground">
                    Full Name <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="profile-name"
                    value={name1}
                    onChange={(e) => setName1(e.target.value)}
                    placeholder="Enter your full name"
                    disabled={isSaving}
                    className="bg-background text-sm"
                  />
                </div>

                {/* Row 1, Col 2: Registration / Roll Number */}
                <div className="space-y-2">
                  <Label htmlFor="profile-roll" className="text-sm font-medium text-foreground">
                    Registration / Roll Number <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="profile-roll"
                    value={rollNumber}
                    onChange={(e) => setRollNumber(e.target.value)}
                    placeholder="e.g. 21CS001"
                    disabled={isSaving}
                    className="bg-background text-sm"
                  />
                </div>

                {/* Row 2, Col 1: Email Address */}
                <div className="space-y-2">
                  <Label htmlFor="profile-email" className="text-sm font-medium text-foreground">
                    Email Address (Supabase Account Locked)
                  </Label>
                  <Input
                    id="profile-email"
                    type="email"
                    value={user?.email || student?.email || ''}
                    disabled
                    className="bg-muted/50 cursor-not-allowed text-sm text-muted-foreground"
                  />
                </div>

                {/* Row 2, Col 2: Phone Number */}
                <div className="space-y-2">
                  <Label htmlFor="profile-phone" className="text-sm font-medium text-foreground">
                    Phone Number
                  </Label>
                  <Input
                    id="profile-phone"
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+91 98765 43210"
                    disabled={isSaving}
                    className="bg-background text-sm"
                  />
                </div>

                {/* Row 3, Col 1: Department */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-foreground">Department</Label>
                  <Select value={departmentKey} onValueChange={(v) => setDepartmentKey(v as StudentDepartmentKey)} disabled={isSaving}>
                    <SelectTrigger className="bg-background text-sm">
                      <SelectValue placeholder="Select department" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(StudentDepartmentKeyToLabel).map(([key, label]) => (
                        <SelectItem key={key} value={key} className="text-sm">
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Row 3, Col 2: Academic Year */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-foreground">Academic Year</Label>
                  <Select value={yearKey} onValueChange={(v) => setYearKey(v as StudentYearKey)} disabled={isSaving}>
                    <SelectTrigger className="bg-background text-sm">
                      <SelectValue placeholder="Select year" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(StudentYearKeyToLabel).map(([key, label]) => (
                        <SelectItem key={key} value={key} className="text-sm">
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Row 4: Current CGPA */}
                <div className="space-y-2">
                  <Label htmlFor="profile-cgpa" className="text-sm font-medium text-foreground">
                    Current CGPA <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="profile-cgpa"
                    type="number"
                    step="0.01"
                    min="0"
                    max="10"
                    value={cGPA}
                    onChange={(e) => setCGPA(e.target.value)}
                    placeholder="e.g. 8.50"
                    disabled={isSaving}
                    className="bg-background text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" disabled={isSaving} className="gap-2 font-medium shadow-sm">
                  {isSaving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving Changes...
                    </>
                  ) : (
                    'Save Changes'
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </motion.div>

      {/* 3. Resume & Placement Readiness Summary Card */}
      <motion.div variants={itemVariants}>
        <Card className="border border-border bg-gradient-to-br from-card to-primary/5 shadow-sm">
          <CardHeader className="p-5 border-b border-border/60 bg-muted/20">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                <CardTitle className="text-base font-semibold text-foreground">Active Resume &amp; Role Fit</CardTitle>
              </div>
              {onNavigate && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onNavigate('student-resume-analyzer')}
                  className="h-8 gap-1.5 text-xs text-primary hover:text-primary"
                >
                  Go to Resume Analyzer <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
            <CardDescription className="text-xs text-muted-foreground">
              Evaluated mathematically by PlaceTrack Resume Analyzer for {selectedRole}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            <div className="grid gap-4 sm:grid-cols-3 items-center">
              <div className="p-3 rounded-lg border border-border bg-muted/20">
                <span className="text-xs text-muted-foreground">Uploaded Resume</span>
                <p className="text-sm font-medium text-foreground truncate mt-0.5">{profileResumeName}</p>
              </div>
              <div className="p-3 rounded-lg border border-border bg-muted/20">
                <span className="text-xs text-muted-foreground">Target Job Role</span>
                <p className="text-sm font-medium text-foreground truncate mt-0.5">{selectedRole}</p>
              </div>
              <div className="p-3 rounded-lg border border-border bg-muted/20">
                <span className="text-xs text-muted-foreground">Role Fit Score</span>
                <p className={cn('text-sm font-bold mt-0.5', hasAnalysis ? 'text-primary' : 'text-muted-foreground')}>
                  {hasAnalysis ? `${score}% Readiness` : 'Not analyzed yet'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* 4. Skills Card */}
      <motion.div variants={itemVariants}>
        <Card className="border border-border bg-card shadow-sm">
          <CardHeader className="p-5 border-b border-border/60 bg-muted/20 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-semibold text-foreground">Verified &amp; Technical Skills ({mySkills.length})</CardTitle>
              <CardDescription className="text-xs text-muted-foreground">Your verified skills mapped to placement eligibility</CardDescription>
            </div>
            <Dialog open={isAddingSkill} onOpenChange={setIsAddingSkill}>
              <DialogTrigger asChild>
                <Button size="sm" className="gap-2 text-xs font-medium"><Plus className="h-4 w-4" /> Add Skill</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add New Profile Skill</DialogTitle>
                  <DialogDescription>Add a technical skill to your profile to improve placement drive matching</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="flex items-center gap-4 text-xs">
                    <button
                      type="button"
                      onClick={() => setIsCustomSkill(false)}
                      className={cn('pb-1 font-medium transition-colors border-b-2', !isCustomSkill ? 'border-primary text-primary' : 'border-transparent text-muted-foreground')}
                    >
                      Select from Catalog
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsCustomSkill(true)}
                      className={cn('pb-1 font-medium transition-colors border-b-2', isCustomSkill ? 'border-primary text-primary' : 'border-transparent text-muted-foreground')}
                    >
                      Enter Custom Skill
                    </button>
                  </div>

                  {!isCustomSkill ? (
                    <div className="space-y-2">
                      <Label className="text-sm">Skill Name</Label>
                      <Select value={selectedSkillId} onValueChange={setSelectedSkillId}>
                        <SelectTrigger className="text-sm"><SelectValue placeholder="Select skill from catalog" /></SelectTrigger>
                        <SelectContent className="max-h-60">
                          {availableSkills.map((skill: Skill) => (
                            <SelectItem key={skill.id} value={skill.id} className="text-sm">
                              {skill.name1} ({SkillCategoryKeyToLabel[skill.categoryKey] || 'General'})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Label className="text-sm">Custom Skill Name</Label>
                      <Input
                        placeholder="e.g. Next.js, FastAPI, Docker, PySpark..."
                        value={customSkillName}
                        onChange={(e) => setCustomSkillName(e.target.value)}
                        className="text-sm"
                      />
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label className="text-sm">Proficiency Level</Label>
                    <Select value={selectedProficiency} onValueChange={(v: string) => setSelectedProficiency(v as StudentSkillProficiencyKey)}>
                      <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.entries(StudentSkillProficiencyKeyToLabel).map(([key, label]) => (
                          <SelectItem key={key} value={key} className="text-sm">{label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsAddingSkill(false)} disabled={isAddingSkillLoading}>
                    Cancel
                  </Button>
                  <Button onClick={handleAddSkill} disabled={isAddingSkillLoading} className="gap-2">
                    {isAddingSkillLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Save Skill
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </CardHeader>
          <CardContent className="p-6">
            {Boolean(skillsError) && (
              <div
                role="alert"
                className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs sm:text-sm text-destructive"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    {skillsError instanceof Error ? skillsError.message : 'Unable to load your saved skills. Please try again.'}
                  </span>
                </div>
                {onRetrySkills && (
                  <Button type="button" size="sm" variant="outline" onClick={onRetrySkills} className="shrink-0">
                    Retry
                  </Button>
                )}
              </div>
            )}

            {skillsLoading && mySkills.length === 0 ? (
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-20 rounded-lg" />
                ))}
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {mySkills.map((ss: StudentSkill) => {
                  const profColor =
                    ss.proficiencyKey === 'ProficiencyKey2'
                      ? 'border-l-emerald-500'
                      : ss.proficiencyKey === 'ProficiencyKey1'
                        ? 'border-l-[#F0C671]'
                        : 'border-l-[#C39340]';
                  return (
                    <div key={ss.id} className={cn('pt-3d-card rounded-xl p-4 border-l-4', profColor)}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-semibold text-sm text-card-foreground truncate">{ss.skill?.name1 || 'Technical Skill'}</p>
                            {ss.verified && <CheckCircle className="h-3.5 w-3.5 text-primary shrink-0" />}
                          </div>
                          <div className="mt-2 flex items-center gap-2">
                            <Select
                              value={ss.proficiencyKey}
                              onValueChange={(val) => handleUpdateProficiency(ss.id, val as StudentSkillProficiencyKey)}
                              disabled={editingSkillId === ss.id}
                            >
                              <SelectTrigger className="h-7 text-xs w-32 bg-background border-border">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {Object.entries(StudentSkillProficiencyKeyToLabel).map(([k, label]) => (
                                  <SelectItem key={k} value={k} className="text-xs">{label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {editingSkillId === ss.id && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:text-destructive hover:bg-destructive/10 h-8 w-8 shrink-0"
                          disabled={deletingSkillId === ss.id}
                          onClick={() => handleDeleteSkill(ss.id, ss.skill?.name1 || 'Skill')}
                        >
                          {deletingSkillId === ss.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                        </Button>
                      </div>
                    </div>
                  );
                })}
                {mySkills.length === 0 && !skillsError && (
                  <div className="col-span-full py-10 text-center text-sm text-muted-foreground">
                    <Lightbulb className="h-8 w-8 mx-auto mb-2 text-muted-foreground/50" />
                    <p className="font-medium text-foreground">No technical skills added yet</p>
                    <p className="text-xs mt-1 max-w-sm mx-auto">
                      Add your technical skills and proficiency levels to immediately evaluate your placement drive match scores.
                    </p>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  );
}

// Student Drives
function StudentDrives({
  student,
  drives,
  studentSkills,
  skills,
  eligibilityCriteria,
  driveRequirements,
  applications,
  latestAnalysis = null,
}: {
  student: Student | undefined;
  drives: PlacementDrive[];
  studentSkills: StudentSkill[];
  skills: Skill[];
  eligibilityCriteria: EligibilityCriteria[];
  driveRequirements: DriveRequirement[];
  applications: DriveApplication[];
  latestAnalysis?: ResumeAnalysisRecord | null;
}) {
  const { user } = useAuth();
  const { analysesByRole } = useResumeAnalyzer();
  const savedRoleChartData = Object.entries(analysesByRole)
    .filter(([, rec]) => rec && rec.status === 'completed')
    .map(([roleKey, rec]) => ({
      name: roleKey.replace(' Engineer', ' Eng').replace(' Developer', ' Dev'),
      score: Number(rec?.score || 0),
    }));
  const studentId = student?.id || user?.id;

  const mySkills = studentSkills.filter(
    (ss: StudentSkill) => ss.student?.id === studentId || (user && ss.student?.id === user.id)
  );

  const myApplicationIds = new Set(
    applications
      .filter((a: DriveApplication) => a.student?.id === studentId || (user && a.student?.id === user.id))
      .map((a: DriveApplication) => a.placementDrive?.id)
  );

  const createApplication = useCreateDriveApplication();
  const [selectedDrive, setSelectedDrive] = useState<PlacementDrive | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [eligibilityFilter, setEligibilityFilter] = useState<'all' | 'eligible' | 'not-eligible'>('all');
  const [applyingDriveId, setApplyingDriveId] = useState<string | null>(null);

  const checkEligibility = (drive: PlacementDrive): EligibilityResult => {
    return evaluatePlacementEligibility(
      drive,
      student,
      eligibilityCriteria,
      driveRequirements,
      mySkills,
      skills,
      latestAnalysis,
      user?.id
    );
  };

  const handleApply = async (drive: PlacementDrive) => {
    if (!student) {
      toast.error('Please log in to apply for placement drives');
      return;
    }

    const evalResult = checkEligibility(drive);
    if (!evalResult.isEligible) {
      toast.error('You do not meet the mandatory criteria for this drive.');
      return;
    }

    if (myApplicationIds.has(drive.id)) {
      toast.info('You have already submitted an application to this drive.');
      return;
    }

    setApplyingDriveId(drive.id);
    try {
      await createApplication.mutateAsync({
        applicationName: `${student.name1} - ${drive.companyName}`,
        student: { id: student.id, name1: student.name1 },
        placementDrive: { id: drive.id, companyName: drive.companyName },
        appliedAt: new Date().toISOString(),
        statusKey: 'StatusKey0',
      });
      toast.success(`Application successfully submitted to ${drive.companyName}!`);
      setSelectedDrive(null);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to submit application. Please try again.');
    } finally {
      setApplyingDriveId(null);
    }
  };

  const activeDrives = drives.filter((d: PlacementDrive) => d.statusKey === 'StatusKey0' || d.statusKey === 'StatusKey1');

  // Search and filter functionality
  const filteredDrives = activeDrives.filter((drive: PlacementDrive) => {
    const query = searchQuery.toLowerCase().trim();
    const evalResult = checkEligibility(drive);

    // Apply eligibility filter
    if (eligibilityFilter === 'eligible' && !evalResult.isEligible) return false;
    if (eligibilityFilter === 'not-eligible' && evalResult.isEligible) return false;

    // If no search query, return all matching filter
    if (!query) return true;

    const companyName = (drive.companyName || '').toLowerCase();
    const jobRole = (drive.jobRole || '').toLowerCase();
    const location = (drive.location || '').toLowerCase();
    const description = (drive.description || '').toLowerCase();
    const packageStr = drive.packageLPA ? `${drive.packageLPA} lpa` : '';

    const reqSkills = evalResult.matchedRequiredSkills
      .concat(evalResult.missingRequiredSkills)
      .map((s) => s.name.toLowerCase())
      .join(' ');

    return (
      companyName.includes(query) ||
      jobRole.includes(query) ||
      location.includes(query) ||
      description.includes(query) ||
      packageStr.includes(query) ||
      reqSkills.includes(query)
    );
  });

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" className="space-y-8">
      <motion.div variants={itemVariants} className="pt-gradient-hero rounded-2xl p-5 sm:p-6 shadow-xl shadow-black/45">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-3 flex-1">
            <div>
              <p className="pt-eyebrow mb-1">Campus Opportunities</p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F3F5F8]">Placement Drives</h1>
              <p className="mt-1 text-sm text-[#B2B9C5]">Explore campus recruitment opportunities and check your eligibility</p>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
              <Select value={eligibilityFilter} onValueChange={(v: string) => setEligibilityFilter(v as 'all' | 'eligible' | 'not-eligible')}>
                <SelectTrigger className="w-full sm:w-40 bg-[#090B0F]/90 border-[#F3F5F8]/14">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Drives</SelectItem>
                  <SelectItem value="eligible">Eligible Only</SelectItem>
                  <SelectItem value="not-eligible">Not Eligible</SelectItem>
                </SelectContent>
              </Select>
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search by company, role, skills, location..."
                  className="w-full pl-9 bg-[#090B0F]/90 border-[#F3F5F8]/14"
                  value={searchQuery}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    aria-label="Clear search"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <XCircle className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
          <div className="hidden lg:block w-72 shrink-0">
            <PortalSectionStage3D
              variant="drives"
              readinessScore={latestAnalysis?.score || 0}
              heightClass="h-36"
            />
          </div>
        </div>
      </motion.div>

      {/* Search results summary */}
      {(searchQuery || eligibilityFilter !== 'all') && (
        <motion.div variants={itemVariants} className="flex items-center gap-2 text-sm text-muted-foreground">
          <span>Showing {filteredDrives.length} of {activeDrives.length} drives</span>
          {searchQuery && <Badge variant="outline" className="gap-1">Search: "{searchQuery}"</Badge>}
          {eligibilityFilter !== 'all' && <Badge variant="outline">{eligibilityFilter === 'eligible' ? 'Eligible' : 'Not Eligible'}</Badge>}
        </motion.div>
      )}

      <motion.div variants={itemVariants}>
        <div className="sp-matches grid gap-4 xl:grid-cols-2">
          {filteredDrives.map((drive: PlacementDrive) => {
            const evalResult = checkEligibility(drive);
            const hasApplied = myApplicationIds.has(drive.id);

            return (
              <Card
                key={drive.id}
                className={cn(
                  'pt-3d-card overflow-hidden rounded-2xl',
                  evalResult.isEligible ? 'border-[#F0C671]/40' : 'border-[#F3F5F8]/10'
                )}
              >
                <CardContent className="p-6">
                  {/* Header Row */}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className={cn(
                        'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl',
                        evalResult.isEligible ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'
                      )}>
                        <Building2 className="h-6 w-6" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-display text-lg font-semibold text-card-foreground truncate">{drive.companyName}</h3>
                        <p className="text-sm text-muted-foreground truncate">{drive.jobRole}</p>
                      </div>
                    </div>
                    {hasApplied ? (
                      <Badge className="bg-emerald-500/15 text-emerald-600 border border-emerald-500/30 font-medium shrink-0 self-start">
                        <CheckCircle className="h-3.5 w-3.5 mr-1" /> Applied
                      </Badge>
                    ) : evalResult.status === 'ELIGIBLE' ? (
                      <Badge className="bg-primary text-primary-foreground font-medium shrink-0 self-start">
                        Eligible
                      </Badge>
                    ) : evalResult.status === 'NOT_ELIGIBLE' ? (
                      <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/20 font-medium shrink-0 self-start">
                        Not Eligible
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/30 font-medium shrink-0 self-start">
                        Profile Incomplete
                      </Badge>
                    )}
                  </div>

                  {/* Drive Metadata Details */}
                  <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div className="flex items-center gap-2 text-muted-foreground min-w-0">
                      <Calendar className="h-4 w-4 shrink-0" />
                      <span className="truncate">{drive.driveDate ? new Date(drive.driveDate).toLocaleDateString() : 'TBD'}</span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground min-w-0">
                      <IndianRupee className="h-4 w-4 shrink-0" />
                      <span className="truncate">{drive.packageLPA ? `${drive.packageLPA} LPA` : 'Not disclosed'}</span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground min-w-0">
                      <Award className="h-4 w-4 shrink-0" />
                      <span className="truncate">{drive.openings || 0} openings</span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground min-w-0">
                      <FileText className="h-4 w-4 shrink-0" />
                      <span className="truncate">{drive.location || 'Multiple Locations'}</span>
                    </div>
                  </div>

                  {/* Intelligent Skill Match & Suitability bar */}
                  <div className="mt-4 p-3 rounded-lg border border-border/80 bg-muted/20 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5 text-primary" />
                        AI-Assisted Skill Match
                      </span>
                      <span className={cn(
                        'font-bold',
                        evalResult.skillMatchPercentage >= 75 ? 'text-emerald-600 dark:text-emerald-400' :
                          evalResult.skillMatchPercentage >= 50 ? 'text-primary' : 'text-muted-foreground'
                      )}>
                        {evalResult.skillMatchPercentage}% Match
                      </span>
                    </div>
                    <Progress value={evalResult.skillMatchPercentage} className="h-1.5" />

                    {/* Skills Breakdown pills */}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {evalResult.matchedRequiredSkills.slice(0, 3).map((s, idx) => (
                        <span key={idx} className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                          <CheckCircle2 className="h-3 w-3" /> {s.name}
                        </span>
                      ))}
                      {evalResult.missingRequiredSkills.slice(0, 2).map((s, idx) => (
                        <span key={idx} className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20">
                          <CircleX className="h-3 w-3" /> {s.name} (Req)
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Ineligibility Reasons Callout */}
                  {!evalResult.isEligible && evalResult.reasons.length > 0 && (
                    <div className="mt-3 rounded-lg bg-destructive/5 border border-destructive/15 p-3 text-xs">
                      <p className="font-semibold text-destructive flex items-center gap-1">
                        <AlertTriangle className="h-3.5 w-3.5" /> Missing Eligibility Criteria:
                      </p>
                      <ul className="mt-1 space-y-0.5 list-disc list-inside text-destructive/90">
                        {evalResult.reasons.slice(0, 2).map((r, i) => (
                          <li key={i} className="truncate">{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="mt-4 flex flex-wrap gap-2">
                    {hasApplied ? (
                      <Button className="flex-1 min-w-[120px]" disabled variant="outline">
                        <CheckCircle className="mr-2 h-4 w-4 text-emerald-600" /> Already Applied
                      </Button>
                    ) : (
                      <Button
                        className="flex-1 min-w-[120px]"
                        disabled={!evalResult.isEligible || applyingDriveId === drive.id}
                        onClick={() => handleApply(drive)}
                      >
                        {applyingDriveId === drive.id ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Submitting...
                          </>
                        ) : evalResult.isEligible ? (
                          'Apply Now'
                        ) : (
                          'Not Eligible'
                        )}
                      </Button>
                    )}
                    <Button variant="outline" className="shrink-0" onClick={() => setSelectedDrive(drive)}>
                      View Details
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {filteredDrives.length === 0 && (
          <EmptyStateIllustration
            concept="opportunities"
            imageSrc={`${ASSET_BASE}assets/3d/career-target-3d.jpg`}
            title={searchQuery || eligibilityFilter !== 'all' ? 'No matching drives found' : 'No active placement drives'}
            description={searchQuery ? 'Try different keywords or clear the search' : eligibilityFilter !== 'all' ? 'Try changing the filter' : 'Check back later for new opportunities'}
            action={
              (searchQuery || eligibilityFilter !== 'all') ? (
                <Button variant="outline" onClick={() => { setSearchQuery(''); setEligibilityFilter('all'); }}>
                  Clear Filters
                </Button>
              ) : undefined
            }
          />
        )}
      </motion.div>

      {/* Drive Details & Comprehensive Eligibility Dialog */}
      <Dialog open={!!selectedDrive} onOpenChange={(open) => !open && setSelectedDrive(null)}>
        <DialogContent className="drive-details-modal max-w-2xl">
          {selectedDrive && (() => {
            const evalResult = checkEligibility(selectedDrive);
            const hasApplied = myApplicationIds.has(selectedDrive.id);
            const criteria = eligibilityCriteria.find((c: EligibilityCriteria) => c.placementDrive?.id === selectedDrive.id);

            return (
              <>
                <DialogHeader className="drive-details-header border-b border-border px-6 pt-5 pb-4 pr-12">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <div className={cn(
                        'flex h-12 w-12 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-xl',
                        evalResult.isEligible ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'
                      )}>
                        <Building2 className="h-6 w-6 sm:h-7 sm:w-7" />
                      </div>
                      <div className="min-w-0 flex-1 text-left">
                        <DialogTitle className="text-lg sm:text-xl break-words">{selectedDrive.companyName}</DialogTitle>
                        <DialogDescription className="mt-0.5 text-sm sm:text-base break-words text-primary font-medium">{selectedDrive.jobRole}</DialogDescription>
                      </div>
                    </div>
                    <Badge className={cn('shrink-0 self-start sm:self-center', evalResult.isEligible ? 'bg-primary text-primary-foreground' : 'bg-destructive text-destructive-foreground')}>
                      {evalResult.statusLabel}
                    </Badge>
                  </div>
                </DialogHeader>

                <div className="drive-details-scroll space-y-6 py-4" tabIndex={0}>
                  {/* Job Overview Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-3 min-w-0">
                      <IndianRupee className="h-5 w-5 shrink-0 text-primary" />
                      <div className="min-w-0">
                        <p className="text-xs text-muted-foreground">Compensation</p>
                        <p className="font-semibold text-card-foreground truncate">{selectedDrive.packageLPA ? `${selectedDrive.packageLPA} LPA` : 'Not disclosed'}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-3 min-w-0">
                      <MapPin className="h-5 w-5 shrink-0 text-primary" />
                      <div className="min-w-0">
                        <p className="text-xs text-muted-foreground">Work Location</p>
                        <p className="font-semibold text-card-foreground truncate">{selectedDrive.location || 'Multiple Locations'}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-3 min-w-0">
                      <Calendar className="h-5 w-5 shrink-0 text-primary" />
                      <div className="min-w-0">
                        <p className="text-xs text-muted-foreground">Drive Date</p>
                        <p className="font-semibold text-card-foreground text-sm">{selectedDrive.driveDate ? new Date(selectedDrive.driveDate).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }) : 'TBD'}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-3 min-w-0">
                      <Users className="h-5 w-5 shrink-0 text-primary" />
                      <div className="min-w-0">
                        <p className="text-xs text-muted-foreground">Open Positions</p>
                        <p className="font-semibold text-card-foreground truncate">{selectedDrive.openings || 'Not specified'} openings</p>
                      </div>
                    </div>
                  </div>

                  {/* Description */}
                  {selectedDrive.description && (
                    <div>
                      <h3 className="mb-2 flex items-center gap-2 font-semibold text-card-foreground"><FileText className="h-4 w-4 text-primary" /> Job Description</h3>
                      <p className="text-sm leading-relaxed text-muted-foreground break-words">{selectedDrive.description}</p>
                    </div>
                  )}

                  {/* 1. Academic Hard Eligibility Criteria Checklist */}
                  <div>
                    <h3 className="mb-3 flex items-center gap-2 font-semibold text-card-foreground">
                      <Target className="h-4 w-4 text-primary" /> Academic Eligibility Checklist
                    </h3>
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3 text-sm">
                        <span className="text-muted-foreground">Minimum CGPA Required</span>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-foreground">
                            Your CGPA: {student?.cGPA ? student.cGPA.toFixed(2) : '0.00'} / Min: {criteria?.minimumCGPA ? criteria.minimumCGPA.toFixed(2) : 'None'}
                          </span>
                          {criteria?.minimumCGPA ? (
                            student && student.cGPA >= criteria.minimumCGPA ? (
                              <Badge className="bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">Pass</Badge>
                            ) : (
                              <Badge variant="destructive">Below Cutoff</Badge>
                            )
                          ) : (
                            <Badge variant="outline">No Cutoff</Badge>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3 text-sm">
                        <span className="text-muted-foreground">Eligible Departments</span>
                        <span className="font-medium text-foreground text-right break-words">{criteria?.allowedDepartments || 'All Departments'}</span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3 text-sm">
                        <span className="text-muted-foreground">Eligible Academic Years</span>
                        <span className="font-medium text-foreground">{criteria?.allowedYears || 'All Years'}</span>
                      </div>
                    </div>
                  </div>

                  {/* 2. Intelligent Skill Match Matrix */}
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="flex items-center gap-2 font-semibold text-card-foreground">
                        <Sparkles className="h-4 w-4 text-primary" /> Required &amp; Preferred Skills Match
                      </h3>
                      <span className="text-xs font-bold text-primary">
                        Score: {evalResult.skillMatchPercentage}%
                      </span>
                    </div>

                    <div className="space-y-3">
                      {/* Matched Required Skills */}
                      {evalResult.matchedRequiredSkills.length > 0 && (
                        <div>
                          <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400 mb-1.5 flex items-center gap-1">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Matched Mandatory Skills:
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {evalResult.matchedRequiredSkills.map((s, idx) => (
                              <Badge key={idx} variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 gap-1 text-xs">
                                <CheckCircle className="h-3 w-3" />
                                {s.name} ({s.studentProficiencyLabel || 'Matched'})
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Missing Required Skills */}
                      {evalResult.missingRequiredSkills.length > 0 && (
                        <div>
                          <p className="text-xs font-medium text-destructive mb-1.5 flex items-center gap-1">
                            <CircleX className="h-3.5 w-3.5" /> Missing Mandatory Skills:
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {evalResult.missingRequiredSkills.map((s, idx) => (
                              <Badge key={idx} variant="outline" className="bg-destructive/10 text-destructive border-destructive/30 gap-1 text-xs">
                                <CircleX className="h-3 w-3" />
                                {s.name} (Requires {s.minProficiencyLabel})
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Matched Preferred Skills */}
                      {evalResult.matchedPreferredSkills.length > 0 && (
                        <div>
                          <p className="text-xs font-medium text-primary mb-1.5">Matched Preferred Skills:</p>
                          <div className="flex flex-wrap gap-1.5">
                            {evalResult.matchedPreferredSkills.map((s, idx) => (
                              <Badge key={idx} variant="outline" className="bg-primary/10 text-primary border-primary/20 text-xs">
                                {s.name}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 3. Resume Suitability Analysis Callout */}
                  {evalResult.hasResumeAnalysis && (
                    <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 text-xs space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground flex items-center gap-1.5 min-w-0">
                          <FileText className="h-4 w-4 shrink-0 text-primary" />
                          <span className="truncate">Resume Analyzer Alignment ({evalResult.resumeFileName || 'Active Resume'})</span>
                        </span>
                        <span className="font-bold text-primary shrink-0">
                          Readiness: {evalResult.resumeSuitabilityScore}%
                        </span>
                      </div>
                      <p className="text-muted-foreground leading-relaxed">
                        Evaluated for target role: <strong className="text-foreground">{evalResult.resumeTargetRole}</strong>
                      </p>
                      {evalResult.recommendations.length > 0 && (
                        <ul className="list-disc list-inside space-y-1 text-muted-foreground pt-1">
                          {evalResult.recommendations.slice(0, 2).map((rec, i) => (
                            <li key={i}>{rec}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {/* Mobile Advisory Notice (kept inside scrollable body on small screens) */}
                  <p className="sm:hidden text-[11px] leading-relaxed text-muted-foreground italic border-t border-border pt-3">
                    Advisory Note: Skill match percentage and AI suitability scores are automated guidance tools to assist your preparation. Official hiring and interview decisions are made exclusively by visiting company recruiters and the university placement committee.
                  </p>
                </div>

                <DialogFooter className="drive-details-footer border-t border-border bg-muted/20 px-6 py-4 flex-col gap-3 sm:flex-col">
                  <p className="hidden sm:block text-[11px] leading-relaxed text-muted-foreground italic">
                    Advisory Note: Skill match percentage and AI suitability scores are automated guidance tools to assist your preparation. Official hiring and interview decisions are made exclusively by visiting company recruiters and the university placement committee.
                  </p>
                  <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
                    <Button variant="outline" onClick={() => setSelectedDrive(null)}>Close</Button>
                    {hasApplied ? (
                      <Button disabled className="gap-2"><CheckCircle className="h-4 w-4" /> Already Applied</Button>
                    ) : (
                      <Button
                        disabled={!evalResult.isEligible || applyingDriveId === selectedDrive.id}
                        onClick={() => handleApply(selectedDrive)}
                        className="gap-2"
                      >
                        {applyingDriveId === selectedDrive.id ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" /> Submitting...
                          </>
                        ) : evalResult.isEligible ? (
                          <>
                            <Zap className="h-4 w-4" /> Apply Now
                          </>
                        ) : (
                          'Not Eligible'
                        )}
                      </Button>
                    )}
                  </div>
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}

// Student Skills Analysis
function StudentSkillsAnalysis({
  student,
  studentSkills,
  skills,
  driveRequirements,
  selectedTargetRole = 'Software Engineer',
  onSelectTargetRole,
  latestAnalysis = null,
  isAnalysisLoading = false,
  onNavigate,
}: {
  student: Student | undefined;
  studentSkills: StudentSkill[];
  skills: Skill[];
  driveRequirements: DriveRequirement[];
  selectedTargetRole?: string;
  onSelectTargetRole?: (role: string) => void;
  latestAnalysis?: ResumeAnalysisRecord | null;
  isAnalysisLoading?: boolean;
  onNavigate?: (view: View) => void;
}) {
  const { user } = useAuth();
  const { analysesByRole } = useResumeAnalyzer();
  const savedRoleChartData = Object.entries(analysesByRole)
    .filter(([, rec]) => rec && rec.status === 'completed')
    .map(([roleKey, rec]) => ({
      name: roleKey.replace(' Engineer', ' Eng').replace(' Developer', ' Dev'),
      score: Number(rec?.score || 0),
    }));
  const {
    historyByRole,
    isViewingHistory,
    selectHistoryRecord,
    returnToLatestAnalysis,
    analysesLoadError,
    refetchAnalyses,
    setWorkspaceTargetRole,
  } = useResumeAnalyzer();

  const [isDetectedExpanded, setIsDetectedExpanded] = useState(false);
  const [isGapsExpanded, setIsGapsExpanded] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  const roleHistory = historyByRole[selectedTargetRole] || [];
  const hasAnalysis = Boolean(latestAnalysis && latestAnalysis.status === 'completed');
  const readinessScore = hasAnalysis ? (latestAnalysis?.score || 0) : 0;
  const readinessStatus = getReadinessStatus(readinessScore, hasAnalysis);
  const extractedSkills = hasAnalysis ? (latestAnalysis?.skills || []) : [];
  const missingSkills = hasAnalysis ? (latestAnalysis?.missing_skills || []) : [];
  const recommendations = hasAnalysis ? (latestAnalysis?.recommendations || []) : [];
  const strengths = hasAnalysis ? (latestAnalysis?.strengths || []) : [];
  const analyzedFileName = hasAnalysis ? (latestAnalysis?.file_name || 'Uploaded Resume') : null;
  const analyzedDate = hasAnalysis ? (latestAnalysis?.analyzed_at || latestAnalysis?.created_at || null) : null;
  const weightedBreakdown = hasAnalysis && Array.isArray(latestAnalysis?.analysis_data?.weightedSkills)
    ? latestAnalysis.analysis_data.weightedSkills
    : [];

  // Map missing skills with category, weight, and priority
  const roleConfig = JOB_ROLE_REQUIREMENTS[selectedTargetRole] || JOB_ROLE_REQUIREMENTS['Software Engineer'];
  const weightedSkillsMap = new Map<string, { category: string; weight: number }>();

  if (roleConfig?.requiredSkills) {
    for (const req of roleConfig.requiredSkills) {
      weightedSkillsMap.set(req.name.toLowerCase().trim(), {
        category: req.category,
        weight: req.weight,
      });
    }
  }

  if (latestAnalysis?.analysis_data?.weightedSkills) {
    for (const ws of latestAnalysis.analysis_data.weightedSkills) {
      if (ws.name) {
        weightedSkillsMap.set(ws.name.toLowerCase().trim(), {
          category: ws.category || 'Technical',
          weight: ws.weight || 10,
        });
      }
    }
  }

  const enrichedMissingSkills = missingSkills.map((skillName: string) => {
    const normalized = skillName.toLowerCase().trim();
    let matched = weightedSkillsMap.get(normalized);
    if (!matched) {
      for (const [key, val] of weightedSkillsMap.entries()) {
        if (normalized.includes(key) || key.includes(normalized)) {
          matched = val;
          break;
        }
      }
    }

    const category = matched?.category || 'Technical';
    const weight = matched?.weight ?? 10;
    const priority: 'High' | 'Medium' | 'Low' = weight >= 12 ? 'High' : weight >= 8 ? 'Medium' : 'Low';

    return {
      name: skillName,
      category,
      weight,
      priority,
    };
  });

  const priorityRank = { High: 1, Medium: 2, Low: 3 };
  enrichedMissingSkills.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || a.name.localeCompare(b.name));

  // Visual balance limits with expandable toggle
  const DETECTED_LIMIT = 12;
  const GAPS_LIMIT = 6;

  const displayedDetectedSkills = isDetectedExpanded ? extractedSkills : extractedSkills.slice(0, DETECTED_LIMIT);
  const displayedMissingSkills = isGapsExpanded ? enrichedMissingSkills : enrichedMissingSkills.slice(0, GAPS_LIMIT);

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" className="space-y-6">
      {/* A. Page Header */}
      <motion.div variants={itemVariants} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">Skill Gap Analysis</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            AI-evaluated skill gaps and recommendations for{' '}
            <span className="font-medium text-foreground">{selectedTargetRole}</span>
          </p>
        </div>
        {onSelectTargetRole && (
          <div className="flex items-center gap-2.5 self-start sm:self-auto w-full sm:w-auto">
            <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">Target Role:</span>
            <Select
              value={selectedTargetRole}
              onValueChange={(val) => {
                setIsHistoryOpen(false);
                onSelectTargetRole(val);
              }}
            >
              <SelectTrigger className="h-9 w-full sm:w-64 bg-background shadow-xs">
                <SelectValue placeholder="Select role" />
              </SelectTrigger>
              <SelectContent>
                {SUPPORTED_CAREER_ROLES.map((roleKey) => (
                  <SelectItem key={roleKey} value={roleKey}>
                    {roleKey}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </motion.div>

      {/* Database Load Error State (never mislabeled as Not Analyzed Yet) */}
      {analysesLoadError && !hasAnalysis && (
        <Card className="border border-destructive/30 bg-destructive/10 p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-destructive">
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">Failed to load saved analysis results</p>
                <p className="text-xs text-destructive/90">{analysesLoadError}</p>
              </div>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={() => refetchAnalyses()}>
              Retry
            </Button>
          </div>
        </Card>
      )}

      {/* Analysis Overview Metadata + History Banner (when analyzed) */}
      {hasAnalysis && (
        <motion.div variants={itemVariants} className="space-y-3">
          <PortalSectionStage3D
            variant="skill-gap"
            eyebrow="Phase // Skill Vector Pathway"
            title="Skill Cluster Alignment"
            subtitle={`Visualizing ${extractedSkills.length} matched strengths and ${enrichedMissingSkills.length} target skill gaps`}
            matchedCount={extractedSkills.length}
            missingCount={enrichedMissingSkills.length}
            readinessScore={readinessScore}
            heightClass="h-44 sm:h-48"
          />
          {isViewingHistory && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-xs sm:text-sm">
              <div className="flex items-center gap-2 text-foreground">
                <History className="h-4 w-4 text-primary shrink-0" />
                <span>
                  <strong className="font-semibold">Viewing Previous Analysis</strong> from{' '}
                  {analyzedFileName} ({analyzedDate ? new Date(analyzedDate).toLocaleString() : 'Saved run'})
                </span>
              </div>
              <Button type="button" size="sm" variant="outline" className="gap-1.5 shrink-0" onClick={returnToLatestAnalysis}>
                <RotateCcw className="h-3.5 w-3.5" />
                Return to Latest Analysis
              </Button>
            </div>
          )}

          <Card className="border border-border/80 bg-card shadow-xs">
            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <Target className="h-4 w-4 text-primary" />
                  Role: <strong className="text-foreground">{selectedTargetRole}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <FileText className="h-4 w-4 text-primary" />
                  Resume: <strong className="text-foreground">{analyzedFileName}</strong>
                </span>
                {analyzedDate && (
                  <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                    <Calendar className="h-4 w-4 text-primary" />
                    Analyzed: <strong className="text-foreground">{new Date(analyzedDate).toLocaleDateString()}</strong>
                  </span>
                )}
              </div>
              {roleHistory.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1.5 text-xs shrink-0 self-start sm:self-auto"
                  onClick={() => setIsHistoryOpen((prev) => !prev)}
                >
                  <History className="h-3.5 w-3.5" />
                  {isHistoryOpen ? 'Hide History' : `View Analysis History (${roleHistory.length})`}
                </Button>
              )}
            </CardContent>
          </Card>

          {isHistoryOpen && roleHistory.length > 0 && (
            <Card className="border border-border bg-card shadow-xs">
              <CardHeader className="p-4 border-b border-border/60 bg-muted/20">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <History className="h-4 w-4 text-primary" />
                    Analysis History — {selectedTargetRole}
                  </CardTitle>
                  {isViewingHistory && (
                    <Button type="button" size="sm" variant="ghost" className="h-7 text-xs gap-1" onClick={returnToLatestAnalysis}>
                      <RotateCcw className="h-3 w-3" /> Return to Latest
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="p-4 space-y-2">
                {roleHistory.map((item, idx) => {
                  const isActive = latestAnalysis?.id
                    ? latestAnalysis.id === item.id
                    : idx === 0 && !isViewingHistory;
                  return (
                    <div
                      key={item.id || `${item.resume_id}-${idx}`}
                      className={cn(
                        'flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border p-3 text-xs',
                        isActive ? 'border-primary/40 bg-primary/5' : 'border-border bg-muted/10'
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
                            {item.analyzed_at ? new Date(item.analyzed_at).toLocaleString() : 'Saved analysis'} • Status: {item.status}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="outline" className="font-semibold">{item.score}%</Badge>
                        {!isActive && (
                          <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => selectHistoryRecord(item)}>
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
        </motion.div>
      )}

      {/* B. Skill Overview — KPI Cards (only when loading or analyzed; unanalyzed shows clean empty state) */}
      {isAnalysisLoading ? (
        <div className="grid gap-4 sm:gap-6 grid-cols-1 sm:grid-cols-3">
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
        </div>
      ) : hasAnalysis ? (
        <motion.div variants={itemVariants} className="grid gap-4 sm:gap-6 grid-cols-1 sm:grid-cols-3">
          <AnimatedMetricCard
            icon={Code}
            value={extractedSkills.length}
            label="Skills Detected"
            sublabel="Extracted from your resume"
            tone="emerald"
          />
          <AnimatedMetricCard
            icon={AlertTriangle}
            value={missingSkills.length}
            label="Skill Gaps"
            sublabel="Requires development for role"
            tone="amber"
          />
          <AnimatedMetricCard
            icon={TrendingUp}
            value={readinessScore}
            suffix="%"
            label="Readiness Score"
            sublabel={`Alignment for ${selectedTargetRole}`}
            tone="indigo"
          />
        </motion.div>
      ) : null}

      {/* C & D. Main Skill Analysis & Recommendations */}
      {hasAnalysis ? (
        <div className="space-y-6">
          {/* C. Two-Column Skill Analysis */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Left Column: Detected Skills */}
            <motion.div variants={itemVariants} className="w-full">
              <SpotlightCard className="h-full overflow-hidden">
                <CardHeader className="p-5 pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Code className="h-4 w-4 text-emerald-600" />
                      <CardTitle className="text-base font-semibold text-foreground">Detected Skills</CardTitle>
                    </div>
                    <Badge variant="outline" className="text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25">
                      {extractedSkills.length} Detected
                    </Badge>
                  </div>
                  <CardDescription className="text-xs text-muted-foreground">
                    Skills identified from your resume for the selected role
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-5 pt-2">
                  {extractedSkills.length > 0 ? (
                    <div className="space-y-3">
                      <div className="flex flex-wrap gap-2">
                        {displayedDetectedSkills.map((skillName: string) => (
                          <div
                            key={skillName}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 hover:bg-emerald-500/15 transition-colors"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            <span>{skillName}</span>
                          </div>
                        ))}
                      </div>
                      {extractedSkills.length > DETECTED_LIMIT && (
                        <div className="pt-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setIsDetectedExpanded(!isDetectedExpanded)}
                            className="h-8 text-xs font-medium text-muted-foreground hover:text-foreground gap-1.5 px-2"
                          >
                            {isDetectedExpanded ? (
                              <>Show Less <ChevronUp className="h-3.5 w-3.5" /></>
                            ) : (
                              <>Show All ({extractedSkills.length}) <ChevronDown className="h-3.5 w-3.5" /></>
                            )}
                          </Button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-8 text-center">
                      <div className="rounded-full bg-muted p-3 mb-2 text-muted-foreground">
                        <Code className="h-5 w-5" />
                      </div>
                      <h4 className="text-sm font-semibold text-foreground">No detected skills</h4>
                      <p className="mt-1 text-xs text-muted-foreground max-w-xs">
                        No matching technical skills were detected for this role from the resume.
                      </p>
                    </div>
                  )}
                </CardContent>
              </SpotlightCard>
            </motion.div>

            {/* Right Column: Skills to Develop */}
            <motion.div variants={itemVariants} className="w-full">
              <SpotlightCard className="h-full overflow-hidden">
                <CardHeader className="p-5 pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-amber-500" />
                      <CardTitle className="text-base font-semibold text-foreground">Skills to Develop</CardTitle>
                    </div>
                    <Badge variant="outline" className="text-xs font-medium bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20">
                      {enrichedMissingSkills.length} Gaps
                    </Badge>
                  </div>
                  <CardDescription className="text-xs text-muted-foreground">
                    Recommended skills to improve your role readiness
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-5 pt-2">
                  {enrichedMissingSkills.length > 0 ? (
                    <div className="space-y-2.5">
                      {displayedMissingSkills.map((item) => (
                        <div
                          key={item.name}
                          className="flex items-center justify-between p-3 rounded-lg border border-border/80 bg-muted/20 hover:bg-muted/40 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 overflow-hidden mr-3">
                            <Star className="h-4 w-4 text-amber-500 shrink-0" />
                            <div className="truncate">
                              <span className="text-sm font-medium text-foreground">{item.name}</span>
                              {item.category && (
                                <span className="text-xs text-muted-foreground ml-1.5">
                                  ({item.category})
                                </span>
                              )}
                            </div>
                          </div>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-xs font-medium shrink-0 px-2 py-0.5",
                              item.priority === 'High'
                                ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                                : item.priority === 'Medium'
                                  ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                                  : "bg-[#222730] text-[#F0C671] border-[#F0C671]/30"
                            )}
                          >
                            {item.priority} Priority
                          </Badge>
                        </div>
                      ))}
                      {enrichedMissingSkills.length > GAPS_LIMIT && (
                        <div className="pt-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setIsGapsExpanded(!isGapsExpanded)}
                            className="h-8 text-xs font-medium text-muted-foreground hover:text-foreground gap-1.5 px-2"
                          >
                            {isGapsExpanded ? (
                              <>Show Less <ChevronUp className="h-3.5 w-3.5" /></>
                            ) : (
                              <>Show All ({enrichedMissingSkills.length}) <ChevronDown className="h-3.5 w-3.5" /></>
                            )}
                          </Button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-8 text-center">
                      <div className="rounded-full bg-emerald-500/10 p-3 mb-2 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-6 w-6" />
                      </div>
                      <h4 className="text-sm font-semibold text-foreground">Great job! No major skill gaps identified.</h4>
                      <p className="mt-1 text-xs text-muted-foreground max-w-xs">
                        Your resume demonstrates strong alignment with all primary skills required for {selectedTargetRole}.
                      </p>
                    </div>
                  )}
                </CardContent>
              </SpotlightCard>
            </motion.div>
          </div>

          {/* Skill Match Breakdown (Role-specific weights & match results from the saved analysis record) */}
          {weightedBreakdown.length > 0 && (
            <motion.div variants={itemVariants}>
              <Card className="border border-border/80 bg-card shadow-xs">
                <CardHeader className="p-5 pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Target className="h-4 w-4 text-primary" />
                      <CardTitle className="text-base font-semibold text-foreground">Skill Match Breakdown</CardTitle>
                    </div>
                    <Badge variant="outline" className="text-xs font-medium">
                      {weightedBreakdown.filter((w) => w.status === 'matched').length} / {weightedBreakdown.length} Weighted Criteria
                    </Badge>
                  </div>
                  <CardDescription className="text-xs text-muted-foreground">
                    Role-specific skill weights and match outcomes saved for {selectedTargetRole} ({analyzedFileName})
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-5 pt-2">
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {weightedBreakdown.map((item) => (
                      <div
                        key={item.name}
                        className={cn(
                          'flex items-center justify-between rounded-lg border p-3 text-xs',
                          item.status === 'matched'
                            ? 'border-emerald-500/25 bg-emerald-500/5'
                            : item.status === 'partial'
                              ? 'border-amber-500/25 bg-amber-500/5'
                              : 'border-border bg-muted/20'
                        )}
                      >
                        <div className="min-w-0 pr-2">
                          <p className="font-medium text-foreground truncate">{item.name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {item.category} • Weight: {item.weight}%
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn(
                            'shrink-0 text-[11px] capitalize',
                            item.status === 'matched'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                              : item.status === 'partial'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30'
                                : 'bg-destructive/10 text-destructive border-destructive/30'
                          )}
                        >
                          {item.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {/* D. AI Recommendations & Insights */}
          <motion.div variants={itemVariants}>
            <Card className="border border-border/80 bg-card shadow-xs">
              <CardHeader className="p-5 pb-3">
                <div className="flex items-center gap-2">
                  <Lightbulb className="h-4 w-4 text-amber-500" />
                  <CardTitle className="text-base font-semibold text-foreground">AI Recommendations & Insights</CardTitle>
                </div>
                <CardDescription className="text-xs text-muted-foreground">
                  Actionable feedback tailored to your selected role
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 pt-2 space-y-4">
                {recommendations.length > 0 ? (
                  <div className="space-y-2.5">
                    {recommendations.map((rec: string, index: number) => (
                      <div
                        key={index}
                        className="flex items-start gap-3 p-3.5 rounded-lg border border-border/60 bg-muted/20 hover:bg-muted/30 transition-colors"
                      >
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold mt-0.5">
                          {index + 1}
                        </span>
                        <p className="text-sm text-foreground leading-relaxed">{rec}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground italic">No specific recommendations generated for this role yet.</p>
                )}

                {/* Positive Insights / Key Strengths */}
                {strengths.length > 0 && (
                  <div className="pt-4 border-t border-border/60 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Key Strengths & Role Alignment
                      </h4>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {strengths.map((str: string, index: number) => (
                        <div
                          key={`str-${index}`}
                          className="flex items-start gap-2.5 p-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5 text-sm text-foreground"
                        >
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <span className="leading-snug">{str}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </div>
      ) : !analysesLoadError && !isAnalysisLoading ? (
        <EmptyStateIllustration
          concept="skill-gap"
          imageSrc={`${ASSET_BASE}assets/impasto/method-skill-alignment.jpg`}
          title="Not Analyzed Yet"
          description="You haven't analyzed a resume for this role yet. Upload a resume and analyze it to view your resume score, skill gaps, and personalized recommendations."
          action={
            onNavigate ? (
              <Button
                type="button"
                className="gap-2 pt-gradient-primary border-0 shadow-md"
                onClick={(e) => {
                  e.preventDefault();
                  setWorkspaceTargetRole(selectedTargetRole);
                  onNavigate('student-resume-analyzer');
                }}
              >
                <FileSearch className="h-4 w-4" /> Analyze Resume
              </Button>
            ) : undefined
          }
        />
      ) : null}
    </motion.div>
  );
}

// Student Notifications
function StudentNotifications({ notifications, student, onNavigate }: { notifications: Notification[]; student: Student | undefined; onNavigate: (view: View) => void }) {
  const studentNotifications = notifications.filter((n: Notification) => !n.student || n.student.id === student?.id);

  // Check if notification is drive-related
  const isDriveNotification = (notification: Notification) => {
    const driveKeywords = ['drive', 'placement', 'company', 'hiring', 'opening', 'opportunity', 'recruitment', 'apply'];
    const titleLower = notification.title?.toLowerCase() || '';
    const messageLower = notification.message?.toLowerCase() || '';
    return driveKeywords.some((keyword: string) => titleLower.includes(keyword) || messageLower.includes(keyword));
  };

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" className="space-y-8">
      <motion.div variants={itemVariants}>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">Notifications</h1>
        <p className="mt-1 text-muted-foreground">Stay updated with placement activities</p>
      </motion.div>

      <motion.div variants={itemVariants}>
        <PortalSectionStage3D
          variant="notifications"
          eyebrow="Activity Stream"
          title="Placement Alerts & Invitations"
          subtitle="Stay informed on active drives and application milestones"
          heightClass="h-36"
        />
      </motion.div>

      <motion.div variants={itemVariants}>
        <Card>
          <CardContent className="p-6">
            <div className="space-y-4">
              {studentNotifications.map((n: Notification) => {
                const isDrive = isDriveNotification(n);
                return (
                  <div
                    key={n.id}
                    className={cn(
                      'pt-3d-card flex items-start gap-4 rounded-2xl p-4 sm:p-5',
                      !n.isRead && 'border-[#F0C671]/45'
                    )}
                  >
                    <div
                      className={cn(
                        'mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm',
                        isDrive ? 'bg-gradient-to-br from-[#FFE1A4] via-[#F0C671] to-[#C39340] text-[#090B0F]' : 'bg-gradient-to-br from-[#F0C671] to-[#C39340] text-[#090B0F]'
                      )}
                    >
                      {isDrive ? <Briefcase className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-card-foreground">{n.title}</p>
                          <p className="mt-1 text-sm text-muted-foreground">{n.message}</p>
                        </div>
                        {!n.isRead && <Badge className="pt-gradient-primary border-0 shrink-0">New</Badge>}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-muted-foreground">{n.createdAt ? new Date(n.createdAt).toLocaleString() : 'Recently'}</p>
                        {isDrive && (
                          <Button type="button" size="sm" className="gap-2 pt-gradient-primary border-0" onClick={(e) => { e.preventDefault(); onNavigate('student-drives'); }}>
                            <Briefcase className="h-3.5 w-3.5" /> Apply Now
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              {studentNotifications.length === 0 && (
                <EmptyStateIllustration
                  concept="empty-state"
                  title="You're all caught up"
                  description="No placement notifications or alerts at this moment."
                />
              )}
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  );
}



// Admin Dashboard
function AdminDashboard({ students, drives, applications }: { students: Student[]; drives: PlacementDrive[]; applications: DriveApplication[] }) {
  const nonAdminStudents = students.filter((s: Student) => s.roleKey === 'RoleKey0');
  const activeDrives = drives.filter((d: PlacementDrive) => d.statusKey === 'StatusKey0' || d.statusKey === 'StatusKey1');
  const avgReadiness = nonAdminStudents.length > 0 ? Math.round(nonAdminStudents.reduce((acc: number, s: Student) => acc + (s.readinessScore || 0), 0) / nonAdminStudents.length) : 0;
  const selectedCount = applications.filter((a: DriveApplication) => a.statusKey === 'StatusKey3').length;

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" className="space-y-8">
      <motion.div variants={itemVariants}>
        <div className="pt-gradient-hero relative overflow-hidden rounded-2xl p-6 sm:p-7 shadow-xl shadow-black/50">
          <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#F0C671]/16 blur-3xl" aria-hidden="true" />
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <Badge className="bg-[#090B0F]/85 text-[#FFE1A4] border border-[#F0C671]/35 text-xs">
                <Shield className="h-3.5 w-3.5 mr-1.5 text-[#F0C671]" />
                Placement Cell Control Center
              </Badge>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F3F5F8]">Admin Dashboard</h1>
              <p className="text-sm text-[#B2B9C5] max-w-xl">
                Enterprise overview of active recruitment drives, student readiness metrics, and campus placement outcomes.
              </p>
            </div>
            <div className="hidden md:block w-72 shrink-0">
              <PortalSectionStage3D variant="admin-dashboard" heightClass="h-36" />
            </div>
          </div>
        </div>
      </motion.div>

      <motion.div variants={itemVariants} className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <AnimatedMetricCard icon={Users} value={nonAdminStudents.length} label="Total Students" sublabel="Registered candidates" tone="gold" />
        <AnimatedMetricCard icon={Briefcase} value={activeDrives.length} label="Active Drives" sublabel="Open & upcoming" tone="cyan" />
        <AnimatedMetricCard icon={TrendingUp} value={avgReadiness} suffix="%" label="Avg Readiness" sublabel="Across student profiles" tone="violet" />
        <AnimatedMetricCard icon={CheckCircle} value={selectedCount} label="Students Placed" sublabel="Official selections" tone="emerald" />
      </motion.div>

      <div className="grid gap-6 lg:grid-cols-2">
        <motion.div variants={itemVariants}>
          <Card className="pt-3d-card rounded-2xl">
            <CardHeader>
              <CardTitle>Recent Placement Drives</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {drives.slice(0, 5).map((drive: PlacementDrive) => (
                  <div key={drive.id} className="sp-record flex flex-wrap gap-4 items-center justify-between rounded-xl border border-[#F3F5F8]/10 bg-[#090B0F]/85 p-4 transition-colors hover:bg-[#242933]">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-[#FFE1A4] to-[#F0C671] text-[#090B0F] shadow-sm"><Building2 className="h-5 w-5" /></div>
                      <div>
                        <p className="font-medium text-card-foreground">{drive.companyName}</p>
                        <p className="text-sm text-muted-foreground">{drive.jobRole}</p>
                      </div>
                    </div>
                    <Badge variant={drive.statusKey === 'StatusKey1' ? 'default' : 'secondary'}>{PlacementDriveStatusKeyToLabel[drive.statusKey]}</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={itemVariants}>
          <Card className="pt-3d-card rounded-2xl">
            <CardHeader>
              <CardTitle>Top Performing Students</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {nonAdminStudents.sort((a: Student, b: Student) => (b.readinessScore || 0) - (a.readinessScore || 0)).slice(0, 5).map((s: Student, i: number) => (
                  <div key={s.id} className="sp-record flex flex-wrap gap-4 items-center justify-between rounded-xl border border-[#F3F5F8]/10 bg-[#090B0F]/85 p-4 transition-colors hover:bg-[#242933]">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-teal-600 font-bold text-[#052E16] shadow-sm">{i + 1}</div>
                      <div>
                        <p className="font-medium text-card-foreground">{s.name1}</p>
                        <p className="text-sm text-muted-foreground">{s.rollNumber} • {StudentDepartmentKeyToLabel[s.departmentKey]}</p>
                      </div>
                    </div>
                    <Badge className="pt-gradient-primary border-0">{s.readinessScore}%</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </motion.div>
  );
}



// Admin Students
function AdminStudents({ students }: { students: Student[] }) {
  const nonAdminStudents = students.filter((s: Student) => s.roleKey === 'RoleKey0');

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" className="space-y-8">
      <motion.div variants={itemVariants} className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">Students</h1>
          <p className="mt-1 text-muted-foreground">View and manage student profiles</p>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search students..." className="w-64 pl-9" />
        </div>
      </motion.div>

      <motion.div variants={itemVariants}>
        <PortalSectionStage3D
          variant="admin-students"
          eyebrow="Cohort Directory"
          title="Registered Student Talent"
          subtitle="Monitor academic readiness and placement eligibility across departments"
          heightClass="h-36"
        />
      </motion.div>

      <motion.div variants={itemVariants}>
        <Card className="pt-3d-card rounded-2xl">
          <CardContent className="p-6">
            <div className="space-y-3">
              {nonAdminStudents.map((student: Student) => (
                <div key={student.id} className="sp-record flex flex-wrap gap-4 items-center justify-between rounded-xl border border-[#F3F5F8]/10 bg-[#090B0F]/85 p-4 transition-colors hover:bg-[#242933] hover:border-[#F0C671]/40">
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#FFE1A4] to-[#F0C671] font-bold text-[#090B0F] shadow-sm">{student.name1?.charAt(0) || 'S'}</div>
                    <div>
                      <p className="font-medium text-card-foreground">{student.name1}</p>
                      <p className="text-sm text-muted-foreground">{student.rollNumber} • {StudentDepartmentKeyToLabel[student.departmentKey]} • CGPA: {student.cGPA}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-sm font-medium text-card-foreground">Readiness: {student.readinessScore}%</p>
                      <Progress value={student.readinessScore || 0} className="mt-1 h-2 w-24" />
                    </div>
                    <Button variant="outline" size="sm">View</Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  );
}

// Admin Analytics
function AdminAnalytics({ students, drives }: { students: Student[]; drives: PlacementDrive[] }) {
  const nonAdminStudents = students.filter((s: Student) => s.roleKey === 'RoleKey0');
  const departments = Object.entries(StudentDepartmentKeyToLabel).map(([key, label]) => {
    const deptStudents = nonAdminStudents.filter((s: Student) => s.departmentKey === key);
    const avgReadiness = deptStudents.length > 0 ? Math.round(deptStudents.reduce((acc: number, s: Student) => acc + (s.readinessScore || 0), 0) / deptStudents.length) : 0;
    return { key, label, count: deptStudents.length, avgReadiness };
  });

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" className="space-y-8">
      <motion.div variants={itemVariants}>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">Analytics</h1>
        <p className="mt-1 text-muted-foreground">Placement statistics and insights</p>
      </motion.div>

      <motion.div variants={itemVariants}>
        <PortalSectionStage3D
          variant="admin-analytics"
          eyebrow="Campus Telemetry"
          title="Department Readiness Analytics"
          subtitle="Real-time placement readiness and drive conversion distributions"
          heightClass="h-36"
        />
      </motion.div>

      <motion.div variants={itemVariants}>
        <SpotlightCard className="overflow-hidden">
          <div className="p-6">
            <div className="mb-4">
              <h2 className="font-display text-lg font-semibold text-card-foreground">Department Readiness Overview</h2>
              <p className="text-xs text-muted-foreground">Average placement readiness score across active academic departments</p>
            </div>
            {departments.filter((d) => d.count > 0).length > 0 ? (
              <TremorAnalyticsBarChart
                data={departments
                  .filter((d) => d.count > 0)
                  .map((d) => ({ name: d.label.slice(0, 8), score: d.avgReadiness }))}
                height={220}
              />
            ) : null}
          </div>
        </SpotlightCard>
      </motion.div>

      <motion.div variants={itemVariants}>
        <Card className="pt-3d-card rounded-2xl">
          <CardHeader>
            <CardTitle>Department-wise Statistics</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {departments.filter((d) => d.count > 0).map((dept) => (
                <div key={dept.key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-border/80 bg-muted/15 p-4">
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#FFE1A4] to-[#F0C671] font-bold text-[#090B0F] shadow-sm">{dept.label.slice(0, 3).toUpperCase()}</div>
                    <div>
                      <p className="font-medium text-card-foreground">{dept.label}</p>
                      <p className="text-sm text-muted-foreground">{dept.count} Students • Avg Readiness: {dept.avgReadiness}%</p>
                    </div>
                  </div>
                  <div className="w-full sm:w-48">
                    <Progress value={dept.avgReadiness} className="h-2.5" />
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  );
}

// Admin Notifications
function AdminNotifications({ notifications }: { notifications: Notification[] }) {
  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" className="space-y-8">
      <motion.div variants={itemVariants} className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">Notifications</h1>
          <p className="mt-1 text-muted-foreground">Send and manage notifications</p>
        </div>
        <Button className="gap-2"><Plus className="h-4 w-4" /> Send Notification</Button>
      </motion.div>

      <motion.div variants={itemVariants}>
        <Card>
          <CardContent className="p-6">
            <div className="space-y-3">
              {notifications.slice(0, 10).map((n: Notification) => (
                <div key={n.id} className="flex items-center justify-between rounded-xl border border-border p-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-full bg-primary/10 p-2"><Bell className="h-4 w-4 text-primary" /></div>
                    <div>
                      <p className="font-medium text-card-foreground">{n.title}</p>
                      <p className="text-sm text-muted-foreground">{n.createdAt ? new Date(n.createdAt).toLocaleString() : 'Recently'}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  );
}

// Admin Settings
function AdminSettings() {
  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show" className="space-y-8">
      <motion.div variants={itemVariants}>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">Settings</h1>
        <p className="mt-1 text-muted-foreground">Configure platform settings</p>
      </motion.div>

      <motion.div variants={itemVariants}>
        <Card>
          <CardHeader>
            <CardTitle>General Settings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Default Minimum CGPA</Label>
                <Input type="number" step="0.1" defaultValue="6.0" />
              </div>
              <div className="space-y-2">
                <Label>Academic Year</Label>
                <Select defaultValue="2024-25">
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2024-25">2024-25</SelectItem>
                    <SelectItem value="2025-26">2025-26</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => toast.success('Settings saved!')}>Save Settings</Button>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  );
}

// Main App Content (after login)
function MainAppContent({ role, onLogout }: { role: UserRole; onLogout: () => void }) {
  const { user } = useAuth();
  const { analysesByRole } = useResumeAnalyzer();
  const savedRoleChartData = Object.entries(analysesByRole)
    .filter(([, rec]) => rec && rec.status === 'completed')
    .map(([roleKey, rec]) => ({
      name: roleKey.replace(' Engineer', ' Eng').replace(' Developer', ' Dev'),
      score: Number(rec?.score || 0),
    }));
  const { data: students = [], isLoading: studentsLoading } = useStudentList();
  const { data: drives = [], isLoading: drivesLoading } = usePlacementDriveList();
  const { data: skills = [], isLoading: skillsLoading } = useSkillList();
  const {
    data: studentSkills = [],
    isLoading: studentSkillsLoading,
    error: studentSkillsError,
    refetch: refetchStudentSkills,
  } = useStudentSkillList();
  const { data: notifications = [] } = useNotificationList();
  const { data: eligibilityCriteria = [] } = useEligibilityCriteriaList();
  const { data: driveRequirements = [] } = useDriveRequirementList();
  const { data: applications = [] } = useDriveApplicationList();

  const viewToPathMap: Record<View, string> = {
    'student-dashboard': '/dashboard',
    'student-profile': '/profile',
    'student-drives': '/drives',
    'student-skills': '/skills',
    'student-resume-analyzer': '/resume-analyzer',
    'student-applied-drives': '/applied-drives',
    'student-notifications': '/notifications',
    'admin-dashboard': '/admin/dashboard',
    'admin-drives': '/admin/drives',
    'admin-students': '/admin/students',
    'admin-analytics': '/admin/analytics',
    'admin-notifications': '/admin/notifications',
    'admin-settings': '/admin/settings',
  };

  const pathToViewMap: Record<string, View> = {
    '/': 'student-dashboard',
    '/login': 'student-dashboard',
    '/dashboard': 'student-dashboard',
    '/profile': 'student-profile',
    '/drives': 'student-drives',
    '/skills': 'student-skills',
    '/resume-analyzer': 'student-resume-analyzer',
    '/applied-drives': 'student-applied-drives',
    '/notifications': 'student-notifications',
    '/admin': 'admin-dashboard',
    '/admin/dashboard': 'admin-dashboard',
    '/admin/drives': 'admin-drives',
    '/admin/students': 'admin-students',
    '/admin/analytics': 'admin-analytics',
    '/admin/notifications': 'admin-notifications',
    '/admin/settings': 'admin-settings',
  };

  const getInitialView = (userRole: UserRole): View => {
    if (typeof window !== 'undefined') {
      const path = getAppRoutePath();
      if (path === '/login' || path === '/' || path === '') {
        return userRole === 'admin' ? 'admin-dashboard' : 'student-dashboard';
      }
      const mapped = pathToViewMap[path];
      if (mapped) {
        if (userRole === 'admin' && mapped.startsWith('admin-')) return mapped;
        if (userRole === 'student' && mapped.startsWith('student-')) return mapped;
      }
    }
    return userRole === 'admin' ? 'admin-dashboard' : 'student-dashboard';
  };

  const [currentView, setCurrentView] = useState<View>(() => getInitialView(role));

  // Student Profile State
  const [currentStudent, setCurrentStudent] = useState<Student | undefined>(undefined);
  const [isProfileLoading, setIsProfileLoading] = useState(true);
  const loadedProfileUserIdRef = useRef<string | null>(null);

  // Target Role & Score State from persistent role-based context
  const {
    selectedRole,
    setTargetRole,
    activeRoleRecord,
    isAnalyzing,
    isRestoringAnalyses,
  } = useResumeAnalyzer();

  const latestAnalysisRecord: ResumeAnalysisRecord | null = activeRoleRecord;

  // Synchronize browser history and hashchange/popstate for static-host-safe SPA transitions
  useEffect(() => {
    const handleRouteChange = (event?: PopStateEvent | HashChangeEvent) => {
      const stateView = event && 'state' in event ? (event.state?.view as View | undefined) : undefined;
      if (stateView) {
        setCurrentView(stateView);
      } else if (typeof window !== 'undefined') {
        const path = getAppRoutePath();
        const mapped = pathToViewMap[path];
        if (mapped) {
          setCurrentView(mapped);
        }
      }
    };

    window.addEventListener('popstate', handleRouteChange);
    window.addEventListener('hashchange', handleRouteChange);
    return () => {
      window.removeEventListener('popstate', handleRouteChange);
      window.removeEventListener('hashchange', handleRouteChange);
    };
  }, []);

  // Ensure current browser URL hash is synchronized with active view
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const currentPath = getAppRoutePath();
      if (currentPath === '/login' || currentPath === '/' || currentPath === '') {
        const targetPath = viewToPathMap[currentView] || (role === 'admin' ? '/admin/dashboard' : '/dashboard');
        setAppRoutePath(targetPath, { view: currentView }, true);
      }
    }
  }, [currentView, role]);

  const handleNavigate = (view: View) => {
    setCurrentView(view);
    const targetPath = viewToPathMap[view];
    if (targetPath && typeof window !== 'undefined' && getAppRoutePath() !== targetPath) {
      setAppRoutePath(targetPath, { view }, false);
    }
  };

  useEffect(() => {
    const userId = user?.id;
    if (!user || !userId) {
      loadedProfileUserIdRef.current = null;
      setIsProfileLoading(false);
      return;
    }

    if (loadedProfileUserIdRef.current === userId) {
      setIsProfileLoading(false);
      return;
    }

    let cancelled = false;
    setIsProfileLoading(true);
    getOrCreateStudentProfile(user)
      .then((prof) => {
        if (!cancelled) {
          loadedProfileUserIdRef.current = userId;
          setCurrentStudent(prof);
          setIsProfileLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIsProfileLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const isLoading =
    (studentsLoading && students.length === 0) ||
    (drivesLoading && drives.length === 0) ||
    (skillsLoading && skills.length === 0) ||
    (isProfileLoading && !currentStudent);

  const renderView = () => {
    if (isLoading) {
      return (
        <div className="space-y-6">
          <Skeleton className="h-10 w-64" aria-hidden="true" />
          <div className="grid gap-4 md:grid-cols-4">
            {[1, 2, 3, 4].map((i: number) => <Skeleton key={i} className="h-32" aria-hidden="true" />)}
          </div>
        </div>
      );
    }

    switch (currentView) {
      case 'student-dashboard': return <StudentDashboard student={currentStudent} drives={drives} studentSkills={studentSkills} notifications={notifications} skills={skills} eligibilityCriteria={eligibilityCriteria} driveRequirements={driveRequirements} applications={applications} onNavigate={handleNavigate} selectedTargetRole={selectedRole} onSelectTargetRole={setTargetRole} latestAnalysis={latestAnalysisRecord} isAnalysisLoading={isAnalyzing || isRestoringAnalyses} />;
      case 'student-profile': return <StudentProfile student={currentStudent} studentSkills={studentSkills} skills={skills} skillsLoading={studentSkillsLoading} skillsError={studentSkillsError} onRetrySkills={() => refetchStudentSkills()} onProfileUpdated={setCurrentStudent} onNavigate={handleNavigate} />;
      case 'student-drives': return <StudentDrives student={currentStudent} drives={drives} studentSkills={studentSkills} skills={skills} eligibilityCriteria={eligibilityCriteria} driveRequirements={driveRequirements} applications={applications} latestAnalysis={latestAnalysisRecord} />;
      case 'student-skills': return <StudentSkillsAnalysis student={currentStudent} studentSkills={studentSkills} skills={skills} driveRequirements={driveRequirements} selectedTargetRole={selectedRole} onSelectTargetRole={setTargetRole} latestAnalysis={latestAnalysisRecord} isAnalysisLoading={isAnalyzing || isRestoringAnalyses} onNavigate={handleNavigate} />;
      case 'student-notifications': return <StudentNotifications notifications={notifications} student={currentStudent} onNavigate={handleNavigate} />;
      case 'student-applied-drives': return <StudentAppliedDrives student={currentStudent} drives={drives} applications={applications} eligibilityCriteria={eligibilityCriteria} isLoading={isLoading} onNavigate={handleNavigate} />;
      case 'student-resume-analyzer': return <StudentResumeAnalyzer student={currentStudent} drives={drives} />;
      case 'admin-dashboard': return <AdminDashboard students={students} drives={drives} applications={applications} />;
      case 'admin-drives': return <AdminManageDrives drives={drives} skills={skills} eligibilityCriteria={eligibilityCriteria} driveRequirements={driveRequirements} />;
      case 'admin-students': return <AdminStudents students={students} />;
      case 'admin-analytics': return <AdminAnalytics students={students} drives={drives} />;
      case 'admin-notifications': return <AdminNotifications notifications={notifications} />;
      case 'admin-settings': return <AdminSettings />;
      default: return <StudentDashboard student={currentStudent} drives={drives} studentSkills={studentSkills} notifications={notifications} skills={skills} eligibilityCriteria={eligibilityCriteria} driveRequirements={driveRequirements} applications={applications} onNavigate={handleNavigate} selectedTargetRole={selectedRole} onSelectTargetRole={setTargetRole} latestAnalysis={latestAnalysisRecord} isAnalysisLoading={isAnalyzing} />;
    }
  };

  const { isTabHidden } = useMotionAndViewport();

  return (
    <SidebarProvider>
      <div className={cn('flex min-h-screen w-full pt-ambient-canvas', isTabHidden && 'pt-tab-paused')}>
        <AppSidebar role={role} currentView={currentView} onNavigate={handleNavigate} />
        <main className="sp-main flex-1 min-w-0 overflow-x-clip">
          <div className="sp-toolbar sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-[#F3F5F8]/10 bg-[#090B0F]/85 px-4 sm:px-6 backdrop-blur-md">
            <div className="flex items-center gap-3">
              <SidebarTrigger />
              <span className="hidden sm:inline-block text-xs font-medium text-[#B2B9C5]">
                AI-Powered Placement &amp; Skill Gap Platform
              </span>
            </div>
            <div className="flex items-center gap-2.5 sm:gap-3">
              <Badge
                variant="outline"
                className="gap-1.5 px-3 py-1 font-medium border shadow-xs bg-[#151920] text-[#FFE1A4] border-[#F0C671]/35"
              >
                {role === 'student' ? (
                  <UserCircle className="h-3.5 w-3.5 text-[#F0C671]" />
                ) : (
                  <Shield className="h-3.5 w-3.5 text-[#F0C671]" />
                )}
                {role === 'student' ? 'Student Portal' : 'Admin Portal'}
              </Badge>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={(e) => { e.preventDefault(); onLogout(); }}
                className="gap-2 rounded-full border-[#F3F5F8]/16 bg-[#151920] text-[#F3F5F8] hover:border-rose-400/60 hover:bg-rose-950/40 hover:text-rose-200 transition-colors"
              >
                <LogOut className="h-4 w-4" />
                <span className="sr-only sm:not-sr-only">Logout</span>
              </Button>
            </div>
          </div>
          <div className="sp-workspace p-4 sm:p-6 max-w-[1600px] mx-auto">
            {!user && (
              <InMemoryDataBanner show={HAS_IN_MEMORY_TABLES} message="This app uses draft tables for testing. Data entered won't be saved. Contact the app owner to enable storage." className="mb-6 bg-warning/10 text-warning-foreground border-warning/30" />
            )}
            <AnimatePresence mode="wait">
              <motion.div key={currentView} data-view={currentView} initial={{ opacity: 0, y: 10, scale: .99 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: .995 }} transition={{ duration: 0.2, ease: "easeOut" as const }}>
                {renderView()}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}

// App Content with Supabase Authentication & Protected Routes
function AppContent() {
  const { user, loading, isRecoverySession, signOut } = useAuth();
  const { resetResumeAnalyzerWorkspace } = useResumeAnalyzer();
  const [currentPathname, setCurrentPathname] = useState<string>(() => getAppRoutePath());
  const [userRole, setUserRole] = useState<UserRole>(() => {
    if (typeof sessionStorage !== 'undefined') {
      const pendingRole = sessionStorage.getItem('placetrack_oauth_role');
      if (pendingRole === 'admin' || pendingRole === 'student') {
        return pendingRole;
      }
    }
    return 'student';
  });
  const wasLoggedInRef = useRef<boolean>(false);

  // Detect synchronously whether a returning session likely exists in localStorage.
  // Returning users & reset-password links enter directly into the laptop display screen.
  const [hasLikelyStoredSession] = useState<boolean>(() => {
    if (typeof localStorage === 'undefined') return false;
    try {
      if (localStorage.getItem('placetrack_demo_auth_user')) return true;
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
          return true;
        }
      }
    } catch {
      return false;
    }
    return false;
  });

  const isResetRoute = currentPathname === '/reset-password' || isRecoverySession;
  const screenKey = isResetRoute ? 'reset-password' : user ? `portal-${userRole}` : 'login';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleRouteSync = () => {
      setCurrentPathname(getAppRoutePath());
    };
    window.addEventListener('popstate', handleRouteSync);
    window.addEventListener('hashchange', handleRouteSync);
    return () => {
      window.removeEventListener('popstate', handleRouteSync);
      window.removeEventListener('hashchange', handleRouteSync);
    };
  }, []);

  useEffect(() => {
    if (isRecoverySession && currentPathname !== '/reset-password' && typeof window !== 'undefined') {
      setAppRoutePath('/reset-password', undefined, true);
      setCurrentPathname('/reset-password');
      return;
    }

    if (user && !isRecoverySession && currentPathname !== '/reset-password') {
      let activeRole = userRole;
      if (typeof sessionStorage !== 'undefined') {
        const pendingRole = sessionStorage.getItem('placetrack_oauth_role');
        if (pendingRole === 'admin' || pendingRole === 'student') {
          activeRole = pendingRole;
          sessionStorage.removeItem('placetrack_oauth_role');
          if (pendingRole !== userRole) {
            setUserRole(pendingRole);
          }
        }
      }
      if (!wasLoggedInRef.current) {
        // Transition from logged-out to logged-in: always start at Dashboard
        wasLoggedInRef.current = true;
        const targetPath = activeRole === 'admin' ? '/admin/dashboard' : '/dashboard';
        const targetView = activeRole === 'admin' ? 'admin-dashboard' : 'student-dashboard';
        if (typeof window !== 'undefined') {
          const currentPath = getAppRoutePath();
          if (currentPath === '/login' || currentPath === '' || currentPath === '/') {
            setAppRoutePath(targetPath, { view: targetView }, true);
            setCurrentPathname(targetPath);
          }
        }
      }
    } else if (!user) {
      wasLoggedInRef.current = false;
    }
  }, [user?.id, userRole, isRecoverySession, currentPathname]);

  const handleLogin = (role: UserRole) => {
    setUserRole(role);
    const targetPath = role === 'admin' ? '/admin/dashboard' : '/dashboard';
    const targetView = role === 'admin' ? 'admin-dashboard' : 'student-dashboard';
    if (typeof window !== 'undefined') {
      setAppRoutePath(targetPath, { view: targetView }, false);
      setCurrentPathname(targetPath);
    }
  };

  const handleLogout = async () => {
    toast.dismiss();
    resetResumeAnalyzerWorkspace();
    await signOut();
    queryClient.clear(); // Clear all cached queries for security/isolation
    setUserRole('student');
    if (typeof window !== 'undefined') {
      setAppRoutePath('/login', undefined, false);
      setCurrentPathname('/login');
    }
  };

  const handleResetRedirectToLogin = () => {
    if (typeof window !== 'undefined') {
      setAppRoutePath('/login', undefined, true);
      setCurrentPathname('/login');
    }
  };

  // Single persistent 3D laptop workspace hosting the ENTIRE PlaceTrack application
  return (
    <PersistentLaptopShell
      authReady={!loading}
      isAuthenticated={Boolean(user)}
      initialAppMode={hasLikelyStoredSession || isResetRoute}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={screenKey}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="h-full w-full"
        >
          {loading && hasLikelyStoredSession ? (
            <div className="flex h-full min-h-full w-full items-center justify-center bg-[#090B0F]" aria-hidden="true" />
          ) : isResetRoute ? (
            <ResetPasswordPage onRedirectToLogin={handleResetRedirectToLogin} />
          ) : user ? (
            <MainAppContent role={userRole} onLogout={handleLogout} />
          ) : (
            <LoginPortal onLogin={handleLogin} />
          )}
        </motion.div>
      </AnimatePresence>
    </PersistentLaptopShell>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary resetQueryCache>
        <JotaiProvider>
          <AuthProvider>
            <ResumeAnalyzerProvider>
              <SpatialMotion><AppContent /></SpatialMotion>
              <Toaster richColors />
            </ResumeAnalyzerProvider>
          </AuthProvider>
        </JotaiProvider>
      </ErrorBoundary>
    </QueryClientProvider>
  );
}

export default App;
