import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollToPlugin } from 'gsap/ScrollToPlugin';
import { ArrowUpRight } from 'lucide-react';
import { PlaceTrackLogo } from '../auth/placetrack-logo';
import { useSectionHighlight } from '../ui3d/spatial/SpatialPrimitives';
import { SheetStack, type Artwork } from '../ui3d/spatial/SpatialStage';
import { cn } from '@/lib/utils';
import { useMotionAndViewport } from '@/components/ui3d/use-reduced-motion-visibility';

gsap.registerPlugin(ScrollToPlugin);

const UNIFIED_EASE = [0.22, 1, 0.36, 1] as const;

export function ImpastoNavHeader({
  onPrimaryAction,
  primaryLabel = 'Sign In',
  onAnchorClick,
  isScrollingToSignIn = false,
}: {
  onPrimaryAction: () => void;
  primaryLabel?: string;
  onAnchorClick?: (sectionId: string) => void;
  isScrollingToSignIn?: boolean;
}) {
  const current = useSectionHighlight();
  const links = [
    { label: 'Overview', id: 'impasto-hero' },
    { label: 'Our approach', id: 'impasto-manifesto' },
    { label: 'How it works', id: 'impasto-method' },
    { label: 'Features', id: 'impasto-signatures' },
  ];

  const handleLink = (id: string) => {
    if (onAnchorClick) {
      onAnchorClick(id);
      return;
    }
    const el = document.getElementById(id);
    if (el) {
      const targetY = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 64);
      const distance = Math.abs(window.scrollY - targetY);
      const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : Math.min(2.2, Math.max(0.8, distance / 1200));
      gsap.killTweensOf(window);
      gsap.to(window, {
        duration,
        scrollTo: { y: targetY, autoKill: true },
        ease: 'power3.inOut',
      });
    }
  };

  return (
    <header className="sp-nav sticky top-0 z-40 w-full border-b border-[#F3F5F8]/10 bg-[#090B0F]/82 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 sm:px-8">

        <button
          type="button"
          onClick={() => handleLink('impasto-hero')}
          className="font-editorial italic text-2xl sm:text-[28px] tracking-tight text-[#F3F5F8] hover:text-[#F0C671] transition-colors cursor-pointer"
        >
          <PlaceTrackLogo variant="light" size="md" />
        </button>


        <nav aria-label="Primary sections" className="hidden lg:flex items-center gap-8">
          {links.map((item) => (
            <button
              key={item.id}
              aria-current={current === item.id ? 'location' : undefined}
              type="button"
              onClick={() => handleLink(item.id)}
              className="text-[11px] font-medium tracking-[0.2em] text-[#F3F5F8]/72 hover:text-[#F3F5F8] transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </nav>


        <div className="flex items-center">
          <button
            type="button"
            disabled={isScrollingToSignIn}
            onClick={onPrimaryAction}
            className="impasto-pill-btn px-4 py-2 cursor-pointer active:scale-[0.97] disabled:opacity-80"
          >
            <span>{primaryLabel}</span><ArrowUpRight size={16} />
          </button>
        </div>
      </div>
    </header>
  );
}

export function ImpastoManifestoReveal() {
  const { reducedMotion } = useMotionAndViewport();

  const statementWords: Array<{ text: string; highlight?: boolean }> = [
    { text: 'A resume is a starting point.' },
    { text: 'Choose a role to see' },
    { text: 'which skills match,', highlight: true },
    { text: 'what to learn next,' },
    { text: 'and where to apply.', highlight: true },
  ];

  return (
    <section
      id="impasto-manifesto"
      className="relative border-t border-[#F3F5F8]/10 py-20 sm:py-28 px-5 sm:px-8"
    >
      <div className="mx-auto max-w-[1320px]">
        <div className="flex items-center justify-between text-[11px] font-medium tracking-[0.22em] uppercase text-[#B2B9C5] mb-10 sm:mb-14">
          <span>02 / OUR APPROACH</span>
          <span>PLACETRACK INTELLIGENCE</span>
        </div>

        <motion.p
          initial={reducedMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.52, ease: UNIFIED_EASE }}
          className="font-editorial text-3xl sm:text-5xl lg:text-[58px] leading-[1.12] tracking-[-0.02em] text-[#F3F5F8] max-w-5xl"
        >
          {statementWords.map((item, idx) => (
            <React.Fragment key={idx}>
              <motion.span
                initial={reducedMotion ? false : { opacity: 0.25, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.42, delay: reducedMotion ? 0 : idx * 0.055, ease: UNIFIED_EASE }}
                className={cn(
                  'inline-block',
                  item.highlight && 'italic text-[#F0C671]'
                )}
              >
                {item.text}
              </motion.span>{' '}
            </React.Fragment>
          ))}
        </motion.p>

        <div className="mt-16 sm:mt-24 flex items-end justify-between gap-6">
          <div>
            <p className="font-editorial italic text-xl sm:text-2xl text-[#F3F5F8]">PlaceTrack Engine</p>
            <p className="mt-1 text-[10px] tracking-[0.2em] uppercase text-[#B2B9C5]">
              WEIGHTED ROLE-BASED PLACEMENT INTELLIGENCE
            </p>
          </div>

          {/* Rotating Circular Stamp Emblem */}
          <svg
            viewBox="0 0 120 120"
            className="impasto-seal-spin h-20 w-20 sm:h-24 sm:w-24 shrink-0 text-[#F3F5F8]/65"
            aria-hidden="true"
          >
            <defs>
              <path
                id="impasto-seal-path"
                d="M 60, 60 m -42, 0 a 42,42 0 1,1 84,0 a 42,42 0 1,1 -84,0"
              />
            </defs>
            <text
              fill="currentColor"
              fontSize="8.2"
              letterSpacing="3.4"
              fontFamily="Inter, sans-serif"
            >
              <textPath href="#impasto-seal-path">
                PLACETRACK · SKILL INTELLIGENCE · EST 2025 ·
              </textPath>
            </text>
            <circle cx="60" cy="60" r="3" fill="#F0C671" />
          </svg>
        </div>
      </div>
    </section>
  );
}

interface MethodStepItem {
  number: string;
  eyebrow: string;
  title: string;
  description: string;
  artwork: Artwork;
}

const METHOD_STEPS: MethodStepItem[] = [
  {
    number: '01', eyebrow: 'Resume upload', title: 'Start with your resume',
    description: 'Upload your document and review the extracted text before choosing a target role.',
    artwork: 'resume',
  },
  {
    number: '02', eyebrow: 'Role selection', title: 'Choose your target role',
    description: 'See which skills the role requires and how each one contributes to your readiness score.',
    artwork: 'layers',
  },
  {
    number: '03', eyebrow: 'Skill analysis', title: 'Find the gaps',
    description: 'Run the analysis to compare your skills with the role. Revisit saved results as you learn.',
    artwork: 'target',
  },
  {
    number: '04', eyebrow: 'Campus drives', title: 'Find a company that fits',
    description: 'Check academic and skill requirements, apply to eligible drives, and track your applications.',
    artwork: 'graph',
  },
];

export function ImpastoStackingMethod() {
  const { reducedMotion } = useMotionAndViewport();
  const stackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);

  // Smooth, GPU-composited scroll-linked depth for the exact original sticky card stack.
  // Drives transform & opacity directly without React re-renders, scroll locks, or layout changes.
  useEffect(() => {
    if (reducedMotion || !stackRef.current) return;

    const findScrollRoot = (el: HTMLElement | null): HTMLElement | Window => {
      let cur = el?.parentElement || null;
      while (cur) {
        const overflowY = window.getComputedStyle(cur).overflowY;
        if (overflowY === 'auto' || overflowY === 'scroll') return cur;
        cur = cur.parentElement;
      }
      return window;
    };

    const scrollRoot = findScrollRoot(stackRef.current);
    let rafId = 0;

    const updateCards = () => {
      rafId = 0;
      const cards = cardRefs.current;
      for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        if (!card) continue;
        const nextCard = cards[i + 1];
        if (!nextCard) {
          card.style.transform = 'translate3d(0, 0, 0) scale(1)';
          card.style.opacity = '1';
          continue;
        }
        const rect = card.getBoundingClientRect();
        const nextRect = nextCard.getBoundingClientRect();
        const overlapPx = rect.top + rect.height - nextRect.top;
        const progress = Math.max(0, Math.min(1, overlapPx / Math.max(1, rect.height)));
        const eased = progress * progress * (3 - 2 * progress);
        const scale = 1 - eased * 0.032;
        const opacity = 1 - eased * 0.18;
        card.style.transform = `translate3d(0, 0, 0) scale(${scale.toFixed(4)})`;
        card.style.opacity = opacity.toFixed(3);
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(updateCards);
    };

    updateCards();
    scrollRoot.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      scrollRoot.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [reducedMotion]);

  return (
    <section
      id="impasto-method"
      className="relative border-t border-[#F3F5F8]/10 py-20 sm:py-28 px-5 sm:px-8"
    >
      <div className="mx-auto max-w-[1320px]">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
          <div>
            <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#B2B9C5] mb-3">
              03 / HOW IT WORKS
            </p>
            <h2 className="font-editorial text-4xl sm:text-6xl leading-[1.04] tracking-[-0.02em] text-[#F3F5F8]">
              From resume
              <br />
              <span className="italic text-[#F0C671]">to placement</span>
            </h2>
          </div>
          <p className="max-w-xs text-sm text-[#B2B9C5] leading-relaxed">
            Each role has its own analysis history, so you can compare your progress over time.
          </p>
        </div>

        {/* Sticky Stacking Panels (exact original design restored) */}
        <div ref={stackRef} className="space-y-8">
          {METHOD_STEPS.map((step, idx) => (
            <div
              key={step.number}
              ref={(el) => {
                cardRefs.current[idx] = el;
              }}
              style={{
                top: `calc(76px + ${idx * 18}px)`,
                transformOrigin: 'top center',
                willChange: reducedMotion ? undefined : 'transform, opacity',
              }}
              className="sticky impasto-step-card rounded-3xl overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-[#F3F5F8]/8 px-6 sm:px-10 py-3.5 text-[10px] font-medium tracking-[0.22em] uppercase text-[#B2B9C5]">
                <span>{step.number} / 04</span>
                <span className="hidden sm:inline">{step.eyebrow}</span>
                <span>PLACETRACK</span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center p-6 sm:p-10">
                {/* Left: Oversized Ghosted Numeral + Headline */}
                <div className="lg:col-span-6 space-y-5">
                  <div
                    aria-hidden="true"
                    className="font-editorial text-7xl sm:text-[112px] leading-none font-normal text-transparent select-none"
                    style={{ WebkitTextStroke: '1px rgba(226, 233, 245, 0.28)' }}
                  >
                    {step.number}
                  </div>
                  <h3 className="font-editorial text-3xl sm:text-5xl text-[#F3F5F8] tracking-[-0.015em]">
                    {step.title}
                  </h3>
                  <p className="max-w-md text-sm sm:text-base text-[#B2B9C5] leading-relaxed">
                    {step.description}
                  </p>
                </div>


                <div className="lg:col-span-6 flex justify-end">
                  <div className="sp-plate-art relative w-full aspect-[16/11]">
                    <SheetStack artwork={step.artwork} />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const SIGNATURE_MODULES = [
  {code:'01',tag:'Resume',title:'Resume Analyzer',desc:'See how your resume fits a specific role.', artwork:'resume'},
  {code:'02',tag:'Skills',title:'Skill Gap Analysis',desc:'Identify the most important skills to develop.', artwork:'layers'},
  {code:'03',tag:'Progress',title:'Readiness Score',desc:'Compare your saved role scores and track improvements.', artwork:'target'},
  {code:'04',tag:'Opportunities',title:'Placement Drives',desc:'Check your eligibility and follow your applications.', artwork:'graph'},
] as const;

export function ImpastoSignatureModules({
  onSelectAction,
  isScrollingToSignIn = false,
}: {
  onSelectAction: () => void;
  isScrollingToSignIn?: boolean;
}) {
  const { reducedMotion } = useMotionAndViewport();
  const [cursor, setCursor] = useState<{ visible: boolean; x: number; y: number }>({
    visible: false,
    x: 0,
    y: 0,
  });

  return (
    <section
      id="impasto-signatures"
      className="relative border-t border-[#F3F5F8]/10 py-20 sm:py-28 px-5 sm:px-8"
    >
      <div className="mx-auto max-w-[1320px] grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Cleanly aligned intro column (no removed-navbar top-24 offset) */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.45, ease: UNIFIED_EASE }}
          className="lg:col-span-4 lg:sticky lg:top-12 space-y-6"
        >
          <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#B2B9C5]">
            04 / FEATURES
          </p>
          <h2 className="font-editorial text-4xl sm:text-5xl leading-[1.05] text-[#F3F5F8]">
            Tools for your{' '}
            <span className="italic text-[#F0C671]">placement search</span>
          </h2>
          <p className="text-sm text-[#B2B9C5] leading-relaxed">
            Keep your resume, skills, scores and applications together in one workspace.
          </p>
          <button
            type="button"
            disabled={isScrollingToSignIn}
            onClick={onSelectAction}
            className="impasto-pill-btn px-5 py-2.5 cursor-pointer active:scale-[0.97] disabled:opacity-80"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
            <span>ENTER PORTAL</span>
          </button>
        </motion.div>

        {/* Right Product Plates with Floating Custom Cursor Badge */}
        <div
          className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-6 lg:gap-7 relative"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            setCursor({ visible: true, x: e.clientX - rect.left, y: e.clientY - rect.top });
          }}
          onMouseLeave={() => setCursor((c) => ({ ...c, visible: false }))}
        >
          {cursor.visible && (
            <div
              aria-hidden="true"
              style={{ transform: `translate3d(${cursor.x - 32}px, ${cursor.y - 32}px, 0)` }}
              className="pointer-events-none hidden lg:flex absolute top-0 left-0 z-30 h-16 w-16 items-center justify-center rounded-full bg-[#FFE1A4] text-[10px] font-bold tracking-[0.16em] text-[#090B0F] shadow-2xl transition-transform duration-75"
            >
              OPEN
            </div>
          )}

          {SIGNATURE_MODULES.map((mod, idx) => (
            <motion.div
              key={mod.code}
              initial={reducedMotion ? false : { opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.16 }}
              transition={{
                duration: 0.44,
                delay: reducedMotion ? 0 : (idx % 2) * 0.07,
                ease: UNIFIED_EASE,
              }}
            >
              <div
                onClick={onSelectAction}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectAction();
                  }
                }}
                className="sp-glass sp-tilt group h-full rounded-2xl border border-[#F3F5F8]/10 bg-[#14181E] p-6 transition-colors duration-250 hover:border-[#F0C671]/45 cursor-pointer"
              >
                <div className="flex items-center justify-between text-[10px] tracking-[0.2em] uppercase text-[#B2B9C5] mb-4">
                  <span>{mod.code}</span>
                  <span>{mod.tag}</span>
                </div>
                <div className="sp-plate-art relative aspect-[4/3] w-full mb-5">
                  <SheetStack artwork={mod.artwork} />
                </div>
                <h3 className="font-editorial text-2xl sm:text-3xl text-[#F3F5F8] group-hover:text-[#F0C671] transition-colors">
                  {mod.title}
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-[#B2B9C5] leading-relaxed">{mod.desc}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ImpastoPedestalFooter({
  onStartClick,
  isScrollingToSignIn = false,
}: {
  onStartClick: () => void;
  isScrollingToSignIn?: boolean;
}) {
  return (
    <footer className="relative overflow-hidden border-t border-[#F3F5F8]/10 pt-24 pb-10 px-5 sm:px-8 bg-[#090B0F]">
      <div className="mx-auto max-w-[1320px] text-center relative z-10">
        <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#B2B9C5] mb-4">
          (05) BEGIN TODAY AT PLACETRACK
        </p>
        <h2 className="font-editorial text-5xl sm:text-7xl lg:text-[84px] leading-[0.98] tracking-[-0.025em] text-[#F3F5F8]">
          Ready to find
          <br />
          <span className="italic text-[#F0C671]">your next role?</span>
        </h2>

        <div className="mt-8 flex flex-col items-center gap-3">
          <button
            type="button"
            disabled={isScrollingToSignIn}
            onClick={onStartClick}
            className="impasto-pill-btn px-7 py-3 cursor-pointer active:scale-[0.97] disabled:opacity-80"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
            <span>SIGN IN TO PORTAL</span>
          </button>
          <span className="text-xs text-[#B2B9C5]">Student &amp; Placement Cell Authentication</span>
        </div>


        <div className="relative mt-10 flex items-center justify-center">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden opacity-[0.06] select-none"
          >
            <div className="impasto-marquee-track font-editorial italic text-[92px] sm:text-[138px] text-[#F3F5F8] whitespace-nowrap gap-12">
              <span>Analyze · Align · Place · Achieve · </span>
              <span>Analyze · Align · Place · Achieve · </span>
            </div>
          </div>

          <div className="relative z-10 w-full max-w-[340px] aspect-square">
            <SheetStack artwork="target" mode="score" />
          </div>
        </div>


        <div className="mt-16 border-t border-[#F3F5F8]/10 pt-10 text-left">
          <p className="font-editorial text-3xl sm:text-5xl text-[#F3F5F8]">
            Your skills.{' '}
            <span className="italic text-[#F0C671]">Your next step.</span>
          </p>

          <div
            aria-hidden="true"
            className="mt-8 overflow-hidden select-none text-center"
          >
            <span className="block font-editorial italic text-[18vw] leading-[0.82] tracking-[-0.03em] text-[#F3F5F8]/92">
              PlaceTrack
            </span>
          </div>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-[#F3F5F8]/10 pt-6 text-[10px] tracking-[0.2em] uppercase text-[#B2B9C5]">
            <span>© 2026 PLACETRACK CAREER INTELLIGENCE</span>
            <span>ADITYA UNIVERSITY · PLACEMENT PORTAL</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
