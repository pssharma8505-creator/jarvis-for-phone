import { blendHex, withAlpha, type Palette } from './theme';

export interface CoreDrawParams {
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
  cpu: number;
  mem: number;
  net: string;
  assistantName: string;
  parallax: [number, number];
  bootElapsed: number | null;
  glowFactor: number;
}

function bootProgress(bootElapsed: number | null, start: number, dur = 0.38): number {
  if (bootElapsed === null) return 1.0;
  const b = bootElapsed / 2.4;
  if (b >= 1.6) return 1.0;
  const x = Math.max(0, Math.min(1, (b - start) / dur));
  return x * x * (3 - 2 * x);
}

function drawArcDeg(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rad: number,
  width: number,
  startDeg: number,
  spanDeg: number,
  col: string,
  alpha: number
): void {
  if (Math.abs(spanDeg) < 0.2 || alpha <= 0.005 || rad <= 1) return;
  // Qt drawArc uses CCW degrees from 3 o'clock; Canvas uses CW radians from 3 o'clock
  const a0 = (-startDeg * Math.PI) / 180;
  const a1 = (-(startDeg + spanDeg) * Math.PI) / 180;
  ctx.strokeStyle = withAlpha(col, alpha);
  ctx.lineWidth = width;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(x, y, rad, a0, a1, spanDeg > 0);
  ctx.stroke();
}

function drawArcText(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  rad: number,
  centreDeg: number,
  fs: number,
  col: string,
  bottom = false
): void {
  if (!text) return;
  const step = Math.min(7.5, 110 / Math.max(1, text.length));
  const sign = bottom ? -1 : 1;
  ctx.font = `600 ${fs}px 'Cascadia Mono', 'Consolas', monospace`;
  ctx.fillStyle = col;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < text.length; i++) {
    const a = ((centreDeg + sign * (i - (text.length - 1) / 2) * step) * Math.PI) / 180;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + (bottom ? -Math.PI / 2 : Math.PI / 2));
    ctx.fillText(text[i], 0, 0);
    ctx.restore();
  }
}

/**
 * Exact port of gui/hud.py _paint_deck (Mark 58 Arc Core centerpiece).
 */
