import React, { useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { cn } from '@/lib/utils';

export const sectionMotion = {
  hidden: { opacity: 0, y: 11, scale: 0.989 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] } },
} as const;

export function SpatialMotion({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

export function GlassSurface({ children, className, tilt = true }: {
  children: React.ReactNode;
  className?: string;
  tilt?: boolean;
}) {
  return (
    <div className={cn('sp-glass', tilt && 'sp-tilt', className)}>
      {children}
    </div>
  );
}

export function ScanLine({ active }: { active: boolean }) {
  return active ? <span aria-hidden="true" className="sp-scan"><i /></span> : null;
}

// Capture is necessary because the browser's WebGL context event does not bubble.
// Unmount only the renderer. The form, navigation and selected module remain mounted.
export function useContextLoss(ref: React.RefObject<HTMLElement | null>) {
  const [lost, setLost] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const fallback = (event: Event) => {
      if (event.target instanceof HTMLCanvasElement && node.contains(event.target)) setLost(true);
    };
    node.addEventListener('webglcontextlost', fallback, true);
    return () => node.removeEventListener('webglcontextlost', fallback, true);
  }, [ref]);
  return lost;
}

export function useElementInView(ref: React.RefObject<HTMLElement | null>): boolean {
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]) {
          setInView(entries[0].isIntersecting);
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);

  return inView;
}

// Mirrors the section currently under the sticky header without touching history.
export function useSectionHighlight() {
  const [current, setCurrent] = useState('impasto-hero');
  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>('.impasto-canvas section[id^="impasto-"]'));
    let frame = 0;
    const sync = () => {
      frame = 0;
      let id = sections[0]?.id;
      for (const section of sections) {
        if (section.getBoundingClientRect().top > Math.max(86, window.innerHeight * .32)) break;
        id = section.id;
      }
      if (id) setCurrent(id);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(sync); };
    sync();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);
  return current;
}
