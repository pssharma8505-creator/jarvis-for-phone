import React, { useEffect, useRef } from 'react';
import type { HoloAvatarRenderer } from '../lib/avatarRenderer';
import { paintArcCore, paintStateAndWaveform } from '../lib/arcCoreRenderer';
import { paintPulseCore } from '../lib/pulseCoreRenderer';
import type { Reactor3DRenderer } from '../lib/reactorRenderer';
import { blendHex, withAlpha, type Palette } from '../lib/theme';
import type { AssistantState, HudStyle, LookSettings, MediaStageData, SystemMetrics } from '../lib/types';

interface PanelAnchor {
  side: 'left' | 'right';
  rect: DOMRect;
}

function drawStaticBackdrop(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  pal: Palette,
  look: LookSettings,
  core: [number, number, number] | null
): void {
  ctx.fillStyle = pal.BG;
  ctx.fillRect(0, 0, W, H);

  const g = Math.max(0, Math.min(100, look.glow)) / 70;
  const ccx = core ? core[0] : W / 2;
  const ccy = core ? core[1] : H * 0.45;

  // Radial core illumination
  const lg = ctx.createRadialGradient(ccx, ccy, 0, ccx, ccy, Math.max(W, H) * 0.72);
  lg.addColorStop(0, blendHex(pal.PRI, Math.min(0.16, 0.085 * g), pal.BG));
  lg.addColorStop(0.45, blendHex(pal.PRI, Math.min(0.06, 0.03 * g), pal.BG));
  lg.addColorStop(1, pal.BG);
  ctx.fillStyle = lg;
  ctx.fillRect(0, 0, W, H);

  const kind = look.backdrop || 'grid';
  if (kind === 'grid') {
    const step = 32;
    let x = (W / 2) % step;
    while (x < W) {
      const major = Math.round((x - W / 2) / step) % 4 === 0;
      ctx.strokeStyle = withAlpha(pal.PRI, major ? 0.055 : 0.026);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
      x += step;
    }
    let y = (H / 2) % step;
    while (y < H) {
      const major = Math.round((y - H / 2) / step) % 4 === 0;
      ctx.strokeStyle = withAlpha(pal.PRI, major ? 0.055 : 0.026);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
      y += step;
    }

    ctx.strokeStyle = withAlpha(pal.PRI, 0.22);
    ctx.beginPath();
    const x0 = (W / 2) % (step * 4);
    const y0 = (H / 2) % (step * 4);
    for (let gx = x0; gx < W; gx += step * 4) {
      for (let gy = y0; gy < H; gy += step * 4) {
        ctx.moveTo(gx - 3, gy);
        ctx.lineTo(gx + 3, gy);
        ctx.moveTo(gx, gy - 3);
        ctx.lineTo(gx, gy + 3);
      }
    }
    ctx.stroke();
  } else if (kind === 'hex') {
    const s = 20;
    const h = s * Math.sqrt(3);
    ctx.strokeStyle = withAlpha(pal.PRI, 0.045);
    ctx.lineWidth = 1;
    ctx.beginPath();
    let row = 0;
    for (let y = -h; y < H + h; y += h / 2) {
      let x = -s * 1.5 + (row % 2 ? s * 1.5 : 0);
      while (x < W + s * 3) {
        for (let a = 0; a < 6; a++) {
          const rad = (a * Math.PI) / 3;
          const px = x + s * Math.cos(rad);
          const py = y + s * Math.sin(rad);
          if (a === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        x += s * 3;
      }
      row++;
    }
    ctx.stroke();
  } else if (kind === 'stars') {
    let seed = 58;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const count = Math.floor((W * H) / 2200);
    for (let i = 0; i < count; i++) {
      const sx = rand() * W;
      const sy = rand() * H;
      const a = 0.08 + rand() * 0.47;
      const rad = 0.5 + rand() * 0.9;
      ctx.fillStyle = withAlpha(rand() < 0.35 ? pal.WHITE : pal.PRI, a);
      ctx.beginPath();
      ctx.arc(sx, sy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Vignette
  const vg = ctx.createRadialGradient(ccx, ccy, 0, ccx, ccy, Math.max(W, H) * 0.75);
  vg.addColorStop(0, withAlpha(pal.BG, 0));
  vg.addColorStop(0.55, withAlpha(pal.BG, 0.25));
  vg.addColorStop(1, withAlpha(pal.BG, 0.9));
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  if (core && look.panels !== 'classic') {
    const [cx, cy, r] = core;
    for (const [k, a, dash] of [
      [1.32, 0.1, [2, 6]],
      [1.62, 0.06, [1, 9]],
      [2.05, 0.04, [1, 14]],
    ] as Array<[number, number, number[]]>) {
      ctx.save();
      ctx.setLineDash(dash);
      ctx.strokeStyle = withAlpha(pal.PRI, a);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r * k, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const sgn of [-1, 1]) {
      const hg = ctx.createLinearGradient(cx + sgn * r * 1.15, 0, cx + sgn * r * 2.3, 0);
      hg.addColorStop(0, withAlpha(pal.PRI, 0.16));
      hg.addColorStop(1, withAlpha(pal.PRI, 0));
      ctx.strokeStyle = hg;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx + sgn * r * 1.15, cy);
      ctx.lineTo(cx + sgn * r * 2.3, cy);
      ctx.stroke();
    }
  }

  // Side edge rulers
  ctx.strokeStyle = withAlpha(pal.PRI, 0.16);
  ctx.lineWidth = 1;
  ctx.beginPath();
  let y = H * 0.22;
  let i = 0;
  while (y < H * 0.78) {
    const ln = i % 5 === 0 ? 7 : 3;
    ctx.moveTo(2, y);
    ctx.lineTo(2 + ln, y);
    ctx.moveTo(W - 2, y);
    ctx.lineTo(W - 2 - ln, y);
    y += 9;
    i++;
  }
  ctx.stroke();
}

function drawConnectorLines(
  ctx: CanvasRenderingContext2D,
  pal: Palette,
  look: LookSettings,
  lines: Array<Array<[number, number]>>,
  t: number
): void {
  if (look.panels === 'classic' || lines.length === 0) return;
  const g = Math.max(0, Math.min(100, look.glow)) / 70;

  lines.forEach((line, idx) => {
    if (line.length < 2) return;
    ctx.beginPath();
    line.forEach(([lx, ly], j) => (j === 0 ? ctx.moveTo(lx, ly) : ctx.lineTo(lx, ly)));
    ctx.strokeStyle = withAlpha(pal.PRI, 0.07 * Math.max(0.4, g));
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = withAlpha(pal.PRI, 0.36);
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = pal.PRI;
    ctx.beginPath();
    ctx.arc(line[0][0], line[0][1], 2.6, 0, Math.PI * 2);
    ctx.fill();

    const last = line[line.length - 1];
    ctx.strokeStyle = withAlpha(pal.PRI, 0.8);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(last[0], last[1], 3.2, 0, Math.PI * 2);
    ctx.stroke();

    if (look.motion !== 'off') {
      const segs: Array<[[number, number], [number, number], number]> = [];
      let total = 0;
      for (let k = 0; k < line.length - 1; k++) {
        const ln = Math.hypot(line[k + 1][0] - line[k][0], line[k + 1][1] - line[k][1]);
        segs.push([line[k], line[k + 1], ln]);
        total += ln;
      }
      if (total > 1) {
        const f = (t * 0.32 + idx * 0.37) % 1;
        let d = f * total;
        for (const [a, b, ln] of segs) {
          if (d <= ln) {
            const k = d / Math.max(1e-6, ln);
            const px = a[0] + (b[0] - a[0]) * k;
            const py = a[1] + (b[1] - a[1]) * k;
            const fade = Math.sin(f * Math.PI);
            const pg = ctx.createRadialGradient(px, py, 0, px, py, 8);
            pg.addColorStop(0, withAlpha(pal.WHITE, 0.9 * fade));
            pg.addColorStop(0.35, withAlpha(pal.PRI, 0.5 * fade));
            pg.addColorStop(1, withAlpha(pal.PRI, 0));
            ctx.fillStyle = pg;
            ctx.beginPath();
            ctx.arc(px, py, 8, 0, Math.PI * 2);
            ctx.fill();
            break;
          }
          d -= ln;
        }
      }
    }
  });
}

function buildConnectorPath(
  nx: number,
  ny: number,
  side: -1 | 1,
  cx: number,
  cy: number,
  R: number
): Array<[number, number]> {
  const dy = Math.max(-0.82 * R, Math.min(0.82 * R, ny - cy));
  const ex = cx + side * Math.sqrt(Math.max(0, R * R - dy * dy));
  const ey = cy + dy;
  const p2x = ex + side * 22;
  const run = Math.abs(ny - ey);
  let p1x = p2x + side * run;
  if (side < 0) p1x = Math.max(nx + 6, p1x);
  else p1x = Math.min(nx - 6, p1x);
  return [
    [nx, ny],
    [p1x, ny],
    [p2x, ey],
    [ex, ey],
  ];
}

export const HudBackgroundCanvas: React.FC<{
  pal: Palette;
  look: LookSettings;
  hudStyle: HudStyle;
  centerStageRef: React.RefObject<HTMLDivElement | null>;
  panelRefs: Array<{ side: 'left' | 'right'; ref: React.RefObject<HTMLDivElement | null> }>;
  mediaActive: boolean;
}> = ({ pal, look, hudStyle, centerStageRef, panelRefs, mediaActive }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const staticCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticKeyRef = useRef<string>('');
  const geometryRef = useRef<{
    core: [number, number, number] | null;
    lines: Array<Array<[number, number]>>;
  }>({ core: null, lines: [] });

  const propsRef = useRef({ pal, look, hudStyle, centerStageRef, panelRefs, mediaActive });
  propsRef.current = { pal, look, hudStyle, centerStageRef, panelRefs, mediaActive };

  const measureGeometry = useRef(() => {});
  measureGeometry.current = () => {
    const { look: lk, hudStyle: hs, centerStageRef: csr, panelRefs: prs, mediaActive: ma } =
      propsRef.current;
    let core: [number, number, number] | null = null;
    const lines: Array<Array<[number, number]>> = [];

    if (!ma && csr.current) {
      const cr = csr.current.getBoundingClientRect();
      const cW = cr.width;
      const cH = cr.height;
      const cx = cr.left + cW / 2;
      const sy = Math.min(cr.top + cH / 2 + Math.min(cW, cH) * 0.38, cr.bottom - 74);
      const bandT = cr.top + 30;
      const bandH = Math.max(60, sy - cr.top - 14 - 30);
      let r = Math.min(cW * 0.33, bandH / 2.3);
      if (hs === 'face') r = Math.min(Math.min(cW, cH) * 0.355, bandH / 2.45);
      else if (hs === 'core') r = Math.min(cW * 0.25, bandH / 3.1) * 1.15;
      else if (hs === 'pulse') r = Math.min(cW * 0.34, bandH / 2.25);
      const cy = bandT + bandH / 2;
      core = [cx, cy, r];

      if (lk.panels !== 'classic') {
        const R = r * (hs === 'deck' ? 1.18 : hs === 'pulse' ? 1.12 : 1.05);
        for (const item of prs) {
          const el = item.ref.current;
          if (!el) continue;
          const rect = el.getBoundingClientRect();
          if (rect.height < 40 || rect.width < 20) continue;
          const nx = item.side === 'left' ? rect.right - 4 : rect.left + 4;
          const ny = rect.top + 30;
          lines.push(buildConnectorPath(nx, ny, item.side === 'left' ? -1 : 1, cx, cy, R));
        }
      }
    }
    geometryRef.current = { core, lines };
  };

  useEffect(() => {
    measureGeometry.current();
  }, [pal, look, hudStyle, mediaActive]);

  useEffect(() => {
    const onResize = () => measureGeometry.current();
    window.addEventListener('resize', onResize);
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => measureGeometry.current())
        : null;
    if (ro) {
      if (centerStageRef.current) ro.observe(centerStageRef.current);
      panelRefs.forEach((p) => {
        if (p.ref.current) ro.observe(p.ref.current);
      });
    }
    return () => {
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
    };
  }, [centerStageRef, panelRefs]);

  useEffect(() => {
    let raf = 0;
    let phase = 0;
    let last = performance.now();
    let drawnStaticKey = '';

    const frame = (now: number) => {
      if (document.hidden) {
        raf = 0;
        return;
      }
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const { pal: p, look: lk } = propsRef.current;
      const motionMul = lk.motion === 'off' ? 0 : lk.motion === 'calm' ? 0.4 : 1.0;
      phase += dt * motionMul;

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = window.innerWidth;
        const H = window.innerHeight;
        const pw = Math.round(W * dpr);
        const ph = Math.round(H * dpr);
        if (canvas.width !== pw || canvas.height !== ph) {
          canvas.width = pw;
          canvas.height = ph;
          measureGeometry.current();
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const { core, lines } = geometryRef.current;
          const coreKey = core ? `${Math.round(core[0])},${Math.round(core[1])},${Math.round(core[2])}` : 'none';
          const staticKey = `${pw}x${ph}|${p.BG}|${p.PRI}|${lk.backdrop}|${lk.glow}|${lk.panels}|${coreKey}`;
          const animates = motionMul > 0 && lk.panels !== 'classic' && lines.length > 0;

          if (!staticCanvasRef.current) {
            staticCanvasRef.current = document.createElement('canvas');
          }
          const sc = staticCanvasRef.current;
          if (staticKeyRef.current !== staticKey || sc.width !== pw || sc.height !== ph) {
            sc.width = pw;
            sc.height = ph;
            const sctx = sc.getContext('2d');
            if (sctx) {
              sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
              drawStaticBackdrop(sctx, W, H, p, lk, core);
            }
            staticKeyRef.current = staticKey;
            drawnStaticKey = '';
          }

          const frameKey = `${staticKey}|${lines.length}`;
          if (animates || drawnStaticKey !== frameKey) {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.drawImage(sc, 0, 0);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            drawConnectorLines(ctx, p, lk, lines, phase);
            drawnStaticKey = frameKey;
          }
        }
      }
      raf = requestAnimationFrame(frame);
    };
    const onVisibility = () => {
      if (!document.hidden && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    raf = requestAnimationFrame(frame);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 w-full h-full z-0"
    />
  );
};

export const HudCenterCanvas: React.FC<{
  pal: Palette;
  look: LookSettings;
  hudStyle: HudStyle;
  state: AssistantState;
  speaking: boolean;
  muted: boolean;
  audioLevelRef: React.MutableRefObject<number>;
  metrics: SystemMetrics;
  assistantName: string;
  cameraOn: boolean;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  media: MediaStageData | null;
  onCloseMedia: () => void;
  onToggleMediaMute: () => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
}> = ({
  pal,
  look,
  hudStyle,
  state,
  speaking,
  muted,
  audioLevelRef,
  metrics,
  assistantName,
  cameraOn,
  videoRef,
  media,
  onCloseMedia,
  onToggleMediaMute,
  containerRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const avatarRef = useRef<HoloAvatarRenderer | null>(null);
  const reactorRef = useRef<Reactor3DRenderer | null>(null);
  const parallaxRef = useRef<[number, number]>([0, 0]);
  const parallaxTargetRef = useRef<[number, number]>([0, 0]);
  const bootStartRef = useRef<number | null>(look.boot ? performance.now() : null);

  const stateRef = useRef({
    pal,
    look,
    hudStyle,
    state,
    speaking,
    muted,
    metrics,
    assistantName,
  });
  stateRef.current = { pal, look, hudStyle, state, speaking, muted, metrics, assistantName };

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const tx = (e.clientX - window.innerWidth / 2) / Math.max(1, window.innerWidth / 2);
      const ty = (e.clientY - window.innerHeight / 2) / Math.max(1, window.innerHeight / 2);
      parallaxTargetRef.current = [Math.max(-1, Math.min(1, tx)), Math.max(-1, Math.min(1, ty))];
    };
    window.addEventListener('mousemove', onMove);
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (hudStyle === 'face' && !avatarRef.current) {
      void import('../lib/avatarRenderer').then(({ HoloAvatarRenderer }) => {
        if (!cancelled && !avatarRef.current) {
          avatarRef.current = new HoloAvatarRenderer();
        }
      });
    } else if (hudStyle === 'core' && !reactorRef.current) {
      void import('../lib/reactorRenderer').then(({ Reactor3DRenderer }) => {
        if (!cancelled && !reactorRef.current) {
          reactorRef.current = new Reactor3DRenderer();
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [hudStyle]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let mphase = 0;
    let ampDisp = 0;

    const frame = (now: number) => {
      if (document.hidden) {
        raf = 0;
        return;
      }
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;

      const s = stateRef.current;
      const motionMul = s.look.motion === 'off' ? 0 : s.look.motion === 'calm' ? 0.4 : 1.0;
      mphase += dt * motionMul;

      // Smooth audio level
      const targetAmp = s.muted ? 0 : Math.max(0, Math.min(1, audioLevelRef.current));
      ampDisp += (targetAmp - ampDisp) * (targetAmp > ampDisp ? 0.42 : 0.14);
      audioLevelRef.current *= 0.85;

      // Smooth parallax
      const [ptx, pty] = s.look.parallax && motionMul > 0 ? parallaxTargetRef.current : [0, 0];
      parallaxRef.current[0] += (ptx - parallaxRef.current[0]) * 0.06;
      parallaxRef.current[1] += (pty - parallaxRef.current[1]) * 0.06;

      if (s.hudStyle === 'face' && avatarRef.current) {
        avatarRef.current.step(dt, ampDisp, s.speaking, s.muted, s.state);
      } else if (s.hudStyle === 'core' && reactorRef.current) {
        reactorRef.current.step(
          dt * (motionMul || 0.35),
          s.speaking,
          s.state === 'THINKING' || s.state === 'PROCESSING',
          s.muted
        );
      }

      const canvas = canvasRef.current;
      const host = containerRef.current;
      if (canvas && host) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = host.clientWidth;
        const H = host.clientHeight;
        if (W > 20 && H > 20) {
          if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
            canvas.width = Math.round(W * dpr);
            canvas.height = Math.round(H * dpr);
          }
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, W, H);

            const cx = W / 2;
            const fw = Math.min(W, H);
            const sy = Math.min(H / 2 + fw * 0.38, H - 74);
            const bandT = 24;
            const bandH = Math.max(60, sy - 14 - bandT);

            let bootElapsed: number | null = null;
            if (bootStartRef.current !== null && s.look.boot && motionMul > 0) {
              bootElapsed = (now - bootStartRef.current) / 1000;
              if (bootElapsed / 2.4 >= 1.6) {
                bootStartRef.current = null;
                bootElapsed = null;
              }
            }

            if (s.hudStyle === 'pulse') {
              const r = Math.min(W * 0.34, bandH / 2.25);
              const cy = bandT + bandH / 2;
              paintPulseCore({
                ctx,
                cx,
                cy,
                r,
                t: mphase,
                amp: ampDisp,
                speaking: s.speaking,
                muted: s.muted,
                state: s.state,
                pal: s.pal,
                parallax: [parallaxRef.current[0], parallaxRef.current[1]],
                bootElapsed,
                glowFactor: Math.max(0, Math.min(100, s.look.glow)) / 70,
              });
            } else if (s.hudStyle === 'deck') {
              const r = Math.min(W * 0.33, bandH / 2.3);
              const cy = bandT + bandH / 2;
              const netRate =
                s.metrics.netMbps < 1
                  ? `${Math.round(s.metrics.netMbps * 1024)} KB/s`
                  : `${s.metrics.netMbps.toFixed(1)} MB/s`;

              paintArcCore({
                ctx,
                cx,
                cy,
                r,
                t: mphase,
                amp: ampDisp,
                speaking: s.speaking,
                muted: s.muted,
                state: s.state,
                pal: s.pal,
                cpu: s.metrics.cpu,
                mem: s.metrics.mem,
                net: netRate,
                assistantName: s.assistantName,
                parallax: [parallaxRef.current[0], parallaxRef.current[1]],
                bootElapsed,
                glowFactor: Math.max(0, Math.min(100, s.look.glow)) / 70,
              });
            } else if (s.hudStyle === 'face' && avatarRef.current) {
              const av = avatarRef.current;
              const rHead = Math.min(fw * 0.355, bandH / (av.SPAN + 0.08));
              const headCy = bandT + (bandH - av.SPAN * rHead) / 2 + rHead;
              const main = s.muted ? s.pal.MUTED_C : s.pal.PRI;
              const acc = s.muted
                ? s.pal.MUTED_C
                : s.speaking
                ? s.pal.ACC
                : s.state === 'THINKING' || s.state === 'PROCESSING'
                ? s.pal.ACC2
                : s.state === 'LISTENING'
                ? s.pal.GREEN
                : s.pal.PRI;
              av.paint(ctx, cx, headCy, rHead, main, acc, s.pal.BG);
            } else if (s.hudStyle === 'core' && reactorRef.current) {
              const reactorCtor = reactorRef.current.constructor as unknown as { TOP?: number; BOTTOM?: number };
              const top = reactorCtor.TOP ?? 1.05;
              const bottom = reactorCtor.BOTTOM ?? 2.05;
              const ext = top + bottom;
              const r = Math.min(W * 0.25, bandH / ext);
              const coreCy = bandT + (bandH - ext * r) / 2 + top * r;
              const main = s.muted ? s.pal.MUTED_C : s.pal.PRI;
              const acc = s.muted
                ? s.pal.MUTED_C
                : s.speaking
                ? s.pal.ACC
                : s.state === 'THINKING' || s.state === 'PROCESSING'
                ? s.pal.ACC2
                : s.state === 'LISTENING'
                ? s.pal.GREEN
                : s.pal.PRI;
              const live = (s.speaking || ampDisp > 0.04) && !s.muted;
              reactorRef.current.paint(
                ctx,
                cx,
                coreCy,
                r,
                main,
                acc,
                s.pal.WHITE,
                ampDisp,
                live,
                s.assistantName
              );
            }

            paintStateAndWaveform(
              ctx,
              W,
              sy,
              mphase * 2.08,
              ampDisp,
              s.speaking,
              s.muted,
              s.state,
              s.hudStyle,
              s.look.panels !== 'classic',
              s.pal
            );
          }
        }
      }
      raf = requestAnimationFrame(frame);
    };

    const onVisibility = () => {
      if (!document.hidden && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    raf = requestAnimationFrame(frame);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [audioLevelRef, containerRef]);

  return (
    <div ref={containerRef} className="relative flex-1 min-h-0 w-full overflow-hidden">
      {/* Main 3D / Arc Core / Face Canvas */}
      <canvas
        ref={canvasRef}
        className={`w-full h-full block transition-opacity duration-200 ${
          media ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      />

      {/* Live Camera Preview Overlay (when Vision is active) */}
      {cameraOn && (
        <div
          className="absolute bottom-4 right-4 z-20 w-[180px] overflow-hidden"
          style={{
            backgroundColor: withAlpha(pal.BG, 0.92),
            border: `1px solid ${pal.PRI}`,
            boxShadow: `0 0 18px ${withAlpha(pal.PRI, 0.25)}`,
          }}
        >
          <div
            className="flex items-center justify-between px-2 py-1 text-[9px] font-semibold tracking-[0.16em]"
            style={{ backgroundColor: pal.PRI_GHO, color: pal.PRI }}
          >
            <span>VISION · LIVE</span>
            <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ backgroundColor: pal.GREEN }} />
          </div>
          <video ref={videoRef} autoPlay playsInline muted className="w-full h-[112px] object-cover bg-black" />
        </div>
      )}

      {/* Media / YouTube / Image Center Stage */}
      {media && (
        <div
          className="absolute inset-3 z-20 flex flex-col overflow-hidden"
          style={{
            backgroundColor: '#000',
            border: `1px solid ${pal.BORDER_B}`,
            boxShadow: `0 0 36px ${withAlpha(pal.PRI, 0.18)}`,
          }}
        >
          <div
            className="flex items-center justify-between px-3 py-2 shrink-0"
            style={{ backgroundColor: pal.PANEL, borderBottom: `1px solid ${pal.BORDER}` }}
          >
            <span className="text-[11px] font-semibold tracking-[0.16em] truncate" style={{ color: pal.PRI }}>
              {media.title}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {media.kind !== 'image' && (
                <button
                  type="button"
                  onClick={onToggleMediaMute}
                  className="px-2.5 py-1 text-[10px] font-semibold tracking-[0.1em] cursor-pointer"
                  style={{
                    backgroundColor: pal.PANEL2,
                    color: pal.TEXT,
                    border: `1px solid ${pal.BORDER_A}`,
                  }}
                >
                  {media.muted ? '🔇 SOUND OFF' : '🔊 SOUND ON'}
                </button>
              )}
              <button
                type="button"
                onClick={onCloseMedia}
                className="px-2.5 py-1 text-[10px] font-semibold tracking-[0.1em] cursor-pointer"
                style={{
                  backgroundColor: pal.PANEL2,
                  color: pal.RED,
                  border: `1px solid ${withAlpha(pal.RED, 0.45)}`,
                }}
              >
                ✕ CLOSE
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 flex items-center justify-center bg-black">
            {media.kind === 'youtube' && media.embedUrl ? (
              <iframe
                src={media.embedUrl}
                title={media.title}
                className="w-full h-full border-0"
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            ) : media.kind === 'image' ? (
              <img src={media.url} alt={media.title} className="max-w-full max-h-full object-contain" />
            ) : (
              <video
                src={media.url}
                controls
                autoPlay
                muted={media.muted}
                className="w-full h-full object-contain"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
