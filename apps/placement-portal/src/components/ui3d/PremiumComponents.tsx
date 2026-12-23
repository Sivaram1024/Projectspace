import { GlassSurface } from './spatial/SpatialPrimitives';
import { SheetStack } from './spatial/SpatialStage';
import React, { Component, Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cn } from '@/lib/utils';
import {
  PlaceTrackIllustration,
  type IllustrationConcept,
} from '@/components/ui3d/CareerIllustrations';
import { useMotionAndViewport } from '@/components/ui3d/use-reduced-motion-visibility';

const LazyCareerScene3D = lazy(() => import('@/components/ui3d/CareerScene3D'));

export type StudioRenderAsset =
  | 'resume-scanner'
  | 'career-pipeline'
  | 'analytics-towers'
  | 'career-target'
  | 'placement-kit';

const ASSET_BASE = import.meta.env.BASE_URL;

const STUDIO_RENDER_MAP: Record<StudioRenderAsset, { src: string; alt: string }> = {
  'resume-scanner': {
    src: `${ASSET_BASE}assets/3d/resume-scanner-3d.jpg`,
    alt: 'Stack of glass resume sheets',
  },
  'career-pipeline': {
    src: `${ASSET_BASE}assets/3d/career-pipeline-3d.jpg`,
    alt: 'Glass sheets showing a career path',
  },
  'analytics-towers': {
    src: `${ASSET_BASE}assets/3d/analytics-towers-3d.jpg`,
    alt: 'Glass sheets with an analytics symbol',
  },
  'career-target': {
    src: `${ASSET_BASE}assets/3d/career-target-3d.jpg`,
    alt: 'Gold target and check mark',
  },
  'placement-kit': {
    src: `${ASSET_BASE}assets/3d/placement-kit-3d.jpg`,
    alt: 'Layered placement documents',
  },
};

interface WebGLErrorBoundaryState {
  hasError: boolean;
}

export class WebGLErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  WebGLErrorBoundaryState
> {
  state: WebGLErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): WebGLErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    // Gracefully fall back to static 3D studio render if WebGL context fails
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

/**
 * Interactive Impasto-style 3D studio showcase panel featuring curated high-res
 * studio artwork with smooth pointer parallax, edge-vignette blending, and real overlay badges.
 */
