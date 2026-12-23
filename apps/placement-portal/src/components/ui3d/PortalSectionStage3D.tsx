import { useContextLoss } from './spatial/SpatialPrimitives';
import React, { Suspense, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Line, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import {
  PlaceTrackStudioRig,
  PLACETRACK_3D_COLORS,
  SkillCluster3D,
  useElementInView,
} from './PlaceTrackMaterials3D';
import {
  CareerProgressModule3D,
  PlacementTrackingModule3D,
  ReadinessScoreRing3D,
  SkillGapClusterModule3D,
} from './PlaceTrackFeatureObjects3D';
import { StudioRenderPanel, WebGLErrorBoundary, type StudioRenderAsset } from './PremiumComponents';
import { useMotionAndViewport } from './use-reduced-motion-visibility';
import { cn } from '@/lib/utils';

export type PortalSectionVariant =
  | 'skill-gap'
  | 'drives'
  | 'profile'
  | 'applied'
  | 'notifications'
  | 'admin-dashboard'
  | 'admin-students'
  | 'admin-drives'
  | 'admin-analytics';

function SkillGapPathwayScene({
  matchedCount,
  missingCount,
  readinessScore,
  reducedMotion,
}: {
  matchedCount: number;
  missingCount: number;
  readinessScore: number;
  reducedMotion: boolean;
}) {
  const pathRef = useRef<THREE.Group>(null);

  const curvePoints = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.6, 0.58, -0.45),
      new THREE.Vector3(-1.3, 0.12, 0.3),
      new THREE.Vector3(0, -0.1, 0.45),
      new THREE.Vector3(1.3, 0.25, 0.1),
      new THREE.Vector3(2.4, 0.05, -0.2),
    ]);
    return curve.getPoints(36).map((p) => [p.x, p.y, p.z] as [number, number, number]);
  }, []);

  useFrame((state) => {
    if (!pathRef.current || reducedMotion) return;
    const t = state.clock.getElapsedTime();
    pathRef.current.rotation.y = Math.sin(t * 0.35) * 0.08;
  });

  const scoreNorm = Math.max(0.08, Math.min(1, readinessScore / 100));

  return (
    <group ref={pathRef}>
      <Line points={curvePoints} color={PLACETRACK_3D_COLORS.creamCeramic} lineWidth={1.3} transparent opacity={0.42} />

      {/* Left Cluster Group: Matched Skills (Emerald) */}
      <Float speed={1.2} floatIntensity={0.28} rotationIntensity={0.22}>
        <SkillCluster3D position={[-2.25, 0.35, 0.1]} scale={0.95} variant="matched" />
      </Float>
      {matchedCount > 3 && (
        <Float speed={1.35} floatIntensity={0.22}>
          <SkillCluster3D position={[-1.4, -0.28, 0.35]} scale={0.62} variant="matched" />
        </Float>
      )}

      {/* Center Transition Cluster */}
      <Float speed={1.4} floatIntensity={0.3} rotationIntensity={0.25}>
        <SkillCluster3D position={[0, 0.05, 0.42]} scale={0.85} variant="mixed" />
      </Float>

      {/* Right-Mid Cluster Group: Missing Skills (Copper) */}
      <Float speed={1.1} floatIntensity={0.26} rotationIntensity={0.22}>
        <SkillCluster3D position={[1.25, 0.22, 0.15]} scale={missingCount > 0 ? 0.85 : 0.55} variant="missing" />
      </Float>

      {/* Destination: Career Readiness Ring */}
      <group position={[2.45, 0.02, -0.05]} scale={0.92}>
        <ReadinessScoreRing3D scoreNormalized={scoreNorm} reducedMotion={reducedMotion} />
      </group>
    </group>
  );
}

