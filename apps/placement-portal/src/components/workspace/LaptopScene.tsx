import { useEffect, useRef } from 'react';
import {
  ACESFilmicToneMapping,
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  FogExp2,
  Group,
  HemisphereLight,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Scene,
  SpotLight,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  createLaptopScreenTexture,
  type LaptopScreenPhase,
} from './LaptopPortalScreen';
import {
  evaluateWorkspaceCamera,
  LAPTOP_SCREEN_SPEC,
} from './ScrollCameraController';
import {
  createWorkspaceTextures,
  WORKSPACE_COLORS,
} from './workspace-palette';

export interface ProjectedScreenRect {
  x: number; // left edge in px
  y: number; // top edge in px
  width: number; // width in px
  height: number; // height in px
  viewWidth: number;
  viewHeight: number;
  progress: number;
}

export interface LaptopSceneState {
  scrollProgress: number; // 0..1
  lampPower: number; // 0..1 (Phase 2–3 natural warm amber ramp)
  exposureLevel: number; // 0..1 (Phase 1–3 camera exposure ramp)
  screenPhase: LaptopScreenPhase; // 'off' | 'boot' | 'portal'
  screenBootProgress: number; // 0..1
  authMode: 'login' | 'signup' | 'forgot-password';
  selectedRole: 'student' | 'admin';
  paused: boolean;
}

interface LaptopSceneProps {
  stateRef: React.MutableRefObject<LaptopSceneState>;
  onReady: () => void;
  onFailed: () => void;
  onScreenRectUpdate?: (rect: ProjectedScreenRect) => void;
}

/**
 * Real-time procedural 3D workspace reconstructing the reference photograph (1.webp):
 * - Weathered dark-brown wooden desk + matte textured plaster wall
 * - Articulated white LED bar desk lamp with real SpotLight + soft shadows + diagonal wall cone
 * - Curved black lamp cord, ribbed DSLR camera lens, matte smartphone on stand,
 *   dark speaker enclosure, white power brick & pale charging cable
 * - MacBook-style silver/space-grey aluminum laptop with instanced backlit chiclet keys,
 *   Force Touch trackpad, recessed glossy bezel, and perspective-correct 16:10 PlaceTrack screen
 */
