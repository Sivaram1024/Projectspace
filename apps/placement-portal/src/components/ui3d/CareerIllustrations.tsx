import React, { useId } from 'react';
import { cn } from '@/lib/utils';

export type IllustrationConcept =
  | 'ecosystem'
  | 'career-growth'
  | 'resume-scan'
  | 'skills'
  | 'skill-gap'
  | 'opportunities'
  | 'recruitment'
  | 'achievement'
  | 'analytics'
  | 'security'
  | 'recovery'
  | 'reset-success'
  | 'empty-state'
  | 'admin-analytics';

interface IllustrationProps {
  concept: IllustrationConcept;
  className?: string;
  label?: string;
}

/**
 * Impasto-inspired Obsidian, Sapphire & Brushed Amber isometric fallback vector system
 * used cleanly for reduced-motion or no-WebGL devices alongside high-res studio 3D renders.
 */
export function PlaceTrackIllustration({ concept, className, label }: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const gGold = `pt-gld-${uid}`;
  const gCyan = `pt-cyn-${uid}`;
  const gIndigo = `pt-ind-${uid}`;
  const gEmerald = `pt-em-${uid}`;
  const gGlow = `pt-glw-${uid}`;

  return (
    <svg
      viewBox="0 0 280 210"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('select-none', className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <linearGradient id={gGold} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFE1A4" />
          <stop offset="50%" stopColor="#F0C671" />
          <stop offset="100%" stopColor="#C39340" />
        </linearGradient>
        <linearGradient id={gCyan} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F3F5F8" />
          <stop offset="100%" stopColor="#F0C671" />
        </linearGradient>
        <linearGradient id={gIndigo} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F4CB76" />
          <stop offset="100%" stopColor="#C39340" />
        </linearGradient>
        <linearGradient id={gEmerald} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6EE7B7" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>
        <radialGradient id={gGlow} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#F0C671" stopOpacity="0.26" />
          <stop offset="60%" stopColor="#C39340" stopOpacity="0.10" />
          <stop offset="100%" stopColor="#090B0F" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Ambient warm terracotta halo & soft isometric basalt stage */}
      <ellipse cx="140" cy="122" rx="118" ry="74" fill={`url(#${gGlow})`} />
      <ellipse cx="140" cy="168" rx="92" ry="18" fill="#000000" fillOpacity="0.48" />

      <path
        d="M52 138 L140 176 L228 138 L140 100 Z"
        fill="#191D25"
        stroke="rgba(226,233,245,0.18)"
        strokeWidth="1.4"
      />
      <path d="M52 138 L140 176 L140 185 L52 147 Z" fill="#090B0F" />
      <path d="M228 138 L140 176 L140 185 L228 147 Z" fill="#292E38" />

      {concept === 'resume-scan' && (
        <>
          <rect x="86" y="42" width="96" height="114" rx="14" fill="#161C2E" stroke={`url(#${gIndigo})`} strokeWidth="1.6" />
          <rect x="100" y="58" width="38" height="8" rx="4" fill={`url(#${gGold})`} />
          <rect x="100" y="74" width="68" height="6" rx="3" fill="#334155" />
          <rect x="100" y="86" width="54" height="6" rx="3" fill="#1E293B" />
          <rect x="100" y="102" width="28" height="14" rx="7" fill="#052E16" stroke="#10B981" strokeWidth="1.2" />
          <rect x="132" y="102" width="36" height="14" rx="7" fill="#172554" stroke="#38BDF8" strokeWidth="1.2" />
          <rect x="100" y="124" width="68" height="6" rx="3" fill="#1E293B" />
          <rect x="78" y="92" width="112" height="4" rx="2" fill={`url(#${gGold})`} />
          <circle cx="196" cy="74" r="22" fill="#0F172A" fillOpacity="0.92" stroke={`url(#${gGold})`} strokeWidth="4" />
          <line x1="211" y1="89" x2="228" y2="106" stroke={`url(#${gGold})`} strokeWidth="5.5" strokeLinecap="round" />
          <path d="M188 74 L194 80 L205 68" stroke="#10B981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}

      {(concept === 'career-growth' || concept === 'analytics' || concept === 'admin-analytics') && (
        <>
          <rect x="78" y="108" width="22" height="42" rx="6" fill={`url(#${gCyan})`} />
          <rect x="110" y="88" width="22" height="62" rx="6" fill={`url(#${gGold})`} />
          <rect x="142" y="66" width="22" height="84" rx="6" fill={`url(#${gCyan})`} />
          <rect x="174" y="44" width="22" height="106" rx="6" fill={`url(#${gEmerald})`} />
          <path d="M74 102 L120 76 L154 58 L206 30" stroke="#FFE1A4" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="206" cy="30" r="7" fill="#F0C671" stroke="#090B0F" strokeWidth="2.5" />
        </>
      )}

      {(concept === 'skills' || concept === 'skill-gap') && (
        <>
          <rect x="76" y="48" width="128" height="26" rx="13" fill="#151920" stroke="#10B981" strokeWidth="1.5" />
          <circle cx="94" cy="61" r="7" fill={`url(#${gEmerald})`} />
          <rect x="110" y="56" width="76" height="9" rx="4.5" fill="#191D25" />
          <rect x="110" y="56" width="58" height="9" rx="4.5" fill={`url(#${gEmerald})`} />
          <rect x="66" y="84" width="148" height="26" rx="13" fill="#151920" stroke="#C39340" strokeWidth="1.5" />
          <circle cx="84" cy="97" r="7" fill={`url(#${gCyan})`} />
          <rect x="100" y="92" width="96" height="9" rx="4.5" fill="#191D25" />
          <rect x="100" y="92" width="72" height="9" rx="4.5" fill={`url(#${gCyan})`} />
          <rect x="82" y="120" width="118" height="26" rx="13" fill="#151920" stroke="#F0C671" strokeWidth="1.5" />
          <circle cx="99" cy="133" r="7" fill={`url(#${gGold})`} />
          <rect x="114" y="128" width="70" height="9" rx="4.5" fill="#191D25" />
          <rect x="114" y="128" width="42" height="9" rx="4.5" fill={`url(#${gGold})`} />
        </>
      )}

      {(concept === 'opportunities' || concept === 'recruitment' || concept === 'achievement') && (
        <>
          <rect x="86" y="64" width="108" height="74" rx="14" fill="#0F4C4C" stroke="#34D399" strokeWidth="1.4" />
          <path d="M118 64 V54 C118 49 122 46 127 46 H153 C158 46 162 49 162 54 V64" stroke="#34D399" strokeWidth="3.8" />
          <rect x="131" y="88" width="18" height="14" rx="4" fill={`url(#${gGold})`} />
          <circle cx="204" cy="58" r="18" fill={`url(#${gEmerald})`} stroke="#0F172A" strokeWidth="3" />
          <path d="M196 58 L202 64 L213 52" stroke="#052E16" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}

      {(concept === 'security' || concept === 'recovery' || concept === 'reset-success') && (
        <>
          <path
            d="M140 36 L194 56 V96 C194 128 170 152 140 162 C110 152 86 128 86 96 V56 L140 36 Z"
            fill={concept === 'reset-success' ? '#052E16' : '#151920'}
            stroke={concept === 'reset-success' ? '#10B981' : `url(#${gGold})`}
            strokeWidth="3"
          />
          {concept === 'reset-success' ? (
            <path d="M120 98 L134 112 L162 82" stroke="#34D399" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
          ) : (
            <>
              <rect x="122" y="90" width="36" height="28" rx="7" fill={`url(#${gGold})`} />
              <path d="M129 90 V80 C129 73 134 68 140 68 C146 68 151 73 151 80 V90" stroke="#FFE1A4" strokeWidth="4" />
              <circle cx="140" cy="104" r="4" fill="#090B0F" />
            </>
          )}
        </>
      )}

      {(concept === 'ecosystem' || concept === 'empty-state') && (
        <>
          <circle cx="140" cy="96" r="34" fill="#191D25" stroke={`url(#${gIndigo})`} strokeWidth="1.8" />
          <circle cx="140" cy="96" r="49" stroke="#F0C671" strokeOpacity="0.48" strokeWidth="1.8" strokeDasharray="5 5" />
          <path d="M140 70 L114 82 L140 94 L166 82 Z" fill={`url(#${gGold})`} />
          <path d="M124 88 V100 C124 106 131 110 140 110 C149 110 156 106 156 100 V88" stroke="#FFE1A4" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="80" cy="64" r="10.5" fill={`url(#${gCyan})`} stroke="#090B0F" strokeWidth="2" />
          <circle cx="204" cy="68" r="11" fill={`url(#${gGold})`} stroke="#090B0F" strokeWidth="2" />
          <circle cx="198" cy="132" r="9.5" fill={`url(#${gEmerald})`} stroke="#090B0F" strokeWidth="2" />
        </>
      )}
    </svg>
  );
}

export function IllustrationContainer({
  concept,
  title,
  description,
  className,
  children,
}: {
  concept: IllustrationConcept;
  title?: string;
  description?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'pt-3d-card rounded-2xl p-6 flex flex-col items-center text-center',
        className
      )}
    >
      <PlaceTrackIllustration concept={concept} className="w-52 h-40 pt-float-gentle" label={title} />
      {title && <h3 className="mt-3 font-display text-lg font-bold text-foreground">{title}</h3>}
      {description && <p className="mt-1.5 max-w-md text-sm text-muted-foreground leading-relaxed">{description}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

export function EmptyStateIllustration({
  concept = 'empty-state',
  imageSrc,
  title,
  description,
  action,
  className,
}: {
  concept?: IllustrationConcept;
  imageSrc?: string;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'pt-glass-card rounded-2xl border border-[#F3F5F8]/12 p-8 sm:p-10 flex flex-col items-center justify-center text-center',
        className
      )}
    >
      {imageSrc ? (
        <div className="pt-studio-frame w-64 h-40 mb-2">
          <img
            src={imageSrc}
            alt={title}
            className="w-full h-full object-cover opacity-90"
            loading="lazy"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090B0F]/75 via-transparent to-transparent" />
        </div>
      ) : (
        <PlaceTrackIllustration concept={concept} className="w-48 h-36 pt-float-gentle" label={title} />
      )}
      <h3 className="mt-3 font-display text-xl font-bold text-[#F3F5F8]">{title}</h3>
      <p className="mt-2 max-w-md text-sm text-[#B2B9C5] leading-relaxed">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
