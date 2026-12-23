import { useEffect, useRef, useState } from 'react';
import type { LaptopScreenPhase } from './LaptopPortalScreen';

export type WorkspaceStartupPhase =
  | 'darkness'        // 0.0–2.0s  (mandatory pure #000000 complete darkness)
  | 'lamp-on'         // 2.0–2.8s  (desk lamp gradually switches on)
  | 'revealing'       // 2.8–3.2s  (workspace stabilizes, laptop activates)
  | 'branding-reveal' // 3.2–4.2s  (staggered PlaceTrack logo, title & subtitle)
  | 'ready';          // 4.2–5.0s+ (scroll instruction & Enter Portal unlocked)

export interface WorkspaceStartupSnapshot {
  phase: WorkspaceStartupPhase;
  lampPower: number; // 0..1
  exposureLevel: number; // 0..1
  screenPhase: LaptopScreenPhase;
  screenBootProgress: number; // 0..1
  brandingStep: 0 | 1 | 2 | 3; // 0=hidden, 1=logo, 2=+title, 3=+subtitle
  uiReady: boolean;
  timedOut: boolean;
}

/**
 * Module-level flag ensuring the 4–5s cinematic lamp activation sequence plays ONLY ONCE
 * per genuine document load (never on tab switches, SPA navigation, auth toggles, or reverse scroll).
 */
let hasCompletedWorkspaceStartupOnce = false;

export function hasWorkspaceStartupPlayed(): boolean {
  return hasCompletedWorkspaceStartupOnce;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

export interface UseWorkspaceStartupOptions {
  reducedMotion: boolean;
  appReady: boolean; // true once fonts + auth session + scene initialization finish
  onApplyLighting: (snapshot: WorkspaceStartupSnapshot) => void;
}

/**
 * Drives the exact 5-phase desk-lamp illumination & branding startup timeline (~4.6s):
 * - 0.0–2.0s: Pure #000000 complete darkness (no lamp, no screen, no logo, no text, no particles)
 * - 2.0–2.8s: Desk lamp gradually switches on with realistic warm amber falloff & shadows
 * - 2.8–3.5s: Workspace stabilizes & laptop display activates with PlaceTrack logo
 * - 3.2–4.2s: Staggered pop-up reveal of logo → title → subtitle
 * - 4.2–5.0s: Scroll hint & Enter Portal appear, scroll-driven camera unlocks
 */
export function useWorkspaceStartupAnimation({
  reducedMotion,
  appReady,
  onApplyLighting,
}: UseWorkspaceStartupOptions): WorkspaceStartupSnapshot {
  const skipImmediate = hasCompletedWorkspaceStartupOnce || reducedMotion;

  const [snapshot, setSnapshot] = useState<WorkspaceStartupSnapshot>(() =>
    skipImmediate
      ? {
          phase: 'ready',
          lampPower: 1,
          exposureLevel: 1,
          screenPhase: 'portal',
          screenBootProgress: 1,
          brandingStep: 3,
          uiReady: true,
          timedOut: false,
        }
      : {
          phase: 'darkness',
          lampPower: 0,
          exposureLevel: 0,
          screenPhase: 'off',
          screenBootProgress: 0,
          brandingStep: 0,
          uiReady: false,
          timedOut: false,
        }
  );

  const appReadyRef = useRef(appReady);
  appReadyRef.current = appReady;
  const applyRef = useRef(onApplyLighting);
  applyRef.current = onApplyLighting;

  useEffect(() => {
    if (skipImmediate) {
      hasCompletedWorkspaceStartupOnce = true;
      const readyState: WorkspaceStartupSnapshot = {
        phase: 'ready',
        lampPower: 1,
        exposureLevel: 1,
        screenPhase: 'portal',
        screenBootProgress: 1,
        brandingStep: 3,
        uiReady: true,
        timedOut: false,
      };
      applyRef.current(readyState);
      setSnapshot(readyState);
      return;
    }

    const start = performance.now();
    let rafId = 0;
    let lastPhase: WorkspaceStartupPhase = 'darkness';
    let lastBranding: 0 | 1 | 2 | 3 = 0;
    let lastUiReady = false;
    let lastTimedOut = false;

    const tick = (now: number) => {
      const t = (now - start) / 1000;

      let phase: WorkspaceStartupPhase = 'darkness';
      let lampPower = 0;
      let exposureLevel = 0;
      let screenPhase: LaptopScreenPhase = 'off';
      let screenBootProgress = 0;
      let brandingStep: 0 | 1 | 2 | 3 = 0;

      if (t < 2.0) {
        // Phase 1: Mandatory complete #000000 darkness for full 2 seconds
        phase = 'darkness';
        lampPower = 0;
        exposureLevel = 0;
        screenPhase = 'off';
        screenBootProgress = 0;
        brandingStep = 0;
      } else if (t < 2.8) {
        // Phase 2: Realistic desk lamp gradual activation (2.0–2.8s)
        phase = 'lamp-on';
        const p = (t - 2.0) / 0.8;
        const ignitionEase = easeOutCubic(p);
        lampPower = ignitionEase * 0.86;
        exposureLevel = ignitionEase * 0.68;
        screenPhase = 'off';
        brandingStep = 0;
      } else if (t < 3.2) {
        // Phase 3a: Workspace stabilizes & laptop display activates (2.8–3.2s)
        phase = 'revealing';
        const p = (t - 2.8) / 0.4;
        lampPower = 0.86 + easeInOutQuad(p) * 0.14;
        exposureLevel = 0.68 + easeInOutQuad(p) * 0.24;
        screenPhase = 'boot';
        screenBootProgress = easeOutCubic(p * 0.65);
        brandingStep = 0;
      } else if (t < 4.2) {
        // Phase 3b / 4: Laptop completes reveal + staggered PlaceTrack branding pop-up (3.2–4.2s)
        phase = 'branding-reveal';
        const p = (t - 3.2) / 1.0;
        lampPower = 1;
        exposureLevel = 0.92 + easeOutCubic(Math.min(1, p * 2.2)) * 0.08;
        screenPhase = t < 3.5 ? 'boot' : 'portal';
        screenBootProgress = Math.min(1, 0.65 + ((t - 3.2) / 0.3) * 0.35);
        if (t < 3.5) brandingStep = 1;
        else if (t < 3.82) brandingStep = 2;
        else brandingStep = 3;
      } else {
        // Phase 5: Ready for interaction once real app initialization is complete (4.2–5.0s+)
        lampPower = 1;
        exposureLevel = 1;
        screenBootProgress = 1;
        brandingStep = 3;
        if (appReadyRef.current) {
          phase = 'ready';
          screenPhase = 'portal';
          hasCompletedWorkspaceStartupOnce = true;
        } else {
          // Hold calm illuminated scene while waiting for real initialization (never replay!)
          phase = 'branding-reveal';
          screenPhase = 'boot';
        }
      }

      const timedOut = !appReadyRef.current && t > 11;
      const uiReady = phase === 'ready';

      const next: WorkspaceStartupSnapshot = {
        phase,
        lampPower,
        exposureLevel,
        screenPhase,
        screenBootProgress,
        brandingStep,
        uiReady,
        timedOut,
      };
      applyRef.current(next);

      if (
        phase !== lastPhase ||
        brandingStep !== lastBranding ||
        uiReady !== lastUiReady ||
        timedOut !== lastTimedOut
      ) {
        lastPhase = phase;
        lastBranding = brandingStep;
        lastUiReady = uiReady;
        lastTimedOut = timedOut;
        setSnapshot(next);
      }

      if (!uiReady) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [skipImmediate]);

  return snapshot;
}
