import React from 'react';
import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';

/**
 * Authoritative PlaceTrack 3D material palette synchronized with Home & Sign In tokens.
 */
export const PLACETRACK_3D_COLORS = {
  canvas: '#090B0F',
  surfaceDark: '#191D25',
  surfaceMid: '#303743',
  obsidianGlass: '#1F252F',
  copper: '#F0C671',
  bronze: '#C39340',
  creamCeramic: '#FFE1A4',
  ivoryPaper: '#F3F5F8',
  mutedSand: '#B2B9C5',
  emerald: '#10B981',
  amber: '#F59E0B',
  rose: '#F43F5E',
} as const;

/**
 * Procedural studio lighting rig using local Lightformers (zero external HDRI fetches)
 * and soft grounding ContactShadows for photorealistic reflections on copper, glass, and ceramic.
 */
export function PlaceTrackStudioRig({
  shadowY = -1.22,
  shadowScale = 12,
  showShadows = true,
}: {
  shadowY?: number;
  shadowScale?: number;
  showShadows?: boolean;
}) {
  return (
    <>
      <hemisphereLight args={[PLACETRACK_3D_COLORS.creamCeramic, PLACETRACK_3D_COLORS.canvas, 0.85]} />
      <directionalLight
        position={[4.5, 6.5, 5.5]}
        intensity={1.55}
        color="#FFF5E6"
      />
      <pointLight position={[-4.5, 2.2, 3.2]} intensity={1.15} color={PLACETRACK_3D_COLORS.bronze} />
      <pointLight position={[4.2, -1.2, 3.4]} intensity={1.35} color={PLACETRACK_3D_COLORS.copper} />
      <pointLight position={[0, 3.8, -3.5]} intensity={0.95} color={PLACETRACK_3D_COLORS.creamCeramic} />

      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={2.4}
          position={[0, 5, 2]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[10, 4, 1]}
          color="#FFF7EA"
        />
        <Lightformer
          form="rect"
          intensity={1.8}
          position={[-5, 1.5, 3]}
          rotation={[0, Math.PI / 3, 0]}
          scale={[5, 4, 1]}
          color="#F0C671"
        />
        <Lightformer
          form="rect"
          intensity={1.6}
          position={[5, 1, 3]}
          rotation={[0, -Math.PI / 3, 0]}
          scale={[5, 4, 1]}
          color="#FFE1A4"
        />
        <Lightformer
          form="ring"
          intensity={1.2}
          position={[0, -3, 1]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[6, 6, 1]}
          color="#C39340"
        />
      </Environment>

      {showShadows && (
        <ContactShadows
          position={[0, shadowY, 0]}
          opacity={0.55}
          scale={shadowScale}
          blur={2.4}
          far={3.8}
          resolution={256}
          frames={1}
          color="#040201"
        />
      )}
    </>
  );
}

/**
 * Generates an organic multi-node cluster geometry descriptor inspired by CalmCore's
 * Depth-of-Field micro-clusters, re-themed as technical skill/data constellations.
 */
export interface SkillClusterNodeSpec {
  offset: [number, number, number];
  radius: number;
  tone: 'cream' | 'copper' | 'bronze' | 'emerald';
}

export const SKILL_CLUSTER_TEMPLATE: SkillClusterNodeSpec[] = [
  { offset: [0, 0, 0], radius: 0.14, tone: 'cream' },
  { offset: [0.22, 0.12, 0.08], radius: 0.095, tone: 'copper' },
  { offset: [-0.21, 0.09, -0.06], radius: 0.088, tone: 'bronze' },
  { offset: [0.06, -0.22, 0.1], radius: 0.082, tone: 'cream' },
  { offset: [-0.14, -0.17, 0.14], radius: 0.072, tone: 'emerald' },
  { offset: [0.16, 0.24, -0.11], radius: 0.064, tone: 'cream' },
  { offset: [-0.04, 0.25, 0.13], radius: 0.068, tone: 'copper' },
];

export function SkillCluster3D({
  position = [0, 0, 0],
  scale = 1,
  variant = 'mixed',
  opacity = 1,
}: {
  position?: [number, number, number];
  scale?: number;
  variant?: 'mixed' | 'matched' | 'missing';
  opacity?: number;
}) {
  const resolveColor = (tone: SkillClusterNodeSpec['tone']): string => {
    if (variant === 'matched') {
      return tone === 'cream' ? PLACETRACK_3D_COLORS.creamCeramic : PLACETRACK_3D_COLORS.emerald;
    }
    if (variant === 'missing') {
      return tone === 'cream' ? PLACETRACK_3D_COLORS.creamCeramic : PLACETRACK_3D_COLORS.copper;
    }
    switch (tone) {
      case 'emerald':
        return PLACETRACK_3D_COLORS.emerald;
      case 'copper':
        return PLACETRACK_3D_COLORS.copper;
      case 'bronze':
        return PLACETRACK_3D_COLORS.bronze;
      default:
        return PLACETRACK_3D_COLORS.creamCeramic;
    }
  };

  return (
    <group position={position} scale={scale}>
      {SKILL_CLUSTER_TEMPLATE.map((node, idx) => {
        const color = resolveColor(node.tone);
        const len = Math.sqrt(
          node.offset[0] ** 2 + node.offset[1] ** 2 + node.offset[2] ** 2
        );
        const mid: [number, number, number] = [
          node.offset[0] * 0.5,
          node.offset[1] * 0.5,
          node.offset[2] * 0.5,
        ];
        const dir = new THREE.Vector3(...node.offset);
        const quat = new THREE.Quaternion();
        if (len > 0.001) {
          quat.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
        }

        return (
          <group key={idx}>
            <mesh position={node.offset}>
              <sphereGeometry args={[node.radius, 20, 20]} />
              <meshPhysicalMaterial
                color={color}
                roughness={0.22}
                metalness={node.tone === 'copper' ? 0.55 : 0.15}
                clearcoat={0.75}
                clearcoatRoughness={0.18}
                transparent={opacity < 1}
                opacity={opacity}
              />
            </mesh>
            {idx > 0 && len > 0.001 && (
              <mesh position={mid} quaternion={quat}>
                <cylinderGeometry args={[0.022, 0.022, len, 10]} />
                <meshPhysicalMaterial
                  color={PLACETRACK_3D_COLORS.creamCeramic}
                  roughness={0.35}
                  metalness={0.2}
                  transparent={opacity < 1}
                  opacity={opacity}
                />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}

export { useElementInView } from './spatial/SpatialPrimitives';
