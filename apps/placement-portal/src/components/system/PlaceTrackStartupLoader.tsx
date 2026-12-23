import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  DirectionalLight,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  RingGeometry,
  Scene,
  TextureLoader,
  TorusGeometry,
  WebGLRenderer,
} from 'three';
import { PlaceTrackLogo } from '@/components/auth/placetrack-logo';
import { PLACETRACK_3D_COLORS } from '@/components/ui3d/PlaceTrackMaterials3D';
import { backFace, frontFaces } from '@/components/ui3d/spatial/SpatialStage';
import { useMotionAndViewport } from '@/components/ui3d/use-reduced-motion-visibility';

export interface StartupTaskState {
  appInitialized: boolean;
  routePrepared: boolean;
  fontsReady: boolean;
  authRestored: boolean;
}

interface PlaceTrackStartupLoaderProps {
  visible: boolean;
  tasks: StartupTaskState;
  timedOut?: boolean;
  onSceneReady: () => void;
  onExitComplete: () => void;
  onRetry?: () => void;
  onContinue?: () => void;
}

/**
 * Computes real measurable startup progress from actual initialization milestones.
 * Zero fabricated percentages — every increment corresponds to a completed startup task.
 */
function computeRealProgress(tasks: StartupTaskState, sceneReady: boolean): number {
  let score = 0;
  if (tasks.appInitialized) score += 20;
  if (tasks.routePrepared) score += 15;
  if (tasks.fontsReady) score += 20;
  if (tasks.authRestored) score += 30;
  if (sceneReady) score += 15;
  return Math.min(100, score);
}

/**
 * Lightweight 3D-styled CSS/SVG fallback used immediately while WebGL warms up,
 * on devices without WebGL support, or when prefers-reduced-motion is enabled.
 */
function StartupFallbackVisual({ progress }: { progress: number }) {
  const radius = 104;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - Math.max(0, Math.min(100, progress)) / 100);

  return (
    <div className="relative flex h-[280px] w-[280px] items-center justify-center sm:h-[320px] sm:w-[320px]">
      <svg
        viewBox="0 0 240 240"
        className="absolute inset-0 h-full w-full -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="120"
          cy="120"
          r={radius}
          fill="none"
          stroke="rgba(226, 233, 245, 0.12)"
          strokeWidth="2.5"
        />
        <circle
          cx="120"
          cy="120"
          r={radius}
          fill="none"
          stroke="#F0C671"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 280ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>

      {/* Stacked resume glass sheets matching PlaceTrack's existing SpatialStage artwork */}
      <div
        className="relative h-[172px] w-[128px] sm:h-[192px] sm:w-[142px]"
        style={{ perspective: '900px' }}
      >
        <img
          src={backFace}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full rounded-lg opacity-55"
          style={{ transform: 'translate3d(-12px, 10px, -24px) rotateY(-20deg) rotateX(8deg)' }}
        />
        <img
          src={frontFaces.layers}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full rounded-lg opacity-75"
          style={{ transform: 'translate3d(-6px, 5px, -12px) rotateY(-14deg) rotateX(6deg)' }}
        />
        <img
          src={frontFaces.resume}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full rounded-lg shadow-[0_24px_48px_-16px_rgba(0,0,0,0.85)]"
          style={{ transform: 'rotateY(-8deg) rotateX(4deg)' }}
        />
      </div>
    </div>
  );
}

interface StartupCanvasProps {
  progressRef: React.MutableRefObject<number>;
  exitingRef: React.MutableRefObject<boolean>;
  onReady: () => void;
  onFailed: () => void;
}

/**
 * Self-contained Three.js startup scene using PlaceTrack's exact palette & SVG textures.
 * Zero external HDRI/model downloads, zero light-passing beams, clean resource disposal.
 */
