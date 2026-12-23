import React, { useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Line, RoundedBox, Sparkles } from '@react-three/drei';
import * as THREE from 'three';

export interface CareerScene3DProps {
  variant?: 'login' | 'dashboard' | 'analyzer';
  paused?: boolean;
  reducedMotion?: boolean;
  className?: string;
}

/**
 * Impasto-inspired Layered 3D Resume Analysis Ecosystem:
 * - Stepped translucent frosted-glass resume slabs that gently separate and react to pointer parallax
 * - Optical sapphire-amber magnifying scanner with sweeping scan beam
 * - Brushed bronze & obsidian 3D score torus ring
 * - Illuminated cyan & amber 3D analytics columns
 * - Satin graduation cap & career briefcase on a reflective dark studio stage
 */
function ImpastoCareerEcosystem({
  variant = 'login',
  reducedMotion = false,
}: {
  variant?: 'login' | 'dashboard' | 'analyzer';
  reducedMotion?: boolean;
}) {
  const rootGroup = useRef<THREE.Group>(null);
  const resumeStackRef = useRef<THREE.Group>(null);
  const scanBeamRef = useRef<THREE.Mesh>(null);
  const magnifierRef = useRef<THREE.Group>(null);
  const scoreRingRef = useRef<THREE.Group>(null);
  const [hoveredPart, setHoveredPart] = useState<string | null>(null);

  const connectionLines = React.useMemo<[number, number, number][][]>(
    () => [
      [
        [0, 0.1, 0],
        [-1.78, 0.88, 0.3],
      ],
      [
        [0, 0.1, 0],
        [1.76, 0.82, 0.2],
      ],
      [
        [0, 0.1, 0],
        [-1.7, -0.58, 0.44],
      ],
      [
        [0, 0.1, 0],
        [1.74, -0.52, 0.4],
      ],
    ],
    []
  );

  useFrame((state, delta) => {
    if (reducedMotion) return;
    const t = state.clock.getElapsedTime();

    if (rootGroup.current) {
      const targetRotY = state.pointer.x * 0.28 + Math.sin(t * 0.3) * 0.05;
      const targetRotX = -state.pointer.y * 0.16 + Math.cos(t * 0.25) * 0.035;
      rootGroup.current.rotation.y = THREE.MathUtils.lerp(
        rootGroup.current.rotation.y,
        targetRotY,
        Math.min(1, delta * 3.2)
      );
      rootGroup.current.rotation.x = THREE.MathUtils.lerp(
        rootGroup.current.rotation.x,
        targetRotX,
        Math.min(1, delta * 3.2)
      );
    }

    // Impasto-style floating layer expansion on hover / pointer movement
    if (resumeStackRef.current) {
      const layerSpread = hoveredPart === 'core' ? 0.34 : 0.22 + Math.abs(state.pointer.x) * 0.08;
      resumeStackRef.current.children.forEach((child, idx) => {
        if (idx < 3) {
          child.position.z = THREE.MathUtils.lerp(
            child.position.z,
            (1 - idx) * layerSpread,
            Math.min(1, delta * 4.5)
          );
        }
      });
    }

    if (scanBeamRef.current) {
      scanBeamRef.current.position.y = Math.sin(t * 1.85) * 0.48;
    }

    if (magnifierRef.current) {
      magnifierRef.current.rotation.z = -0.35 + Math.sin(t * 1.1) * 0.08;
      magnifierRef.current.position.y = 0.04 + Math.cos(t * 1.4) * 0.07;
    }

    if (scoreRingRef.current) {
      scoreRingRef.current.rotation.z += delta * (hoveredPart === 'ring' ? 0.85 : 0.24);
    }
  });

  const floatSpeed = reducedMotion ? 0 : 1.25;
  const floatIntensity = reducedMotion ? 0 : 0.26;
  const hoverScale = (id: string) => (hoveredPart === id ? 1.09 : 1);

  return (
    <group ref={rootGroup} position={[0, -0.05, 0]}>
      {/* Dark Studio Plinth with Brushed Gold & Indigo Edge Rings */}
      <group position={[0, -1.32, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[2.18, 2.44, 0.14, 56]} />
          <meshPhysicalMaterial
            color="#0D0907"
            metalness={0.55}
            roughness={0.28}
            clearcoat={0.85}
          />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.085, 0]}>
          <ringGeometry args={[1.72, 1.82, 64]} />
          <meshBasicMaterial color="#B86832" transparent opacity={0.48} side={THREE.DoubleSide} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.095, 0]}>
          <ringGeometry args={[1.22, 1.3, 48]} />
          <meshBasicMaterial color="#DF8B4F" transparent opacity={0.75} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Subtle Orbital Studio Connectors */}
      {connectionLines.map((pts, idx) => (
        <Line
          key={idx}
          points={pts}
          color={idx % 2 === 0 ? '#B86832' : '#DF8B4F'}
          lineWidth={1}
          transparent
          opacity={0.38}
        />
      ))}

      {/* CENTER HERO: Layered Frosted-Glass Resume Slabs + Optical AI Magnifier */}
      <Float speed={floatSpeed} rotationIntensity={0.18} floatIntensity={floatIntensity}>
        <group
          position={[0, 0.08, 0]}
          scale={hoverScale('core')}
          onPointerOver={() => setHoveredPart('core')}
          onPointerOut={() => setHoveredPart(null)}
        >
          <group ref={resumeStackRef}>
            {/* Front Frosted Resume Slab */}
            <group position={[0, 0, 0.22]}>
              <RoundedBox args={[1.48, 1.98, 0.08]} radius={0.09} smoothness={5}>
                <meshPhysicalMaterial
                  color="#16110E"
                  roughness={0.18}
                  metalness={0.25}
                  transparent
                  opacity={0.88}
                  clearcoat={1}
                />
              </RoundedBox>
              {/* Header Bar */}
              <mesh position={[-0.22, 0.66, 0.055]}>
                <boxGeometry args={[0.72, 0.1, 0.025]} />
                <meshStandardMaterial color="#DF8B4F" emissive="#DF8B4F" emissiveIntensity={0.55} />
              </mesh>
              {/* Resume Text Bars */}
              {[-0.32, -0.02, 0.28].map((yPos, idx) => (
                <mesh key={idx} position={[0, yPos, 0.055]}>
                  <boxGeometry args={[1.02, 0.075, 0.02]} />
                  <meshStandardMaterial
                    color={idx === 1 ? '#10B981' : idx === 2 ? '#F4E7D3' : '#9B8E82'}
                    emissive={idx === 1 ? '#10B981' : '#000000'}
                    emissiveIntensity={idx === 1 ? 0.35 : 0}
                  />
                </mesh>
              ))}
              {/* Sweeping AI Scan Beam */}
              <mesh ref={scanBeamRef} position={[0, 0, 0.08]}>
                <boxGeometry args={[1.68, 0.055, 0.04]} />
                <meshStandardMaterial color="#F4E7D3" emissive="#DF8B4F" emissiveIntensity={1.65} />
              </mesh>
            </group>

            {/* Mid Frosted Layer (Warm Espresso Glass) */}
            <group position={[0.16, 0.06, 0]}>
              <RoundedBox args={[1.44, 1.92, 0.06]} radius={0.09} smoothness={4}>
                <meshPhysicalMaterial
                  color="#14100D"
                  roughness={0.24}
                  metalness={0.3}
                  transparent
                  opacity={0.72}
                  clearcoat={0.9}
                />
              </RoundedBox>
            </group>

            {/* Back Amber-Tinted Studio Layer */}
            <group position={[0.32, 0.12, -0.22]}>
              <RoundedBox args={[1.38, 1.86, 0.05]} radius={0.09} smoothness={4}>
                <meshPhysicalMaterial
                  color="#2A2118"
                  roughness={0.26}
                  metalness={0.4}
                  transparent
                  opacity={0.62}
                  clearcoat={0.85}
                />
              </RoundedBox>
            </group>
          </group>

          {/* Optical Warm Copper-Cream Magnifying Lens */}
          <group ref={magnifierRef} position={[-0.86, 0.04, 0.45]} rotation={[0.1, 0.38, -0.35]}>
            <mesh>
              <torusGeometry args={[0.38, 0.055, 20, 48]} />
              <meshPhysicalMaterial
                color="#DF8B4F"
                metalness={0.75}
                roughness={0.18}
                clearcoat={1}
              />
            </mesh>
            <mesh>
              <cylinderGeometry args={[0.35, 0.35, 0.03, 36]} />
              <meshPhysicalMaterial
                color="#F4E7D3"
                transparent
                opacity={0.24}
                roughness={0.08}
                clearcoat={1}
              />
            </mesh>
            <mesh position={[0, -0.62, 0]}>
              <cylinderGeometry args={[0.048, 0.06, 0.56, 20]} />
              <meshPhysicalMaterial color="#16110E" metalness={0.68} roughness={0.22} />
            </mesh>
          </group>
        </group>
      </Float>

      {/* TOP-LEFT: Matte Obsidian & Terracotta Graduation Cap */}
      <Float speed={floatSpeed * 1.1} rotationIntensity={0.28} floatIntensity={floatIntensity}>
        <group
          position={[-1.78, 0.92, 0.28]}
          rotation={[0.24, 0.44, -0.14]}
          scale={hoverScale('cap')}
          onPointerOver={() => setHoveredPart('cap')}
          onPointerOut={() => setHoveredPart(null)}
        >
          <RoundedBox args={[0.78, 0.08, 0.78]} radius={0.025} position={[0, 0.14, 0]} rotation={[0, Math.PI / 4, 0]}>
            <meshPhysicalMaterial color="#14100D" metalness={0.45} roughness={0.25} clearcoat={0.9} />
          </RoundedBox>
          <mesh position={[0, -0.02, 0]}>
            <cylinderGeometry args={[0.25, 0.29, 0.24, 28]} />
            <meshPhysicalMaterial color="#DF8B4F" metalness={0.7} roughness={0.2} clearcoat={0.9} />
          </mesh>
          <mesh position={[0.3, 0.02, 0.3]}>
            <sphereGeometry args={[0.062, 18, 18]} />
            <meshStandardMaterial color="#F4E7D3" emissive="#DF8B4F" emissiveIntensity={0.75} />
          </mesh>
        </group>
      </Float>

      {/* TOP-RIGHT: Tactile Obsidian + Brushed Copper Score Torus Ring */}
      {variant !== 'analyzer' && (
        <Float speed={floatSpeed * 0.95} rotationIntensity={0.2} floatIntensity={floatIntensity}>
          <group
            ref={scoreRingRef}
            position={[1.76, 0.84, 0.24]}
            rotation={[0.12, -0.32, 0]}
            scale={hoverScale('ring')}
            onPointerOver={() => setHoveredPart('ring')}
            onPointerOut={() => setHoveredPart(null)}
          >
            <mesh>
              <torusGeometry args={[0.42, 0.09, 22, 48, Math.PI * 1.38]} />
              <meshPhysicalMaterial
                color="#DF8B4F"
                metalness={0.82}
                roughness={0.18}
                clearcoat={1}
              />
            </mesh>
            <mesh rotation={[0, 0, Math.PI * 1.38]}>
              <torusGeometry args={[0.42, 0.086, 20, 32, Math.PI * 0.62]} />
              <meshPhysicalMaterial color="#16110E" metalness={0.38} roughness={0.42} />
            </mesh>
            <mesh>
              <sphereGeometry args={[0.13, 20, 20]} />
              <meshStandardMaterial color="#F4E7D3" emissive="#DF8B4F" emissiveIntensity={0.72} />
            </mesh>
          </group>
        </Float>
      )}

      {/* BOTTOM-LEFT: Satin Emerald-Teal Career Briefcase */}
      <Float speed={floatSpeed * 0.9} rotationIntensity={0.24} floatIntensity={floatIntensity}>
        <group
          position={[-1.7, -0.58, 0.44]}
          rotation={[-0.08, 0.46, 0.1]}
          scale={hoverScale('briefcase')}
          onPointerOver={() => setHoveredPart('briefcase')}
          onPointerOut={() => setHoveredPart(null)}
        >
          <RoundedBox args={[0.8, 0.54, 0.24]} radius={0.08} smoothness={4}>
            <meshPhysicalMaterial color="#0F4C4C" metalness={0.45} roughness={0.26} clearcoat={0.9} />
          </RoundedBox>
          <mesh position={[0, 0.33, 0]}>
            <torusGeometry args={[0.14, 0.036, 14, 28, Math.PI]} />
            <meshStandardMaterial color="#34D399" metalness={0.65} roughness={0.22} />
          </mesh>
          <RoundedBox args={[0.18, 0.11, 0.05]} radius={0.02} position={[0, 0.04, 0.13]}>
            <meshStandardMaterial color="#DF8B4F" emissive="#DF8B4F" emissiveIntensity={0.65} />
          </RoundedBox>
        </group>
      </Float>

      {/* BOTTOM-RIGHT: Illuminated Cream, Bronze & Copper 3D Analytics Towers */}
      <Float speed={floatSpeed * 1.05} rotationIntensity={0.2} floatIntensity={floatIntensity}>
        <group
          position={[1.74, -0.52, 0.4]}
          rotation={[0.1, -0.36, 0]}
          scale={hoverScale('chart')}
          onPointerOver={() => setHoveredPart('chart')}
          onPointerOut={() => setHoveredPart(null)}
        >
          {[
            { x: -0.25, h: 0.34, color: '#B86832' },
            { x: -0.08, h: 0.54, color: '#DF8B4F' },
            { x: 0.09, h: 0.72, color: '#F4E7D3' },
            { x: 0.26, h: 0.9, color: '#10B981' },
          ].map((bar, idx) => (
            <RoundedBox
              key={idx}
              args={[0.13, bar.h, 0.13]}
              radius={0.03}
              smoothness={3}
              position={[bar.x, bar.h / 2 - 0.32, 0]}
            >
              <meshPhysicalMaterial
                color={bar.color}
                emissive={bar.color}
                emissiveIntensity={0.42}
                transparent
                opacity={0.88}
                roughness={0.14}
                clearcoat={1}
              />
            </RoundedBox>
          ))}
        </group>
      </Float>

      {!reducedMotion && (
        <Sparkles count={32} scale={[5.6, 3.6, 3]} size={2.1} speed={0.24} opacity={0.58} color="#F4E7D3" />
      )}
    </group>
  );
}

export default function CareerScene3D({
  variant = 'login',
  paused = false,
  reducedMotion = false,
  className,
}: CareerScene3DProps) {
  return (
    <div className={className} style={{ width: '100%', height: '100%' }}>
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 0.28, 5.4], fov: 42 }}
        frameloop={paused ? 'never' : 'always'}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      >
        <hemisphereLight args={['#F4E7D3', '#0D0907', 0.95]} />
        <directionalLight position={[4, 6, 5]} intensity={1.45} color="#F4EDE2" />
        <pointLight position={[-4, 2, 3]} intensity={1.35} color="#B86832" />
        <pointLight position={[4, -1.5, 3]} intensity={1.25} color="#DF8B4F" />
        <ImpastoCareerEcosystem variant={variant} reducedMotion={reducedMotion} />
      </Canvas>
    </div>
  );
}
