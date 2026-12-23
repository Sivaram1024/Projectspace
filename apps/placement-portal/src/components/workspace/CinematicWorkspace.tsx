import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import { PlaceTrackLogo } from '@/components/auth/placetrack-logo';
import { useMotionAndViewport } from '@/components/ui3d/use-reduced-motion-visibility';
import { AuthenticationTransition } from './AuthenticationTransition';
import { LaptopScene, type LaptopSceneState } from './LaptopScene';
import { useWorkspaceStartupAnimation } from './WorkspaceStartupAnimation';
import { cn } from '@/lib/utils';

interface CinematicWorkspaceProps {
  id?: string;
  authMode: 'login' | 'signup' | 'forgot-password';
  selectedRole: 'student' | 'admin';
  authReady: boolean;
  onEnterPortal: () => void;
  onStartupReadyChange?: (ready: boolean) => void;
  onScrollProgressChange?: (progress: number) => void;
  children: React.ReactNode;
}

const WIDESCREEN_FALLBACK_URL = `${import.meta.env.BASE_URL}assets/workspace/workspace-widescreen.jpg`;
const REFERENCE_FALLBACK_URL = `${import.meta.env.BASE_URL}assets/workspace/reference-workspace.jpg`;

/**
 * Edge-to-edge photographic fallback used when WebGL is unavailable, lost,
 * or reduced-motion is preferred. Uses the seamlessly outpainted 16:9 widescreen
 * workspace image with zero borders, zero black sidebars, and no distortion.
 */
function PhotographicWorkspaceFallback({
  lampPower,
  scrollProgress,
}: {
  lampPower: number;
  scrollProgress: number;
}) {
  const [src, setSrc] = useState(WIDESCREEN_FALLBACK_URL);
  const brightness = 0.08 + lampPower * 0.92;
  const scale = 1 + scrollProgress * 0.18;

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#050504]">
      <img
        src={src}
        onError={() => {
          if (src !== REFERENCE_FALLBACK_URL) setSrc(REFERENCE_FALLBACK_URL);
        }}
        alt="Dark workspace illuminated by a warm desk lamp"
        className="h-full w-full object-cover object-center transition-transform duration-150"
        style={{
          filter: `brightness(${brightness}) contrast(1.04)`,
          transform: `scale(${scale})`,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 50%, transparent 45%, rgba(5, 5, 4, 0.72) 100%)',
        }}
      />
    </div>
  );
}

/**
 * Full-screen pinned, scroll-driven 3D workspace experience reconstructing reference image 1.webp:
 * - Phases 1–5 startup desk-lamp illumination (0–4.5s, plays once per genuine load)
 * - Continuous forward & reverse scroll-synchronized camera dolly toward the laptop screen
 * - Seamless handoff from 3D 16:10 laptop display into the real accessible HTML authentication portal
 * - Clean unpin into remaining Home sections (N2, N3, N4) after progress = 1.0
 */
