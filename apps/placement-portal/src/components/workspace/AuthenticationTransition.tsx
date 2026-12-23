import React from 'react';
import { cn } from '@/lib/utils';

interface AuthenticationTransitionProps {
  scrollProgress: number; // 0..1
  startupReady: boolean;
  reducedMotion: boolean;
  children: React.ReactNode;
}

/**
 * Seamlessly crossfades from the approaching 3D laptop display into the real,
 * fully accessible HTML authentication portal once the camera locks square-on
 * (progress 0.78 -> 1.0). Keeps inputs completely hidden & non-interactive while
 * exploring the workspace, with zero duplicate floating login cards during approach.
 */
export function AuthenticationTransition({
  scrollProgress,
  startupReady,
  reducedMotion,
  children,
}: AuthenticationTransitionProps) {
  const revealStart = 0.78;
  const revealEnd = 0.94;
  const raw = Math.max(0, Math.min(1, (scrollProgress - revealStart) / (revealEnd - revealStart)));
  const opacity = reducedMotion ? 1 : startupReady ? raw * raw * (3 - 2 * raw) : 0;
  const interactive = reducedMotion || (startupReady && scrollProgress >= 0.88);
  const scale = reducedMotion ? 1 : 0.94 + opacity * 0.06;

  return (
    <div
      className={cn(
        'absolute inset-0 z-20 flex items-center justify-center px-4 py-6 sm:px-8 sm:py-10 overflow-y-auto',
        interactive ? 'pointer-events-auto' : 'pointer-events-none'
      )}
      style={{
        opacity,
        transform: `scale(${scale})`,
        transformOrigin: 'center center',
        visibility: opacity <= 0.01 && !interactive ? 'hidden' : 'visible',
        background: `radial-gradient(ellipse at 50% 48%, rgba(16, 15, 13, ${0.92 * opacity}) 0%, rgba(5, 5, 4, ${0.99 * opacity}) 82%)`,
        transition: reducedMotion ? 'none' : 'opacity 140ms ease-out',
      }}
      aria-hidden={!interactive}
    >
      <div className="w-full max-w-[1160px] mx-auto my-auto">{children}</div>
    </div>
  );
}
