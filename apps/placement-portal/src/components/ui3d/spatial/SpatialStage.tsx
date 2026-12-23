import { lazy, Suspense, useRef, useState } from 'react';
import { WebGLErrorBoundary } from '../PremiumComponents';
import { useMotionAndViewport } from '../use-reduced-motion-visibility';
import { ScanLine, useContextLoss, useElementInView } from './SpatialPrimitives';

const GlassScene = lazy(() => import('./GlassScene'));
export type GlassMode = 'assembled' | 'exploded' | 'scanning' | 'score';
export type Artwork = 'resume' | 'graph' | 'target' | 'layers';

// Shared vector artwork for the WebGL textures and the CSS stack. No personal
// information, sample scores, names or placement results are painted here.
const glass = `
<defs>
  <linearGradient id="pane" x2=".85" y2="1">
    <stop stop-color="#edf2ff" stop-opacity=".36"/>
    <stop offset=".095" stop-color="#9ba6b9" stop-opacity=".33"/>
    <stop offset=".36" stop-color="#303640" stop-opacity=".79"/>
    <stop offset=".61" stop-color="#1a1e28" stop-opacity=".88"/>
    <stop offset=".86" stop-color="#434955" stop-opacity=".67"/>
    <stop offset="1" stop-color="#9ba1aa" stop-opacity=".32"/>
  </linearGradient>
  <linearGradient id="edge" x1="0" y1=".25" x2="1" y2=".8">
    <stop stop-color="#fff"/><stop offset=".11" stop-color="#acb5c5"/>
    <stop offset=".27" stop-color="#ffffff" stop-opacity=".36"/>
    <stop offset=".55" stop-color="#e6eaf6"/><stop offset=".68" stop-color="#606776"/>
    <stop offset=".9" stop-color="#b9c4d3"/><stop offset="1" stop-color="#fcfcff"/>
  </linearGradient>
  <linearGradient id="gold" x2=".82" y2="1">
    <stop stop-color="#fff2bf"/><stop offset=".5" stop-color="#e8b956"/>
    <stop offset=".75" stop-color="#ffe3a1"/><stop offset="1" stop-color="#c58c28"/>
  </linearGradient>
  <linearGradient id="shine" x1="0" y1=".15" x2="1" y2=".68">
    <stop stop-color="#fff" stop-opacity=".27"/><stop offset=".28" stop-color="#fff" stop-opacity=".005"/>
    <stop offset=".66" stop-color="#fff" stop-opacity=".08"/><stop offset=".67" stop-color="#fff" stop-opacity="0"/>
    <stop offset=".97" stop-color="#ffe6b2" stop-opacity=".09"/>
  </linearGradient>
  <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
    <path d="M20 0H0V20" stroke="#d9e4ff" stroke-opacity=".15" fill="none"/>
  </pattern>
</defs>
<rect x="7" y="6" width="466" height="636" rx="30" stroke="url(#edge)" stroke-width="4.5" fill="url(#pane)"/>
<rect x="11" y="10" width="458" height="628" rx="26" fill="none" stroke="#fff" stroke-opacity=".42" stroke-width="1.25"/>
<rect x="8" y="8" width="464" height="630" rx="28" fill="url(#shine)"/>
<path d="M9 84V34Q9 8 36 8H142M407 641H443Q471 641 471 614V556" stroke="white" stroke-width="3.8" fill="none"/>
<path d="M35 80V36H78 M404 36H442V80 M35 566V610H78 M404 610H442V566" stroke="#f4f6ff" stroke-opacity=".46" stroke-width="1.4" fill="none"/>`;

const contents: Record<Artwork, string> = {
  resume: `
    <circle cx="107" cy="115" r="56" fill="#e7ebfa" fill-opacity=".07" stroke="url(#gold)" stroke-width="2.4"/>
    <circle cx="107" cy="99" r="17.5" fill="url(#gold)"/>
    <path d="M74 143Q75 121 107 121Q139 121 140 143Q107 154 74 143Z" fill="url(#gold)"/>
    <g fill="#f3f6ff"><rect x="195" y="85" width="185" height="16" rx="7"/>
    <rect x="195" y="120" width="139" height="9" opacity=".62" rx="4"/>
    <rect x="195" y="143" width="101" height="7" opacity=".39" rx="3"/></g>
    <path d="M53 207H428 M53 414H428" stroke="#f2f5ff" stroke-opacity=".4" stroke-width="1.5"/>
    <rect x="55" y="243" width="115" height="12" rx="5" fill="url(#gold)"/>
    <g stroke="#e4ebf8" stroke-width="9" stroke-linecap="round" opacity=".58">
      <path d="M59 292H405 M59 322H372 M59 352H395 M59 382H257"/>
    </g>
    <g stroke-linecap="round">
      <path d="M59 458H129" stroke="url(#gold)" stroke-width="11"/>
      <path d="M59 501H211 M59 535H184 M59 569H226" stroke="#dbe1ee" stroke-opacity=".55" stroke-width="9"/>
    </g>
    <rect x="271" y="445" width="156" height="143" rx="13" fill="#12161f" fill-opacity=".28" stroke="#d8e0ef" stroke-opacity=".36"/>
    <path d="M295 563H405M295 529H405M295 495H405" stroke="#d8e0ef" stroke-opacity=".22"/>
    <g fill="url(#gold)"><rect x="298" y="531" width="15" height="32" rx="4"/><rect x="326" y="506" width="15" height="57" rx="4"/>
    <rect x="354" y="516" width="15" height="47" rx="4"/><rect x="382" y="475" width="15" height="88" rx="4"/></g>`,
  graph: `
    <rect x="39" y="52" width="402" height="541" rx="12" fill="url(#grid)"/>
    <path d="M66 503L180 352L261 395L414 156M340 160L414 156L414 230" stroke="url(#gold)" stroke-width="11" fill="none"/>
    <path d="M64 551H424" stroke="#dfe7fa" stroke-opacity=".7" stroke-width="3"/>`,
  layers: `
    <rect x="38" y="38" width="404" height="572" rx="14" fill="url(#grid)"/>
    <path d="M240 142L414 235L240 328L66 235Z M66 319L240 412L414 319M66 403L240 496L414 403" fill="none" stroke="url(#gold)" stroke-linejoin="round" stroke-width="11"/>`,
  target: `
    <path d="M60 118H420 M60 530H420" stroke="#b5bfcd" stroke-opacity=".7"/>
    <g fill="none" stroke="url(#gold)">
      <circle cx="240" cy="325" r="154" stroke-width="2"/>
      <circle cx="240" cy="325" r="135" stroke-dasharray="2 9" stroke-width="14"/>
      <circle cx="240" cy="325" r="106" stroke-width="6"/>
      <path d="M185 322L228 365L306 281" stroke-linecap="round" stroke-linejoin="round" stroke-width="14"/>
    </g>`,
};

