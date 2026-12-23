import { MathUtils } from 'three';

export interface CameraKeyframe {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
}

/**
 * Shared geometric anchor for the 16:10 laptop screen inside LaptopScene.
 * Camera trajectory terminates aligned squarely perpendicular to this exact plane
 * so the real accessible HTML authentication portal overlays cleanly without distortion.
 */
export const LAPTOP_SCREEN_SPEC = {
  width: 2.08,
  height: 1.3, // exact 16:10
  centerX: 0,
  centerY: 0.785,
  centerZ: -0.68,
  tiltBackRad: -0.15, // slight realistic open-lid tilt (~8.6 deg back from vertical)
} as const;

function smoothstep01(t: number): number {
  const c = MathUtils.clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function lerpVec3(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [
    MathUtils.lerp(a[0], b[0], t),
    MathUtils.lerp(a[1], b[1], t),
    MathUtils.lerp(a[2], b[2], t),
  ];
}

/**
 * Computes the continuous 5-band cinematic dolly shot camera state for scroll progress 0..1:
 *  - 0.00–0.20: Full dark workspace composition (lamp, lens, laptop, phone, desk, wall)
 *  - 0.20–0.45: Smooth forward dolly toward desk with realistic parallax
 *  - 0.45–0.70: Align smoothly with the 16:10 laptop screen axis
 *  - 0.70–0.90: Screen expands nearly edge-to-edge while outer room fades into darkness
 *  - 0.90–1.00: Locked square-on with display plane for seamless HTML portal handoff
 */
export function evaluateWorkspaceCamera(
  rawProgress: number,
  aspect: number,
  pointerX = 0,
  pointerY = 0
): CameraKeyframe {
  const p = MathUtils.clamp(rawProgress, 0, 1);
  const isPortrait = aspect < 0.85;
  const isCompact = aspect < 1.25;

  // Distance needed so the 16:10 screen extends completely edge-to-edge past all 4
  // viewport boundaries at progress = 1.0 (zero bezel, zero lamp, zero wall visible).
  const endFov = isPortrait ? 38 : 34;
  const vHalfRad = MathUtils.degToRad(endFov * 0.5);
  const distForHeight = (LAPTOP_SCREEN_SPEC.height * 0.5) / Math.tan(vHalfRad);
  const distForWidth =
    (LAPTOP_SCREEN_SPEC.width * 0.5) / (Math.tan(vHalfRad) * Math.max(0.45, aspect));
  const endDist = Math.min(distForHeight, distForWidth) * 0.94;

  const sinT = Math.sin(LAPTOP_SCREEN_SPEC.tiltBackRad);
  const cosT = Math.cos(LAPTOP_SCREEN_SPEC.tiltBackRad);
  // Screen normal points toward +Z and slightly +Y
  const normalY = -sinT;
  const normalZ = cosT;

  // Perfectly center the laptop screen horizontally & vertically as the hero focal point
  // while keeping the desk lamp, lens, keyboard, and surrounding desk harmoniously framed.
  const kWide: CameraKeyframe = {
    pos: isPortrait ? [0, 1.32, 6.45] : isCompact ? [0, 1.18, 5.45] : [0, 1.12, 4.95],
    target: isPortrait ? [0, 0.72, -0.62] : [0, 0.76, -0.68],
    fov: isPortrait ? 43 : 37,
  };

  const kApproach: CameraKeyframe = {
    pos: isPortrait ? [0, 1.08, 3.65] : [0, 0.99, 3.05],
    target: [0, 0.74, -0.66],
    fov: isPortrait ? 41 : 35,
  };

  const kAlign: CameraKeyframe = {
    pos: [0, LAPTOP_SCREEN_SPEC.centerY + normalY * 1.92 + 0.1, LAPTOP_SCREEN_SPEC.centerZ + normalZ * 1.92],
    target: [0, LAPTOP_SCREEN_SPEC.centerY, LAPTOP_SCREEN_SPEC.centerZ],
    fov: isPortrait ? 39 : 34,
  };

  const kLock: CameraKeyframe = {
    pos: [
      LAPTOP_SCREEN_SPEC.centerX,
      LAPTOP_SCREEN_SPEC.centerY + normalY * endDist,
      LAPTOP_SCREEN_SPEC.centerZ + normalZ * endDist,
    ],
    target: [
      LAPTOP_SCREEN_SPEC.centerX,
      LAPTOP_SCREEN_SPEC.centerY,
      LAPTOP_SCREEN_SPEC.centerZ,
    ],
    fov: endFov,
  };

  let kf: CameraKeyframe;
  if (p < 0.28) {
    const t = smoothstep01(p / 0.28);
    kf = {
      pos: lerpVec3(kWide.pos, kApproach.pos, t),
      target: lerpVec3(kWide.target, kApproach.target, t),
      fov: MathUtils.lerp(kWide.fov, kApproach.fov, t),
    };
  } else if (p < 0.65) {
    const t = smoothstep01((p - 0.28) / 0.37);
    kf = {
      pos: lerpVec3(kApproach.pos, kAlign.pos, t),
      target: lerpVec3(kApproach.target, kAlign.target, t),
      fov: MathUtils.lerp(kApproach.fov, kAlign.fov, t),
    };
  } else {
    const t = smoothstep01((p - 0.65) / 0.35);
    kf = {
      pos: lerpVec3(kAlign.pos, kLock.pos, t),
      target: lerpVec3(kAlign.target, kLock.target, t),
      fov: MathUtils.lerp(kAlign.fov, kLock.fov, t),
    };
  }

  // Gentle mouse parallax strictly while looking at the room; fades to zero near the screen lock
  const parallaxWeight = 1 - smoothstep01(p / 0.55);
  kf.pos[0] += pointerX * 0.2 * parallaxWeight;
  kf.pos[1] += pointerY * 0.08 * parallaxWeight;

  return kf;
}
