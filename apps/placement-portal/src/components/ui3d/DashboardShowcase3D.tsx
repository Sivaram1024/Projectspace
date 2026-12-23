import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useElementInView, useContextLoss } from './spatial/SpatialPrimitives';
import { ArrowRight, Briefcase, CheckCircle2, FileSearch, Layers, Sparkles, Target, TrendingUp } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { PlaceTrackModuleId } from './PlaceTrackFeatureObjects3D';
const DashboardCanvas = React.lazy(() => import('./spatial/DashboardCanvas'));
import { StudioRenderPanel, WebGLErrorBoundary } from './PremiumComponents';
import { useMotionAndViewport } from './use-reduced-motion-visibility';

export interface DashboardShowcaseMetrics {
  studentName: string;
  selectedRole: string;
  readinessScore: number;
  hasAnalysis: boolean;
  analyzedFileName?: string | null;
  analyzedRolesCount: number;
  totalRolesCount: number;
  eligibleDrivesCount: number;
  totalActiveDrivesCount: number;
  applicationsCount: number;
  skillsCount: number;
  matchedSkillsCount: number;
  missingSkillsCount: number;
}

interface ShowcaseItemMeta {
  id: PlaceTrackModuleId;
  indexLabel: string;
  title: string;
  subtitle: string;
  targetView: string;
  ctaLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SHOWCASE_ITEMS: ShowcaseItemMeta[] = [
  {
    id: 'placement-tracking',
    indexLabel: '01',
    title: 'Placement Tracking',
    subtitle: 'Company drives & live eligibility',
    targetView: 'student-drives',
    ctaLabel: 'Open Placement Drives',
    icon: Briefcase,
  },
  {
    id: 'resume-analyzer',
    indexLabel: '02',
    title: 'Resume Analyzer',
    subtitle: 'Layered document & AI extraction',
    targetView: 'student-resume-analyzer',
    ctaLabel: 'Open Resume Analyzer',
    icon: FileSearch,
  },
  {
    id: 'readiness-score',
    indexLabel: '03',
    title: 'Placement Readiness Score',
    subtitle: 'Role-specific match telemetry',
    targetView: 'student-skills',
    ctaLabel: 'View Readiness Breakdown',
    icon: Sparkles,
  },
  {
    id: 'skill-gap',
    indexLabel: '04',
    title: 'Skill Gap Analysis',
    subtitle: 'Matched & missing skill clusters',
    targetView: 'student-skills',
    ctaLabel: 'Inspect Skill Gaps',
    icon: Layers,
  },
  {
    id: 'career-progress',
    indexLabel: '05',
    title: 'Career Progress Tracking',
    subtitle: 'Milestones & submitted applications',
    targetView: 'student-applied-drives',
    ctaLabel: 'Track Applications',
    icon: TrendingUp,
  },
];

/**
 * CalmCore-inspired 5-Object PlaceTrack Dashboard 3D Hero Stage.
 * Preserves full interactivity, zero artificial delay, real Supabase metrics,
 * and automatic pause when scrolled offscreen or tab-hidden.
 */
export function DashboardShowcase3D({
  metrics,
  onNavigate,
}: {
  metrics: DashboardShowcaseMetrics;
  onNavigate: (view: any) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inView = useElementInView(containerRef);
  const { isTabHidden, reducedMotion, isSmallScreen, webGLSupported } = useMotionAndViewport();
  const [selectedId, setSelectedId] = useState<PlaceTrackModuleId | null>('readiness-score');

  const activeMeta = useMemo(
    () => SHOWCASE_ITEMS.find((item) => item.id === selectedId) || SHOWCASE_ITEMS[2],
    [selectedId]
  );

  const liveReadout = useMemo(() => {
    switch (activeMeta.id) {
      case 'placement-tracking':
        return {
          metricValue: `${metrics.eligibleDrivesCount} / ${metrics.totalActiveDrivesCount}`,
          metricLabel: 'Eligible Active Campus Drives',
          detail: `${metrics.eligibleDrivesCount} open opportunities match your verified academic & skill profile.`,
        };
      case 'resume-analyzer':
        return {
          metricValue: metrics.hasAnalysis ? `${metrics.analyzedRolesCount}/${metrics.totalRolesCount}` : 'Ready',
          metricLabel: 'Saved Role Analyses',
          detail: metrics.analyzedFileName
            ? `Latest for ${metrics.selectedRole}: ${metrics.analyzedFileName}`
            : `Upload a resume to evaluate role-specific match for ${metrics.selectedRole}.`,
        };
      case 'readiness-score':
        return {
          metricValue: `${metrics.hasAnalysis ? metrics.readinessScore : 0}%`,
          metricLabel: `${metrics.selectedRole} Readiness`,
          detail: metrics.hasAnalysis
            ? `Calculated from your saved ${metrics.selectedRole} resume analysis.`
            : `Not analyzed yet for ${metrics.selectedRole}. Analyze a resume to generate your score.`,
        };
      case 'skill-gap':
        return {
          metricValue: metrics.hasAnalysis
            ? `${metrics.matchedSkillsCount} / ${metrics.matchedSkillsCount + metrics.missingSkillsCount}`
            : `${metrics.skillsCount}`,
          metricLabel: metrics.hasAnalysis ? 'Matched vs Required Skills' : 'Profile Skills Added',
          detail: metrics.hasAnalysis
            ? `${metrics.matchedSkillsCount} matched, ${metrics.missingSkillsCount} gaps identified for ${metrics.selectedRole}.`
            : `${metrics.skillsCount} skills recorded in your profile. Run a role analysis to see gaps.`,
        };
      case 'career-progress':
        return {
          metricValue: `${metrics.applicationsCount}`,
          metricLabel: 'Submitted Applications',
          detail: `${metrics.applicationsCount} active applications tracked alongside ${metrics.skillsCount} profile skills.`,
        };
    }
  }, [activeMeta.id, metrics]);

  const lost = useContextLoss(containerRef);
  const shouldRenderWebGL = !lost && webGLSupported && !reducedMotion && !isSmallScreen;
  const paused = isTabHidden || !inView;

  const fallbackView = (
    <StudioRenderPanel
      asset="analytics-towers"
      eyebrow="Career overview"
      title={activeMeta.title}
      subtitle={liveReadout.detail}
      heightClass="h-[250px] sm:h-[290px]"
    />
  );

  return (
    <div
      ref={containerRef}
      className="sp-dashboard relative overflow-hidden rounded-3xl border border-[#F3F5F8]/14 bg-gradient-to-br from-[#191D25] via-[#101319] to-[#090B0F] shadow-2xl"
    >
      {/* Top Bar: Student Overview + Quick CTA */}
      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#F3F5F8]/10 px-6 py-5">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#F0C671]/35 bg-[#151920] px-3 py-1 text-[11px] font-semibold tracking-wider uppercase text-[#FFE1A4]">
            <Target className="h-3.5 w-3.5 text-[#F0C671]" />
            Career overview · {metrics.selectedRole}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F3F5F8]">
            Welcome back, {metrics.studentName}
          </h1>
          <p className="text-xs sm:text-sm text-[#B2B9C5]">
            Select a module to explore your readiness, skills or applications.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            className="pt-gradient-primary border-0 rounded-full font-bold gap-2 shadow-lg shadow-black/35 px-5"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('student-resume-analyzer');
            }}
          >
            <TrendingUp className="h-4 w-4" />
            {metrics.hasAnalysis ? 'Re-Analyze Resume' : 'Analyze Resume'}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="rounded-full border-[#F3F5F8]/16 bg-[#090B0F]/85 text-[#F3F5F8] hover:bg-[#242933] hover:border-[#F0C671]/60 hover:text-[#FFE1A4] gap-2 px-5"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('student-profile');
            }}
          >
            Update Profile
          </Button>
        </div>
      </div>

      {/* Main Stage: 5-Object 3D Showcase + Focused Module Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="sp-modules lg:col-span-8 relative h-[260px] sm:h-[310px] lg:h-[330px] bg-[radial-gradient(circle_at_50%_45%,rgba(240,198,113,0.12)_0%,rgba(9,11,15,0.96)_72%)]">
          {shouldRenderWebGL ? (
            <WebGLErrorBoundary fallback={fallbackView}>
              <Suspense fallback={fallbackView}>
                <DashboardCanvas
                  selectedId={selectedId} setSelectedId={setSelectedId}
                  paused={paused} metrics={metrics} reducedMotion={reducedMotion}
                />
              </Suspense>
            </WebGLErrorBoundary>
          ) : (
            <div className="p-4 h-full">{fallbackView}</div>
          )}

          {/* Bottom 01..05 Object Selector Strip (CalmCore style adapted to PlaceTrack dark-copper) */}
          <div className="sp-module-strip pointer-events-auto absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-center justify-center gap-1.5">
            {SHOWCASE_ITEMS.map((item) => {
              const isSelected = selectedId === item.id;
              return (
                <button
                  key={item.id}
                  aria-label={item.title}
                  aria-pressed={isSelected}
                  type="button"
                  onClick={() => setSelectedId(isSelected ? null : item.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition-all cursor-pointer border',
                    isSelected
                      ? 'bg-[#FFE1A4] text-[#090B0F] border-[#FFE1A4] font-semibold shadow-md'
                      : 'bg-[#090B0F]/85 text-[#B2B9C5] border-[#F3F5F8]/14 hover:text-[#F3F5F8] hover:border-[#F0C671]/45'
                  )}
                >
                  <item.icon className="sp-module-icon h-4 w-4" />
                  <span className="sp-module-index font-mono text-[10px] opacity-80">{item.indexLabel}</span>
                  <span className="hidden sm:inline">{item.title}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Side Focused Telemetry Card (Actual Live Data, Immediate Access) */}
        <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-[#F3F5F8]/10 bg-[#151920]/80 p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <Badge variant="outline" className="bg-[#090B0F] text-[#F0C671] border-[#F0C671]/35 font-mono text-[11px]">
                {activeMeta.indexLabel} / SELECTED MODULE
              </Badge>
              {selectedId && (
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="text-[11px] text-[#B2B9C5] hover:text-[#F3F5F8] transition-colors cursor-pointer"
                >
                  Show All 5
                </button>
              )}
            </div>

            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0C671]/15 text-[#F0C671] border border-[#F0C671]/30">
                <activeMeta.icon className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-semibold text-[#F3F5F8]">
                  {activeMeta.title}
                </h2>
                <p className="text-xs text-[#B2B9C5]">{activeMeta.subtitle}</p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#F3F5F8]/12 bg-[#090B0F]/90 p-4 space-y-1.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#B2B9C5]">
                {liveReadout.metricLabel}
              </p>
              <p className="font-display text-3xl font-bold tracking-tight text-[#FFE1A4] tabular-nums">
                {liveReadout.metricValue}
              </p>
              <p className="text-xs text-[#B2B9C5] leading-relaxed">{liveReadout.detail}</p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full justify-between rounded-xl border-[#F0C671]/40 bg-[#191D25] text-[#FFE1A4] hover:bg-[#F0C671] hover:text-[#090B0F] transition-all cursor-pointer"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(activeMeta.targetView);
            }}
          >
            <span>{activeMeta.ctaLabel}</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Tactile 3D-inspired Placement Readiness Score Gauge with smooth numeric counting
 * and realistic metallic bevel depth (strictly using actual saved score or 0%).
 */
export function ReadinessScoreGauge3D({
  score,
  hasAnalysis,
  size = 134,
}: {
  score: number;
  hasAnalysis: boolean;
  size?: number;
}) {
  const { reducedMotion } = useMotionAndViewport();
  const targetValue = hasAnalysis ? Math.max(0, Math.min(100, Math.round(score))) : 0;
  const [displayScore, setDisplayScore] = useState(targetValue);

  useEffect(() => {
    if (reducedMotion) {
      setDisplayScore(targetValue);
      return;
    }
    const startVal = displayScore;
    const delta = targetValue - startVal;
    if (delta === 0) return;

    const startTime = performance.now();
    const duration = 620;
    let rafId = 0;

    const step = (now: number) => {
      const p = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplayScore(Math.round(startVal + delta * eased));
      if (p < 1) {
        rafId = requestAnimationFrame(step);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [targetValue, reducedMotion]);

  const strokeWidth = 11;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (displayScore / 100) * circumference;

  const arcStart = !hasAnalysis ? '#454D59' : displayScore >= 75 ? '#34D399' : '#FFE1A4';
  const arcEnd = !hasAnalysis ? '#454D59' : displayScore >= 75 ? '#10B981' : '#F0C671';

  return (
    <div
      className="sp-gauge relative inline-flex items-center justify-center rounded-full shrink-0 p-2 bg-gradient-to-br from-[#30353E] via-[#11141B] to-[#090B0E] border border-[#F3F5F8]/14 shadow-[inset_0_2px_6px_rgba(226,233,245,0.10),0_14px_28px_-12px_rgba(0,0,0,0.85)]"
      style={{ width: size + 16, height: size + 16 }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id="pt-score-ring-3d" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={arcStart} />
            <stop offset="100%" stopColor={arcEnd} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(226, 233, 245, 0.08)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#pt-score-ring-3d)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{
            transition: reducedMotion ? 'none' : 'stroke-dashoffset 680ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      </svg>

      <div className="absolute inset-4 rounded-full bg-gradient-to-b from-[#222730] to-[#090B0F] border border-[#F3F5F8]/10 flex flex-col items-center justify-center text-center shadow-inner">
        <span className="font-display text-3xl font-bold tracking-tight text-[#F3F5F8] tabular-nums leading-none">
          {displayScore}
          <span className="text-sm font-medium text-[#F0C671]">%</span>
        </span>
        <span className="mt-1 text-[10px] font-medium uppercase tracking-widest text-[#B2B9C5]">
          Readiness
        </span>
      </div>
    </div>
  );
}