export function LaptopScene({
  stateRef,
  onReady,
  onFailed,
  onScreenRectUpdate,
}: LaptopSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rectCbRef = useRef(onScreenRectUpdate);
  rectCbRef.current = onScreenRectUpdate;

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const context =
      canvas.getContext('webgl2', {
        antialias: true,
        powerPreference: 'high-performance',
      }) ||
      canvas.getContext('webgl', {
        antialias: true,
        powerPreference: 'default',
      });

    if (!context) {
      onFailed();
      return;
    }

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ canvas, context, antialias: true });
    } catch {
      onFailed();
      return;
    }

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFSoftShadowMap;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0;
    renderer.setClearColor(new Color('#000000'), 1);

    const scene = new Scene();
    scene.background = new Color('#000000');
    scene.fog = new FogExp2('#000000', 0.068);

    const camera = new PerspectiveCamera(37, 16 / 9, 0.08, 60);

    const textures = createWorkspaceTextures();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    [
      textures.wallMap,
      textures.wallBump,
      textures.wallRoughness,
      textures.deskMap,
      textures.deskBump,
      textures.deskRoughness,
      textures.aluminumMap,
    ].forEach((tex) => {
      tex.anisotropy = maxAniso;
    });
    const screenTex = createLaptopScreenTexture({
      phase: stateRef.current.screenPhase,
      authMode: stateRef.current.authMode,
      selectedRole: stateRef.current.selectedRole,
      bootProgress: stateRef.current.screenBootProgress,
    });
    screenTex.texture.anisotropy = maxAniso;

    const disposableGeometries: BufferGeometry[] = [];
    const disposableMaterials: Array<{ dispose: () => void }> = [];

    const trackGeo = <T extends BufferGeometry>(g: T): T => {
      disposableGeometries.push(g);
      return g;
    };
    const trackMat = <T extends { dispose: () => void }>(m: T): T => {
      disposableMaterials.push(m);
      return m;
    };

    // ------------------------------------------------------------------
    // Materials (physically based, matching reference image chiaroscuro)
    // ------------------------------------------------------------------
    const wallMat = trackMat(
      new MeshStandardMaterial({
        map: textures.wallMap,
        bumpMap: textures.wallBump,
        bumpScale: 0.025,
        roughnessMap: textures.wallRoughness,
        roughness: 0.94,
        metalness: 0.02,
      })
    );

    const deskMat = trackMat(
      new MeshStandardMaterial({
        map: textures.deskMap,
        bumpMap: textures.deskBump,
        bumpScale: 0.018,
        roughnessMap: textures.deskRoughness,
        roughness: 0.72,
        metalness: 0.08,
      })
    );

    const deskEdgeMat = trackMat(
      new MeshStandardMaterial({
        color: WORKSPACE_COLORS.darkWood,
        roughness: 0.85,
        metalness: 0.05,
      })
    );

    const aluminumMat = trackMat(
      new MeshStandardMaterial({
        color: '#9A9389',
        map: textures.aluminumMap,
        roughness: 0.36,
        metalness: 0.78,
      })
    );

    const bezelMat = trackMat(
      new MeshPhysicalMaterial({
        color: WORKSPACE_COLORS.bezelBlack,
        roughness: 0.22,
        metalness: 0.12,
        clearcoat: 0.6,
        clearcoatRoughness: 0.16,
      })
    );

    const keycapMat = trackMat(
      new MeshStandardMaterial({
        color: '#171715',
        roughness: 0.62,
        metalness: 0.1,
        emissive: new Color('#D9B97C'),
        emissiveIntensity: 0,
      })
    );

    const trackpadMat = trackMat(
      new MeshStandardMaterial({
        color: '#7A756D',
        roughness: 0.28,
        metalness: 0.68,
      })
    );

    const lampBodyMat = trackMat(
      new MeshStandardMaterial({
        color: WORKSPACE_COLORS.lampBody,
        roughness: 0.42,
        metalness: 0.08,
      })
    );

    const lampGlowMat = trackMat(
      new MeshStandardMaterial({
        color: '#3A352E',
        emissive: new Color(WORKSPACE_COLORS.lampBarCore),
        emissiveIntensity: 0,
        roughness: 0.25,
        metalness: 0,
      })
    );

    const darkCableMat = trackMat(
      new MeshStandardMaterial({
        color: WORKSPACE_COLORS.cableDark,
        roughness: 0.78,
        metalness: 0.08,
      })
    );

    const lightCableMat = trackMat(
      new MeshStandardMaterial({
        color: WORKSPACE_COLORS.cableLight,
        roughness: 0.65,
        metalness: 0.05,
      })
    );

    const lensBodyMat = trackMat(
      new MeshStandardMaterial({
        color: '#181816',
        bumpMap: textures.lensGripBump,
        bumpScale: 0.025,
        roughness: 0.48,
        metalness: 0.32,
      })
    );

    const lensMetalRingMat = trackMat(
      new MeshStandardMaterial({
        color: '#5C5447',
        roughness: 0.28,
        metalness: 0.85,
      })
    );

    const lensGlassMat = trackMat(
      new MeshPhysicalMaterial({
        color: '#0C0F12',
        roughness: 0.08,
        metalness: 0.2,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
      })
    );

    const speakerMat = trackMat(
      new MeshStandardMaterial({
        color: '#11100E',
        roughness: 0.88,
        metalness: 0.06,
      })
    );

    const adapterMat = trackMat(
      new MeshStandardMaterial({
        color: WORKSPACE_COLORS.adapterWhite,
        roughness: 0.4,
        metalness: 0.04,
      })
    );

    const screenMat = trackMat(
      new MeshBasicMaterial({
        map: screenTex.texture,
      })
    );

    // ------------------------------------------------------------------
    // Room Architecture (extended wide edge-to-edge for 4K / ultrawide / portrait)
    // ------------------------------------------------------------------
    const wall = new Mesh(trackGeo(new PlaneGeometry(48, 24)), wallMat);
    wall.position.set(0, 5.2, -1.52);
    wall.receiveShadow = true;
    scene.add(wall);

    const deskTop = new Mesh(trackGeo(new BoxGeometry(30, 0.22, 3.2)), deskMat);
    deskTop.position.set(0, -0.11, -0.1);
    deskTop.receiveShadow = true;
    deskTop.castShadow = true;
    scene.add(deskTop);

    // Chamfered dark front skirt dissolving cleanly into near-black foreground
    const deskFront = new Mesh(trackGeo(new BoxGeometry(30, 3.2, 2.6)), deskEdgeMat);
    deskFront.position.set(0, -1.82, -0.45);
    deskFront.receiveShadow = true;
    scene.add(deskFront);

    // ------------------------------------------------------------------
    // MacBook-Style Anodized Aluminum Laptop (Hero Anchor)
    // ------------------------------------------------------------------
    const laptopGroup = new Group();
    scene.add(laptopGroup);

    // Subtle dark hub/foot stand under rear lip
    const rearHub = new Mesh(
      trackGeo(new BoxGeometry(1.45, 0.045, 0.34)),
      darkCableMat
    );
    rearHub.position.set(-0.08, 0.022, -0.58);
    rearHub.castShadow = true;
    rearHub.receiveShadow = true;
    laptopGroup.add(rearHub);

    // Base chassis deck
    const baseMesh = new Mesh(
      trackGeo(new RoundedBoxGeometry(2.26, 0.068, 1.54, 4, 0.024)),
      aluminumMat
    );
    baseMesh.position.set(0, 0.036, 0.07);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    laptopGroup.add(baseMesh);

    // Recessed keyboard well
    const kbWell = new Mesh(
      trackGeo(new PlaneGeometry(1.94, 0.72)),
      trackMat(
        new MeshStandardMaterial({
          color: '#1A1917',
          roughness: 0.76,
          metalness: 0.22,
        })
      )
    );
    kbWell.rotation.x = -Math.PI / 2;
    kbWell.position.set(0, 0.0715, -0.2);
    kbWell.receiveShadow = true;
    laptopGroup.add(kbWell);

    // Instanced sculpted chiclet keys (6 rows × compact realistic layout)
    const keyGeo = trackGeo(new RoundedBoxGeometry(0.112, 0.016, 0.095, 2, 0.004));
    const keyCoords: Array<{ x: number; z: number; sx: number }> = [];
    const rows = [
      { z: -0.49, count: 14, w: 0.94 },
      { z: -0.378, count: 14, w: 1.0 },
      { z: -0.266, count: 14, w: 1.0 },
      { z: -0.154, count: 13, w: 1.0 },
      { z: -0.042, count: 12, w: 1.0 },
    ];
    rows.forEach((row) => {
      const span = 1.84;
      const step = span / row.count;
      for (let i = 0; i < row.count; i++) {
        keyCoords.push({
          x: -span / 2 + step * (i + 0.5),
          z: row.z,
          sx: row.w * (step / 0.132),
        });
      }
    });
    // Spacebar & bottom modifiers
    [
      { x: -0.82, sx: 1.0 },
      { x: -0.66, sx: 1.0 },
      { x: -0.48, sx: 1.25 },
      { x: 0, sx: 4.5 },
      { x: 0.48, sx: 1.25 },
      { x: 0.68, sx: 1.0 },
      { x: 0.83, sx: 0.95 },
    ].forEach((m) => keyCoords.push({ x: m.x, z: 0.072, sx: m.sx }));

    const keysMesh = new InstancedMesh(keyGeo, keycapMat, keyCoords.length);
    const dummy = new Matrix4();
    keyCoords.forEach((k, idx) => {
      dummy.makeScale(k.sx, 1, 1);
      dummy.setPosition(k.x, 0.078, k.z);
      keysMesh.setMatrixAt(idx, dummy);
    });
    keysMesh.instanceMatrix.needsUpdate = true;
    keysMesh.receiveShadow = true;
    laptopGroup.add(keysMesh);

    // Wide Force Touch trackpad
    const trackpad = new Mesh(
      trackGeo(new RoundedBoxGeometry(0.86, 0.004, 0.52, 2, 0.002)),
      trackpadMat
    );
    trackpad.position.set(0, 0.0705, 0.48);
    trackpad.receiveShadow = true;
    laptopGroup.add(trackpad);

    // Hinge & tilted 16:10 display lid matching LAPTOP_SCREEN_SPEC
    const hingePivot = new Group();
    hingePivot.position.set(0, 0.07, -0.68);
    hingePivot.rotation.x = LAPTOP_SCREEN_SPEC.tiltBackRad;
    laptopGroup.add(hingePivot);

    const hingeCylinder = new Mesh(
      trackGeo(new CylinderGeometry(0.022, 0.022, 1.88, 16)),
      darkCableMat
    );
    hingeCylinder.rotation.z = Math.PI / 2;
    hingeCylinder.position.set(0, 0.005, 0.005);
    hingePivot.add(hingeCylinder);

    const lidHousing = new Mesh(
      trackGeo(new RoundedBoxGeometry(2.24, 1.44, 0.044, 4, 0.022)),
      aluminumMat
    );
    lidHousing.position.set(0, 0.72, -0.024);
    lidHousing.castShadow = true;
    lidHousing.receiveShadow = true;
    hingePivot.add(lidHousing);

    const bezelPlane = new Mesh(
      trackGeo(new RoundedBoxGeometry(2.19, 1.39, 0.012, 2, 0.01)),
      bezelMat
    );
    bezelPlane.position.set(0, 0.72, -0.002);
    hingePivot.add(bezelPlane);

    // Subtle webcam dot inside top bezel
    const cameraDot = new Mesh(
      trackGeo(new CylinderGeometry(0.012, 0.012, 0.004, 12)),
      trackMat(new MeshBasicMaterial({ color: '#1E2429' }))
    );
    cameraDot.rotation.x = Math.PI / 2;
    cameraDot.position.set(0, 1.385, 0.006);
    hingePivot.add(cameraDot);

    // Exact 16:10 interactive screen display plane
    const screenPlane = new Mesh(
      trackGeo(new PlaneGeometry(LAPTOP_SCREEN_SPEC.width, LAPTOP_SCREEN_SPEC.height)),
      screenMat
    );
    screenPlane.position.set(0, 0.715, 0.006);
    hingePivot.add(screenPlane);

    // ------------------------------------------------------------------
    // Articulated White Folding LED Bar Desk Lamp (Left of Laptop)
    // ------------------------------------------------------------------
    const lampGroup = new Group();
    lampGroup.position.set(-1.76, 0, -0.2);
    scene.add(lampGroup);

    // Weighted rounded rectangular base
    const lampBase = new Mesh(
      trackGeo(new RoundedBoxGeometry(0.74, 0.09, 0.88, 4, 0.04)),
      lampBodyMat
    );
    lampBase.position.set(0, 0.045, 0);
    lampBase.castShadow = true;
    lampBase.receiveShadow = true;
    lampGroup.add(lampBase);

    // Small cylindrical pen cup / socket on base
    const penCup = new Mesh(
      trackGeo(new CylinderGeometry(0.115, 0.12, 0.25, 24)),
      lampBodyMat
    );
    penCup.position.set(-0.08, 0.19, -0.14);
    penCup.castShadow = true;
    penCup.receiveShadow = true;
    lampGroup.add(penCup);

    // Vertical arm rising up
    const armMesh = new Mesh(
      trackGeo(new RoundedBoxGeometry(0.085, 1.38, 0.085, 3, 0.025)),
      lampBodyMat
    );
    armMesh.position.set(-0.06, 0.78, -0.22);
    armMesh.rotation.z = 0.03;
    armMesh.castShadow = true;
    armMesh.receiveShadow = true;
    lampGroup.add(armMesh);

    // Top hinge pivot joint
    const joint = new Mesh(
      trackGeo(new CylinderGeometry(0.055, 0.055, 0.13, 18)),
      lampBodyMat
    );
    joint.rotation.x = Math.PI / 2;
    joint.position.set(-0.08, 1.46, -0.22);
    lampGroup.add(joint);

    // Angled LED bar head matching the +42° tilt in reference-workspace.jpg
    const headPivot = new Group();
    headPivot.position.set(-0.08, 1.46, -0.22);
    headPivot.rotation.z = 0.74; // tilted upward-right (~42°)
    lampGroup.add(headPivot);

    const headHousing = new Mesh(
      trackGeo(new RoundedBoxGeometry(1.42, 0.052, 0.16, 3, 0.02)),
      lampBodyMat
    );
    headHousing.position.set(0.32, 0.01, 0);
    headHousing.castShadow = true;
    headPivot.add(headHousing);

    const ledStrip = new Mesh(
      trackGeo(new PlaneGeometry(1.24, 0.11)),
      lampGlowMat
    );
    ledStrip.rotation.x = Math.PI / 2;
    ledStrip.position.set(0.32, -0.018, 0);
    headPivot.add(ledStrip);

    // Black curved lamp power cord looping down behind laptop
    const lampCordCurve = new CatmullRomCurve3([
      new Vector3(-1.32, 1.88, -0.44),
      new Vector3(-1.12, 1.62, -0.82),
      new Vector3(-1.02, 1.05, -1.04),
      new Vector3(-1.06, 0.45, -1.08),
      new Vector3(-1.15, 0.03, -0.82),
    ]);
    const lampCord = new Mesh(
      trackGeo(new TubeGeometry(lampCordCurve, 32, 0.016, 8, false)),
      darkCableMat
    );
    lampCord.castShadow = true;
    scene.add(lampCord);

    // ------------------------------------------------------------------
    // Surrounding Reference Desk Props (Depth & Authenticity)
    // ------------------------------------------------------------------
    // Matte-black DSLR Camera Lens between lamp & laptop left hinge
    const lensGroup = new Group();
    lensGroup.position.set(-1.18, 0, -0.42);
    scene.add(lensGroup);

    const lensBarrel = new Mesh(
      trackGeo(new CylinderGeometry(0.21, 0.20, 0.62, 32)),
      lensBodyMat
    );
    lensBarrel.position.y = 0.31;
    lensBarrel.castShadow = true;
    lensBarrel.receiveShadow = true;
    lensGroup.add(lensBarrel);

    const lensRing = new Mesh(
      trackGeo(new CylinderGeometry(0.215, 0.215, 0.04, 32)),
      lensMetalRingMat
    );
    lensRing.position.y = 0.48;
    lensGroup.add(lensRing);

    const lensGlass = new Mesh(
      trackGeo(new CylinderGeometry(0.165, 0.165, 0.015, 28)),
      lensGlassMat
    );
    lensGlass.position.y = 0.618;
    lensGroup.add(lensGlass);

    // Matte-black smartphone mounted on low desk stand (right of laptop)
    const phoneGroup = new Group();
    phoneGroup.position.set(1.36, 0, -0.34);
    scene.add(phoneGroup);

    const phoneBase = new Mesh(
      trackGeo(new CylinderGeometry(0.18, 0.2, 0.04, 24)),
      darkCableMat
    );
    phoneBase.position.y = 0.02;
    phoneBase.castShadow = true;
    phoneBase.receiveShadow = true;
    phoneGroup.add(phoneBase);

    const phoneStem = new Mesh(
      trackGeo(new BoxGeometry(0.06, 0.34, 0.06)),
      darkCableMat
    );
    phoneStem.position.set(0, 0.19, -0.02);
    phoneGroup.add(phoneStem);

    const phoneBody = new Mesh(
      trackGeo(new RoundedBoxGeometry(0.32, 0.6, 0.036, 3, 0.022)),
      bezelMat
    );
    phoneBody.position.set(0, 0.56, 0.02);
    phoneBody.rotation.set(-0.18, -0.14, 0);
    phoneBody.castShadow = true;
    phoneGroup.add(phoneBody);

    // Dark matte speaker/monitor enclosure receding into right shadow
    const speaker = new Mesh(
      trackGeo(new BoxGeometry(0.96, 1.56, 0.62)),
      speakerMat
    );
    speaker.position.set(2.04, 0.78, -0.92);
    speaker.castShadow = true;
    speaker.receiveShadow = true;
    scene.add(speaker);

    // White power brick adapter + pale curved charging cable on right edge
    const adapter = new Mesh(
      trackGeo(new RoundedBoxGeometry(0.24, 0.44, 0.32, 3, 0.026)),
      adapterMat
    );
    adapter.position.set(2.44, 0.22, -0.18);
    adapter.castShadow = true;
    adapter.receiveShadow = true;
    scene.add(adapter);

    const whiteCordCurve = new CatmullRomCurve3([
      new Vector3(2.4, 0.42, -0.18),
      new Vector3(2.14, 0.64, -0.26),
      new Vector3(1.86, 0.52, -0.44),
      new Vector3(1.62, 0.28, -0.58),
      new Vector3(1.22, 0.03, -0.68),
    ]);
    const whiteCord = new Mesh(
      trackGeo(new TubeGeometry(whiteCordCurve, 28, 0.015, 8, false)),
      lightCableMat
    );
    scene.add(whiteCord);

    // ------------------------------------------------------------------
    // Lighting Rig — Originating strictly from the Desk Lamp & Screen
    // ------------------------------------------------------------------
    // Ultra-subtle cool-brown ambient fill (strictly 0 during Phase 1 complete darkness!)
    const ambient = new AmbientLight('#231E16', 0);
    const hemi = new HemisphereLight('#3B3121', '#080706', 0);
    scene.add(ambient, hemi);

    // Primary Desk Lamp Down/Right SpotLight (casts real soft shadows across desk & laptop)
    const lampSpot = new SpotLight(WORKSPACE_COLORS.lampWarmSpot, 0, 12, Math.PI * 0.42, 0.85, 1.35);
    lampSpot.position.set(-1.38, 1.72, 0.22);
    lampSpot.target.position.set(0.32, 0.05, -0.35);
    lampSpot.castShadow = true;
    lampSpot.shadow.mapSize.set(2048, 2048);
    lampSpot.shadow.bias = -0.0005;
    lampSpot.shadow.normalBias = 0.02;
    scene.add(lampSpot, lampSpot.target);

    // Diagonal Warm Amber Wall Cone SpotLight matching reference photo's iconic wall glow
    const wallConeSpot = new SpotLight('#D9AE5E', 0, 10.5, Math.PI * 0.31, 0.92, 1.1);
    wallConeSpot.position.set(-1.62, 1.32, -0.25);
    wallConeSpot.target.position.set(0.72, 2.25, -1.52);
    scene.add(wallConeSpot, wallConeSpot.target);

    // Soft local lamp bulb bounce filling the lamp neck, pen cup & camera lens left rim
    const lampFill = new PointLight(WORKSPACE_COLORS.lampAmber, 0, 4.5, 1.8);
    lampFill.position.set(-1.32, 1.56, 0.06);
    scene.add(lampFill);

    // Subtle laptop screen bounce light illuminating the backlit keyboard & wrist rest (Phase 4+)
    const screenBounce = new PointLight('#EED198', 0, 3.2, 1.8);
    screenBounce.position.set(0, 0.72, 0.14);
    scene.add(screenBounce);

    // ------------------------------------------------------------------
    // Sizing, Pointer Parallax & Smooth Render Loop
    // ------------------------------------------------------------------
    let pointerX = 0;
    let pointerY = 0;
    let smoothPx = 0;
    let smoothPy = 0;
    let smoothProgress = stateRef.current.scrollProgress;
    let lastScreenKey = '';
    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now();
    let viewWidth = host.getBoundingClientRect().width || window.innerWidth;
    let viewHeight = host.getBoundingClientRect().height || window.innerHeight;
    let lastRenderedProgress = -1;
    let lastRenderedLamp = -1;

    // Reusable corner vectors for zero-allocation screen projection
    const topLeftLocal = new Vector3(-LAPTOP_SCREEN_SPEC.width * 0.5, LAPTOP_SCREEN_SPEC.height * 0.5, 0);
    const bottomRightLocal = new Vector3(LAPTOP_SCREEN_SPEC.width * 0.5, -LAPTOP_SCREEN_SPEC.height * 0.5, 0);
    const projTL = new Vector3();
    const projBR = new Vector3();

    const resize = () => {
      const rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      viewWidth = rect.width;
      viewHeight = rect.height;
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(rect.width, rect.height, false);
      lastRenderedProgress = -1; // Force redraw after resize
    };

    const emitScreenRect = (progressVal: number) => {
      if (!rectCbRef.current || viewWidth <= 0 || viewHeight <= 0) return;
      screenPlane.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      projTL.copy(topLeftLocal).applyMatrix4(screenPlane.matrixWorld).project(camera);
      projBR.copy(bottomRightLocal).applyMatrix4(screenPlane.matrixWorld).project(camera);
      const x1 = (projTL.x * 0.5 + 0.5) * viewWidth;
      const y1 = (-projTL.y * 0.5 + 0.5) * viewHeight;
      const x2 = (projBR.x * 0.5 + 0.5) * viewWidth;
      const y2 = (-projBR.y * 0.5 + 0.5) * viewHeight;
      rectCbRef.current({
        x: Math.min(x1, x2),
        y: Math.min(y1, y2),
        width: Math.max(1, Math.abs(x2 - x1)),
        height: Math.max(1, Math.abs(y2 - y1)),
        viewWidth,
        viewHeight,
        progress: progressVal,
      });
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || stateRef.current.paused) return;
      pointerX = MathUtils.clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1);
      pointerY = MathUtils.clamp(-((e.clientY / window.innerHeight) * 2 - 1), -1, 1);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (!disposed) onFailed();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(host);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    canvas.addEventListener('webglcontextlost', onContextLost, false);
    resize();

    let readyCalled = false;

    const animate = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const s = stateRef.current;

      if (!document.hidden) {
        const needsTick =
          !s.paused ||
          Math.abs(smoothProgress - s.scrollProgress) > 0.0005 ||
          Math.abs(lastRenderedProgress - smoothProgress) > 0.0005 ||
          Math.abs(lastRenderedLamp - s.lampPower) > 0.001;

        if (needsTick) {
          smoothProgress = MathUtils.damp(smoothProgress, s.scrollProgress, 8.2, dt);
          smoothPx = MathUtils.damp(smoothPx, s.paused ? 0 : pointerX, 4.2, dt);
          smoothPy = MathUtils.damp(smoothPy, s.paused ? 0 : pointerY, 4.2, dt);

          // Camera dolly interpolation synced with scroll progress
          const kf = evaluateWorkspaceCamera(smoothProgress, camera.aspect, smoothPx, smoothPy);
          camera.position.set(kf.pos[0], kf.pos[1], kf.pos[2]);
          camera.lookAt(kf.target[0], kf.target[1], kf.target[2]);
          if (Math.abs(camera.fov - kf.fov) > 0.01) {
            camera.fov = kf.fov;
            camera.updateProjectionMatrix();
          }

          // Desk lamp lighting & natural camera exposure ramp (strictly #000000 when exposure === 0)
          const lamp = s.lampPower;
          lampSpot.intensity = lamp * 28.0;
          wallConeSpot.intensity = lamp * 36.0;
          lampFill.intensity = lamp * 5.2;
          lampGlowMat.emissiveIntensity = lamp * 2.4;
          ambient.intensity = lamp > 0 ? 0.02 + lamp * 0.3 : 0;
          hemi.intensity = lamp > 0 ? 0.02 + lamp * 0.36 : 0;
          renderer.toneMappingExposure = s.exposureLevel <= 0 ? 0 : MathUtils.lerp(0.02, 1.08, s.exposureLevel);

          // Screen activation & keyboard bounce glow
          const screenOn = s.screenPhase !== 'off';
          const screenIntensity =
            s.screenPhase === 'portal'
              ? 0.58
              : s.screenPhase === 'boot'
                ? s.screenBootProgress * 0.45
                : 0;
          screenBounce.intensity = MathUtils.damp(screenBounce.intensity, screenIntensity, 6, dt);
          keycapMat.emissiveIntensity = MathUtils.damp(
            keycapMat.emissiveIntensity,
            screenOn ? 0.14 : 0,
            5,
            dt
          );

          // During 'portal', paint deep obsidian glass behind the REAL live HTML portal overlay
          // (no duplicate low-res screenshot canvas!). During 'boot', show crisp startup mark.
          const screenKey = `${s.screenPhase}:${
            s.screenPhase === 'boot' ? Math.round(s.screenBootProgress * 20) : 0
          }`;
          if (screenKey !== lastScreenKey) {
            lastScreenKey = screenKey;
            screenTex.update({
              phase: s.screenPhase === 'portal' ? 'off' : s.screenPhase,
              authMode: s.authMode,
              selectedRole: s.selectedRole,
              bootProgress: s.screenBootProgress,
            });
          }

          renderer.render(scene, camera);
          emitScreenRect(smoothProgress);
          lastRenderedProgress = smoothProgress;
          lastRenderedLamp = lamp;

          if (!readyCalled) {
            readyCalled = true;
            onReady();
          }
        }
      }

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      textures.dispose();
      screenTex.dispose();
      disposableMaterials.forEach((m) => m.dispose());
      disposableGeometries.forEach((g) => g.dispose());
      renderer.dispose();
      scene.clear();
    };
  }, [stateRef, onReady, onFailed]);

  return (
    <div ref={hostRef} className="absolute inset-0 h-full w-full">
      <canvas ref={canvasRef} className="block h-full w-full" aria-hidden="true" />
    </div>
  );
}
