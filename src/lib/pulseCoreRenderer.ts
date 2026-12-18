import { blendHex, withAlpha, type Palette } from './theme';

export interface PulseCoreParams {
  ctx: CanvasRenderingContext2D;
  cx: number;
  cy: number;
  r: number;
  t: number;
  amp: number;
  speaking: boolean;
  muted: boolean;
  state: string;
  pal: Palette;
  parallax: [number, number];
  bootElapsed: number | null;
  glowFactor: number;
}

function bootProgress(bootElapsed: number | null, start: number, dur = 0.35): number {
  if (bootElapsed === null) return 1.0;
  const b = bootElapsed / 2.4;
  if (b >= 1.6) return 1.0;
  const x = Math.max(0, Math.min(1, (b - start) / dur));
  return x * x * (3 - 2 * x);
}

function drawGlowingArc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rad: number,
  startRad: number,
  endRad: number,
  width: number,
  coreColor: string,
  glowColor: string,
  alpha: number,
  glowStrength: number,
  cap: CanvasLineCap = 'butt'
): void {
  if (alpha <= 0.005 || rad <= 1) return;
  ctx.save();
  ctx.lineCap = cap;

  // Outer bloom pass
  ctx.beginPath();
  ctx.arc(x, y, rad, startRad, endRad);
  ctx.strokeStyle = withAlpha(glowColor, alpha * 0.28 * glowStrength);
  ctx.lineWidth = width * 2.5;
  ctx.stroke();

  // Mid neon pass
  ctx.beginPath();
  ctx.arc(x, y, rad, startRad, endRad);
  ctx.strokeStyle = withAlpha(glowColor, alpha * 0.65);
  ctx.lineWidth = width * 1.35;
  ctx.stroke();

  // Crisp bright filament core
  ctx.beginPath();
  ctx.arc(x, y, rad, startRad, endRad);
  ctx.strokeStyle = withAlpha(coreColor, Math.min(1, alpha));
  ctx.lineWidth = width * 0.72;
  ctx.stroke();

  ctx.restore();
}

/**
 * Reactive Luminous AI Core inspired by the concentric plasma orb + 24-segment pulse ring + 9-arc containment ring.
 * Dynamically expresses ONLINE, LISTENING, THINKING/PROCESSING, SPEAKING, and MUTED states.
 */
