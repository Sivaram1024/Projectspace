import React, { memo, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Briefcase,
  Building2,
  CheckCircle2,
  Compass,
  FileSearch,
  FileText,
  Sparkles,
  Target,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface SkillBarItem {
  name: string;
  value: number;
  categoryLabel: string;
  barClass: string;
  glowStyle: string;
}

const ILLUSTRATIVE_SKILLS: SkillBarItem[] = [
  {
    name: 'Python',
    value: 92,
    categoryLabel: 'Matched',
    barClass: 'bg-emerald-400',
    glowStyle: '0 0 10px rgba(52, 211, 153, 0.55)',
  },
  {
    name: 'SQL',
    value: 86,
    categoryLabel: 'Matched',
    barClass: 'bg-emerald-400',
    glowStyle: '0 0 10px rgba(52, 211, 153, 0.5)',
  },
  {
    name: 'Power BI',
    value: 58,
    categoryLabel: 'Develop',
    barClass: 'bg-amber-400',
    glowStyle: '0 0 10px rgba(251, 191, 36, 0.5)',
  },
  {
    name: 'Machine Learning',
    value: 74,
    categoryLabel: 'Learning',
    barClass: 'bg-sky-400',
    glowStyle: '0 0 10px rgba(56, 189, 248, 0.55)',
  },
  {
    name: 'Communication',
    value: 84,
    categoryLabel: 'Readiness',
    barClass: 'bg-purple-400',
    glowStyle: '0 0 10px rgba(192, 132, 252, 0.55)',
  },
];

const DETECTED_SKILLS = ['Python', 'SQL', 'Power BI', 'ML'];

const OPPORTUNITY_ROLES = [
  { role: 'Data Analyst', tag: 'Skill Match', icon: Briefcase },
  { role: 'Software Engineer', tag: 'Role Fit', icon: Building2 },
  { role: 'Full Stack Dev', tag: 'Eligible', icon: Target },
];

const JOURNEY_STAGES = [
  { label: 'Student Profile', icon: UserCheck },
  { label: 'Resume Analysis', icon: FileSearch },
  { label: 'Skill Gap Detection', icon: TrendingUp },
  { label: 'Placement Matching', icon: Briefcase },
  { label: 'Career Opportunities', icon: Compass },
];

const GROWTH_BARS = [34, 48, 62, 78, 92];

/**
 * Cohesive animated branding showcase illustrating PlaceTrack's core workflow.
 * All data shown is explicitly illustrative and decoupled from form/auth state.
 */
export const BrandingShowcase = memo(function BrandingShowcase({
  reducedMotion,
  isTabHidden,
}: {
  reducedMotion: boolean;
  isTabHidden: boolean;
}) {
  // Scan step cycles 0..5 (0: initial, 1..4: sequential skill checks + score ramp, 5: hold before reset)
  const [scanStep, setScanStep] = useState<number>(reducedMotion ? 4 : 0);
  const [journeyStage, setJourneyStage] = useState<number>(reducedMotion ? 4 : 0);
  const [barsReady, setBarsReady] = useState<boolean>(reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setScanStep(4);
      setJourneyStage(4);
      setBarsReady(true);
      return;
    }

    const barTimer = window.setTimeout(() => setBarsReady(true), 220);

    if (isTabHidden) {
      return () => window.clearTimeout(barTimer);
    }

    const cycleTimer = window.setInterval(() => {
      setScanStep((prev) => (prev >= 5 ? 0 : prev + 1));
      setJourneyStage((prev) => (prev + 1) % JOURNEY_STAGES.length);
    }, 900);

    return () => {
      window.clearTimeout(barTimer);
      window.clearInterval(cycleTimer);
    };
  }, [reducedMotion, isTabHidden]);

  const activeChecks = reducedMotion ? 4 : Math.min(4, scanStep);
  const illustrativeScore =
    scanStep === 0 ? 18 : scanStep === 1 ? 42 : scanStep === 2 ? 64 : scanStep === 3 ? 78 : 86;

  const ringRadius = 18;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - illustrativeScore / 100);

  return (
    <div
      className="auth-illustration relative w-full select-none"
      aria-hidden="true"
    >
      {/* Minimal ambient SVG connecting backdrop & moving data particle */}
      <svg
        viewBox="0 0 640 380"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
      >
        <defs>
          <linearGradient id="showcase-line-grad" x1="40" y1="290" x2="600" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.25" />
            <stop offset="50%" stopColor="#818CF8" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#C084FC" stopOpacity="0.35" />
          </linearGradient>
        </defs>
        <circle cx="320" cy="185" r="145" stroke="rgba(255,255,255,0.08)" strokeDasharray="4 6" />
        <circle cx="320" cy="185" r="95" stroke="rgba(6,182,212,0.14)" />
        <path
          d="M36 270 C 160 220, 230 140, 340 165 C 445 190, 510 105, 608 75"
          stroke="url(#showcase-line-grad)"
          strokeWidth="1.5"
          strokeDasharray="5 5"
        />
        {/* Minimal glowing data nodes */}
        <circle cx="110" cy="235" r="3" fill="#06B6D4" opacity="0.85" />
        <circle cx="340" cy="165" r="3.5" fill="#A78BFA" opacity="0.9" />
        <circle cx="530" cy="108" r="3" fill="#38BDF8" opacity="0.85" />
      </svg>

      {/* Cohesive Layered Container */}
      <div className="relative z-10 flex w-full max-w-[600px] flex-col gap-2.5 lg:gap-3">
        {/* Top Row: Central Resume + Skill Gap Hero Card alongside Supporting Chart & Opportunity Cards */}
        <div className="grid grid-cols-12 items-stretch gap-2.5 lg:gap-3">
          {/* Central Hero Card: A. Animated Resume Analysis + B. Skill Gap Analysis */}
          <div className="col-span-7 rounded-2xl border border-white/20 bg-slate-950/35 p-3 lg:p-3.5 backdrop-blur-md shadow-xl shadow-slate-950/30 flex flex-col justify-between gap-2.5">
            {/* Header + Illustrative Label */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan-400/20 text-cyan-200 ring-1 ring-cyan-300/35">
                  <FileSearch className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate font-display text-xs font-semibold text-white">
                    Resume &amp; Skill Analysis
                  </p>
                  <p className="truncate text-[10px] text-cyan-200/80">Illustrative Demo</p>
                </div>
              </div>

              {/* Circular Resume Match Score */}
              <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
                <svg className="h-11 w-11 -rotate-90" viewBox="0 0 44 44">
                  <circle
                    cx="22"
                    cy="22"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="3.5"
                  />
                  <circle
                    cx="22"
                    cy="22"
                    r={ringRadius}
                    fill="none"
                    stroke="#22D3EE"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    style={{ transition: reducedMotion ? 'none' : 'stroke-dashoffset 650ms ease-out' }}
                  />
                </svg>
                <span className="absolute font-display text-[10px] font-bold text-white">
                  {illustrativeScore}%
                </span>
              </div>
            </div>

            {/* A. Animated Resume Document Scanner */}
            <div className="relative overflow-hidden rounded-xl border border-white/15 bg-white/[0.07] p-2.5">
              {/* Moving Scanning Beam */}
              {!reducedMotion && (
                <div
                  className="auth-scan-beam pointer-events-none absolute inset-x-0 top-0 h-5 bg-gradient-to-b from-transparent via-cyan-400/35 to-transparent"
                />
              )}
              <div className="flex items-start gap-2.5">
                <div className="flex h-8 w-7 shrink-0 items-center justify-center rounded-md border border-white/20 bg-indigo-500/30 text-indigo-100">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="flex-1 space-y-1.5 min-w-0">
                  <div className="h-1.5 w-3/4 rounded-full bg-white/30" />
                  <div className="h-1.5 w-1/2 rounded-full bg-white/20" />
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {DETECTED_SKILLS.map((skill, idx) => {
                      const detected = idx < activeChecks;
                      return (
                        <span
                          key={skill}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9.5px] font-medium transition-all duration-300',
                            detected
                              ? 'bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-300/40'
                              : 'bg-white/10 text-slate-300/75'
                          )}
                        >
                          <CheckCircle2
                            className={cn(
                              'h-2.5 w-2.5 transition-all duration-300',
                              detected ? 'scale-100 text-emerald-300 opacity-100' : 'scale-75 text-slate-400 opacity-45'
                            )}
                          />
                          {skill}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* B. Animated Skill Gap Analysis Progress Bars */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[9.5px] text-slate-200/80">
                <span className="font-medium">Skill Readiness Breakdown</span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-sky-400" />
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-purple-400" />
                </span>
              </div>
              {ILLUSTRATIVE_SKILLS.map((item, idx) => (
                <div key={item.name} className="space-y-0.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-medium text-slate-100">{item.name}</span>
                    <span className="text-[9.5px] text-slate-300/80">{item.categoryLabel}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                    <div
                      className={cn('h-full rounded-full', item.barClass)}
                      style={{
                        width: barsReady ? `${item.value}%` : '0%',
                        boxShadow: barsReady ? item.glowStyle : 'none',
                        transition: reducedMotion
                          ? 'none'
                          : `width ${1250 + idx * 110}ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 500ms ease`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: D. Animated Career Growth Chart + C. Floating Placement Opportunities */}
          <div className="col-span-5 flex flex-col justify-between gap-2.5 lg:gap-3">
            {/* D. Animated Career Growth Chart */}
            <div className="auth-float-slow rounded-2xl border border-white/20 bg-white/10 p-3 backdrop-blur-md shadow-lg shadow-slate-950/20">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-purple-400/25 text-purple-100 ring-1 ring-purple-300/35">
                    <TrendingUp className="h-3.5 w-3.5" />
                  </div>
                  <p className="truncate font-display text-[11px] font-semibold text-white">
                    Career Growth
                  </p>
                </div>
                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-400/20 px-1.5 py-0.5 text-[9.5px] font-medium text-emerald-200 ring-1 ring-emerald-300/30">
                  <Sparkles className="h-2.5 w-2.5" />
                  Upward
                </span>
              </div>

              {/* Ascending Bar Chart + Animated SVG Trend Line */}
              <div className="relative mt-2.5 h-[68px] w-full">
                <div className="absolute inset-0 flex items-end justify-between gap-1.5 px-1">
                  {GROWTH_BARS.map((heightPct, idx) => (
                    <div key={idx} className="flex h-full flex-1 items-end">
                      <div
                        className="w-full rounded-t-md bg-gradient-to-t from-blue-500/60 via-indigo-400/80 to-cyan-300"
                        style={{
                          height: barsReady ? `${heightPct}%` : '8%',
                          transition: reducedMotion
                            ? 'none'
                            : `height ${1200 + idx * 120}ms cubic-bezier(0.22, 1, 0.36, 1)`,
                        }}
                      />
                    </div>
                  ))}
                </div>

                {/* SVG Animated Trend Line & Glowing Data Points */}
                <svg viewBox="0 0 180 68" className="pointer-events-none relative z-10 h-full w-full" fill="none">
                  <motion.path
                    d="M 14 52 L 50 41 L 88 32 L 126 20 L 164 10"
                    stroke="#FDE68A"
                    strokeWidth="2"
                    strokeLinecap="round"
                    initial={reducedMotion ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0.4 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: reducedMotion ? 0 : 1.5, ease: 'easeOut', delay: 0.25 }}
                  />
                  {[
                    { cx: 14, cy: 52 },
                    { cx: 50, cy: 41 },
                    { cx: 88, cy: 32 },
                    { cx: 126, cy: 20 },
                    { cx: 164, cy: 10 },
                  ].map((pt, i) => (
                    <motion.circle
                      key={i}
                      cx={pt.cx}
                      cy={pt.cy}
                      r="3"
                      fill="#FFFFFF"
                      stroke="#06B6D4"
                      strokeWidth="1.5"
                      initial={reducedMotion ? { scale: 1, opacity: 1 } : { scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: reducedMotion ? 0 : 0.3, delay: reducedMotion ? 0 : 0.4 + i * 0.2 }}
                    />
                  ))}
                </svg>
              </div>
            </div>

            {/* C. Floating Placement Opportunities (Illustrative Roles) */}
            <div className="auth-float-delayed rounded-2xl border border-white/20 bg-white/10 p-3 backdrop-blur-md shadow-lg shadow-slate-950/20 flex-1 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <p className="font-display text-[11px] font-semibold text-white">
                  Placement Opportunities
                </p>
                <span className="text-[9.5px] text-slate-300/75">Illustrative</span>
              </div>

              <div className="mt-2 space-y-1.5">
                {OPPORTUNITY_ROLES.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <motion.div
                      key={item.role}
                      initial={reducedMotion ? false : { opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{
                        duration: reducedMotion ? 0 : 0.4,
                        delay: reducedMotion ? 0 : 0.35 + idx * 0.12,
                      }}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-950/25 px-2 py-1.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-indigo-400/25 text-cyan-200">
                          <Icon className="h-3 w-3" />
                        </div>
                        <span className="truncate text-[10.5px] font-medium text-white">{item.role}</span>
                      </div>
                      <span className="shrink-0 rounded-full bg-cyan-400/20 px-1.5 py-0.5 text-[9px] font-medium text-cyan-100 ring-1 ring-cyan-300/30">
                        {item.tag}
                      </span>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* E. Connected Career Journey Workflow */}
        <div className="relative rounded-2xl border border-white/15 bg-slate-950/30 px-3 py-2 backdrop-blur-md">
          <div className="relative flex items-center justify-between gap-1">
            {/* Glowing connecting track */}
            <div className="pointer-events-none absolute left-5 right-5 top-3.5 h-0.5 bg-white/15">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-indigo-400 to-purple-400"
                style={{
                  width: `${(journeyStage / (JOURNEY_STAGES.length - 1)) * 100}%`,
                  boxShadow: '0 0 8px rgba(34, 211, 238, 0.7)',
                  transition: reducedMotion ? 'none' : 'width 550ms ease-out',
                }}
              />
            </div>

            {JOURNEY_STAGES.map((stage, idx) => {
              const Icon = stage.icon;
              const isActive = idx === journeyStage;
              const isCompleted = idx <= journeyStage;
              return (
                <div key={stage.label} className="relative z-10 flex flex-1 flex-col items-center text-center">
                  <div
                    className={cn(
                      'flex h-7 w-7 items-center justify-center rounded-full border transition-all duration-300',
                      isActive
                        ? 'scale-110 border-cyan-300 bg-cyan-400/30 text-white shadow-[0_0_12px_rgba(34,211,238,0.65)]'
                        : isCompleted
                          ? 'border-indigo-300/50 bg-indigo-500/40 text-cyan-100'
                          : 'border-white/20 bg-slate-900/70 text-slate-300/70'
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <span
                    className={cn(
                      'mt-1 text-[9px] leading-tight transition-colors duration-300',
                      isActive ? 'font-semibold text-cyan-200' : 'text-slate-200/75'
                    )}
                  >
                    {stage.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
});
