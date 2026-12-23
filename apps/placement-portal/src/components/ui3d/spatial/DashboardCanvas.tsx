import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { DashboardShowcaseMetrics } from '../DashboardShowcase3D';
import { PlaceTrackStudioRig } from '../PlaceTrackMaterials3D';
import {
  CareerProgressModule3D,
  PlacementTrackingModule3D,
  ReadinessScoreRing3D,
  ResumeDocumentModule3D,
  SkillGapClusterModule3D,
  type PlaceTrackModuleId,
} from '../PlaceTrackFeatureObjects3D';

function FiveObjectChoreography({
  activeId,
  onSelect,
  readinessScore,
  hasAnalysis,
  reducedMotion,
}: {
  activeId: PlaceTrackModuleId | null;
  onSelect: (id: PlaceTrackModuleId) => void;
  readinessScore: number;
  hasAnalysis: boolean;
  reducedMotion: boolean;
}) {
  const slotRefs = useRef<(THREE.Group | null)[]>([]);
  const baseOrder: PlaceTrackModuleId[] = useMemo(
    () => [
      'placement-tracking',
      'resume-analyzer',
      'readiness-score',
      'skill-gap',
      'career-progress',
    ],
    []
  );

  useFrame((state) => {
    const activeIdx = activeId ? baseOrder.indexOf(activeId) : -1;

    // Subtle CalmCore-inspired camera dolly on selection
    const targetCamZ = activeIdx >= 0 ? 5.65 : 6.45;
    const targetCamY = activeIdx >= 0 ? 0.24 : 0.34;
    state.camera.position.z = THREE.MathUtils.lerp(state.camera.position.z, targetCamZ, 0.06);
    state.camera.position.y = THREE.MathUtils.lerp(state.camera.position.y, targetCamY, 0.06);
    state.camera.lookAt(0, 0.02, 0);

    baseOrder.forEach((id, idx) => {
      const grp = slotRefs.current[idx];
      if (!grp) return;

      let targetX = (idx - 2) * 1.88;
      let targetZ = idx === 2 ? 0.22 : -Math.abs(idx - 2) * 0.24;
      let targetY = 0;
      let targetScale = idx === 2 ? 1.05 : 0.94;

      if (activeIdx >= 0) {
        if (idx === activeIdx) {
          // Focused object glides smoothly forward into center hero position
          targetX = 0;
          targetZ = 1.05;
          targetY = 0.06;
          targetScale = 1.2;
        } else {
          // Surrounding objects step naturally back and spread into depth
          const rel = idx < activeIdx ? idx - activeIdx : idx - activeIdx;
          const sideSign = idx < activeIdx ? -1 : 1;
          const distRank = Math.abs(rel);
          targetX = sideSign * (1.85 + distRank * 1.15);
          targetZ = -1.25 - distRank * 0.42;
          targetY = -0.08;
          targetScale = 0.72;
        }
      }

      const alpha = reducedMotion ? 1 : 0.085;
      grp.position.x = THREE.MathUtils.lerp(grp.position.x, targetX, alpha);
      grp.position.y = THREE.MathUtils.lerp(grp.position.y, targetY, alpha);
      grp.position.z = THREE.MathUtils.lerp(grp.position.z, targetZ, alpha);
      const nextScale = THREE.MathUtils.lerp(grp.scale.x, targetScale, alpha);
      grp.scale.setScalar(nextScale);
    });
  });

  const scoreNorm = hasAnalysis ? Math.max(0.08, readinessScore / 100) : 0.08;

  return (
    <group>
      <group
        ref={(el) => {
          slotRefs.current[0] = el;
        }}
        position={[-3.76, 0, -0.48]}
      >
        <PlacementTrackingModule3D
          selected={activeId === 'placement-tracking'}
          reducedMotion={reducedMotion}
          onSelect={() => onSelect('placement-tracking')}
        />
      </group>

      <group
        ref={(el) => {
          slotRefs.current[1] = el;
        }}
        position={[-1.88, 0, -0.24]}
      >
        <ResumeDocumentModule3D
          selected={activeId === 'resume-analyzer'}
          reducedMotion={reducedMotion}
          onSelect={() => onSelect('resume-analyzer')}
        />
      </group>

      <group
        ref={(el) => {
          slotRefs.current[2] = el;
        }}
        position={[0, 0, 0.22]}
      >
        <ReadinessScoreRing3D
          selected={activeId === 'readiness-score'}
          reducedMotion={reducedMotion}
          scoreNormalized={scoreNorm}
          onSelect={() => onSelect('readiness-score')}
        />
      </group>

      <group
        ref={(el) => {
          slotRefs.current[3] = el;
        }}
        position={[1.88, 0, -0.24]}
      >
        <SkillGapClusterModule3D
          selected={activeId === 'skill-gap'}
          reducedMotion={reducedMotion}
          onSelect={() => onSelect('skill-gap')}
        />
      </group>

      <group
        ref={(el) => {
          slotRefs.current[4] = el;
        }}
        position={[3.76, 0, -0.48]}
      >
        <CareerProgressModule3D
          selected={activeId === 'career-progress'}
          reducedMotion={reducedMotion}
          onSelect={() => onSelect('career-progress')}
        />
      </group>
    </group>
  );
}

export default function DashboardCanvas({ selectedId, setSelectedId, paused, metrics, reducedMotion }: {
  selectedId: PlaceTrackModuleId | null;
  setSelectedId: React.Dispatch<React.SetStateAction<PlaceTrackModuleId | null>>;
  paused: boolean;
  metrics: DashboardShowcaseMetrics;
  reducedMotion: boolean;
}) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0.34, 6.45], fov: 38 }}
      frameloop={paused ? 'never' : 'always'}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      onPointerMissed={() => setSelectedId(null)}
    >
      <PlaceTrackStudioRig shadowY={-1.08} shadowScale={13} />
      <FiveObjectChoreography
        activeId={selectedId}
        onSelect={(id) => setSelectedId(id)}
        readinessScore={metrics.readinessScore}
        hasAnalysis={metrics.hasAnalysis}
        reducedMotion={reducedMotion}
      />
    </Canvas>
  );
}
