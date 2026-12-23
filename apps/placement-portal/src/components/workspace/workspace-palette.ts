import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

/**
 * Exact color tokens extracted from the reference workspace photograph (1.webp / reference-workspace.jpg)
 * harmonized with PlaceTrack's obsidian, amber, copper, and bronze palette.
 */
export const WORKSPACE_COLORS = {
  voidBlack: '#050504',
  deepShadow: '#0A0908',
  charcoal: '#14120F',
  darkWood: '#221C14',
  deskBase: '#3E3325',
  deskLit: '#5A4B36',
  wallDark: '#12100C',
  wallMid: '#2E2719',
  wallWarm: '#6E5B2E',
  lampBody: '#D8D4CC',
  lampBarCore: '#FFF2D2',
  lampAmber: '#E8B764',
  lampWarmSpot: '#F5CA7E',
  copper: '#C39340',
  bronze: '#805A2B',
  gold: '#F0C671',
  goldBright: '#FFE1A4',
  aluminumLit: '#8E887E',
  aluminumMid: '#5E5A54',
  aluminumDark: '#2C2A27',
  bezelBlack: '#0B0B0A',
  keycapDark: '#121211',
  matteBlack: '#151514',
  adapterWhite: '#B8B4AC',
  cableLight: '#9A958C',
  cableDark: '#1E1D1B',
  textPrimary: '#F3EFE6',
  textMuted: '#B8AFA0',
} as const;

export interface WorkspaceTextureSet {
  wallMap: CanvasTexture;
  wallBump: CanvasTexture;
  wallRoughness: CanvasTexture;
  deskMap: CanvasTexture;
  deskBump: CanvasTexture;
  deskRoughness: CanvasTexture;
  aluminumMap: CanvasTexture;
  lensGripBump: CanvasTexture;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates matte textured plaster wall maps (albedo, bump, roughness) matching the
 * warm dark olive-ochre stucco wall behind the laptop in the reference photograph.
 */
function createPlasterTextures(): {
  map: CanvasTexture;
  bump: CanvasTexture;
  roughness: CanvasTexture;
} {
  const size = 1024;
  const rand = seededRandom(4207);

  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext('2d')!;

  // Base warm matte plaster tone (actual amber hue comes from the real SpotLight!)
  aCtx.fillStyle = '#4B4232';
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#DCDCDC';
  rCtx.fillRect(0, 0, size, size);

  // Subtle organic plaster blotches
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 52;
    const shade = 52 + Math.floor(rand() * 44);
    const g = aCtx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${shade + 12}, ${shade + 6}, ${shade - 8}, 0.08)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    aCtx.fillStyle = g;
    aCtx.fillRect(x - r, y - r, r * 2, r * 2);