export function paintArcCore(p: CoreDrawParams): void {
  const { ctx, cx, cy, r, t, amp, speaking, muted, state, pal, cpu, mem, net, assistantName, parallax, bootElapsed, glowFactor } = p;

  const main = muted ? pal.MUTED_C : pal.PRI;
  const acc = muted
    ? pal.MUTED_C
    : speaking
    ? pal.AMB
    : state === 'THINKING' || state === 'PROCESSING'
    ? pal.ACC2
    : state === 'LISTENING'
    ? pal.GREEN
    : pal.PRI;

  const [px, py] = parallax;
  const at = (depth: number): [number, number] => [cx + px * 11 * depth, cy + py * 11 * depth];

  // Outer glow
  const cGlow = at(0.1);
  const g0 = ctx.createRadialGradient(cGlow[0], cGlow[1], 0, cGlow[0], cGlow[1], r * 1.1);
  g0.addColorStop(0, withAlpha(main, 0.14 * Math.max(0.5, glowFactor)));
  g0.addColorStop(0.55, withAlpha(main, 0.04 * glowFactor));
  g0.addColorStop(1, withAlpha(main, 0));
  ctx.fillStyle = g0;
  ctx.beginPath();
  ctx.arc(cGlow[0], cGlow[1], r * 1.1, 0, Math.PI * 2);
  ctx.fill();

  // 1. Bearing scale
  let b = bootProgress(bootElapsed, 0.62, 0.5);
  if (b > 0) {
    const c = at(0);
    ctx.strokeStyle = withAlpha(main, 0.35);
    ctx.lineWidth = 1;
    ctx.beginPath();
    const count = Math.floor(180 * b);
    for (let i = 0; i < count; i++) {
      const deg = i * 2;
      const a = ((deg - 90) * Math.PI) / 180;
      const r0 = r * (deg % 10 === 0 ? 0.965 : 0.98);
      ctx.moveTo(c[0] + Math.cos(a) * r0, c[1] + Math.sin(a) * r0);
      ctx.lineTo(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r);
    }
    ctx.stroke();

    if (r > 130 && b >= 1) {
      ctx.font = `400 9px 'Cascadia Mono', 'Consolas', monospace`;
      ctx.fillStyle = withAlpha(main, 0.55);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let deg = 0; deg < 360; deg += 30) {
        const a = ((deg - 90) * Math.PI) / 180;
        ctx.fillText(
          deg.toString().padStart(3, '0'),
          c[0] + Math.cos(a) * r * 1.06,
          c[1] + Math.sin(a) * r * 1.06
        );
      }
    }

    const arcR = r + 6;
    for (let k = 0; k < 4; k++) {
      const st = 45 + k * 90 + t * 2.5;
      drawArcDeg(ctx, c[0], c[1], arcR, 2.2, st - 9, 18, main, 0.85 * b);
    }
  }

  // 2. Segmented ring with running highlight
  b = bootProgress(bootElapsed, 0.52);
  if (b > 0) {
    const c = at(0.2);
    const segR = r * 0.9 * (0.75 + 0.25 * b);
    const head = (t * 22) % 360;
    for (let i = 0; i < 36; i++) {
      const st = i * 10 - t * 6;
      const d = (((head - (st % 360)) % 360) + 360) % 360;
      const hot = Math.max(0, 1 - d / 90);
      const alpha = (0.35 + (i % 3 === 0 ? 0.25 : 0) + 0.55 * hot) * b;
      drawArcDeg(ctx, c[0], c[1], segR, Math.max(2, r * 0.012), st, 7, main, alpha);
    }
  }

  // 3. CPU / MEM arcs & curved name/release text
  b = bootProgress(bootElapsed, 0.44);
  if (b > 0) {
    const c = at(0.35);
    const rr = r * 0.8;
    const wd = Math.max(5, r * 0.045);
    for (const [side, value, label] of [
      [-1, cpu, 'CPU'],
      [1, mem, 'MEM'],
    ] as Array<[number, number, string]>) {
      const centre = side < 0 ? 180 : 0;
      const start = side < 0 ? centre - 55 : centre + 55;
      const span = side < 0 ? 110 : -110;
      drawArcDeg(ctx, c[0], c[1], rr, wd, start, span, main, 0.1 * b);
      const hot = value >= 85 ? pal.AMB : main;
      drawArcDeg(ctx, c[0], c[1], rr, wd, start, ((span * value) / 100) * b, hot, 0.9 * b);
      drawArcDeg(ctx, c[0], c[1], rr, wd * 2.4, start, ((span * value) / 100) * b, hot, 0.1 * b);

      if (r > 110 && b >= 1) {
        const innerX = c[0] + side * (rr - wd - r * 0.035);
        ctx.textAlign = side > 0 ? 'right' : 'left';
        ctx.textBaseline = 'middle';
        ctx.font = `600 9px 'Bahnschrift', 'Segoe UI', sans-serif`;
        ctx.fillStyle = withAlpha(main, 0.75);
        ctx.fillText(label, innerX, c[1] - 14);
        ctx.font = `600 14px 'Cascadia Mono', 'Consolas', monospace`;
        ctx.fillStyle = value >= 85 ? pal.AMB : pal.WHITE;
        ctx.fillText(`${Math.round(value)}%`, innerX, c[1] + 2);
      }
    }

    if (r > 130 && b >= 1) {
      const fs = Math.max(8, Math.min(11, r * 0.038));
      const nm = (assistantName || 'J.A.R.V.I.S').toUpperCase().slice(0, 18);
      drawArcText(ctx, c[0], c[1], nm.split('').join(' '), rr, -90, fs, withAlpha(pal.WHITE, 0.85));
      drawArcText(ctx, c[0], c[1], 'MARK  LVIII', rr, 90, fs * 0.85, withAlpha(main, 0.6), true);
    }

    if (net && r > 115 && b >= 1) {
      ctx.font = `500 9.5px 'Cascadia Mono', 'Consolas', monospace`;
      ctx.fillStyle = withAlpha(main, 0.65);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`NET  ${net}`, c[0], c[1] + r * 0.62);
    }
  }

  // 4. Radar sweep
  b = bootProgress(bootElapsed, 0.36);
  if (b > 0) {
    const c = at(0.5);
    const sweepR = r * 0.7 * (0.7 + 0.3 * b);
    const ang = ((t * 40) % 360) * (Math.PI / 180);
    if (typeof ctx.createConicGradient === 'function') {
      const cg = ctx.createConicGradient(ang, c[0], c[1]);
      cg.addColorStop(0, withAlpha(main, 0.22 * b));
      cg.addColorStop(0.12, withAlpha(main, 0));
      cg.addColorStop(1, withAlpha(main, 0));
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(c[0], c[1], sweepR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = withAlpha(main, 0.25 * b);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(c[0], c[1], sweepR, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 5. Tilted dual orbits with tracers
  b = bootProgress(bootElapsed, 0.3);
  if (b > 0) {
    const c = at(0.75);
    const orbits: Array<[number, number, number, number, number]> = [
      [24, 0.68, 0.2, 0.9, 2.0],
      [-38, 0.62, 0.17, -1.3, -1.6],
    ];
    for (const [tilt, rxF, ryF, sp, rotSp] of orbits) {
      ctx.save();
      ctx.translate(c[0], c[1]);
      ctx.rotate(((tilt + t * rotSp) * Math.PI) / 180);
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = withAlpha(main, 0.3 * b);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * rxF * b, r * ryF * b, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const a = t * sp;
      const dx = Math.cos(a) * r * rxF * b;
      const dy = Math.sin(a) * r * ryF * b;
      const dg = ctx.createRadialGradient(dx, dy, 0, dx, dy, 7);
      dg.addColorStop(0, withAlpha(pal.WHITE, 0.95 * b));
      dg.addColorStop(0.4, withAlpha(acc, 0.6 * b));
      dg.addColorStop(1, withAlpha(acc, 0));
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(dx, dy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 6. Three broken rings
  b = bootProgress(bootElapsed, 0.22);
  if (b > 0) {
    const c = at(0.6);
    const brs: Array<[number, number, number, number, number]> = [
      [0.6, 18, 3, 0.7, 1.6],
      [0.52, -26, 5, 0.5, 1.6],
      [0.45, 34, 2, 0.8, 3.0],
    ];
    brs.forEach(([rad, sp, n, alpha, lw], k) => {
      const gap = 360 / n;
      for (let j = 0; j < n; j++) {
        drawArcDeg(
          ctx,
          c[0],
          c[1],
          r * rad * (0.7 + 0.3 * b),
          lw,
          j * gap + t * sp,
          gap * 0.62 * b,
          k === 2 ? acc : main,
          alpha * b
        );
      }
    });
  }

  // 7. Hexagon frame
  b = bootProgress(bootElapsed, 0.14);
  if (b > 0) {
    const c = at(0.9);
    const hr = r * 0.36 * b;
    const rot = t * 0.25 + amp * 0.4;
    ctx.strokeStyle = withAlpha(main, 0.55 * b);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = rot + (i * Math.PI) / 3;
      const hx = c[0] + Math.cos(a) * hr;
      const hy = c[1] + Math.sin(a) * hr;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = withAlpha(main, 0.25 * b);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = rot + (i * Math.PI) / 3;
      ctx.moveTo(c[0] + Math.cos(a) * hr, c[1] + Math.sin(a) * hr);
      ctx.lineTo(c[0] + Math.cos(a) * hr * 1.18, c[1] + Math.sin(a) * hr * 1.18);
    }
    ctx.stroke();
  }

  // 8. 60 Radial voice spectrum bars
  b = bootProgress(bootElapsed, 0.06);
  if (b > 0) {
    const c = at(1.0);
    const inner = r * 0.17;
    const lw = Math.max(2, r * 0.011);
    ctx.strokeStyle = withAlpha(acc, amp > 0.04 ? 0.95 : 0.55);
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 60; i++) {
      if (i / 60 > b) break;
      const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
      const idle = 0.1 + 0.06 * Math.sin(t * 2 + i * 0.9);
      const liveH = amp * (0.55 + 0.45 * Math.abs(Math.sin(t * 6 + i * 0.7)));
      const h = r * 0.15 * Math.max(idle, Math.min(1, liveH * 1.7));
      ctx.moveTo(c[0] + Math.cos(a) * inner, c[1] + Math.sin(a) * inner);
      ctx.lineTo(c[0] + Math.cos(a) * (inner + h), c[1] + Math.sin(a) * (inner + h));
    }
    ctx.stroke();
  }

  // 9. Glowing Core Heart
  b = bootProgress(bootElapsed, 0.0, 0.25);
  const cCore = at(1.1);
  const breathe = 1 + 0.05 * Math.sin(t * 2.2) + 0.25 * amp;
  const cr = r * 0.13 * breathe * (0.3 + 0.7 * b);
  const coreG = ctx.createRadialGradient(cCore[0], cCore[1], 0, cCore[0], cCore[1], cr);
  coreG.addColorStop(0, withAlpha(pal.WHITE, 0.97));
  coreG.addColorStop(0.35, withAlpha(acc, Math.min(1, 0.75 * Math.max(0.6, glowFactor))));
  coreG.addColorStop(1, withAlpha(acc, 0));
  ctx.fillStyle = coreG;
  ctx.beginPath();
  ctx.arc(cCore[0], cCore[1], cr, 0, Math.PI * 2);
  ctx.fill();
}

export function paintStateAndWaveform(
  ctx: CanvasRenderingContext2D,
  W: number,
  sy: number,
  t: number,
  amp: number,
  speaking: boolean,
  muted: boolean,
  state: string,
  hudStyle: string,
  hudMode: boolean,
  pal: Palette
): void {
  const cx = W / 2;
  let txt = state;
  let col = pal.PRI;

  if (muted) {
    txt = 'MUTED';
    col = pal.MUTED_C;
  } else if (speaking) {
    txt = 'SPEAKING';
    col = hudStyle === 'deck' ? pal.AMB : pal.ACC;
  } else if (state === 'THINKING' || state === 'PROCESSING') {
    txt = state;
    col = pal.ACC2;
  } else if (state === 'LISTENING') {
    txt = 'LISTENING';
    col = pal.GREEN;
  }

  ctx.font = `600 13px 'Bahnschrift', 'Segoe UI', sans-serif`;
  const tw = ctx.measureText(txt).width + txt.length * 4.5;
  ctx.fillStyle = col;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(txt.split('').join(' '), cx, sy + 11);

  if (hudMode) {
    const bx = tw / 2 + 18;
    for (const sg of [-1, 1]) {
      const x = cx + sg * bx;
      ctx.strokeStyle = withAlpha(col, 0.8);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x, sy + 2);
      ctx.lineTo(x, sy + 20);
      ctx.moveTo(x, sy + 2);
      ctx.lineTo(x - sg * 6, sy + 2);
      ctx.moveTo(x, sy + 20);
      ctx.lineTo(x - sg * 6, sy + 20);
      ctx.stroke();

      const lg = ctx.createLinearGradient(x + sg * 8, 0, x + sg * 130, 0);
      lg.addColorStop(0, withAlpha(col, 0.6));
      lg.addColorStop(1, withAlpha(col, 0));
      ctx.strokeStyle = lg;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + sg * 8, sy + 11);
      ctx.lineTo(x + sg * 130, sy + 11);
      ctx.stroke();
    }

    // Smooth oscilloscope line
    const wy = sy + 48;
    const span = Math.min(W * 0.62, 460);
    const N = 120;
    const base = amp > 0.05 || muted ? col : pal.PRI;

    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const env = Math.pow(Math.sin(u * Math.PI), 1.5);
      const x = cx - span / 2 + u * span;
      let yv = 0;
      if (!muted) {
        const wave =
          Math.sin(u * 23 + t * 7) * 0.55 +
          Math.sin(u * 41 - t * 11) * 0.3 +
          Math.sin(u * 9 + t * 3) * 0.15;
        yv = env * (1.5 + amp * 26) * wave;
      }
      if (i === 0) ctx.moveTo(x, wy - yv);
      else ctx.lineTo(x, wy - yv);
    }
    ctx.strokeStyle = withAlpha(base, 0.12);
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = withAlpha(base, 0.9);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.strokeStyle = withAlpha(base, 0.25);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - span / 2 - 20, wy);
    ctx.lineTo(cx - span / 2 - 4, wy);
    ctx.moveTo(cx + span / 2 + 4, wy);
    ctx.lineTo(cx + span / 2 + 20, wy);
    ctx.stroke();
  } else {
    // Classic mirrored waveform bars
    const wy = sy + 48;
    const N = 48;
    const span = Math.min(W * 0.6, 420);
    const bw = span / N;
    const mid = (N - 1) / 2;
    const wx0 = cx - span / 2;
    for (let i = 0; i < N; i++) {
      let hgt = 1.5;
      let c = pal.MUTED_C;
      if (!muted) {
        const env = Math.pow(1 - Math.abs(i - mid) / mid, 0.7);
        const shimmer = 0.55 + 0.45 * Math.sin(t * 10 + i * 0.7);
        const idle = 2.0 + 1.5 * Math.sin(t * 5 + i * 0.6);
        hgt = Math.max(1.5, Math.min(24, idle + amp * 22 * env * shimmer));
        c =
          amp > 0.05
            ? blendHex(col, 0.35 + 0.65 * env, pal.BG)
            : blendHex(pal.PRI, 0.28 + 0.2 * env, pal.BG);
      }
      const x = wx0 + i * bw;
      const w = Math.max(1.5, bw - 2);
      ctx.fillStyle = c;
      ctx.fillRect(x, wy - hgt, w, hgt);
      ctx.fillStyle = blendHex(c, 0.3, pal.BG);
      ctx.fillRect(x, wy + 1.5, w, hgt * 0.45);
    }
  }
}
