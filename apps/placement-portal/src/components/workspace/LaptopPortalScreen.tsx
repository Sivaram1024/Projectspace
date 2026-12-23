import { CanvasTexture, SRGBColorSpace } from 'three';

export type LaptopScreenPhase = 'off' | 'boot' | 'portal';

export interface LaptopScreenDrawOptions {
  phase: LaptopScreenPhase;
  authMode: 'login' | 'signup' | 'forgot-password';
  selectedRole: 'student' | 'admin';
  bootProgress: number; // 0..1 during Phase 4
}

/**
 * Draws the PlaceTrack geometric layered diamond emblem directly on a Canvas 2D context
 * so the 3D laptop display matches the real SVG brand mark cleanly at high DPI.
 */
function drawPlaceTrackMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const s = size / 44;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  const grad = ctx.createLinearGradient(4, 4, 40, 40);
  grad.addColorStop(0, '#FFE1A4');
  grad.addColorStop(0.52, '#F0C671');
  grad.addColorStop(1, '#C39340');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(2, 12);
  ctx.lineTo(22, 2);
  ctx.lineTo(42, 12);
  ctx.lineTo(22, 22);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(2, 21);
  ctx.lineTo(8, 18);
  ctx.lineTo(22, 25);
  ctx.lineTo(36, 18);
  ctx.lineTo(42, 21);
  ctx.lineTo(22, 31);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(2, 30);
  ctx.lineTo(8, 27);
  ctx.lineTo(22, 34);
  ctx.lineTo(36, 27);
  ctx.lineTo(42, 30);
  ctx.lineTo(22, 40);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Renders the 16:10 PlaceTrack laptop display surface onto a high-DPI CanvasTexture:
 * - 'off': Pitch-dark OLED glass
 * - 'boot': Minimal PlaceTrack startup logo & warm amber boot progress line (Phase 4)
 * - 'portal': Perspective-correct live mirror of the real PlaceTrack authentication UI
 */
