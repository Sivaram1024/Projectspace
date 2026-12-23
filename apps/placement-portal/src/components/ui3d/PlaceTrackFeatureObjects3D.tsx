import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox, Line } from '@react-three/drei';
import * as THREE from 'three';
import { PLACETRACK_3D_COLORS, SkillCluster3D } from './PlaceTrackMaterials3D';

export type PlaceTrackModuleId =
  | 'placement-tracking'
  | 'resume-analyzer'
  | 'readiness-score'
  | 'skill-gap'
  | 'career-progress';

export interface PlaceTrackModuleProps {
  selected?: boolean;
  dimmed?: boolean;
  reducedMotion?: boolean;
  scoreNormalized?: number;
  onSelect?: () => void;
}

/**
 * Object 1 — Placement Tracking Module:
 * Frosted obsidian opportunity deck with brushed copper company card + active status indicators.
 */
export function PlacementTrackingModule3D({
  selected = false,
  reducedMotion = false,
  onSelect,
}: PlaceTrackModuleProps) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!groupRef.current || reducedMotion) return;
    const t = state.clock.getElapsedTime();
    groupRef.current.position.y = Math.sin(t * 1.15) * 0.05;
    groupRef.current.rotation.y = THREE.MathUtils.lerp(
      groupRef.current.rotation.y,
      selected ? 0.16 + Math.sin(t * 0.7) * 0.08 : 0.28 + Math.sin(t * 0.6) * 0.05,
      0.06
    );
  });

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        if (onSelect) {
          e.stopPropagation();
          onSelect();
        }
      }}
    >
      {/* Back glass drive slate */}
      <RoundedBox args={[0.96, 1.32, 0.08]} radius={0.08} smoothness={4} position={[-0.08, -0.02, -0.14]}>
        <meshPhysicalMaterial
          color={PLACETRACK_3D_COLORS.surfaceDark}
          metalness={0.35}
          roughness={0.22}
          clearcoat={0.9}
        />
      </RoundedBox>

      {/* Main opportunity slate */}
      <RoundedBox args={[1.02, 1.38, 0.1]} radius={0.09} smoothness={5} position={[0, 0, 0.04]}>
        <meshPhysicalMaterial
          color={PLACETRACK_3D_COLORS.obsidianGlass}
          metalness={0.32}
          roughness={0.18}
          transparent
          opacity={0.92}
          clearcoat={1}
          clearcoatRoughness={0.12}
        />
      </RoundedBox>

      {/* Copper top header cap */}
      <RoundedBox args={[0.78, 0.16, 0.12]} radius={0.04} smoothness={4} position={[0, 0.48, 0.08]}>
        <meshPhysicalMaterial
          color={PLACETRACK_3D_COLORS.copper}
          metalness={0.78}
          roughness={0.2}
          clearcoat={0.9}
        />
      </RoundedBox>

      {/* Company opportunity rows */}
      {[0.18, -0.08, -0.34].map((yPos, idx) => (
        <group key={idx} position={[0, yPos, 0.11]}>
          <RoundedBox args={[0.78, 0.16, 0.035]} radius={0.02} smoothness={3}>
            <meshPhysicalMaterial
              color={idx === 0 ? PLACETRACK_3D_COLORS.creamCeramic : PLACETRACK_3D_COLORS.surfaceMid}
              roughness={0.3}
              metalness={0.15}
            />
          </RoundedBox>
          <mesh position={[0.27, 0, 0.025]}>
            <sphereGeometry args={[0.042, 14, 14]} />
            <meshStandardMaterial
              color={idx === 0 ? PLACETRACK_3D_COLORS.emerald : PLACETRACK_3D_COLORS.copper}
              emissive={idx === 0 ? PLACETRACK_3D_COLORS.emerald : PLACETRACK_3D_COLORS.copper}
              emissiveIntensity={0.45}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Object 2 — Resume Analyzer Document Module:
 * Multi-layered 3D resume stack with brushed copper top cover clip & ceramic paper sheets.
 */
export function ResumeDocumentModule3D({
  selected = false,
  reducedMotion = false,
  onSelect,
}: PlaceTrackModuleProps) {
  const groupRef = useRef<THREE.Group>(null);
  const clipRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!groupRef.current || reducedMotion) return;
    const t = state.clock.getElapsedTime();
    groupRef.current.position.y = Math.sin(t * 1.15 + 1.1) * 0.05;
    groupRef.current.rotation.y = THREE.MathUtils.lerp(
      groupRef.current.rotation.y,
      selected ? -0.14 + Math.sin(t * 0.7) * 0.08 : 0.12 + Math.sin(t * 0.55) * 0.05,
      0.06
    );
    if (clipRef.current) {
      clipRef.current.position.y = THREE.MathUtils.lerp(
        clipRef.current.position.y,
        selected ? 0.76 : 0.68,
        0.08
      );
    }
  });

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        if (onSelect) {
          e.stopPropagation();
          onSelect();
        }
      }}
    >
      {/* Frosted backing glass layer */}
      <RoundedBox args={[1.04, 1.42, 0.07]} radius={0.07} smoothness={4} position={[0.08, -0.04, -0.1]}>
        <meshPhysicalMaterial
          color={PLACETRACK_3D_COLORS.surfaceDark}
          metalness={0.38}
          roughness={0.22}
          clearcoat={0.95}
        />
      </RoundedBox>

      {/* Cream ceramic paper sheet */}
      <RoundedBox args={[0.98, 1.36, 0.06]} radius={0.06} smoothness={4} position={[0, 0, 0.02]}>
        <meshPhysicalMaterial
          color={PLACETRACK_3D_COLORS.creamCeramic}
          roughness={0.36}
          metalness={0.05}
          clearcoat={0.45}
        />
      </RoundedBox>

      {/* Brushed copper top binder/analysis cover */}
      <RoundedBox
        ref={clipRef}
        args={[0.62, 0.18, 0.14]}
        radius={0.045}
        smoothness={4}
        position={[0, 0.68, 0.04]}
      >
        <meshPhysicalMaterial
          color={PLACETRACK_3D_COLORS.copper}
          metalness={0.85}
          roughness={0.18}
          clearcoat={1}
        />
      </RoundedBox>

      {/* Structured resume section bars */}
      <RoundedBox args={[0.56, 0.09, 0.025]} radius={0.02} position={[-0.1, 0.36, 0.06]}>
        <meshPhysicalMaterial color={PLACETRACK_3D_COLORS.bronze} metalness={0.6} roughness={0.28} />
      </RoundedBox>
      {[0.14, -0.04, -0.22, -0.4].map((yPos, idx) => (
        <RoundedBox
          key={idx}
          args={[idx === 1 ? 0.64 : 0.72, 0.065, 0.022]}
          radius={0.015}
          position={[0, yPos, 0.06]}
        >
          <meshStandardMaterial
            color={
              idx === 1
                ? PLACETRACK_3D_COLORS.emerald
                : idx === 2
                ? PLACETRACK_3D_COLORS.copper
                : PLACETRACK_3D_COLORS.surfaceMid
            }
          />
        </RoundedBox>
      ))}
    </group>
  );
}

