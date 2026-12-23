import { SpatialStage, type GlassMode } from '../ui3d/spatial/SpatialStage';

export type ResumeAnimationMode = GlassMode;

interface ImpastoSceneProps {
  mode?: ResumeAnimationMode;
  scrollProgress?: number;
  paused?: boolean;
  reducedMotion?: boolean;
}

export function ImpastoResumeStage3D({
  mode = 'assembled',
  scrollProgress = 0,
  className = '',
  paused,
  reducedMotion,
}: ImpastoSceneProps & { className?: string }) {
  return <SpatialStage mode={mode} scrollProgress={scrollProgress} className={className}
    paused={paused} reducedMotion={reducedMotion} />;
}