function plate(content: string) {
  return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="1296" viewBox="0 0 480 648">${glass}${content}</svg>`
  );
}
export const frontFaces = {
  resume: plate(contents.resume), graph: plate(contents.graph),
  layers: plate(contents.layers), target: plate(contents.target),
};
export const backFace = plate(`
  <rect x="34" y="34" width="412" height="580" rx="15" fill="url(#grid)"/>
  <path d="M39 95V41H98M393 41H441V95M441 554V609H393" stroke="url(#gold)" fill="none" stroke-width="3"/>
  <path d="M393 149V505" stroke="#ffdc95" stroke-dasharray="2 11" stroke-width="16"/>`);

export function SheetStack({ artwork = 'resume', mode = 'assembled' }: {artwork?: Artwork; mode?: GlassMode}) {
  return (
    <div aria-hidden="true" className="sp-stack" data-mode={mode}>
      <div>
        {[3, 2, 1, 0].map(i => (
          <img key={i} draggable={false} src={i ? backFace : frontFaces[artwork]} alt=""
            style={{ '--layer': i } as React.CSSProperties} />
        ))}
      </div>
    </div>
  );
}

export function SpatialStage({ mode = 'assembled', scrollProgress = 0, className, paused = false, reducedMotion = false }: {
  mode?: GlassMode; scrollProgress?: number; className?: string; paused?: boolean; reducedMotion?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const visible = useElementInView(host);
  const lost = useContextLoss(host);
  const [hovered, setHovered] = useState(false);
  const { isTabHidden, reducedMotion: prefersStill, webGLSupported, isSmallScreen } = useMotionAndViewport();
  const still = prefersStill || reducedMotion;
  const idle = paused || isTabHidden || !visible;
  const fallback = <SheetStack mode={mode} artwork={mode === 'score' ? 'target' : 'resume'} />;
  return (
    <div className={className} aria-hidden="true" ref={host}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}>
      <div className="sp-stage" data-paused={idle || still} data-mode={mode}>
        <div className="sp-datum"><i/><i/><i/><i/></div>
        <div className="sp-orbit"><div /></div>
        {webGLSupported && !lost && !still && !isSmallScreen ? (
          <WebGLErrorBoundary fallback={fallback}>
            <Suspense fallback={fallback}>
              <GlassScene host={host} mode={mode} scrollProgress={scrollProgress} hovered={hovered} paused={idle} fallback={fallback} />
            </Suspense>
          </WebGLErrorBoundary>
        ) : fallback}
        <ScanLine active={mode !== 'score' && mode !== 'exploded'} />
      </div>
    </div>
  );
}

const LazyPortal = lazy(() => import('../PortalSectionStage3D').then(m => ({ default: m.PortalSectionStage3D })));
const LazyAnalyzer = lazy(() => import('../ResumeTransformationStage3D').then(m => ({ default: m.ResumeTransformationStage3D })));

export function PortalSectionStage3D(props: React.ComponentProps<typeof LazyPortal>) {
  const fallback = (
    <div className={`sp-section-art relative ${props.heightClass || 'h-36 sm:h-44'}`}>
      <SheetStack artwork="graph" />
    </div>
  );
  return <WebGLErrorBoundary fallback={fallback}><Suspense fallback={fallback}><LazyPortal {...props} /></Suspense></WebGLErrorBoundary>;
}

export function ResumeTransformationStage3D(props: React.ComponentProps<typeof LazyAnalyzer>) {
  const fallback = (
    <div className={`sp-section-art relative ${props.className || ''}`}>
      <SheetStack />
      <ScanLine active={props.phase === 'analyzing'} />
    </div>
  );
  return <WebGLErrorBoundary fallback={fallback}><Suspense fallback={fallback}><LazyAnalyzer {...props} /></Suspense></WebGLErrorBoundary>;
}
export type { ResumeStagePhase } from '../ResumeTransformationStage3D';
