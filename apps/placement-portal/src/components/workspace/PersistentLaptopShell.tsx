import React, { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import { useMotionAndViewport } from '@/components/ui3d/use-reduced-motion-visibility';
import { LaptopScene, type LaptopSceneState, type ProjectedScreenRect } from './LaptopScene';
import { useWorkspaceStartupAnimation } from './WorkspaceStartupAnimation';
import { cn } from '@/lib/utils';

const WIDESCREEN_FALLBACK_URL = `${import.meta.env.BASE_URL}assets/workspace/workspace-widescreen.jpg`;
const REFERENCE_FALLBACK_URL = `${import.meta.env.BASE_URL}assets/workspace/reference-workspace.jpg`;

interface LaptopShellContextValue {
  isAppMode: boolean;
  startupReady: boolean;
  enterPortal: () => void;
  exitToWorkspace: () => void;
  scrollContainerRef: React.RefObject<HTMLDivElement>;
}

const LaptopShellContext = createContext<LaptopShellContextValue>({
  isAppMode: true,
  startupReady: true,
  enterPortal: () => {},
  exitToWorkspace: () => {},
  scrollContainerRef: { current: null },
});

export function useLaptopShell() {
  return useContext(LaptopShellContext);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep01(v: number): number {
  const c = clamp01(v);
  return c * c * (3 - 2 * c);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Returns true if the event target lies inside a form field, modal/dialog/listbox,
 * or a nested vertically scrollable element so upward scroll handoff never interrupts
 * normal UI interaction (dropdowns, tables, inputs, modals).
 */
function isInsideInteractiveOrNestedScroller(
  target: EventTarget | null,
  rootScroller: HTMLElement | null
): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (
    target.closest(
      'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="listbox"], [role="menu"], [data-radix-popper-content-wrapper]'
    )
  ) {
    return true;
  }

  let el: HTMLElement | null = target;
  while (el && el !== rootScroller) {
    const style = window.getComputedStyle(el);
    const overflowY = style.overflowY;
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      el.scrollHeight > el.clientHeight + 2 &&
      el.scrollTop > 0
    ) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

interface PersistentLaptopShellProps {
  authReady: boolean;
  isAuthenticated: boolean;
  initialAppMode?: boolean;
  children: React.ReactNode;
}

/**
 * Single persistent edge-to-edge 3D dark workspace shell hosting the ENTIRE
 * real PlaceTrack React application directly inside the laptop display screen:
 * - Pure #000000 blackout for the first 2.0 seconds, then desk-lamp illumination (2.0–3.5s),
 *   staggered PlaceTrack branding reveal (3.2–4.2s), and controls reveal (4.2–5.0s).
 * - Seamless edge-to-edge full viewport in App Mode (zero bezel, zero rounded outer corners,
 *   zero borders, zero surrounding workspace edges on every viewport size).
 * - Zero visible Workspace button — scrolling upward past the top of the portal smoothly
 *   reverses the camera back to the original centered dark workspace.
 * - Strict single app instance across login, registration, recovery, Dashboard & Logout.
 */
export function PersistentLaptopShell({
  authReady,
  isAuthenticated,
  initialAppMode = false,
  children,
}: PersistentLaptopShellProps) {
  const uid = useId().replace(/:/g, '');
  const gradId = `pt-hero-gold-${uid}`;
  const accentId = `pt-hero-accent-${uid}`;

  const { reducedMotion, webGLSupported, isTabHidden } = useMotionAndViewport();
  const canUseWebGL = webGLSupported && !reducedMotion;

  const startInApp = initialAppMode || reducedMotion;
  const [isAppMode, setIsAppMode] = useState<boolean>(startInApp);
  const [sceneReady, setSceneReady] = useState<boolean>(!canUseWebGL);
  const [webGLFailed, setWebGLFailed] = useState<boolean>(false);
  const [fallbackSrc, setFallbackSrc] = useState<string>(WIDESCREEN_FALLBACK_URL);
  const [fontsReady, setFontsReady] = useState<boolean>(
    () => typeof document === 'undefined' || !('fonts' in document)
  );
  const [scrollCueFactor, setScrollCueFactor] = useState<number>(startInApp ? 0 : 1);

  const screenFrameRef = useRef<HTMLDivElement>(null);
  const screenInnerRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const fallbackImgRef = useRef<HTMLImageElement>(null);
  const grainLayerRef = useRef<HTMLDivElement>(null);
  const vignetteLayerRef = useRef<HTMLDivElement>(null);

  const progressRef = useRef<number>(startInApp ? 1 : 0);
  const targetProgressRef = useRef<number>(startInApp ? 1 : 0);
  const autoAnimatingRef = useRef<boolean>(false);
  const lastCueRef = useRef<number>(startInApp ? 0 : 1);
  const latestRectRef = useRef<ProjectedScreenRect | null>(null);
  const isAppModeRef = useRef<boolean>(startInApp);
  isAppModeRef.current = isAppMode;

  const sceneStateRef = useRef<LaptopSceneState>({
    scrollProgress: startInApp ? 1 : 0,
    lampPower: reducedMotion ? 1 : 0,
    exposureLevel: reducedMotion ? 1 : 0,
    screenPhase: reducedMotion ? 'portal' : 'off',
    screenBootProgress: reducedMotion ? 1 : 0,
    authMode: 'login',
    selectedRole: 'student',
    paused: false,
  });

  // Track real font loading milestone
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

  // Authenticated users & recovery routes open directly edge-to-edge in App Mode
  useEffect(() => {
    if (initialAppMode || isAuthenticated) {
      targetProgressRef.current = 1;
      progressRef.current = 1;
      sceneStateRef.current.scrollProgress = 1;
      setIsAppMode(true);
      setScrollCueFactor(0);
    }
  }, [initialAppMode, isAuthenticated]);

  // Idle the 3D render loop once completely inside App Mode or when tab is hidden
  useEffect(() => {
    sceneStateRef.current.paused = isTabHidden || isAppMode;
  }, [isTabHidden, isAppMode]);

  const activeWebGL = canUseWebGL && !webGLFailed;
  const appReady = fontsReady && authReady && sceneReady;

  const startup = useWorkspaceStartupAnimation({
    reducedMotion,
    appReady,
    onApplyLighting: (snap) => {
      sceneStateRef.current.lampPower = snap.lampPower;
      sceneStateRef.current.exposureLevel = snap.exposureLevel;
      sceneStateRef.current.screenPhase = snap.screenPhase;
      sceneStateRef.current.screenBootProgress = snap.screenBootProgress;

      if (fallbackImgRef.current) {
        fallbackImgRef.current.style.filter =
          snap.lampPower <= 0
            ? 'brightness(0)'
            : `brightness(${snap.lampPower}) contrast(1.04)`;
      }
      if (grainLayerRef.current) {
        grainLayerRef.current.style.opacity = `${snap.lampPower * 0.05}`;
      }
      if (vignetteLayerRef.current) {
        vignetteLayerRef.current.style.opacity = isAppModeRef.current
          ? '0'
          : `${snap.lampPower}`;
      }
    },
  });

  const startupReadyRef = useRef(startup.uiReady);
  startupReadyRef.current = startup.uiReady;

  // Pixel-exact projection mapping from the 3D laptop screen to full edge-to-edge viewport
  // ZERO outer bezel, ZERO golden borders, ZERO rounded outer corners in App Mode!
  const applyScreenGeometry = useCallback((rect: ProjectedScreenRect | null, progress: number) => {
    const frameEl = screenFrameRef.current;
    const innerEl = screenInnerRef.current;
    if (!frameEl || !innerEl) return;

    const viewW = rect?.viewWidth || window.innerWidth;
    const viewH = rect?.viewHeight || window.innerHeight;
    const isMobile = viewW <= 640;

    // Final full-viewport App Mode: flush to all four browser edges on EVERY viewport
    if (progress >= 0.985 || reducedMotion) {
      frameEl.style.left = '0px';
      frameEl.style.top = '0px';
      frameEl.style.width = '100%';
      frameEl.style.height = '100%';
      frameEl.style.borderRadius = '0px';
      frameEl.style.boxShadow = 'none';
      frameEl.style.opacity = startupReadyRef.current || reducedMotion ? '1' : '0';

      innerEl.style.width = '100%';
      innerEl.style.height = '100%';
      innerEl.style.transform = 'none';
      return;
    }

    // Keep HTML overlay invisible until the laptop activates after desk-lamp illumination
    const revealAlpha =
      sceneStateRef.current.screenPhase === 'portal'
        ? Math.min(1, smoothstep01(progress / 0.14 + 0.86))
        : 0;

    const proj = rect || {
      x: viewW * (isMobile ? 0.18 : 0.34),
      y: viewH * 0.34,
      width: viewW * (isMobile ? 0.64 : 0.32),
      height: viewW * (isMobile ? 0.4 : 0.2),
      viewWidth: viewW,
      viewHeight: viewH,
      progress,
    };

    // Expand continuously to exact viewport bounds (0, 0, viewW, viewH)
    const expandT = smoothstep01((progress - 0.66) / 0.34);
    const curX = lerp(proj.x, 0, expandT);
    const curY = lerp(proj.y, 0, expandT);
    const curW = lerp(proj.width, viewW, expandT);
    const curH = lerp(proj.height, viewH, expandT);

    frameEl.style.left = `${curX}px`;
    frameEl.style.top = `${curY}px`;
    frameEl.style.width = `${Math.max(1, curW)}px`;
    frameEl.style.height = `${Math.max(1, curH)}px`;
    frameEl.style.borderRadius = `${lerp(4, 0, expandT)}px`;
    frameEl.style.boxShadow = 'none';
    frameEl.style.opacity = `${revealAlpha}`;

    const virtualW = Math.max(960, viewW);
    const virtualH = Math.max(600, viewH);
    const uniformScale = lerp(Math.min(curW / virtualW, curH / virtualH), 1, expandT);

    if (expandT < 0.992) {
      innerEl.style.width = `${curW / Math.max(0.05, uniformScale)}px`;
      innerEl.style.height = `${curH / Math.max(0.05, uniformScale)}px`;
      innerEl.style.transformOrigin = 'top left';
      innerEl.style.transform = `scale(${uniformScale})`;
    } else {
      innerEl.style.width = '100%';
      innerEl.style.height = '100%';
      innerEl.style.transform = 'none';
    }
  }, [reducedMotion]);

  const handleScreenRectUpdate = useCallback(
    (rect: ProjectedScreenRect) => {
      latestRectRef.current = rect;
      if (!isAppModeRef.current) {
        applyScreenGeometry(rect, rect.progress);
      }
      if (fallbackImgRef.current && !activeWebGL) {
        fallbackImgRef.current.style.transform = `scale(${1 + rect.progress * 0.22})`;
      }
    },
    [applyScreenGeometry, activeWebGL]
  );

  // Sync geometry whenever startup progresses, viewport resizes, or app mode toggles
  useEffect(() => {
    const sync = () => applyScreenGeometry(latestRectRef.current, progressRef.current);
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [applyScreenGeometry, startup.phase, startup.uiReady, isAppMode]);

  // Manage native DOM `inert` without React 18 attribute warnings
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (isAppMode) el.removeAttribute('inert');
    else el.setAttribute('inert', '');
  }, [isAppMode]);

  const enterPortal = useCallback(() => {
    if (reducedMotion) {
      targetProgressRef.current = 1;
      progressRef.current = 1;
      sceneStateRef.current.scrollProgress = 1;
      setIsAppMode(true);
      setScrollCueFactor(0);
      return;
    }
    autoAnimatingRef.current = true;
    targetProgressRef.current = 1;
  }, [reducedMotion]);

  const exitToWorkspace = useCallback(() => {
    if (reducedMotion) return;
    autoAnimatingRef.current = true;
    setIsAppMode(false);
    targetProgressRef.current = 0;
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [reducedMotion]);

  // Smooth progress damping loop (both forward & reverse camera trajectories)
  useEffect(() => {
    if (reducedMotion) return;

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const cur = progressRef.current;
      const tgt = targetProgressRef.current;

      if (Math.abs(cur - tgt) > 0.0005) {
        const speed = autoAnimatingRef.current ? 3.8 : 9.6;
        const next = cur + (tgt - cur) * (1 - Math.exp(-speed * dt));
        progressRef.current = clamp01(next);
        sceneStateRef.current.scrollProgress = progressRef.current;

        if (!activeWebGL) {
          applyScreenGeometry(null, progressRef.current);
          if (fallbackImgRef.current) {
            fallbackImgRef.current.style.transform = `scale(${1 + progressRef.current * 0.22})`;
          }
        }

        const nextCue = Math.max(0, 1 - progressRef.current * 3.8);
        if (Math.abs(nextCue - lastCueRef.current) > 0.03) {
          lastCueRef.current = nextCue;
          setScrollCueFactor(nextCue);
        }

        if (tgt >= 0.999 && progressRef.current >= 0.985) {
          progressRef.current = 1;
          sceneStateRef.current.scrollProgress = 1;
          autoAnimatingRef.current = false;
          if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTop = 0; // Guarantee clean start at top of Sign In
          }
          setIsAppMode(true);
          setScrollCueFactor(0);
          applyScreenGeometry(latestRectRef.current, 1);
        } else if (tgt <= 0.001 && progressRef.current <= 0.015) {
          progressRef.current = 0;
          sceneStateRef.current.scrollProgress = 0;
          autoAnimatingRef.current = false;
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [reducedMotion, activeWebGL, applyScreenGeometry]);

  // Cinematic Mode scrolling (wheel / touch / keyboard) drives camera 0 -> 1
  useEffect(() => {
    if (isAppMode || reducedMotion) return;

    let touchStartY = 0;

    const onWheel = (e: WheelEvent) => {
      if (!startupReadyRef.current) return;
      autoAnimatingRef.current = false;
      const delta = Math.max(-220, Math.min(220, e.deltaY)) / 680;
      targetProgressRef.current = clamp01(targetProgressRef.current + delta);
    };

    const onTouchStart = (e: TouchEvent) => {
      touchStartY = e.touches[0]?.clientY ?? 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!startupReadyRef.current) return;
      const y = e.touches[0]?.clientY ?? touchStartY;
      const dy = touchStartY - y;
      touchStartY = y;
      autoAnimatingRef.current = false;
      targetProgressRef.current = clamp01(targetProgressRef.current + dy / 420);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!startupReadyRef.current) return;
      if (['ArrowDown', 'PageDown', ' '].includes(e.key)) {
        e.preventDefault();
        autoAnimatingRef.current = false;
        targetProgressRef.current = clamp01(
          targetProgressRef.current + (e.key === 'ArrowDown' ? 0.14 : 0.34)
        );
      } else if (['ArrowUp', 'PageUp'].includes(e.key)) {
        e.preventDefault();
        autoAnimatingRef.current = false;
        targetProgressRef.current = clamp01(
          targetProgressRef.current - (e.key === 'ArrowUp' ? 0.14 : 0.34)
        );
      } else if (e.key === 'End') {
        e.preventDefault();
        enterPortal();
      }
    };

    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isAppMode, reducedMotion, enterPortal]);

  // Intelligent upward-scroll handoff in App Mode (replaces the removed Workspace button!):
  // When signed out AND the inner app is scrolled to its top boundary (scrollTop <= 1),
  // continued intentional upward scrolling smoothly reverses the camera out to the workspace.
  useEffect(() => {
    if (!isAppMode || isAuthenticated || reducedMotion) return;

    let overscrollUp = 0;
    let resetTimer = 0;
    let touchStartY = 0;

    const resetAccum = () => {
      overscrollUp = 0;
    };

    const scheduleReset = () => {
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(resetAccum, 340);
    };

    const handOffToCamera = (initialImpulse: number) => {
      resetAccum();
      autoAnimatingRef.current = false;
      progressRef.current = 0.965;
      targetProgressRef.current = clamp01(0.965 - Math.max(0.06, Math.min(0.22, initialImpulse)));
      sceneStateRef.current.scrollProgress = progressRef.current;
      sceneStateRef.current.paused = false;
      setIsAppMode(false);
    };

    const onWheel = (e: WheelEvent) => {
      const scroller = scrollContainerRef.current;
      if (!scroller) return;
      if (isInsideInteractiveOrNestedScroller(e.target, scroller)) {
        resetAccum();
        return;
      }
      if (scroller.scrollTop > 1 || e.deltaY >= 0) {
        resetAccum();
        return;
      }
      overscrollUp += Math.abs(e.deltaY);
      scheduleReset();
      if (overscrollUp >= 48) {
        handOffToCamera(overscrollUp / 680);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      touchStartY = e.touches[0]?.clientY ?? 0;
      resetAccum();
    };

    const onTouchMove = (e: TouchEvent) => {
      const scroller = scrollContainerRef.current;
      if (!scroller) return;
      if (isInsideInteractiveOrNestedScroller(e.target, scroller)) {
        resetAccum();
        return;
      }
      const y = e.touches[0]?.clientY ?? touchStartY;
      const dy = y - touchStartY; // positive when dragging downward (scrolling upward)
      touchStartY = y;
      if (scroller.scrollTop > 1 || dy <= 0) {
        resetAccum();
        return;
      }
      overscrollUp += dy;
      scheduleReset();
      if (overscrollUp >= 48) {
        handOffToCamera(overscrollUp / 500);
      }
    };

    // Accessible keyboard shortcut to return to the workspace (no visible Workspace button)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Home' && e.altKey) {
        const scroller = scrollContainerRef.current;
        if (!isInsideInteractiveOrNestedScroller(e.target, scroller)) {
          e.preventDefault();
          exitToWorkspace();
        }
      }
    };

    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(resetTimer);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isAppMode, isAuthenticated, reducedMotion, exitToWorkspace]);

  const handleSceneReady = useCallback(() => setSceneReady(true), []);
  const handleSceneFailed = useCallback(() => {
    setWebGLFailed(true);
    setSceneReady(true);
  }, []);

  const showLogo = startup.brandingStep >= 1;
  const showTitle = startup.brandingStep >= 2;
  const showSubtitle = startup.brandingStep >= 3;
  const showControls = startup.uiReady && !isAppMode && !reducedMotion;

  return (
    <LaptopShellContext.Provider
      value={{
        isAppMode,
        startupReady: startup.uiReady,
        enterPortal,
        exitToWorkspace,
        scrollContainerRef,
      }}
    >
      {/* True full-viewport #000000 stage — zero outer margins, borders, or empty side gaps */}
      <div className="workspace-fullscreen-stage fixed inset-0 h-[100svh] w-screen overflow-hidden bg-[#000000]">
        {/* Persistent 3D Dark Workspace Environment */}
        <div
          className="absolute inset-0 h-full w-full"
          style={{
            opacity: startup.phase === 'darkness' && !reducedMotion ? 0 : 1,
            transition: 'opacity 180ms ease-out',
          }}
        >
          {activeWebGL ? (
            <LaptopScene
              stateRef={sceneStateRef}
              onReady={handleSceneReady}
              onFailed={handleSceneFailed}
              onScreenRectUpdate={handleScreenRectUpdate}
            />
          ) : (
            <div className="absolute inset-0 overflow-hidden bg-[#000000]">
              <img
                ref={fallbackImgRef}
                src={fallbackSrc}
                onError={() => {
                  if (fallbackSrc !== REFERENCE_FALLBACK_URL) {
                    setFallbackSrc(REFERENCE_FALLBACK_URL);
                  }
                }}
                alt="Dark workspace illuminated by a warm desk lamp"
                className="h-full w-full object-cover object-center will-change-transform"
                style={{ filter: reducedMotion ? 'brightness(1)' : 'brightness(0)' }}
              />
            </div>
          )}
        </div>

        {/* Subtle analog film grain (strictly 0 opacity during the first 2s pure black phase!) */}
        <div
          ref={grainLayerRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[5] mix-blend-screen"
          style={{
            opacity: reducedMotion ? 0.04 : 0,
            backgroundImage: 'radial-gradient(rgba(255,244,218,0.4) 0.5px, transparent 0.6px)',
            backgroundSize: '3px 3px',
          }}
        />

        {/* Soft chiaroscuro vignette framing the workspace (hidden during 0–2s & App Mode) */}
        <div
          ref={vignetteLayerRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[6] transition-opacity duration-500"
          style={{
            opacity: isAppMode || startup.phase === 'darkness' ? 0 : 1,
            background:
              'radial-gradient(ellipse at 50% 48%, transparent 44%, rgba(0, 0, 0, 0.68) 100%)',
          }}
        />

        {/* Staggered PlaceTrack Branding Reveal (3.2–4.2s) & Controls (4.2–5.0s) — zero top nav bar */}
        {!reducedMotion && !isAppMode && (
          <div
            className="pointer-events-none absolute inset-0 z-[25] flex flex-col items-center justify-between px-6 pt-8 pb-8 sm:pt-10 sm:pb-10"
            style={{
              opacity: scrollCueFactor,
              visibility: scrollCueFactor <= 0.02 ? 'hidden' : 'visible',
              transition: 'opacity 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {/* Staggered Logo -> Title -> Subtitle above the laptop */}
            <div className="flex flex-col items-center gap-2 text-center">
              <div className="inline-flex items-center gap-2.5 select-none">
                <svg
                  viewBox="0 0 44 44"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-9 w-9 shrink-0 drop-shadow-[0_4px_14px_rgba(240,198,113,0.28)]"
                  aria-hidden="true"
                  style={{
                    opacity: showLogo ? 1 : 0,
                    transform: showLogo ? 'translateY(0) scale(1)' : 'translateY(14px) scale(0.9)',
                    transition:
                      'opacity 520ms cubic-bezier(0.22, 1, 0.36, 1), transform 580ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <defs>
                    <linearGradient id={gradId} x1="4" y1="4" x2="40" y2="40" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#FFE1A4" />
                      <stop offset="52%" stopColor="#F0C671" />
                      <stop offset="100%" stopColor="#C39340" />
                    </linearGradient>
                    <linearGradient id={accentId} x1="12" y1="30" x2="36" y2="10" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#C39340" />
                      <stop offset="55%" stopColor="#F0C671" />
                      <stop offset="100%" stopColor="#FFE1A4" />
                    </linearGradient>
                  </defs>
                  <path d="M2 12 22 2l20 10-20 10Z" fill={`url(#${gradId})`} />
                  <path d="m2 21 6-3 14 7 14-7 6 3-20 10Z" fill={`url(#${accentId})`} />
                  <path d="m2 30 6-3 14 7 14-7 6 3-20 10Z" fill={`url(#${gradId})`} />
                </svg>

                <span
                  className="font-display text-xl font-bold tracking-tight text-[#F3F5F8] sm:text-2xl"
                  style={{
                    opacity: showTitle ? 1 : 0,
                    transform: showTitle ? 'translateY(0) scale(1)' : 'translateY(12px) scale(0.96)',
                    transition:
                      'opacity 520ms cubic-bezier(0.22, 1, 0.36, 1), transform 580ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  Place<span className="text-[#F0C671]">Track</span>
                </span>
              </div>

              <p
                className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#B8AFA0]"
                style={{
                  opacity: showSubtitle ? 1 : 0,
                  transform: showSubtitle ? 'translateY(0)' : 'translateY(10px)',
                  transition:
                    'opacity 500ms cubic-bezier(0.22, 1, 0.36, 1), transform 560ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                Placement &amp; Skill Gap Analytics
              </p>
            </div>

            {/* Scroll Instruction & Enter Portal (Phase 5: 4.2–5.0s) */}
            <div
              className="flex flex-col items-center gap-3.5 text-center"
              style={{
                opacity: showControls ? 1 : 0,
                transform: showControls ? 'translateY(0)' : 'translateY(12px)',
                transition:
                  'opacity 520ms cubic-bezier(0.22, 1, 0.36, 1), transform 560ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <div className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.18em] text-[#F3EFE6]/85">
                <ArrowDown size={14} className="text-[#F0C671]" aria-hidden="true" />
                <span>Scroll to enter your career workspace.</span>
              </div>

              <button
                type="button"
                onClick={enterPortal}
                tabIndex={showControls ? 0 : -1}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full border border-[#F0C671]/45 bg-[#0A0908]/78 px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FFE1A4] backdrop-blur-md transition-all hover:border-[#F0C671] hover:bg-[#191612]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F0C671] cursor-pointer',
                  showControls ? 'pointer-events-auto' : 'pointer-events-none'
                )}
              >
                <span>Enter Portal</span>
                <ArrowUpRight size={13} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Timeout recovery UI only if real initialization stalls past 11s */}
        {startup.timedOut && !startup.uiReady && (
          <div className="pointer-events-auto absolute inset-x-0 bottom-8 z-40 flex flex-col items-center gap-3 px-6 text-center">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#B8AFA0]">
              Workspace initialization is taking longer than expected.
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-full border border-[#F0C671]/50 bg-[#151310] px-4 py-1.5 text-xs font-medium text-[#FFE1A4] hover:border-[#F0C671] cursor-pointer"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={enterPortal}
                className="rounded-full bg-[#FFE1A4] px-4 py-1.5 text-xs font-semibold text-[#090B0F] hover:bg-[#F0C671] cursor-pointer"
              >
                Continue
              </button>
            </div>
          </div>
        )}

        {/* Single Persistent Live HTML Laptop Screen (flush edge-to-edge in App Mode) */}
        <div
          ref={screenFrameRef}
          onClick={() => {
            if (!isAppMode && startup.uiReady) {
              enterPortal();
            }
          }}
          className={cn(
            'absolute z-20 overflow-hidden bg-[#090B0F]',
            !isAppMode && startup.uiReady && 'cursor-pointer'
          )}
          style={{
            left: '34%',
            top: '34%',
            width: '32%',
            height: '20%',
            opacity: startInApp ? 1 : 0,
            contain: 'layout paint',
            transition: 'opacity 380ms ease-out',
          }}
        >
          <div ref={screenInnerRef} className="h-full w-full overflow-hidden bg-[#090B0F]">
            {/* Internal application scroll container — never leaks outer workspace */}
            <div
              ref={scrollContainerRef}
              aria-hidden={!isAppMode}
              className={cn(
                'h-full w-full overflow-x-hidden bg-[#090B0F]',
                isAppMode ? 'overflow-y-auto pointer-events-auto' : 'overflow-hidden pointer-events-none'
              )}
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {children}
            </div>
          </div>
        </div>
      </div>
    </LaptopShellContext.Provider>
  );
}