function ContextualSectionRig({
  variant,
  matchedCount,
  missingCount,
  readinessScore,
  reducedMotion,
}: {
  variant: PortalSectionVariant;
  matchedCount: number;
  missingCount: number;
  readinessScore: number;
  reducedMotion: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!groupRef.current || reducedMotion) return;
    const t = state.clock.getElapsedTime();
    groupRef.current.rotation.y = Math.sin(t * 0.4) * 0.08;
  });

  if (variant === 'skill-gap') {
    return (
      <SkillGapPathwayScene
        matchedCount={matchedCount}
        missingCount={missingCount}
        readinessScore={readinessScore}
        reducedMotion={reducedMotion}
      />
    );
  }

  return (
    <group ref={groupRef}>
      {variant === 'drives' && (
        <>
          <group position={[-0.95, 0, 0.2]} scale={0.92}>
            <PlacementTrackingModule3D selected reducedMotion={reducedMotion} />
          </group>
          <group position={[1.05, -0.05, -0.2]} scale={0.82}>
            <ReadinessScoreRing3D scoreNormalized={Math.max(0.15, readinessScore / 100)} reducedMotion={reducedMotion} />
          </group>
        </>
      )}

      {variant === 'profile' && (
        <>
          <Float speed={1.1} floatIntensity={0.22}>
            <RoundedBox args={[1.55, 1.02, 0.09]} radius={0.08} position={[-0.45, 0.02, 0.1]}>
              <meshPhysicalMaterial
                color={PLACETRACK_3D_COLORS.obsidianGlass}
                metalness={0.35}
                roughness={0.2}
                clearcoat={0.9}
              />
            </RoundedBox>
            <RoundedBox args={[0.92, 0.14, 0.03]} radius={0.02} position={[-0.56, 0.25, 0.16]}>
              <meshPhysicalMaterial color={PLACETRACK_3D_COLORS.copper} metalness={0.8} roughness={0.2} />
            </RoundedBox>
            <RoundedBox args={[1.08, 0.08, 0.02]} radius={0.02} position={[-0.48, -0.02, 0.16]}>
              <meshPhysicalMaterial color={PLACETRACK_3D_COLORS.creamCeramic} roughness={0.3} />
            </RoundedBox>
          </Float>
          <group position={[1.15, 0.05, -0.05]} scale={0.82}>
            <SkillCluster3D variant="matched" />
          </group>
        </>
      )}

      {variant === 'applied' && (
        <>
          <group position={[-0.75, 0, 0.1]} scale={0.9}>
            <CareerProgressModule3D selected reducedMotion={reducedMotion} />
          </group>
          <group position={[1.15, 0.08, -0.15]} scale={0.84}>
            <PlacementTrackingModule3D reducedMotion={reducedMotion} />
          </group>
        </>
      )}

      {variant === 'notifications' && (
        <Float speed={1.1} floatIntensity={0.18}>
          <group position={[0, 0.02, 0]}>
            <RoundedBox args={[1.4, 0.88, 0.08]} radius={0.08}>
              <meshPhysicalMaterial
                color={PLACETRACK_3D_COLORS.surfaceDark}
                metalness={0.38}
                roughness={0.2}
                clearcoat={0.9}
              />
            </RoundedBox>
            <mesh position={[0.45, 0.22, 0.08]}>
              <sphereGeometry args={[0.1, 20, 20]} />
              <meshPhysicalMaterial
                color={PLACETRACK_3D_COLORS.copper}
                emissive={PLACETRACK_3D_COLORS.copper}
                emissiveIntensity={0.45}
              />
            </mesh>
          </group>
        </Float>
      )}

      {(variant === 'admin-dashboard' ||
        variant === 'admin-students' ||
        variant === 'admin-drives' ||
        variant === 'admin-analytics') && (
        <>
          <group position={[-0.9, 0, 0.1]} scale={0.88}>
            <CareerProgressModule3D reducedMotion={reducedMotion} />
          </group>
          <group position={[0.95, 0, -0.1]} scale={0.86}>
            {variant === 'admin-drives' ? (
              <PlacementTrackingModule3D reducedMotion={reducedMotion} />
            ) : (
              <SkillGapClusterModule3D reducedMotion={reducedMotion} />
            )}
          </group>
        </>
      )}
    </group>
  );
}

