import { useContextLoss, ScanLine } from './spatial/SpatialPrimitives';
import React, { Suspense, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Html, Line, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { CheckCircle2, Cpu, FileText, Layers, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  PlaceTrackStudioRig,
  PLACETRACK_3D_COLORS,
  SkillCluster3D,
  useElementInView,
} from './PlaceTrackMaterials3D';
import { StudioRenderPanel, WebGLErrorBoundary } from './PremiumComponents';
import { useMotionAndViewport } from './use-reduced-motion-visibility';

export type ResumeStagePhase = 'idle' | 'uploaded' | 'analyzing' | 'completed';

const DOCUMENT_LAYERS = [
  { label: 'Role Requirements', color: PLACETRACK_3D_COLORS.copper, baseZ: -0.36 },
  { label: 'Certifications', color: PLACETRACK_3D_COLORS.bronze, baseZ: -0.22 },
  { label: 'Projects', color: PLACETRACK_3D_COLORS.surfaceMid, baseZ: -0.08 },
  { label: 'Experience', color: PLACETRACK_3D_COLORS.surfaceDark, baseZ: 0.06 },
  { label: 'Education', color: PLACETRACK_3D_COLORS.obsidianGlass, baseZ: 0.2 },
  { label: 'Technical Skills', color: PLACETRACK_3D_COLORS.creamCeramic, baseZ: 0.34 },
];

function ResumeTransformationRig({
  phase,
  readinessScore,
  reducedMotion,
}: {
  phase: ResumeStagePhase;
  readinessScore: number;
  reducedMotion: boolean;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const coverRef = useRef<THREE.Mesh>(null);
  const layerRefs = useRef<(THREE.Group | null)[]>([]);
  const clustersGroupRef = useRef<THREE.Group>(null);
  const resultRingRef = useRef<THREE.Group>(null);

  const clusterPositions = useMemo(
    () => [
      { pos: [-1.45, 0.85, 0.65] as [number, number, number], scale: 0.78, variant: 'matched' as const },
      { pos: [1.52, 0.72, 0.45] as [number, number, number], scale: 0.68, variant: 'missing' as const },
      { pos: [-0.85, 1.48, -0.55] as [number, number, number], scale: 0.56, variant: 'mixed' as const },
      { pos: [0.95, 1.42, -0.7] as [number, number, number], scale: 0.52, variant: 'matched' as const },
      { pos: [0.05, 1.15, 0.82] as [number, number, number], scale: 0.88, variant: 'mixed' as const },
    ],
    []
  );

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    const alpha = reducedMotion ? 1 : 0.065;

    // Camera choreography modeled directly on reference.mp4 zoom & dispersion stages
    const targetCamPos =
      phase === 'analyzing'
        ? new THREE.Vector3(0.15, 0.55, 4.95)
        : phase === 'completed'
        ? new THREE.Vector3(0, 0.25, 5.45)
        : phase === 'uploaded'
        ? new THREE.Vector3(0, 0.22, 5.15)
        : new THREE.Vector3(0, 0.28, 5.65);

    state.camera.position.lerp(targetCamPos, alpha);
    state.camera.lookAt(0, phase === 'analyzing' ? 0.35 : 0.05, 0);

    // Subtle rotation on document stack
    if (rootRef.current) {
      const targetRotY =
        phase === 'analyzing'
          ? -0.34 + Math.sin(t * 0.45) * 0.08
          : phase === 'completed'
          ? -0.18 + Math.sin(t * 0.35) * 0.04
          : Math.sin(t * 0.45) * 0.1;
      const targetPosX = phase === 'completed' ? -0.95 : 0;
      const targetPosY = phase === 'analyzing' ? -0.32 : 0;

      rootRef.current.rotation.y = THREE.MathUtils.lerp(rootRef.current.rotation.y, targetRotY, alpha);
      rootRef.current.position.x = THREE.MathUtils.lerp(rootRef.current.position.x, targetPosX, alpha);
      rootRef.current.position.y = THREE.MathUtils.lerp(rootRef.current.position.y, targetPosY, alpha);
    }

    // Copper cover cap lifts off during analysis (like bottle cap separation in reference.mp4)
    if (coverRef.current) {
      const targetCoverY = phase === 'analyzing' ? 1.38 : phase === 'uploaded' ? 0.92 : 0.86;
      const targetCoverRot = phase === 'analyzing' ? -0.18 : 0;
      coverRef.current.position.y = THREE.MathUtils.lerp(coverRef.current.position.y, targetCoverY, alpha);
      coverRef.current.rotation.z = THREE.MathUtils.lerp(coverRef.current.rotation.z, targetCoverRot, alpha);
    }

    // 6 Document Layers separate cleanly along Z + Y during Stage 4-5 Analysis
    DOCUMENT_LAYERS.forEach((layer, idx) => {
      const grp = layerRefs.current[idx];
      if (!grp) return;
      const spreadMultiplier = phase === 'analyzing' ? 2.45 : phase === 'uploaded' ? 1.18 : 1;
      const liftOffset = phase === 'analyzing' ? (idx - 2.5) * 0.14 : 0;
      const targetZ = layer.baseZ * spreadMultiplier;
      grp.position.z = THREE.MathUtils.lerp(grp.position.z, targetZ, alpha);
      grp.position.y = THREE.MathUtils.lerp(grp.position.y, liftOffset, alpha);
    });

    // Floating skill micro-clusters orbit/disperse during AI analysis & assemble cleanly on completion
    if (clustersGroupRef.current) {
      const targetClusterScale = phase === 'analyzing' ? 1.05 : phase === 'completed' ? 0.72 : 0.001;
      const nextScale = THREE.MathUtils.lerp(clustersGroupRef.current.scale.x, targetClusterScale, alpha);
      clustersGroupRef.current.scale.setScalar(nextScale);
      if (!reducedMotion && phase === 'analyzing') {
        clustersGroupRef.current.rotation.y = t * 0.28;
      } else {
        clustersGroupRef.current.rotation.y = THREE.MathUtils.lerp(clustersGroupRef.current.rotation.y, 0.2, alpha);
      }
    }

    // Stabilized score ring appears on the right once analysis completes
    if (resultRingRef.current) {
      const targetRingScale = phase === 'completed' ? 1 : 0.001;
      const s = THREE.MathUtils.lerp(resultRingRef.current.scale.x, targetRingScale, alpha);
      resultRingRef.current.scale.setScalar(s);
    }
  });

  const clampedScore = Math.max(0.08, Math.min(1, readinessScore / 100));

  return (
    <group>
      {/* Layered 3D Resume Document Stack */}
      <group ref={rootRef}>
        {DOCUMENT_LAYERS.map((layer, idx) => (
          <group
            key={layer.label}
            ref={(el) => {
              layerRefs.current[idx] = el;
            }}
            position={[0, 0, layer.baseZ]}
          >
            <RoundedBox args={[1.38, 1.82, 0.055]} radius={0.07} smoothness={4}>
              <meshPhysicalMaterial
                color={layer.color}
                roughness={idx === 5 ? 0.34 : 0.22}
                metalness={idx === 0 || idx === 1 ? 0.65 : 0.2}
                transparent
                opacity={idx < 5 ? 0.58 : 0.92}
                clearcoat={0.8}
              />
            </RoundedBox>

            {/* Front resume document structured bars */}
            {idx === 5 && (
              <group position={[0, 0, 0.04]}>
                <RoundedBox args={[0.78, 0.11, 0.02]} radius={0.02} position={[-0.14, 0.54, 0]}>
                  <meshPhysicalMaterial color={PLACETRACK_3D_COLORS.bronze} metalness={0.65} roughness={0.25} />
                </RoundedBox>
                {[0.24, 0.02, -0.2, -0.42].map((yPos, bIdx) => (
                  <RoundedBox
                    key={bIdx}
                    args={[bIdx % 2 === 0 ? 0.98 : 0.82, 0.075, 0.02]}
                    radius={0.02}
                    position={[0, yPos, 0]}
                  >
                    <meshStandardMaterial
                      color={
                        bIdx === 1
                          ? PLACETRACK_3D_COLORS.emerald
                          : bIdx === 2
                          ? PLACETRACK_3D_COLORS.copper
                          : PLACETRACK_3D_COLORS.surfaceMid
                      }
                    />
                  </RoundedBox>
                ))}
              </group>
            )}

            {/* Floating Layer Labels only visible during Stage 4 Separation */}
            {phase === 'analyzing' && (
              <Html
                position={[0.92, 0.42 - idx * 0.12, 0.05]}
                center
                distanceFactor={6} zIndexRange={[2, 1]}
                style={{ pointerEvents: 'none' }}
              >
                <div className="whitespace-nowrap rounded-full border border-[#F0C671]/45 bg-[#090B0F]/90 px-2.5 py-0.5 text-[10px] font-medium text-[#FFE1A4] shadow-lg">
                  {layer.label}
                </div>
              </Html>
            )}
          </group>
        ))}

        {/* Brushed Copper Top Cover Clip */}
        <RoundedBox
          ref={coverRef}
          args={[0.88, 0.22, 0.2]}
          radius={0.05}
          smoothness={4}
          position={[0, 0.86, 0.16]}
        >
          <meshPhysicalMaterial
            color={PLACETRACK_3D_COLORS.copper}
            metalness={0.86}
            roughness={0.16}
            clearcoat={1}
          />
        </RoundedBox>
      </group>

      {/* Stage 5: Floating AI Micro-Clusters (Skill Nodes) */}
      <group ref={clustersGroupRef} scale={0.001}>
        {clusterPositions.map((c, idx) => (
          <Float key={idx} speed={1.5 + idx * 0.15} floatIntensity={0.35} rotationIntensity={0.45}>
            <SkillCluster3D position={c.pos} scale={c.scale} variant={c.variant} />
          </Float>
        ))}
        <Line
          points={[
            [-1.45, 0.85, 0.65],
            [0.05, 1.15, 0.82],
            [1.52, 0.72, 0.45],
          ]}
          color={PLACETRACK_3D_COLORS.creamCeramic}
          lineWidth={1.1}
          transparent
          opacity={0.35}
        />
      </group>

      {/* Stage 6-7: Assembled Readiness Ring for Completed State */}
      <group ref={resultRingRef} position={[1.35, 0.05, 0.2]} scale={0.001}>
        <mesh>
          <torusGeometry args={[0.72, 0.14, 24, 64]} />
          <meshPhysicalMaterial
            color={PLACETRACK_3D_COLORS.surfaceDark}
            metalness={0.5}
            roughness={0.3}
          />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[0.72, 0.145, 24, 64, Math.PI * 2 * clampedScore]} />
          <meshPhysicalMaterial
            color={readinessScore >= 75 ? PLACETRACK_3D_COLORS.emerald : PLACETRACK_3D_COLORS.copper}
            metalness={0.82}
            roughness={0.18}
            clearcoat={1}
          />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.24, 28, 28]} />
          <meshPhysicalMaterial
            color={PLACETRACK_3D_COLORS.creamCeramic}
            emissive={readinessScore >= 75 ? PLACETRACK_3D_COLORS.emerald : PLACETRACK_3D_COLORS.copper}
            emissiveIntensity={0.32}
            roughness={0.2}
          />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Signature 3D Resume Transformation & AI Micro-Cluster Dispersion Stage
 * for the Resume Analyzer view. Strictly reflects actual application state.
 */