export function CinematicWorkspace({
  id = 'impasto-hero',
  authMode,
  selectedRole,
  authReady,
  onEnterPortal,
  onStartupReadyChange,
  onScrollProgressChange,
  children,
}: CinematicWorkspaceProps) {
  const { reducedMotion, webGLSupported, isTabHidden } = useMotionAndViewport();
  const containerRef = useRef<HTMLElement>(null);

  const [sceneReady, setSceneReady] = useState(false);
  const [webGLFailed, setWebGLFailed] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [fontsReady, setFontsReady] = useState(
    () => typeof document === 'undefined' || !('fonts' in document)
  );

  const canUseWebGL = webGLSupported && !reducedMotion && !webGLFailed;

  const sceneStateRef = useRef<LaptopSceneState>({
    scrollProgress: 0,
    lampPower: reducedMotion ? 1 : 0,
    exposureLevel: reducedMotion ? 1 : 0.05,
    screenPhase: reducedMotion ? 'portal' : 'off',
    screenBootProgress: reducedMotion ? 1 : 0,
    authMode,
    selectedRole,
    paused: false,
  });

  // Track fonts readiness as a real initialization milestone
  useEffect(() => {
    if (fontsReady || typeof document === 'undefined' || !('fonts' in document)) return;
    let cancelled = false;
    document.fonts.ready
      .then(() => {
        if (!cancelled) setFontsReady(true);
      })
      .catch(() => {
        if (!cancelled) setFontsReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [fontsReady]);

  useEffect(() => {
    sceneStateRef.current.authMode = authMode;
    sceneStateRef.current.selectedRole = selectedRole;
  }, [authMode, selectedRole]);

  useEffect(() => {
    sceneStateRef.current.paused = isTabHidden;
  }, [isTabHidden]);

  const handleSceneReady = useCallback(() => {
    setSceneReady(true);
  }, []);

  const handleSceneFailed = useCallback(() => {
    setWebGLFailed(true);
    setSceneReady(true);
  }, []);

  // Photographic/reduced-motion fallback marks scene ready immediately
  useEffect(() => {
    if (!canUseWebGL) {
      setSceneReady(true);
    }
  }, [canUseWebGL]);

  const appReady = fontsReady && authReady && sceneReady;

  const startup = useWorkspaceStartupAnimation({
    reducedMotion,
    appReady,
    onApplyLighting: (snap) => {
      sceneStateRef.current.lampPower = snap.lampPower;
      sceneStateRef.current.exposureLevel = snap.exposureLevel;
      sceneStateRef.current.screenPhase = snap.screenPhase;
      sceneStateRef.current.screenBootProgress = snap.screenBootProgress;
    },
  });

  useEffect(() => {
    onStartupReadyChange?.(startup.uiReady);
  }, [startup.uiReady, onStartupReadyChange]);

  // Synchronize scroll position strictly with the pinned container runway (forward & reverse)
  useEffect(() => {
    if (reducedMotion) {
      sceneStateRef.current.scrollProgress = 1;
      setScrollProgress(1);
      onScrollProgressChange?.(1);
      return;
    }

    let rafId = 0;
    const updateProgress = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const totalRunway = Math.max(1, el.offsetHeight - window.innerHeight);
      const raw = -rect.top / totalRunway;
      const clamped = Math.max(0, Math.min(1, raw));
      sceneStateRef.current.scrollProgress = clamped;
      setScrollProgress(clamped);
      onScrollProgressChange?.(clamped);
    };

    const onScroll = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateProgress);
    };

    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [reducedMotion, onScrollProgressChange]);

  // Fade out opening branding/scroll prompt naturally as the camera approaches the laptop
  const openingCueOpacity =
    startup.uiReady && !reducedMotion
      ? Math.max(0, 1 - scrollProgress * 3.4)
      : 0;

  return (
    <section
      id={id}
      ref={containerRef}
      aria-label="PlaceTrack interactive workspace entrance"
      className={cn(
        'relative w-full bg-[#050504]',
        reducedMotion ? 'min-h-[100svh]' : 'h-[310vh] sm:h-[340vh]'
      )}
    >
      {/* Sticky full-screen cinematic viewport (unpins cleanly into N2/N3/N4 below) */}
      <div className="sticky top-0 h-[100svh] w-full overflow-hidden bg-[#050504]">
        {/* Real-time 3D Workspace or Photographic Fallback */}
        {canUseWebGL ? (
          <LaptopScene
            stateRef={sceneStateRef}
            onReady={handleSceneReady}
            onFailed={handleSceneFailed}
          />
        ) : (
          <PhotographicWorkspaceFallback
            lampPower={startup.lampPower}
            scrollProgress={scrollProgress}
          />
        )}

        {/* Subtle analog photographic film grain matching 1.webp (static, zero light beams) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[5] opacity-[0.065] mix-blend-screen"
          style={{
            backgroundImage:
              'radial-gradient(rgba(255,244,218,0.45) 0.5px, transparent 0.6px)',
            backgroundSize: '3px 3px',
          }}
        />

        {/* Soft outer vignette matching reference chiaroscuro mood */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[6]"
          style={{
            background:
              'radial-gradient(ellipse at 50% 48%, transparent 40%, rgba(5, 5, 4, 0.72) 100%)',
          }}
        />

        {/* Opening Workspace Branding, Scroll Hint & Enter Portal Skip (zero header bar, starts at top edge) */}
        {!reducedMotion && (
          <div
            className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-between px-6 pt-8 pb-8 sm:pt-10 sm:pb-10"
            style={{
              opacity: openingCueOpacity,
              transition: 'opacity 360ms cubic-bezier(0.22, 1, 0.36, 1)',
              visibility: openingCueOpacity <= 0.02 ? 'hidden' : 'visible',
            }}
          >
            <div className="flex flex-col items-center gap-2 text-center">
              <PlaceTrackLogo variant="light" size="md" />
              <p className="text-[11px] font-medium tracking-[0.2em] uppercase text-[#B8AFA0]">
                Placement &amp; Skill Gap Analytics
              </p>
            </div>

            <div className="flex flex-col items-center gap-4 text-center">
              <div className="inline-flex items-center gap-2.5 text-[11px] font-medium uppercase tracking-[0.18em] text-[#F3EFE6]/85">
                <ArrowDown size={14} className="text-[#F0C671]" aria-hidden="true" />
                <span>Scroll to enter your career workspace.</span>
              </div>

              <button
                type="button"
                onClick={onEnterPortal}
                className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[#F0C671]/45 bg-[#0A0908]/75 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FFE1A4] backdrop-blur-md transition-all hover:border-[#F0C671] hover:bg-[#191612]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F0C671] cursor-pointer"
              >
                <span>Enter Portal</span>
                <ArrowUpRight size={13} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Calm status / recovery bar only if real app initialization exceeds startup timeline */}
        {!startup.uiReady && (startup.phase === 'branding-reveal' || startup.timedOut) && (
          <div className="pointer-events-none absolute inset-x-0 bottom-8 z-30 flex flex-col items-center gap-3 px-6 text-center">
            <p className="text-[11px] tracking-[0.16em] uppercase text-[#B8AFA0]">
              {startup.timedOut
                ? 'Workspace initialization is taking longer than expected.'
                : 'Preparing your workspace...'}
            </p>
            {startup.timedOut && (
              <div className="pointer-events-auto flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="rounded-full border border-[#F0C671]/50 bg-[#151310] px-4 py-1.5 text-xs font-medium text-[#FFE1A4] hover:border-[#F0C671] cursor-pointer"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={onEnterPortal}
                  className="rounded-full bg-[#FFE1A4] px-4 py-1.5 text-xs font-semibold text-[#090B0F] hover:bg-[#F0C671] cursor-pointer"
                >
                  Continue
                </button>
              </div>
            )}
          </div>
        )}

        {/* Real accessible HTML Authentication Portal aligned to final laptop screen lock */}
        <AuthenticationTransition
          scrollProgress={scrollProgress}
          startupReady={startup.uiReady}
          reducedMotion={reducedMotion}
        >
          {children}
        </AuthenticationTransition>
      </div>
    </section>
  );
}