const FALLBACK_ASSET_MAP: Record<PortalSectionVariant, StudioRenderAsset> = {
  'skill-gap': 'career-pipeline',
  drives: 'placement-kit',
  profile: 'career-target',
  applied: 'analytics-towers',
  notifications: 'career-target',
  'admin-dashboard': 'analytics-towers',
  'admin-students': 'career-pipeline',
  'admin-drives': 'placement-kit',
  'admin-analytics': 'analytics-towers',
};

/**
 * Shared lightweight 3D banner stage for Student & Admin portal sections.
 * Mounts a single lazy WebGL canvas per active page, pauses offscreen/hidden,
 * and degrades gracefully to a studio 3D still on low-power/reduced-motion devices.
 */
export function PortalSectionStage3D({
  variant,
  eyebrow,
  title,
  subtitle,
  matchedCount = 0,
  missingCount = 0,
  readinessScore = 0,
  heightClass = 'h-36 sm:h-44',
  className,
}: {
  variant: PortalSectionVariant;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  matchedCount?: number;
  missingCount?: number;
  readinessScore?: number;
  heightClass?: string;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inView = useElementInView(containerRef);
  const { isTabHidden, reducedMotion, isSmallScreen, webGLSupported } = useMotionAndViewport();

  const lost = useContextLoss(containerRef);
  const shouldRenderWebGL = !lost && webGLSupported && !reducedMotion && !isSmallScreen;
  const paused = isTabHidden || !inView;

  const fallback = (
    <StudioRenderPanel
      asset={FALLBACK_ASSET_MAP[variant]}
      eyebrow={eyebrow}
      title={title}
      subtitle={subtitle}
      heightClass={heightClass}
      className={className}
    />
  );

  if (!shouldRenderWebGL) {
    return <div ref={containerRef}>{fallback}</div>;
  }

  return (
    <div
      ref={containerRef}
      className={cn(
        'sp-section-art relative overflow-hidden rounded-2xl border border-[#F3F5F8]/12 bg-[radial-gradient(circle_at_72%_45%,rgba(240,198,113,0.12)_0%,rgba(9,11,15,0.96)_72%)]',
        heightClass,
        className
      )}
    >
      <div className="grid grid-cols-1 md:grid-cols-12 h-full items-center">
        {(eyebrow || title || subtitle) && (
          <div className="md:col-span-5 p-4 sm:p-5 space-y-1 z-10">
            {eyebrow && <p className="pt-eyebrow">{eyebrow}</p>}
            {title && (
              <h3 className="font-display text-base sm:text-lg font-semibold text-[#F3F5F8] leading-snug">
                {title}
              </h3>
            )}
            {subtitle && <p className="text-xs text-[#B2B9C5] line-clamp-2">{subtitle}</p>}
          </div>
        )}
        <div className={cn('h-full', eyebrow || title || subtitle ? 'md:col-span-7' : 'md:col-span-12')}>
          <WebGLErrorBoundary fallback={fallback}>
            <Suspense fallback={fallback}>
              <Canvas
                dpr={[1, 1.5]}
                camera={{ position: [0, 0.22, variant === 'skill-gap' ? 5.6 : 4.5], fov: 38 }}
                style={{ pointerEvents: 'none' }}
                frameloop={paused ? 'never' : 'always'}
                gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
              >
                <PlaceTrackStudioRig shadowY={-0.95} shadowScale={10} showShadows={false} />
                <ContextualSectionRig
                  variant={variant}
                  matchedCount={matchedCount}
                  missingCount={missingCount}
                  readinessScore={readinessScore}
                  reducedMotion={reducedMotion}
                />
              </Canvas>
            </Suspense>
          </WebGLErrorBoundary>
        </div>
      </div>
    </div>
  );
}