export function renderLaptopScreenCanvas(
  canvas: HTMLCanvasElement,
  options: LaptopScreenDrawOptions
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Logical coordinate system 1280×800 scaled cleanly to physical high-DPI canvas (1600×1000)
  const w = 1280;
  const h = 800;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.clearRect(0, 0, w, h);

  if (options.phase === 'off') {
    ctx.fillStyle = '#050504';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    return;
  }

  // Shared obsidian background matching the real PlaceTrack login canvas
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 40, w * 0.5, h * 0.5, w * 0.7);
  bg.addColorStop(0, '#1B1E24');
  bg.addColorStop(0.55, '#0E1014');
  bg.addColorStop(1, '#07080A');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural grid lines
  ctx.strokeStyle = 'rgba(200, 212, 240, 0.04)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < w; gx += 64) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 0; gy < h; gy += 64) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  if (options.phase === 'boot') {
    const alpha = Math.max(0, Math.min(1, options.bootProgress));
    ctx.save();
    ctx.globalAlpha = 0.2 + alpha * 0.8;

    drawPlaceTrackMark(ctx, w / 2 - 42, h / 2 - 110, 84);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 54px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#F3F5F8';
    ctx.fillText('Place', w / 2 - 66, h / 2 + 26);
    ctx.fillStyle = '#F0C671';
    ctx.fillText('Track', w / 2 + 78, h / 2 + 26);

    ctx.font = '500 18px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#B2B9C5';
    ctx.fillText('Placement & Skill Gap Analytics', w / 2, h / 2 + 72);

    // Subtle warm-amber boot line
    const barW = 240;
    const barX = (w - barW) / 2;
    const barY = h / 2 + 122;
    drawRoundedRect(ctx, barX, barY, barW, 4, 2);
    ctx.fillStyle = 'rgba(243, 245, 248, 0.14)';
    ctx.fill();

    const fillGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    fillGrad.addColorStop(0, '#C39340');
    fillGrad.addColorStop(0.55, '#F0C671');
    fillGrad.addColorStop(1, '#FFE1A4');
    drawRoundedRect(ctx, barX, barY, Math.max(12, barW * alpha), 4, 2);
    ctx.fillStyle = fillGrad;
    ctx.fill();

    ctx.restore();
    ctx.restore();
    return;
  }

  // Clean brand mark inside top-left of the laptop screen (no navigation bar clutter)
  drawPlaceTrackMark(ctx, 74, 88, 36);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#F3F5F8';
  ctx.fillText('Place', 122, 107);
  ctx.fillStyle = '#F0C671';
  ctx.fillText('Track', 186, 107);

  // Left-side minimal brand framing inside laptop screen
  ctx.textAlign = 'left';
  ctx.font = '600 13px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#F0C671';
  ctx.fillText('PLACEMENT INTELLIGENCE', 74, 242);

  ctx.font = '700 58px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#F3F5F8';
  ctx.fillText('Know your', 74, 306);
  ctx.fillStyle = '#F0C671';
  ctx.fillText('readiness.', 74, 370);

  ctx.font = '400 19px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#B2B9C5';
  ctx.fillText('Analyze your resume, identify skill gaps,', 74, 434);
  ctx.fillText('and find campus drives that match your profile.', 74, 464);

  // Subtle decorative horizontal gold rule
  const ruleGrad = ctx.createLinearGradient(74, 0, 220, 0);
  ruleGrad.addColorStop(0, '#F0C671');
  ruleGrad.addColorStop(1, 'rgba(240, 198, 113, 0)');
  ctx.fillStyle = ruleGrad;
  ctx.fillRect(74, 512, 160, 2);

  ctx.font = '500 14px Inter, system-ui, sans-serif';
  ctx.fillStyle = 'rgba(178, 185, 197, 0.72)';
  ctx.fillText('Aditya University  ·  Supabase Auth', 74, 548);

  // Right-side Sign In / Create Account card mirror inside laptop display
  const cardW = 428;
  const cardH = 548;
  const cardX = w - cardW - 76;
  const cardY = 148;

  const cardBg = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
  cardBg.addColorStop(0, 'rgba(28, 32, 40, 0.94)');
  cardBg.addColorStop(1, 'rgba(15, 18, 24, 0.97)');
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 22);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(226, 233, 245, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const innerX = cardX + 34;
  const innerW = cardW - 68;

  ctx.textAlign = 'left';
  ctx.font = '600 12px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#F0C671';
  ctx.fillText(
    options.authMode === 'signup'
      ? 'NEW ACCOUNT'
      : options.authMode === 'forgot-password'
        ? 'RECOVERY'
        : 'PORTAL ACCESS',
    innerX,
    cardY + 42
  );

  ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#F3F5F8';
  ctx.fillText(
    options.authMode === 'signup'
      ? 'Create account'
      : options.authMode === 'forgot-password'
        ? 'Reset password'
        : 'Welcome back',
    innerX,
    cardY + 86
  );

  ctx.font = '400 14px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#B2B9C5';
  ctx.fillText(
    options.authMode === 'signup'
      ? 'Register for your placement workspace.'
      : options.authMode === 'forgot-password'
        ? 'Enter your email address for a recovery link.'
        : 'Sign in to your placement dashboard.',
    innerX,
    cardY + 118
  );

  // Role toggle tabs
  if (options.authMode !== 'forgot-password') {
    drawRoundedRect(ctx, innerX, cardY + 148, innerW, 42, 21);
    ctx.fillStyle = '#090B0F';
    ctx.fill();
    ctx.strokeStyle = 'rgba(243, 245, 248, 0.12)';
    ctx.stroke();

    const activeX = options.selectedRole === 'student' ? innerX + 4 : innerX + innerW / 2 + 2;
    drawRoundedRect(ctx, activeX, cardY + 152, innerW / 2 - 6, 34, 17);
    ctx.fillStyle = '#F0C671';
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.font = '600 14px Inter, system-ui, sans-serif';
    ctx.fillStyle = options.selectedRole === 'student' ? '#090B0F' : '#B2B9C5';
    ctx.fillText('Student', innerX + innerW * 0.25, cardY + 170);
    ctx.fillStyle = options.selectedRole === 'admin' ? '#090B0F' : '#B2B9C5';
    ctx.fillText('Admin', innerX + innerW * 0.75, cardY + 170);
  }

  // Email input field mirror
  ctx.textAlign = 'left';
  ctx.font = '500 13px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#F3F5F8';
  ctx.fillText('Email address', innerX, cardY + 220);

  drawRoundedRect(ctx, innerX, cardY + 234, innerW, 48, 12);
  ctx.fillStyle = '#090B0F';
  ctx.fill();
  ctx.strokeStyle = 'rgba(226, 233, 245, 0.16)';
  ctx.stroke();
  ctx.fillStyle = '#8E97A6';
  ctx.font = '400 14px Inter, system-ui, sans-serif';
  ctx.fillText('student@college.edu', innerX + 18, cardY + 259);

  // Password field mirror
  if (options.authMode !== 'forgot-password') {
    ctx.fillStyle = '#F3F5F8';
    ctx.font = '500 13px Inter, system-ui, sans-serif';
    ctx.fillText('Password', innerX, cardY + 308);
    if (options.authMode === 'login') {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#F0C671';
      ctx.fillText('Forgot password?', innerX + innerW, cardY + 308);
    }

    drawRoundedRect(ctx, innerX, cardY + 322, innerW, 48, 12);
    ctx.fillStyle = '#090B0F';
    ctx.fill();
    ctx.strokeStyle = 'rgba(226, 233, 245, 0.16)';
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8E97A6';
    ctx.fillText('••••••••••••', innerX + 18, cardY + 347);
  }

  // Primary gold CTA button mirror
  const btnY = cardY + 402;
  const btnGrad = ctx.createLinearGradient(innerX, btnY, innerX + innerW, btnY + 48);
  btnGrad.addColorStop(0, '#FFE1A4');
  btnGrad.addColorStop(0.55, '#F4CB76');
  btnGrad.addColorStop(1, '#F0C671');
  drawRoundedRect(ctx, innerX, btnY, innerW, 48, 24);
  ctx.fillStyle = btnGrad;
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.font = '700 15px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#090B0F';
  ctx.fillText(
    options.authMode === 'signup'
      ? 'Create Account'
      : options.authMode === 'forgot-password'
        ? 'Send Recovery Link'
        : 'Sign In',
    innerX + innerW / 2,
    btnY + 25
  );

  // Secondary toggle text
  ctx.font = '400 13px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#B2B9C5';
  const footerPrefix =
    options.authMode === 'signup'
      ? 'Already have an account? '
      : "Don't have an account? ";
  ctx.fillText(footerPrefix, innerX + innerW / 2 - 38, cardY + 488);
  ctx.fillStyle = '#F0C671';
  ctx.font = '600 13px Inter, system-ui, sans-serif';
  ctx.fillText(
    options.authMode === 'signup' ? 'Sign in' : 'Create account',
    innerX + innerW / 2 + 78,
    cardY + 488
  );
  ctx.restore();
}

export function createLaptopScreenTexture(initial: LaptopScreenDrawOptions): {
  canvas: HTMLCanvasElement;
  texture: CanvasTexture;
  update: (opts: LaptopScreenDrawOptions) => void;
  dispose: () => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 1000; // High-DPI 16:10 laptop display aspect ratio

  renderLaptopScreenCanvas(canvas, initial);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;

  return {
    canvas,
    texture,
    update(opts: LaptopScreenDrawOptions) {
      renderLaptopScreenCanvas(canvas, opts);
      texture.needsUpdate = true;
    },
    dispose() {
      texture.dispose();
    },
  };
}