    const bVal = 96 + Math.floor(rand() * 68);
    bCtx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.11)`;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.55, 0, Math.PI * 2);
    bCtx.fill();

    const rVal = 200 + Math.floor(rand() * 48);
    rCtx.fillStyle = `rgba(${rVal},${rVal},${rVal},0.14)`;
    rCtx.beginPath();
    rCtx.arc(x, y, r * 0.65, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Fine mineral grain
  const imgData = aCtx.getImageData(0, 0, size, size);
  const bImg = bCtx.getImageData(0, 0, size, size);
  for (let i = 0; i < imgData.data.length; i += 4) {
    const n = (rand() - 0.5) * 18;
    imgData.data[i] = Math.max(0, Math.min(255, imgData.data[i] + n));
    imgData.data[i + 1] = Math.max(0, Math.min(255, imgData.data[i + 1] + n * 0.92));
    imgData.data[i + 2] = Math.max(0, Math.min(255, imgData.data[i + 2] + n * 0.78));

    const bn = (rand() - 0.5) * 28;
    bImg.data[i] = bImg.data[i + 1] = bImg.data[i + 2] = Math.max(0, Math.min(255, bImg.data[i] + bn));
  }
  aCtx.putImageData(imgData, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new CanvasTexture(albedo);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(6, 3);

  const bumpTex = new CanvasTexture(bump);
  bumpTex.wrapS = bumpTex.wrapT = RepeatWrapping;
  bumpTex.repeat.set(6, 3);

  const roughTex = new CanvasTexture(rough);
  roughTex.wrapS = roughTex.wrapT = RepeatWrapping;
  roughTex.repeat.set(6, 3);

  return { map, bump: bumpTex, roughness: roughTex };
}

/**
 * Generates weathered dark brown wood/patina desk textures matching the scratched,
 * lived-in surface directly under the laptop and lamp in the reference photograph.
 */
function createWeatheredDeskTextures(): {
  map: CanvasTexture;
  bump: CanvasTexture;
  roughness: CanvasTexture;
} {
  const w = 2048;
  const h = 1024;
  const rand = seededRandom(8913);

  const albedo = document.createElement('canvas');
  albedo.width = w;
  albedo.height = h;
  const aCtx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = w;
  bump.height = h;
  const bCtx = bump.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = w;
  rough.height = h;
  const rCtx = rough.getContext('2d')!;

  aCtx.fillStyle = '#3B3226';
  aCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  rCtx.fillStyle = '#A8A8A8';
  rCtx.fillRect(0, 0, w, h);

  // Horizontal wood grain streaks
  for (let i = 0; i < 240; i++) {
    const y = rand() * h;
    const thickness = 1 + rand() * 5;
    const dark = rand() > 0.45;
    aCtx.fillStyle = dark
      ? `rgba(28, 22, 16, ${0.08 + rand() * 0.16})`
      : `rgba(116, 98, 72, ${0.06 + rand() * 0.12})`;
    aCtx.fillRect(0, y, w, thickness);

    bCtx.fillStyle = dark ? 'rgba(90,90,90,0.16)' : 'rgba(155,155,155,0.12)';
    bCtx.fillRect(0, y, w, thickness);

    rCtx.fillStyle = dark ? 'rgba(195,195,195,0.14)' : 'rgba(130,130,130,0.14)';
    rCtx.fillRect(0, y, w, thickness);
  }

  // Weathered mottled patina marks matching the reference desk top
  for (let i = 0; i < 560; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 4 + rand() * 34;
    const light = rand() > 0.58;
    const grad = aCtx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(
      0,
      light ? 'rgba(136, 118, 92, 0.14)' : 'rgba(20, 16, 11, 0.22)'
    );
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    aCtx.fillStyle = grad;
    aCtx.fillRect(x - r, y - r, r * 2, r * 2);

    rCtx.fillStyle = light ? 'rgba(120,120,120,0.18)' : 'rgba(220,220,220,0.16)';
    rCtx.beginPath();
    rCtx.arc(x, y, r * 0.5, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Fine worn scratches & surface speckles
  aCtx.lineWidth = 1;
  for (let i = 0; i < 120; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 14 + rand() * 88;
    const ang = (rand() - 0.5) * 0.28;
    aCtx.strokeStyle = `rgba(165, 146, 118, ${0.06 + rand() * 0.11})`;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    aCtx.stroke();

    bCtx.strokeStyle = 'rgba(55,55,55,0.22)';
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bCtx.stroke();
  }

  const map = new CanvasTexture(albedo);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(5, 1);

  const bumpTex = new CanvasTexture(bump);
  bumpTex.wrapS = bumpTex.wrapT = RepeatWrapping;
  bumpTex.repeat.set(5, 1);

  const roughTex = new CanvasTexture(rough);
  roughTex.wrapS = roughTex.wrapT = RepeatWrapping;
  roughTex.repeat.set(5, 1);

  return { map, bump: bumpTex, roughness: roughTex };
}

/**
 * Generates subtle brushed anodized aluminum texture for the laptop chassis.
 */
function createBrushedAluminumTexture(): CanvasTexture {
  const size = 256;
  const rand = seededRandom(5519);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#847F77';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const shade = 122 + Math.floor((rand() - 0.5) * 16);
    ctx.fillStyle = `rgb(${shade + 4}, ${shade}, ${shade - 5})`;
    ctx.fillRect(0, y, size, 1);
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  return tex;
}

/**
 * Generates ribbed vertical rubber grip bump map for the camera lens barrel.
 */
function createLensGripBumpTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#606060';
  ctx.fillRect(0, 0, 256, 128);

  for (let x = 0; x < 256; x += 4) {
    ctx.fillStyle = '#D8D8D8';
    ctx.fillRect(x, 26, 2, 42);
    ctx.fillRect(x, 82, 2, 22);
  }

  const tex = new CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

export function createWorkspaceTextures(): WorkspaceTextureSet {
  const wall = createPlasterTextures();
  const desk = createWeatheredDeskTextures();
  const aluminumMap = createBrushedAluminumTexture();
  const lensGripBump = createLensGripBumpTexture();

  return {
    wallMap: wall.map,
    wallBump: wall.bump,
    wallRoughness: wall.roughness,
    deskMap: desk.map,
    deskBump: desk.bump,
    deskRoughness: desk.roughness,
    aluminumMap,
    lensGripBump,
    dispose() {
      wall.map.dispose();
      wall.bump.dispose();
      wall.roughness.dispose();
      desk.map.dispose();
      desk.bump.dispose();
      desk.roughness.dispose();
      aluminumMap.dispose();
      lensGripBump.dispose();
    },
  };
}