/**
 * Object 3 — Placement Readiness Score Module:
 * Brushed copper + matte obsidian 3D torus score ring with glowing central readiness core.
 */
export function ReadinessScoreRing3D({
  selected = false,
  reducedMotion = false,
  scoreNormalized = 0.75,
  onSelect,
}: PlaceTrackModuleProps) {
  const groupRef = useRef<THREE.Group>(null);
  const clamped = Math.max(0.08, Math.min(1, scoreNormalized));

  useFrame((state) => {
    if (!groupRef.current || reducedMotion) return;
    const t = state.clock.getElapsedTime();
    groupRef.current.position.y = Math.sin(t * 1.15 + 2.2) * 0.055;
    groupRef.current.rotation.y = THREE.MathUtils.lerp(
      groupRef.current.rotation.y,
      selected ? Math.sin(t * 0.65) * 0.14 : -0.08 + Math.sin(t * 0.5) * 0.08,
      0.06
    );
  });

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        if (onSelect) {
          e.stopPropagation();
          onSelect();
        }
      }}
    >
      {/* Background obsidian track torus */}
      <mesh>
        <torusGeometry args={[0.56, 0.115, 24, 64]} />
        <meshPhysicalMaterial
          color={PLACETRACK_3D_COLORS.surfaceDark}
          metalness={0.48}
          roughness={0.32}
          clearcoat={0.75}
        />
      </mesh>

      {/* Active score arc in brushed copper */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <torusGeometry args={[0.56, 0.122, 26, 64, Math.PI * 2 * clamped]} />
        <meshPhysicalMaterial
          color={PLACETRACK_3D_COLORS.copper}
          metalness={0.86}
          roughness={0.16}
          clearcoat={1}
        />
      </mesh>

      {/* Inner ceramic ring */}
      <mesh>
        <torusGeometry args={[0.37, 0.025, 16, 48]} />
        <meshPhysicalMaterial
          color={PLACETRACK_3D_COLORS.creamCeramic}
          metalness={0.35}
          roughness={0.25}
        />
      </mesh>

      {/* Center telemetry sphere */}
      <mesh>
        <sphereGeometry args={[0.17, 28, 28]} />
        <meshPhysicalMaterial
          color={PLACETRACK_3D_COLORS.creamCeramic}
          emissive={PLACETRACK_3D_COLORS.copper}
          emissiveIntensity={0.35}
          roughness={0.18}
          metalness={0.25}
          clearcoat={0.9}
        />
      </mesh>
    </group>
  );
}