export function StudioRenderPanel({
  asset,
  eyebrow,
  title,
  subtitle,
  children,
  className,
  imageClassName,
  heightClass = 'h-48 sm:h-56',
}: {
  asset: StudioRenderAsset;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  children?: React.ReactNode;
  className?: string;
  imageClassName?: string;
  heightClass?: string;
}) {
  const { reducedMotion, isSmallScreen } = useMotionAndViewport();
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const info = STUDIO_RENDER_MAP[asset];

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reducedMotion || isSmallScreen) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 14;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * 10;
    setOffset({ x, y });
  };

  const handleMouseLeave = () => {
    if (!reducedMotion) setOffset({ x: 0, y: 0 });
  };

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={cn('pt-studio-frame group select-none', heightClass, className)}
    >
      <div
        role="img"
        aria-label={info.alt}
        style={{
          transform: reducedMotion ? undefined : `translate3d(${-offset.x * 0.65}px, ${-offset.y * 0.65}px, 0)`,
          transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className={cn('sp-fallback-art absolute inset-0', imageClassName)}
      >
        <SheetStack artwork={asset === 'resume-scanner' ? 'resume' : asset === 'career-target' ? 'target' : asset === 'placement-kit' ? 'layers' : 'graph'} />
      </div>
      {/* Cinematic edge vignette & studio depth scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090B0F]/92 via-[#090B0F]/30 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#090B0F]/78 via-transparent to-transparent"
      />

      {(eyebrow || title || subtitle || children) && (
        <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
          <div className="min-w-0">
            {eyebrow && <p className="pt-eyebrow mb-1">{eyebrow}</p>}
            {title && (
              <h3 className="font-display text-base sm:text-lg font-semibold text-[#F3F5F8] leading-snug">
                {title}
              </h3>
            )}
            {subtitle && <p className="text-xs text-[#B2B9C5] line-clamp-2 mt-0.5">{subtitle}</p>}
          </div>
          {children && <div className="shrink-0">{children}</div>}
        </div>
      )}
    </motion.div>
  );
}

/**
 * Lazy-loaded interactive Impasto 3D Career Scene with automatic
 * WebGL capability check, reduced-motion guard, tab-visibility pause, and studio fallback.
 */
export function Responsive3DScene({
  variant = 'login',
  fallbackConcept = 'ecosystem',
  fallbackAsset,
  className,
  allowOnSmallScreen = false,
}: {
  variant?: 'login' | 'dashboard' | 'analyzer';
  fallbackConcept?: IllustrationConcept;
  fallbackAsset?: StudioRenderAsset;
  className?: string;
  allowOnSmallScreen?: boolean;
}) {
  const { isTabHidden, reducedMotion, isSmallScreen, webGLSupported } = useMotionAndViewport();

  const shouldRenderWebGL =
    webGLSupported && !reducedMotion && (allowOnSmallScreen || !isSmallScreen);

  const resolvedAsset: StudioRenderAsset | undefined =
    fallbackAsset ??
    (variant === 'analyzer'
      ? 'resume-scanner'
      : variant === 'dashboard'
      ? 'analytics-towers'
      : 'resume-scanner');

  const fallback = resolvedAsset ? (
    <StudioRenderPanel asset={resolvedAsset} heightClass="h-full" className={className} />
  ) : (
    <div className={cn('flex items-center justify-center w-full h-full', className)}>
      <PlaceTrackIllustration
        concept={fallbackConcept}
        className="w-full max-w-[300px] h-auto drop-shadow-xl"
      />
    </div>
  );

  if (!shouldRenderWebGL) {
    return fallback;
  }

  return (
    <WebGLErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <div className={cn('relative w-full h-full', className)}>
          <LazyCareerScene3D
            variant={variant}
            paused={isTabHidden}
            reducedMotion={reducedMotion}
          />
        </div>
      </Suspense>
    </WebGLErrorBoundary>
  );
}

/**
 * Frosted studio glass container with subtle specular top edge & dark slate translucency.
 */
export function GlassCard({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <GlassSurface className={cn('pt-glass-card rounded-2xl', className)}>
      {children}
    </GlassSurface>
  );
}

/**
 * Clean elevated studio card container without moving light beams or spotlight sweeps.
 */
export function SpotlightCard({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <GlassSurface className={cn('pt-3d-card rounded-2xl relative', className)}>
      {children}
    </GlassSurface>
  );
}

/**
 * Controlled CSS 3D perspective tilt wrapper (respects reduced motion & small screens).
 */
export function TiltedCard({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const { reducedMotion, isSmallScreen } = useMotionAndViewport();
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const disabled = reducedMotion || isSmallScreen;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (disabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -py * 5.5, ry: px * 6.5 });
  };

  const handleMouseLeave = () => {
    if (!disabled) setTilt({ rx: 0, ry: 0 });
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ perspective: 950 }}
      className={className}
    >
      <div
        style={{
          transform: disabled ? undefined : `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="w-full h-full"
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Studio-depth metric card with brushed bronze/sapphire/emerald icon badge.
 */
export function AnimatedMetricCard({
  icon: Icon,
  value,
  suffix = '',
  label,
  sublabel,
  tone = 'gold',
  onClick,
  className,
}: {
  icon: LucideIcon;
  value: number;
  suffix?: string;
  label: string;
  sublabel?: string;
  tone?: 'gold' | 'indigo' | 'blue' | 'cyan' | 'emerald' | 'amber' | 'violet' | 'rose';
  onClick?: () => void;
  className?: string;
}) {
  const { reducedMotion } = useMotionAndViewport();
  const [displayValue, setDisplayValue] = useState<number>(value);

  useEffect(() => {
    if (reducedMotion) {
      setDisplayValue(value);
      return;
    }
    const end = Number.isFinite(value) ? value : 0;
    if (end === 0) {
      setDisplayValue(0);
      return;
    }
    const duration = 520;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(end * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, reducedMotion]);

  const toneMap: Record<string, string> = {
    gold: 'from-[#FFE1A4] via-[#F4CB76] to-[#F0C671] text-[#090B0F] shadow-amber-900/25',
    indigo: 'from-[#FFE1A4] via-[#F0C671] to-[#C39340] text-[#090B0F] shadow-amber-900/25',
    blue: 'from-[#F4CB76] to-[#F0C671] text-[#090B0F] shadow-amber-900/25',
    cyan: 'from-[#F0C671] to-[#C39340] text-[#090B0F] shadow-amber-900/25',
    violet: 'from-[#E0BA70] to-[#916522] text-[#F3F5F8] shadow-amber-900/25',
    emerald: 'from-[#34D399] to-[#059669] text-[#042F1E] shadow-emerald-900/25',
    amber: 'from-[#FCD34D] to-[#D97706] text-[#090B0F] shadow-amber-900/25',
    rose: 'from-[#FB7185] to-[#BE123C] text-white shadow-rose-900/25',
  };

  return (
    <motion.div
      whileHover={reducedMotion ? undefined : { y: -4, transition: { duration: 0.2 } }}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.currentTarget.click();
        }
      } : undefined}
      className={cn(
        'sp-stat pt-3d-card rounded-2xl p-5 flex items-center gap-4',
        onClick && 'cursor-pointer',
        className
      )}
    >
      <div
        className={cn(
          'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br shadow-lg',
          toneMap[tone] || toneMap.gold
        )}
      >
        <Icon className="h-6 w-6" />
      </div>
      <div className="min-w-0">
        <p className="font-display text-2xl font-bold tracking-tight text-[#F3F5F8] tabular-nums">
          {displayValue}
          {suffix}
        </p>
        <p className="text-sm font-medium text-[#F3F5F8]/90 truncate">{label}</p>
        {sublabel && <p className="text-xs text-[#B2B9C5] truncate">{sublabel}</p>}
      </div>
    </motion.div>
  );
}

/**
 * Tactile ring aligned to the Sign In espresso, cream-bone, and terracotta palette.
 */
export function AnimatedProgressRing({
  value,
  size = 112,
  strokeWidth = 10,
  color = 'gold',
  centerLabel,
  subLabel,
  className,
}: {
  value: number;
  size?: number;
  strokeWidth?: number;
  color?: 'gold' | 'indigo' | 'emerald' | 'amber' | 'rose' | 'cyan';
  centerLabel?: React.ReactNode;
  subLabel?: string;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const stops = {
    gold: ['#FFE1A4', '#F0C671', '#C39340'],
    indigo: ['#FFE1A4', '#F0C671', '#C39340'],
    cyan: ['#F3F5F8', '#F0C671', '#C39340'],
    emerald: ['#6EE7B7', '#10B981', '#047857'],
    amber: ['#FDE68A', '#F59E0B', '#B45309'],
    rose: ['#FDA4AF', '#F43F5E', '#BE123C'],
  }[color];

  const gradId = React.useId().replace(/:/g, '');
  const trackId = `track-${gradId}`;

  return (
    <div
      className={cn('sp-gauge relative inline-flex items-center justify-center rounded-full', className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90 drop-shadow-[0_8px_18px_rgba(0,0,0,0.65)]">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={stops[0]} />
            <stop offset="50%" stopColor={stops[1]} />
            <stop offset="100%" stopColor={stops[2]} />
          </linearGradient>
          <linearGradient id={trackId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#242932" />
            <stop offset="100%" stopColor="#14181E" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke={`url(#${trackId})`}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke={`url(#${gradId})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 680ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {centerLabel ?? (
          <span className="font-display text-2xl font-bold tracking-tight text-[#F3F5F8] tabular-nums">
            {clamped}%
          </span>
        )}
        {subLabel && <span className="text-[10px] font-medium text-[#B2B9C5]">{subLabel}</span>}
      </div>
    </div>
  );
}

/**
 * Analytics bar chart styled with the unified Sign In palette (#FFE1A4, #F0C671, #C39340, #10B981).
 */
export interface TremorBarDatum {
  name: string;
  score: number;
  meta?: string;
}

export function TremorAnalyticsBarChart({
  data,
  height = 200,
  valueSuffix = '%',
  className,
}: {
  data: TremorBarDatum[];
  height?: number;
  valueSuffix?: string;
  className?: string;
}) {
  const palette = ['#FFE1A4', '#F0C671', '#ECC06F', '#C39340', '#10B981'];

  return (
    <div className={cn('w-full', className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(226, 233, 245, 0.08)" />
          <XAxis
            dataKey="name"
            tick={{ fontSize: 11, fill: '#B2B9C5' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fontSize: 11, fill: '#B2B9C5' }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: 'rgba(240, 198, 113, 0.08)' }}
            contentStyle={{
              backgroundColor: '#151920',
              borderRadius: '12px',
              border: '1px solid rgba(226, 233, 245, 0.16)',
              boxShadow: '0 14px 32px -6px rgba(0, 0, 0, 0.84)',
              fontSize: '12px',
              color: '#F3F5F8',
            }}
            formatter={(val: any) => [`${val}${valueSuffix}`, 'Score']}
          />
          <Bar dataKey="score" radius={[6, 6, 0, 0]} maxBarSize={38}>
            {data.map((entry, idx) => (
              <Cell
                key={entry.name}
                fill={entry.score >= 85 ? '#10B981' : palette[idx % palette.length]}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Brushed metallic studio CTA pill button with subtle sweep sheen.
 */
export function GradientButton({
  className,
  variant = 'primary',
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'cyan' | 'emerald';
}) {
  const bg =
    variant === 'emerald'
      ? 'pt-gradient-emerald'
      : variant === 'cyan'
      ? 'pt-gradient-cyan'
      : 'pt-gradient-primary';

  return (
    <button
      {...props}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold shadow-lg shadow-amber-500/20 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-amber-500/30 active:translate-y-0 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0C671] disabled:opacity-50 disabled:pointer-events-none',
        bg,
        className
      )}
    >
      {children}
    </button>
  );
}

/**
 * Consistent SPA view entrance wrapper respecting reduced-motion preferences.
 */
export function PageTransition({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const { reducedMotion } = useMotionAndViewport();
  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