function StartupThreeCanvas({ progressRef, exitingRef, onReady, onFailed }: StartupCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const context = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    }) || canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      powerPreference: 'default',
    });

    if (!context) {
      onFailed();
      return;
    }

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
    } catch {
      onFailed();
      return;
    }

    const scene = new Scene();
    const camera = new PerspectiveCamera(36, 1, 0.1, 40);
    camera.position.set(0, 0.18, 6.2);

    // Controlled studio lighting matching PlaceTrack's obsidian, gold & bronze tokens
    const ambient = new AmbientLight(PLACETRACK_3D_COLORS.creamCeramic, 0.72);
    const keyLight = new DirectionalLight('#FFF4DC', 2.4);
    keyLight.position.set(3.2, 4.4, 4.8);
    const rimGold = new PointLight(PLACETRACK_3D_COLORS.copper, 2.2, 16);
    rimGold.position.set(3.0, -0.8, 3.0);
    const rimBronze = new PointLight(PLACETRACK_3D_COLORS.bronze, 1.8, 16);
    rimBronze.position.set(-3.2, 1.6, 2.4);
    scene.add(ambient, keyLight, rimGold, rimBronze);

    const root = new Group();
    scene.add(root);

    // Reusable geometries & materials tracked explicitly for disposal
    const disposableGeometries: BufferGeometry[] = [];
    const disposableMaterials: Array<{ dispose: () => void }> = [];
    const disposableTextures: Array<{ dispose: () => void }> = [];

    const docGroup = new Group();
    root.add(docGroup);

    const planeGeo = new PlaneGeometry(1.56, 2.1);
    const frameGeo = new BoxGeometry(1.62, 2.16, 0.032);
    const frameEdgesGeo = new EdgesGeometry(frameGeo);
    disposableGeometries.push(planeGeo, frameGeo, frameEdgesGeo);

    const frameEdgeMat = new LineBasicMaterial({
      color: PLACETRACK_3D_COLORS.copper,
      transparent: true,
      opacity: 0.38,
    });
    const frameBackMat = new MeshPhysicalMaterial({
      color: PLACETRACK_3D_COLORS.obsidianGlass,
      roughness: 0.34,
      metalness: 0.45,
      transparent: true,
      opacity: 0.82,
    });
    disposableMaterials.push(frameEdgeMat, frameBackMat);

    // Stage-ready 4-layer 3D resume document reusing PlaceTrack's existing glass SVG faces
    const loader = new TextureLoader();
    let loadedCount = 0;
    let readySignaled = false;
    let disposed = false;

    const layerSpecs = [
      { url: frontFaces.resume, baseZ: 0.09, opacity: 1.0 },
      { url: frontFaces.layers, baseZ: 0.03, opacity: 0.82 },
      { url: frontFaces.graph, baseZ: -0.03, opacity: 0.72 },
      { url: backFace, baseZ: -0.09, opacity: 0.65 },
    ];

    const layerMeshes: Array<{ group: Group; mat: MeshBasicMaterial; baseZ: number; idx: number }> = [];

    const textures = layerSpecs.map((spec) => {
      const tex = loader.load(
        spec.url,
        () => {
          if (disposed) return;
          loadedCount += 1;
          if (loadedCount === layerSpecs.length && !readySignaled) {
            readySignaled = true;
            onReady();
          }
        },
        undefined,
        () => {
          if (disposed) return;
          loadedCount += 1;
          if (loadedCount === layerSpecs.length && !readySignaled) {
            readySignaled = true;
            onReady();
          }
        }
      );
      disposableTextures.push(tex);
      return tex;
    });

    layerSpecs.forEach((spec, idx) => {
      const layer = new Group();
      const faceMat = new MeshBasicMaterial({
        map: textures[idx],
        transparent: true,
        opacity: 0,
        depthWrite: idx === 0,
      });
      disposableMaterials.push(faceMat);

      const faceMesh = new Mesh(planeGeo, faceMat);
      faceMesh.position.z = 0.02;
      layer.add(faceMesh);

      if (idx === 0) {
        const backing = new Mesh(frameGeo, frameBackMat);
        backing.position.z = -0.002;
        const rim = new LineSegments(frameEdgesGeo, frameEdgeMat);
        rim.position.z = -0.002;
        layer.add(backing, rim);
      }

      layer.renderOrder = 10 - idx;
      docGroup.add(layer);
      layerMeshes.push({ group: layer, mat: faceMat, baseZ: spec.baseZ, idx });
    });

    // Floating technical skill tiles (matte obsidian & brushed gold/bronze slabs)
    const tileGeo = new BoxGeometry(0.32, 0.22, 0.045);
    const tileEdgesGeo = new EdgesGeometry(tileGeo);
    const tileAccentGeo = new BoxGeometry(0.18, 0.04, 0.052);
    disposableGeometries.push(tileGeo, tileEdgesGeo, tileAccentGeo);

    const tileBodyMat = new MeshPhysicalMaterial({
      color: PLACETRACK_3D_COLORS.surfaceDark,
      roughness: 0.28,
      metalness: 0.55,
      clearcoat: 0.65,
      clearcoatRoughness: 0.22,
      transparent: true,
      opacity: 0,
    });
    const tileGoldMat = new MeshStandardMaterial({
      color: PLACETRACK_3D_COLORS.copper,
      roughness: 0.26,
      metalness: 0.85,
      transparent: true,
      opacity: 0,
    });
    const tileBronzeMat = new MeshStandardMaterial({
      color: PLACETRACK_3D_COLORS.bronze,
      roughness: 0.34,
      metalness: 0.78,
      transparent: true,
      opacity: 0,
    });
    const tileLineMat = new LineBasicMaterial({
      color: PLACETRACK_3D_COLORS.creamCeramic,
      transparent: true,
      opacity: 0,
    });
    disposableMaterials.push(tileBodyMat, tileGoldMat, tileBronzeMat, tileLineMat);

    const tileCount = 6;
    const skillTiles = Array.from({ length: tileCount }, (_, i) => {
      const tile = new Group();
      const body = new Mesh(tileGeo, tileBodyMat);
      const outline = new LineSegments(tileEdgesGeo, tileLineMat);
      const bar = new Mesh(tileAccentGeo, i % 2 === 0 ? tileGoldMat : tileBronzeMat);
      bar.position.set(-0.02, 0.02, 0.008);
      tile.add(body, outline, bar);
      root.add(tile);
      const angle = (i / tileCount) * Math.PI * 2 + Math.PI / 6;
      return { group: tile, angle, idx: i };
    });

    // Subtle career analytics bars positioned beside the stack
    const analyticsGroup = new Group();
    analyticsGroup.position.set(1.36, -0.58, -0.25);
    root.add(analyticsGroup);

    const barBaseGeo = new BoxGeometry(0.11, 1, 0.09);
    disposableGeometries.push(barBaseGeo);
    const barHeights = [0.34, 0.56, 0.74, 0.96];
    const analyticsBars = barHeights.map((targetH, idx) => {
      const mesh = new Mesh(barBaseGeo, idx % 2 === 0 ? tileBronzeMat : tileGoldMat);
      mesh.position.set(idx * 0.16, 0, 0);
      mesh.scale.y = 0.01;
      analyticsGroup.add(mesh);
      return { mesh, targetH, idx };
    });

    // Precision circular progress ring (reflects real app loading progress)
    const ringTrackGeo = new TorusGeometry(1.76, 0.016, 16, 96);
    const ringTrackMat = new MeshBasicMaterial({
      color: '#E2E9F5',
      transparent: true,
      opacity: 0.12,
    });
    const ringOuterGeo = new RingGeometry(1.88, 1.9, 96);
    const ringOuterMat = new MeshBasicMaterial({
      color: PLACETRACK_3D_COLORS.bronze,
      transparent: true,
      opacity: 0.28,
    });
    disposableGeometries.push(ringTrackGeo, ringOuterGeo);
    disposableMaterials.push(ringTrackMat, ringOuterMat);

    const ringGroup = new Group();
    ringGroup.position.z = -0.18;
    const trackMesh = new Mesh(ringTrackGeo, ringTrackMat);
    const outerMesh = new Mesh(ringOuterGeo, ringOuterMat);
    ringGroup.add(trackMesh, outerMesh);

    const segmentCount = 48;
    const segGeo = new BoxGeometry(0.12, 0.045, 0.03);
    disposableGeometries.push(segGeo);
    const ringSegments = Array.from({ length: segmentCount }, (_, i) => {
      const segMat = new MeshStandardMaterial({
        color: i % 4 === 0 ? PLACETRACK_3D_COLORS.creamCeramic : PLACETRACK_3D_COLORS.copper,
        roughness: 0.25,
        metalness: 0.85,
        emissive: PLACETRACK_3D_COLORS.bronze,
        emissiveIntensity: 0.18,
        transparent: true,
        opacity: 0,
      });
      disposableMaterials.push(segMat);
      const seg = new Mesh(segGeo, segMat);
      const theta = Math.PI / 2 - (i / segmentCount) * Math.PI * 2;
      seg.position.set(Math.cos(theta) * 1.76, Math.sin(theta) * 1.76, 0.01);
      seg.rotation.z = theta + Math.PI / 2;
      ringGroup.add(seg);
      return { mesh: seg, mat: segMat, threshold: ((i + 1) / segmentCount) * 100 };
    });
    root.add(ringGroup);

    // Subtle floating data particles matching the gold/bronze/warm-neutral palette
    const particleCount = 68;
    const particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const radius = 2.0 + Math.random() * 2.4;
      const angle = Math.random() * Math.PI * 2;
      particlePositions[i * 3] = Math.cos(angle) * radius;
      particlePositions[i * 3 + 1] = (Math.random() - 0.5) * 3.8;
      particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 3.2 - 0.6;
    }
    const particleGeo = new BufferGeometry();
    particleGeo.setAttribute('position', new BufferAttribute(particlePositions, 3));
    const particleMat = new PointsMaterial({
      color: PLACETRACK_3D_COLORS.creamCeramic,
      size: 0.036,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    disposableGeometries.push(particleGeo);
    disposableMaterials.push(particleMat);
    const particles = new Points(particleGeo, particleMat);
    scene.add(particles);

    const resize = () => {
      const rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      camera.aspect = rect.width / rect.height;
      camera.position.z = rect.width < 640 ? 7.6 : 6.2;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
      renderer.setSize(rect.width, rect.height, false);
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    resize();

    const startTime = performance.now();
    let lastTime = startTime;
    let smoothedProgress = 0;
    let rafId = 0;

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      if (!disposed) onFailed();
    };
    canvas.addEventListener('webglcontextlost', handleContextLost, false);

    const animate = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = (now - startTime) / 1000;

      // Stage progression:
      // Stage 1 (0–0.5s): Document & particles appear
      // Stage 2 (0.5–1.2s): Layers separate, skill tiles & analytics bars emerge
      // Stage 3 (1.2–2.0s): Layers assemble, tiles orbit cleanly, ring completes
      // Stage 4 (exiting): Smooth scale & fade out
      const appear = MathUtils.clamp(t / 0.48, 0, 1);
      const explodeIn = MathUtils.smoothstep(t, 0.38, 0.85);
      const reassemble = MathUtils.smoothstep(t, 1.12, 1.78);
      const separation = explodeIn * (1 - reassemble);
      const exiting = exitingRef.current;

      smoothedProgress = MathUtils.damp(smoothedProgress, progressRef.current, 6, dt);

      // Smooth fade-in of particles & doc stack
      particleMat.opacity = MathUtils.damp(particleMat.opacity, appear * 0.48 * (exiting ? 0 : 1), 6, dt);
      particles.rotation.y = t * 0.045;
      particles.position.y = Math.sin(t * 0.35) * 0.08;

      // Subtle camera orbit around the central resume stack
      const orbitAngle = Math.sin(t * 0.85) * 0.24 * (1 - reassemble * 0.55);
      camera.position.x = Math.sin(orbitAngle) * 1.15;
      camera.position.y = 0.16 + Math.sin(t * 0.55) * 0.1;
      camera.lookAt(0, 0, 0);

      // Animate document group rotation & gentle float
      const targetRotY = -0.34 * (1 - reassemble * 0.65) + Math.sin(t * 0.6) * 0.05;
      const targetRotX = 0.14 * (1 - reassemble * 0.55) + Math.cos(t * 0.5) * 0.03;
      docGroup.rotation.y = MathUtils.damp(docGroup.rotation.y, targetRotY, 5, dt);
      docGroup.rotation.x = MathUtils.damp(docGroup.rotation.x, targetRotX, 5, dt);
      docGroup.position.y = Math.sin(t * 0.9) * 0.045;

      layerMeshes.forEach(({ group, mat, baseZ, idx }) => {
        const layerTargetZ = baseZ + (1.5 - idx) * separation * 0.34;
        group.position.z = MathUtils.damp(group.position.z, layerTargetZ, 7, dt);
        group.position.x = MathUtils.damp(group.position.x, (1.5 - idx) * separation * 0.08, 7, dt);
        const targetOpacity = exiting ? 0 : appear * layerSpecs[idx].opacity;
        mat.opacity = MathUtils.damp(mat.opacity, targetOpacity, 7, dt);
      });

      // Skill tiles fan out in Stage 2 and organize radially around document in Stage 3
      const tileReveal = MathUtils.smoothstep(t, 0.45, 0.95);
      const tileOpacity = exiting ? 0 : tileReveal * 0.92;
      tileBodyMat.opacity = MathUtils.damp(tileBodyMat.opacity, tileOpacity, 6, dt);
      tileGoldMat.opacity = MathUtils.damp(tileGoldMat.opacity, tileOpacity, 6, dt);
      tileBronzeMat.opacity = MathUtils.damp(tileBronzeMat.opacity, tileOpacity, 6, dt);
      tileLineMat.opacity = MathUtils.damp(tileLineMat.opacity, tileOpacity * 0.55, 6, dt);

      skillTiles.forEach(({ group, angle, idx }) => {
        const radialDist = MathUtils.lerp(1.45, 2.22, separation) + Math.sin(t * 0.9 + idx) * 0.05;
        const a = angle + t * 0.14;
        group.position.set(
          Math.cos(a) * radialDist,
          Math.sin(a) * radialDist * 0.62,
          Math.sin(a * 1.4 + idx) * 0.25 - 0.12
        );
        group.rotation.y = Math.cos(a) * 0.35;
        group.rotation.x = Math.sin(a) * 0.18;
        const tileScale = MathUtils.lerp(0.6, 1, tileReveal) * (exiting ? 0.85 : 1);
        group.scale.setScalar(tileScale);
      });

      // Career analytics bars rise smoothly beside the document stack
      analyticsBars.forEach(({ mesh, targetH, idx }) => {
        const barFactor = MathUtils.smoothstep(t, 0.52 + idx * 0.08, 1.18 + idx * 0.08);
        const h = Math.max(0.01, targetH * barFactor * (1 + Math.sin(t * 1.3 + idx) * 0.04));
        mesh.scale.y = MathUtils.damp(mesh.scale.y, h, 7, dt);
        mesh.position.y = mesh.scale.y * 0.5;
      });

      // Circular progress arc strictly reflects real startup progress
      ringGroup.scale.setScalar(MathUtils.damp(ringGroup.scale.x, exiting ? 1.09 : MathUtils.lerp(0.86, 1, appear), 5, dt));
      ringTrackMat.opacity = MathUtils.damp(ringTrackMat.opacity, exiting ? 0 : appear * 0.14, 6, dt);
      ringOuterMat.opacity = MathUtils.damp(ringOuterMat.opacity, exiting ? 0 : appear * 0.3, 6, dt);
      ringSegments.forEach(({ mat, threshold }) => {
        const active = smoothedProgress >= threshold - 2;
        const targetOp = exiting ? 0 : active ? appear * 0.95 : appear * 0.08;
        mat.opacity = MathUtils.damp(mat.opacity, targetOp, 10, dt);
      });

      // Overall gentle exit zoom
      const rootScale = exiting ? 1.07 : MathUtils.lerp(0.92, 1, appear);
      root.scale.setScalar(MathUtils.damp(root.scale.x, rootScale, 6, dt));

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      disposableTextures.forEach((tex) => tex.dispose());
      disposableMaterials.forEach((mat) => mat.dispose());
      disposableGeometries.forEach((geo) => geo.dispose());
      renderer.dispose();
      scene.clear();
    };
  }, [progressRef, exitingRef, onReady, onFailed]);

  return (
    <div ref={hostRef} className="absolute inset-0 h-full w-full">
      <canvas ref={canvasRef} className="block h-full w-full" aria-hidden="true" />
    </div>
  );
}