/**
 * Object 4 — Skill Gap Analysis Module:
 * Connected emerald (matched) and copper (missing) 3D skill clusters orbiting an alignment core.
 */
export function SkillGapClusterModule3D({
  selected = false,
  reducedMotion = false,
  onSelect,
}: PlaceTrackModuleProps) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!groupRef.current || reducedMotion) return;
    const t = state.clock.getElapsedTime();
    groupRef.current.position.y = Math.sin(t * 1.15 + 3.3) * 0.05;
    groupRef.current.rotation.y = THREE.MathUtils.lerp(
      groupRef.current.rotation.y,
      selected ? t * 0.25 : -0.22 + Math.sin(t * 0.6) * 0.09,
      0.05
    );
  });

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        if (onSelect) {
          e.stopPropagation();
          onSelect();
        }
      }}
    >
      <SkillCluster3D position={[0, 0.14, 0.04]} scale={1.18} variant="mixed" />
      <SkillCluster3D position={[-0.36, -0.34, 0.18]} scale={0.72} variant="matched" />
      <SkillCluster3D position={[0.38, -0.28, -0.14]} scale={0.68} variant="missing" />
      <Line
        points={[
          [-0.36, -0.34, 0.18],
          [0, 0.14, 0.04],
          [0.38, -0.28, -0.14],
        ]}
        color={PLACETRACK_3D_COLORS.creamCeramic}
        lineWidth={1.2}
        transparent
        opacity={0.45}
      />
    </group>
  );
}

/**
 * Object 5 — Career Progress Tracking Module:
 * Ascending stepped ceramic & brushed-copper milestone towers on an obsidian plinth.
 */
export function CareerProgressModule3D({
  selected = false,
  reducedMotion = false,
  onSelect,
}: PlaceTrackModuleProps) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!groupRef.current || reducedMotion) return;
    const t = state.clock.getElapsedTime();
    groupRef.current.position.y = Math.sin(t * 1.15 + 4.4) * 0.05;
    groupRef.current.rotation.y = THREE.MathUtils.lerp(
      groupRef.current.rotation.y,
      selected ? -0.18 + Math.sin(t * 0.7) * 0.08 : -0.32 + Math.sin(t * 0.55) * 0.05,
      0.06
    );
  });

  const bars = [
    { x: -0.34, h: 0.42, color: PLACETRACK_3D_COLORS.bronze },
    { x: -0.11, h: 0.66, color: PLACETRACK_3D_COLORS.copper },
    { x: 0.12, h: 0.92, color: PLACETRACK_3D_COLORS.creamCeramic },
    { x: 0.35, h: 1.18, color: PLACETRACK_3D_COLORS.emerald },
  ];

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        if (onSelect) {
          e.stopPropagation();
          onSelect();
        }
      }}
    >
      {/* Plinth base */}
      <RoundedBox args={[1.08, 0.12, 0.56]} radius={0.04} smoothness={4} position={[0, -0.62, 0]}>
        <meshPhysicalMaterial
          color={PLACETRACK_3D_COLORS.surfaceDark}
          metalness={0.55}
          roughness={0.28}
          clearcoat={0.85}
        />
      </RoundedBox>

      {bars.map((bar, idx) => (
        <RoundedBox
          key={idx}
          args={[0.17, bar.h, 0.17]}
          radius={0.035}
          smoothness={4}
          position={[bar.x, bar.h / 2 - 0.56, 0]}
        >
          <meshPhysicalMaterial
            color={bar.color}
            metalness={idx === 3 ? 0.25 : 0.65}
            roughness={0.2}
            clearcoat={0.95}
          />
        </RoundedBox>
      ))}

      {/* Ascending milestone diamond */}
      <mesh position={[0.35, 0.78, 0]} rotation={[0.4, 0.5, 0.3]}>
        <octahedronGeometry args={[0.11, 0]} />
        <meshPhysicalMaterial
          color={PLACETRACK_3D_COLORS.creamCeramic}
          emissive={PLACETRACK_3D_COLORS.emerald}
          emissiveIntensity={0.45}
          metalness={0.4}
          roughness={0.18}
        />
      </mesh>
    </group>
  );
}