export function ResumeTransformationStage3D({
  phase,
  fileName,
  targetRole,
  readinessScore = 0,
  matchedCount = 0,
  missingCount = 0,
  className,
}: {
  phase: ResumeStagePhase;
  fileName?: string | null;
  targetRole?: string;
  readinessScore?: number;
  matchedCount?: number;
  missingCount?: number;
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
      asset="resume-scanner"
      eyebrow={phase === 'analyzing' ? 'Phase // AI Extraction' : 'Document Intelligence'}
      title={
        phase === 'analyzing'
          ? `Analyzing for ${targetRole || 'Target Role'}`
          : phase === 'completed'
          ? `${readinessScore}% Role Match`
          : fileName || '3D Resume Layer Engine'
      }
      heightClass="h-full min-h-[220px]"
    />
  );

  return (
    <div
      ref={containerRef}
      className={cn(
        'sp-section-art relative overflow-hidden rounded-2xl border border-[#F3F5F8]/14 bg-[radial-gradient(circle_at_50%_40%,rgba(240,198,113,0.12)_0%,rgba(9,11,15,0.96)_76%)]',
        className
      )}
    >
      {shouldRenderWebGL ? (
        <WebGLErrorBoundary fallback={fallback}>
          <Suspense fallback={fallback}>
            <Canvas
              dpr={[1, 1.5]}
              camera={{ position: [0, 0.28, 5.65], fov: 40 }}
              style={{ pointerEvents: 'none' }}
                frameloop={paused ? 'never' : 'always'}
              gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
            >
              <PlaceTrackStudioRig shadowY={-1.15} shadowScale={10} />
              <ResumeTransformationRig
                phase={phase}
                readinessScore={readinessScore}
                reducedMotion={reducedMotion}
              />
            </Canvas>
          </Suspense>
        </WebGLErrorBoundary>
      ) : (
        fallback
      )}

      <ScanLine active={phase === 'analyzing'} />
      {/* Clean Corner Phase Indicator (never obscures text) */}
      <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
        <Badge className="bg-[#090B0F]/88 text-[#FFE1A4] border border-[#F0C671]/35 text-[10px] tracking-wider uppercase gap-1.5">
          {phase === 'analyzing' ? (
            <Cpu className="h-3 w-3 text-[#F0C671] animate-pulse" />
          ) : phase === 'completed' ? (
            <CheckCircle2 className="h-3 w-3 text-emerald-400" />
          ) : phase === 'uploaded' ? (
            <FileText className="h-3 w-3 text-[#F0C671]" />
          ) : (
            <Layers className="h-3 w-3 text-[#F0C671]" />
          )}
          {phase === 'idle' && 'Stage 01 // Ready'}
          {phase === 'uploaded' && 'Stage 02 // Document Loaded'}
          {phase === 'analyzing' && 'Stage 03 // Layer Separation'}
          {phase === 'completed' && `Verified // ${matchedCount} Matched · ${missingCount} Gaps`}
        </Badge>
      </div>

      {phase === 'analyzing' && (
        <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 rounded-xl border border-[#F0C671]/30 bg-[#090B0F]/88 px-3 py-1.5 text-[11px] text-[#F3F5F8]">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[#F0C671]" />
            Separating 6 document layers &amp; clustering skill vectors...
          </span>
          <span className="font-mono text-[10px] text-[#B2B9C5] hidden sm:inline">
            {targetRole || 'Role Match'}
          </span>
        </div>
      )}
    </div>
  );
}