/**
 * Full-screen PlaceTrack startup preloader tied strictly to real initialization lifecycle.
 * Renders once per genuine document load, never replays on SPA navigation or tab switching,
 * and falls back gracefully when WebGL is unavailable or reduced motion is preferred.
 */
export function PlaceTrackStartupLoader({
  visible,
  tasks,
  timedOut = false,
  onSceneReady,
  onExitComplete,
  onRetry,
  onContinue,
}: PlaceTrackStartupLoaderProps) {
  const { reducedMotion, webGLSupported } = useMotionAndViewport();
  const [sceneReady, setSceneReady] = useState(false);
  const [webGLFailed, setWebGLFailed] = useState(false);
  const readyOnceRef = useRef(false);

  const canUseWebGL = webGLSupported && !reducedMotion && !webGLFailed;
  const progress = useMemo(() => computeRealProgress(tasks, sceneReady), [tasks, sceneReady]);
  const progressRef = useRef(progress);
  const exitingRef = useRef(!visible);

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  useEffect(() => {
    exitingRef.current = !visible;
  }, [visible]);

  const onSceneReadyRef = useRef(onSceneReady);
  onSceneReadyRef.current = onSceneReady;

  const markSceneReady = useCallback(() => {
    if (readyOnceRef.current) return;
    readyOnceRef.current = true;
    setSceneReady(true);
    onSceneReadyRef.current();
  }, []);

  const handleWebGLFailed = useCallback(() => {
    setWebGLFailed(true);
    markSceneReady();
  }, [markSceneReady]);

  // Fallback immediately marks the scene ready so users are never blocked on WebGL
  useEffect(() => {
    if (!canUseWebGL) {
      markSceneReady();
    }
  }, [canUseWebGL, markSceneReady]);

  return (
    <AnimatePresence onExitComplete={onExitComplete}>
      {visible && (
        <motion.div
          key="placetrack-startup-loader"
          role="status"
          aria-live="polite"
          aria-label="PlaceTrack — Career Intelligence Initialization"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0.15 : 0.48, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-between overflow-hidden px-6 py-10 sm:py-12 select-none"
          style={{
            background:
              'radial-gradient(ellipse at 50% 48%, rgba(62, 81, 99, 0.18), transparent 58%), radial-gradient(ellipse at 74% 88%, rgba(234, 181, 78, 0.06), transparent 40%), linear-gradient(180deg, #090B0F 0%, #0D1016 65%, #090B10 100%)',
          }}
        >
          {/* Subtle architectural grid matching Home & Sign In canvas (static, zero light beams) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                'linear-gradient(rgba(200, 212, 240, 0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(200, 212, 240, 0.03) 1px, transparent 1px)',
              backgroundSize: '72px 72px',
              maskImage: 'radial-gradient(ellipse at 50% 45%, black 0%, rgba(0,0,0,0.4) 68%, transparent 96%)',
              WebkitMaskImage:
                'radial-gradient(ellipse at 50% 45%, black 0%, rgba(0,0,0,0.4) 68%, transparent 96%)',
            }}
          />

          {/* Top subtle initialization eyebrow */}
          <div className="relative z-10 flex flex-col items-center gap-2 text-center">
            <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F0C671]/85">
              Career Intelligence Initialization
            </p>
          </div>

          {/* Center 3D Resume & Career Intelligence Stage */}
          <div className="relative z-10 flex flex-1 w-full max-w-[640px] items-center justify-center">
            {canUseWebGL ? (
              <>
                {!sceneReady && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <StartupFallbackVisual progress={progress} />
                  </div>
                )}
                <StartupThreeCanvas
                  progressRef={progressRef}
                  exitingRef={exitingRef}
                  onReady={markSceneReady}
                  onFailed={handleWebGLFailed}
                />
              </>
            ) : (
              <StartupFallbackVisual progress={progress} />
            )}
          </div>

          {/* Bottom Branding, Real Progress Bar & Minimal Status */}
          <div className="relative z-10 flex w-full max-w-sm flex-col items-center gap-3.5 text-center">
            <PlaceTrackLogo variant="light" size="lg" />
            <p className="text-xs sm:text-sm text-[#B2B9C5]">
              Your career journey starts here.
            </p>

            <div className="mt-1 flex w-full max-w-[240px] flex-col gap-2">
              <div className="h-[2px] w-full overflow-hidden rounded-full bg-[#F3F5F8]/12">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#C39340] via-[#F0C671] to-[#FFE1A4]"
                  style={{
                    width: `${progress}%`,
                    transition: 'width 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-[#B2B9C5]">
                <span>{timedOut ? 'Taking longer than expected...' : 'Preparing your experience...'}</span>
                <span className="font-medium tabular-nums text-[#F0C671]">{progress}%</span>
              </div>
            </div>

            {timedOut && (
              <div className="mt-2 flex items-center gap-2.5">
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="rounded-full border border-[#F0C671]/50 bg-[#151920] px-4 py-1.5 text-xs font-medium text-[#FFE1A4] transition-colors hover:border-[#F0C671] hover:bg-[#191D25] cursor-pointer"
                  >
                    Retry
                  </button>
                )}
                {onContinue && (
                  <button
                    type="button"
                    onClick={onContinue}
                    className="rounded-full bg-[#FFE1A4] px-4 py-1.5 text-xs font-semibold text-[#090B0F] transition-colors hover:bg-[#F0C671] cursor-pointer"
                  >
                    Continue
                  </button>
                )}
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