export function paintPulseCore(p: PulseCoreParams): void {
  const {
    ctx,
    cx,
    cy,
    r,
    t,
    amp,
    speaking,
    muted,
    state,
    pal,
    parallax,
    bootElapsed,
    glowFactor,
  } = p;

  const st = (state || 'ONLINE').toUpperCase();
  const thinking = !muted && (st === 'THINKING' || st === 'PROCESSING');
  const listening = !muted && !speaking && !thinking && st === 'LISTENING';

  // State-reactive color expression anchored around primary HUD palette
  const glowCol = muted
    ? pal.MUTED_C
    : speaking
    ? blendHex(pal.PRI, 0.22, pal.WHITE)
    : thinking
    ? blendHex(pal.PRI, 0.45, pal.ACC2)
    : listening
    ? blendHex(pal.PRI, 0.42, pal.GREEN)
    : pal.PRI;

  const hotCoreCol = muted
    ? blendHex(pal.MUTED_C, 0.45, pal.WHITE)
    : thinking
    ? blendHex(pal.ACC2, 0.55, pal.WHITE)
    : listening
    ? blendHex(pal.GREEN, 0.65, pal.WHITE)
    : pal.WHITE;

  const gScale = Math.max(0.35, Math.min(1.45, glowFactor));
  const [px, py] = parallax;
  const at = (depth: number): [number, number] => [cx + px * 10 * depth, cy + py * 10 * depth];

  // Dynamic motion speed per AI cognitive/audio state
  const energy = muted ? 0.15 : speaking ? 1.0 + amp * 1.15 : thinking ? 1.45 : listening ? 0.72 + amp * 0.65 : 0.45;
  const breathe = muted
    ? 0.96 + 0.015 * Math.sin(t * 1.1)
    : 1.0 + 0.032 * Math.sin(t * (thinking ? 4.4 : 2.1)) + amp * (speaking ? 0.14 : 0.07);

  // 0. Deep atmospheric radial aura
  const [ax, ay] = at(0.15);
  const auraR = r * (1.28 + 0.16 * amp) * breathe;
  const aura = ctx.createRadialGradient(ax, ay, 0, ax, ay, auraR);
  aura.addColorStop(0, withAlpha(glowCol, (muted ? 0.14 : 0.34 + 0.22 * amp) * gScale));
  aura.addColorStop(0.45, withAlpha(glowCol, (muted ? 0.05 : 0.13 + 0.09 * amp) * gScale));
  aura.addColorStop(0.78, withAlpha(glowCol, 0.03 * gScale));
  aura.addColorStop(1, withAlpha(glowCol, 0));
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(ax, ay, auraR, 0, Math.PI * 2);
  ctx.fill();

  // 1. Outer 9-segment containment arcs (counter-clockwise drift / accelerate on thinking & speech)
  let b = bootProgress(bootElapsed, 0.42, 0.45);
  if (b > 0) {
    const [ox, oy] = at(0.32);
    const outerR = r * 0.93 * (0.82 + 0.18 * b) * (1 + (speaking ? amp * 0.045 : 0));
    const outerW = Math.max(4, r * 0.055);
    const outerCount = 9;
    const stepRad = (Math.PI * 2) / outerCount;
    const spanRad = stepRad * 0.69 * b;
    const rotOuter = t * (muted ? 0.04 : thinking ? 0.68 : speaking ? 0.34 : 0.16);

    for (let i = 0; i < outerCount; i++) {
      const a0 = rotOuter + i * stepRad;
      const pulsePhase = 0.5 + 0.5 * Math.sin(t * (2.6 * energy) - i * 0.7);
      const segAlpha =
        (muted ? 0.35 : 0.72 + (speaking ? 0.25 * amp : 0.12 * pulsePhase) + (thinking ? 0.2 * pulsePhase : 0)) * b;
      const segColor =
        thinking && i % 3 === Math.floor(t * 5) % 3
          ? pal.WHITE
          : blendHex(glowCol, 0.25 + 0.35 * pulsePhase, pal.WHITE);

      drawGlowingArc(
        ctx,
        ox,
        oy,
        outerR,
        a0,
        a0 + spanRad,
        outerW,
        segColor,
        glowCol,
        segAlpha,
        gScale,
        'butt'
      );
    }
  }

  // 2. Middle 24-segment harmonic pulse ring (audio-reactive equalizer + neural sweep)
  b = bootProgress(bootElapsed, 0.26, 0.4);
  if (b > 0) {
    const [mx, my] = at(0.55);
    const midCount = 24;
    const stepRad = (Math.PI * 2) / midCount;
    const spanRad = stepRad * 0.58 * b;
    const baseMidR = r * 0.745 * (0.78 + 0.22 * b);
    const midW = Math.max(3.5, r * 0.048);
    const rotMid = -t * (muted ? 0.05 : thinking ? 0.95 : speaking ? 0.42 : 0.22);
    const sweepPos = ((t * (thinking ? 3.2 : 1.1)) % 1) * midCount;

    for (let i = 0; i < midCount; i++) {
      if (i / midCount > b) break;
      const a0 = rotMid + i * stepRad;
      const harmonic = 0.5 + 0.5 * Math.sin(t * 7.5 + i * 0.85);
      const distSweep = Math.min(
        Math.abs(i - sweepPos),
        midCount - Math.abs(i - sweepPos)
      );
      const sweepBoost = thinking ? Math.max(0, 1 - distSweep / 3.5) : Math.max(0, 1 - distSweep / 5) * 0.35;

      const audioPush = muted ? 0 : amp * (0.45 + 0.55 * harmonic) * (speaking ? 0.095 : 0.055);
      const segR = baseMidR * (1 + audioPush);
      const segW = midW * (1 + (muted ? 0 : amp * 0.38 * harmonic));
      const segAlpha =
        (muted ? 0.32 : 0.68 + 0.24 * sweepBoost + amp * 0.35 * harmonic) * b;

      const segCol =
        sweepBoost > 0.45 || (speaking && amp * harmonic > 0.42)
          ? pal.WHITE
          : blendHex(glowCol, 0.35 + 0.35 * sweepBoost, pal.WHITE);

      drawGlowingArc(
        ctx,
        mx,
        my,
        segR,
        a0,
        a0 + spanRad,
        segW,
        segCol,
        glowCol,
        segAlpha,
        gScale,
        'butt'
      );
    }
  }

  // 3. Inner continuous glowing containment ring
  b = bootProgress(bootElapsed, 0.14, 0.36);
  if (b > 0) {
    const [ix, iy] = at(0.78);
    const innerR = r * 0.555 * (0.72 + 0.28 * b) * (1 + (muted ? 0 : amp * 0.045));
    const innerW = Math.max(3.5, r * 0.044) * (1 + (speaking ? amp * 0.25 : 0));
    const innerAlpha = (muted ? 0.42 : 0.85 + (speaking ? 0.15 * amp : 0.08 * Math.sin(t * 3.1))) * b;

    drawGlowingArc(
      ctx,
      ix,
      iy,
      innerR,
      0,
      Math.PI * 2,
      innerW,
      blendHex(glowCol, 0.42 + 0.3 * amp, pal.WHITE),
      glowCol,
      innerAlpha,
      gScale * (1 + amp * 0.35)
    );

    // Subtle secondary shockwave halo when speaking or listening actively
    if (!muted && (amp > 0.08 || thinking)) {
      const wavePhase = (t * (thinking ? 1.8 : 1.15)) % 1;
      const waveR = innerR * (1 + wavePhase * (speaking ? 0.28 : 0.16));
      const waveAlpha = (1 - wavePhase) * (speaking ? 0.36 * Math.min(1, amp * 1.4) : 0.22);
      if (waveAlpha > 0.01) {
        ctx.strokeStyle = withAlpha(glowCol, waveAlpha);
        ctx.lineWidth = Math.max(1.2, r * 0.014);
        ctx.beginPath();
        ctx.arc(ix, iy, waveR, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  // 4. Luminous White-Cyan Central Plasma Orb
  b = bootProgress(bootElapsed, 0.0, 0.28);
  const [cxCore, cyCore] = at(1.0);
  const orbR = r * 0.345 * breathe * (0.35 + 0.65 * b);
  const haloR = orbR * (1.52 + 0.22 * amp);

  // Feathered outer plasma bloom
  const halo = ctx.createRadialGradient(cxCore, cyCore, orbR * 0.35, cxCore, cyCore, haloR);
  halo.addColorStop(0, withAlpha(hotCoreCol, muted ? 0.55 : 0.96));
  halo.addColorStop(0.38, withAlpha(glowCol, (muted ? 0.32 : 0.82) * gScale));
  halo.addColorStop(0.7, withAlpha(glowCol, (muted ? 0.08 : 0.28) * gScale));
  halo.addColorStop(1, withAlpha(glowCol, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cxCore, cyCore, haloR, 0, Math.PI * 2);
  ctx.fill();

  // Solid incandescent inner orb
  const orbGrad = ctx.createRadialGradient(cxCore, cyCore, 0, cxCore, cyCore, orbR);
  orbGrad.addColorStop(0, withAlpha('#ffffff', muted ? 0.62 : 0.99));
  orbGrad.addColorStop(0.62, withAlpha(hotCoreCol, muted ? 0.45 : 0.95));
  orbGrad.addColorStop(0.9, withAlpha(glowCol, muted ? 0.24 : 0.72));
  orbGrad.addColorStop(1, withAlpha(glowCol, 0));
  ctx.fillStyle = orbGrad;
  ctx.beginPath();
  ctx.arc(cxCore, cyCore, orbR, 0, Math.PI * 2);
  ctx.fill();
}
