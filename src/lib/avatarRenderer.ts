import { getHeadMesh, JAW_MAX, JAW_PIVOT, LANDMARKS, type HeadMesh } from './avatarMesh';
import { hexToRgb, withAlpha } from './theme';

const CAM_D = 4.6;
const BUCKETS = 4;
const MIN_ALPHA = 0.05;
const LUT_N = 192;
const BROW_LIFT = 0.14;
const TAU_OPEN = 0.022;
const TAU_SHUT = 0.012;
const TAU_REST = 0.055;
const MIC_FLOOR = 0.14;

function rate(dt: number, tau: number): number {
  return 1.0 - Math.exp(-dt / tau);
}

function blendRgb(
  bg: [number, number, number],
  col: [number, number, number],
  alpha255: number
): string {
  const f = Math.max(0, Math.min(1, alpha255 / 255));
  const r = Math.round(bg[0] + (col[0] - bg[0]) * f);
  const g = Math.round(bg[1] + (col[1] - bg[1]) * f);
  const b = Math.round(bg[2] + (col[2] - bg[2]) * f);
  return `rgb(${r},${g},${b})`;
}

export class HoloAvatarRenderer {
  private mesh: HeadMesh;
  private posed: Float32Array;
  private rotVerts: Float32Array;
  private rotNorms: Float32Array;
  private xs: Float32Array;
  private ys: Float32Array;
  private triDepth: Float32Array;
  private triIdx: Int32Array;
  private triShade: Int32Array;
  private va: Float32Array;
  private bucketLines: number[][];

  private t = 0;
  private sway = 0;
  private yaw = 0;
  private pitch = 0;
  private mouth = 0;
  private emph = 0;
  private ampSlow = 0;
  private expr = 0;
  private exprTgt = 0;
  private exprAt = 0.8;
  private brow = 0;
  private browBias = 0;
  private gaze: [number, number] = [0, 0];
  private gazeTgt: [number, number] = [0, 0];
  private gazeBias: [number, number] = [0, 0];
  private biasTgt: [number, number] = [0, 0];
  private biasAt = 0;
  private gazeAt = 0;
  private lids = 1.0;
  private blink = 0;
  private blinkAt = 2.6;
  private glow = 0;
  private scan = -1.75;
  private glanceState: { dx: number; dy: number; until: number } | null = null;
  private lutKey = '';
  private lut: string[] = [];

  public readonly SPAN: number;
  public shaded = true;

  constructor() {
    this.mesh = getHeadMesh();
    const nv = this.mesh.nVerts;
    this.posed = new Float32Array(nv * 3);
    this.rotVerts = new Float32Array(nv * 3);
    this.rotNorms = new Float32Array(nv * 3);
    this.xs = new Float32Array(nv);
    this.ys = new Float32Array(nv);
    this.triDepth = new Float32Array(this.mesh.nFaces);
    this.triIdx = new Int32Array(this.mesh.nFaces);
    this.triShade = new Int32Array(this.mesh.nFaces);
    this.va = new Float32Array(nv);
    this.bucketLines = Array.from({ length: BUCKETS }, () => []);
    this.SPAN = this.mesh.span[0] - this.mesh.span[1];
  }

  public glance(dx: number, dy: number, hold = 1.1): void {
    this.glanceState = {
      dx: Math.max(-1, Math.min(1, dx)),
      dy: Math.max(-1, Math.min(1, dy)),
      until: this.t + Math.max(0.1, hold),
    };
  }

  public step(dtRaw: number, ampRaw: number, speaking: boolean, muted: boolean, state: string): void {
    const dt = Math.max(0.001, Math.min(0.1, dtRaw));
    this.t += dt;
    const t = this.t;
    const amp = Math.max(0, Math.min(1, ampRaw));
    const live = speaking && !muted;

    const speed = (muted ? 0.55 : 1.0) * (live ? 1.25 : 1.0);
    this.sway += dt * speed;
    const s = this.sway;
    this.yaw = 0.26 * Math.sin(s * 0.31) + 0.09 * Math.sin(s * 0.73 + 1.3);
    this.pitch = 0.06 * Math.sin(s * 0.23 + 0.7) + 0.024 * Math.sin(s * 0.61);

    const gated = Math.max(0, (amp - MIC_FLOOR) / (1 - MIC_FLOOR));
    const drive = Math.pow(gated, 0.55);
    const target = live ? Math.min(1, drive * 1.15) : 0;
    const tau = target > this.mouth ? TAU_OPEN : live ? TAU_SHUT : TAU_REST;
    this.mouth += (target - this.mouth) * rate(dt, tau);
    if (this.mouth < 0.002) this.mouth = 0;

    this.emph += (this.mouth - this.emph) * rate(dt, this.mouth > this.emph ? 0.055 : 0.32);
    this.pitch -= this.emph * 0.028;
    this.yaw += 0.018 * Math.sin(t * 1.7) * this.emph;

    const env = live ? amp : 0;
    this.ampSlow += (env - this.ampSlow) * rate(dt, env > this.ampSlow ? 0.16 : 0.36);

    if (live) {
      if (t >= this.exprAt) {
        this.exprTgt = -0.35 + Math.random() * 1.35;
        this.exprAt = t + 1.1 + 2.0 * Math.random();
      }
    } else {
      this.exprTgt = 0;
      this.exprAt = t + 0.8;
    }
    this.expr += (this.exprTgt - this.expr) * 0.075;
    const browT = 0.55 * this.ampSlow + 0.6 * this.expr + this.browBias;
    this.brow += (Math.max(-0.4, Math.min(1.2, browT)) - this.brow) * 0.2;

    const st = (state || '').toUpperCase();
    const thinking = st === 'THINKING' || st === 'PROCESSING';
    const asleep = st === 'SLEEPING' || st === 'STANDBY';
    let browBias = 0;
    let lidTgt = 1.0;

    if (thinking) {
      if (t >= this.biasAt) {
        this.biasTgt = [(Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.35), 0.25 + Math.random() * 0.3];
        this.biasAt = t + 1.4 + 1.6 * Math.random();
      }
      browBias = -0.28;
      lidTgt = 0.94;
    } else if (asleep) {
      this.biasTgt = [0, -0.25];
      browBias = -0.05;
      lidTgt = 0.22;
    } else {
      this.biasTgt = [0, 0];
      this.biasAt = 0;
      browBias = st === 'LISTENING' ? 0.1 : 0;
      lidTgt = 1.0;
    }

    this.gazeBias[0] += (this.biasTgt[0] - this.gazeBias[0]) * 0.06;
    this.gazeBias[1] += (this.biasTgt[1] - this.gazeBias[1]) * 0.06;
    this.lids += (lidTgt - this.lids) * 0.08;
    this.browBias += (browBias - this.browBias) * 0.06;

    if (t >= this.gazeAt) {
      const reach = live ? 0.9 : thinking ? 0.35 : 0.55;
      this.gazeTgt = [
        (Math.random() * 2 - 1) * reach,
        (Math.random() * 2 - 1) * reach * 0.55,
      ];
      this.gazeAt = t + (live ? 0.55 + 1.7 * Math.random() : thinking ? 1.8 + 2.4 * Math.random() : 1.3 + 2.8 * Math.random());
    }

    if (this.glanceState) {
      if (t < this.glanceState.until) {
        this.gazeTgt = [this.glanceState.dx, this.glanceState.dy];
      } else {
        this.glanceState = null;
      }
    }

    for (let i = 0; i < 2; i++) {
      const tgt = Math.max(-1, Math.min(1, this.gazeTgt[i] + this.gazeBias[i]));
      this.gaze[i] += (tgt - this.gaze[i]) * 0.3;
    }

    const glowTarget = muted ? 0 : amp;
    this.glow += (glowTarget - this.glow) * (glowTarget > this.glow ? 0.35 : 0.1);
    this.scan += dt * (0.55 + 1.5 * this.glow);
    if (this.scan > 1.35) this.scan = -1.75;

    if (this.blink > 0) {
      this.blink = Math.max(0, this.blink - dt * 8.5);
    } else if (t >= this.blinkAt) {
      if (asleep) {
        this.blinkAt = t + 6.0;
      } else {
        this.blink = 1.0;
        const gap = thinking ? 5.5 : 3.4;
        this.blinkAt = t + gap + 3.1 * Math.random();
      }
    }
  }

  private getLut(bgHex: string, priHex: string): string[] {
    const key = `${bgHex}|${priHex}`;
    if (key === this.lutKey && this.lut.length === LUT_N) return this.lut;
    const bg = hexToRgb(bgHex);
    const pri = hexToRgb(priHex);
    const arr: string[] = new Array(LUT_N);
    for (let i = 0; i < LUT_N; i++) {
      const u = i / (LUT_N - 1);
      const a = 255 * Math.min(0.85, Math.pow(u, 1.35) * 0.9);
      arr[i] = blendRgb(bg, pri, a);
    }
    this.lutKey = key;
    this.lut = arr;
    return arr;
  }

  public paint(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    primaryHex: string,
    accentHex: string,
    bgHex: string
  ): void {
    const mesh = this.mesh;
    const nv = mesh.nVerts;
    const v0 = mesh.verts;
    const n0 = mesh.normals;
    const p = this.posed;
    p.set(v0);

    if (Math.abs(this.brow) > 0.004) {
      const lift = this.brow * BROW_LIFT;
      for (let i = 0; i < nv; i++) {
        p[i * 3 + 1] += mesh.brow[i] * lift;
      }
    }

    if (this.mouth > 0.004) {
      const [px, py, pz] = JAW_PIVOT;
      const maxAng = this.mouth * JAW_MAX;
      for (let i = 0; i < nv; i++) {
        const jw = mesh.jaw[i];
        if (jw > 0) {
          const ang = jw * maxAng;
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          const dy = p[i * 3 + 1] - py;
          const dz = p[i * 3 + 2] - pz;
          p[i * 3 + 1] = py + dy * ca - dz * sa;
          p[i * 3 + 2] = pz + dy * sa + dz * ca;
        }
      }
    }

    const cyaw = Math.cos(this.yaw),
      syaw = Math.sin(this.yaw);
    const cpitch = Math.cos(this.pitch),
      spitch = Math.sin(this.pitch);
    // R = Rx(pitch) * Ry(yaw)
    const r00 = cyaw,
      r01 = 0,
      r02 = syaw;
    const r10 = spitch * syaw,
      r11 = cpitch,
      r12 = -spitch * cyaw;
    const r20 = -cpitch * syaw,
      r21 = spitch,
      r22 = cpitch * cyaw;

    const rv = this.rotVerts;
    const rn = this.rotNorms;
    const xs = this.xs;
    const ys = this.ys;

    for (let i = 0; i < nv; i++) {
      const i3 = i * 3;
      const x = p[i3],
        y = p[i3 + 1],
        z = p[i3 + 2];
      const vx = r00 * x + r01 * y + r02 * z;
      const vy = r10 * x + r11 * y + r12 * z;
      const vz = r20 * x + r21 * y + r22 * z;
      rv[i3] = vx;
      rv[i3 + 1] = vy;
      rv[i3 + 2] = vz;

      const nx = n0[i3],
        ny = n0[i3 + 1],
        nz = n0[i3 + 2];
      rn[i3] = r00 * nx + r01 * ny + r02 * nz;
      rn[i3 + 1] = r10 * nx + r11 * ny + r12 * nz;
      rn[i3 + 2] = r20 * nx + r21 * ny + r22 * nz;

      const s = CAM_D / (CAM_D - vz);
      xs[i] = cx + vx * s * r;
      ys[i] = cy - vy * s * r;
    }

    const amp = this.glow;

    // ── Outer Aura ──
    const auraR = r * (1.28 + 0.16 * amp);
    const ag = ctx.createRadialGradient(cx, cy, 0, cx, cy, auraR);
    ag.addColorStop(0, withAlpha(primaryHex, 0.18 + 0.2 * amp));
    ag.addColorStop(0.55, withAlpha(primaryHex, 0.06 + 0.08 * amp));
    ag.addColorStop(1, withAlpha(primaryHex, 0));
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
    ctx.fill();

    // ── Lit Surface Facets ──
    if (this.shaded) {
      const lut = this.getLut(bgHex, primaryHex);
      const faces = mesh.faces;
      const fgroup = mesh.faceGroup;
      let visCount = 0;
      const triShade = this.triShade;

      for (let f = 0; f < mesh.nFaces; f++) {
        const a = faces[f * 3],
          b = faces[f * 3 + 1],
          c = faces[f * 3 + 2];
        const a3 = a * 3,
          b3 = b * 3,
          c3 = c * 3;
        const ux = rv[b3] - rv[a3],
          uy = rv[b3 + 1] - rv[a3 + 1],
          uz = rv[b3 + 2] - rv[a3 + 2];
        const vx = rv[c3] - rv[a3],
          vy = rv[c3 + 1] - rv[a3 + 1],
          vz = rv[c3 + 2] - rv[a3 + 2];
        let fnx = uy * vz - uz * vy;
        let fny = uz * vx - ux * vz;
        let fnz = ux * vy - uy * vx;
        const fl = Math.hypot(fnx, fny, fnz) || 1e-9;
        fnx /= fl;
        fny /= fl;
        fnz /= fl;

        const rnx = rn[a3] + rn[b3] + rn[c3];
        const rny = rn[a3 + 1] + rn[b3 + 1] + rn[c3 + 1];
        const rnz = rn[a3 + 2] + rn[b3 + 2] + rn[c3 + 2];
        if (fnx * rnx + fny * rny + fnz * rnz < 0) {
          fnx = -fnx;
          fny = -fny;
          fnz = -fnz;
        }
        if (fnz <= 0.015) continue;

        const area = Math.abs(
          (xs[b] - xs[a]) * (ys[c] - ys[a]) - (xs[c] - xs[a]) * (ys[b] - ys[a])
        );
        if (area <= 3.0) continue;

        const fres = Math.pow(Math.max(0, 1 - fnz), 1.7);
        const lam = Math.max(0, Math.min(1, fnx * -0.55 + fny * 0.5 + fnz * 0.52));
        let bright = 0.26 + 0.2 * fres + 0.66 * Math.pow(lam, 1.05);
        bright *= (mesh.fade[a] + mesh.fade[b] + mesh.fade[c]) / 3;
        bright *= 0.88 + 0.24 * amp;

        const idx = Math.max(0, Math.min(LUT_N - 1, Math.floor(bright * LUT_N)));
        triShade[f] = idx;
        this.triDepth[f] = fgroup[f] * 1000 + (rv[a3 + 2] + rv[b3 + 2] + rv[c3 + 2]) / 3;
        this.triIdx[visCount++] = f;
      }

      const active = this.triIdx.subarray(0, visCount);
      active.sort((fa, fb) => this.triDepth[fa] - this.triDepth[fb]);

      ctx.lineWidth = 0.55;
      let prevShade = -1;
      for (let i = 0; i < visCount; i++) {
        const f = active[i];
        const shadeIdx = triShade[f];
        if (shadeIdx !== prevShade) {
          if (prevShade !== -1) {
            ctx.fill();
            ctx.stroke();
          }
          const col = lut[shadeIdx];
          ctx.fillStyle = col;
          ctx.strokeStyle = col;
          ctx.beginPath();
          prevShade = shadeIdx;
        }
        const a = faces[f * 3],
          b = faces[f * 3 + 1],
          c = faces[f * 3 + 2];
        ctx.moveTo(xs[a], ys[a]);
        ctx.lineTo(xs[b], ys[b]);
        ctx.lineTo(xs[c], ys[c]);
        ctx.closePath();
      }
      if (prevShade !== -1) {
        ctx.fill();
        ctx.stroke();
      }
    }

    // ── Wireframe Buckets ──
    const bgRgb = hexToRgb(bgHex);
    const priRgb = hexToRgb(primaryHex);
    const skinRgb: [number, number, number] = this.shaded
      ? [
          Math.round(bgRgb[0] + (priRgb[0] - bgRgb[0]) * (132 / 255)),
          Math.round(bgRgb[1] + (priRgb[1] - bgRgb[1]) * (132 / 255)),
          Math.round(bgRgb[2] + (priRgb[2] - bgRgb[2]) * (132 / 255)),
        ]
      : bgRgb;

    const va = this.va;
    for (let i = 0; i < nv; i++) {
      const nz = rn[i * 3 + 2];
      const fres = Math.pow(Math.abs(1 - Math.abs(nz)), 1.5);
      let a = 0;
      if (this.shaded) {
        if (nz > -0.05) {
          a = 0.1 + 0.42 * fres;
          a += 0.3 * Math.exp(-(((rv[i * 3 + 1] - this.scan) / 0.13) ** 2));
        }
      } else {
        a = nz < 0 ? 0.13 + 0.26 * fres : 0.28 + 0.72 * fres;
        a += 0.42 * Math.exp(-(((rv[i * 3 + 1] - this.scan) / 0.13) ** 2));
      }
      va[i] = a * mesh.fade[i] * (0.8 + 0.45 * amp);
    }

    const bucketLines = this.bucketLines;
    for (let b = 0; b < BUCKETS; b++) bucketLines[b].length = 0;
    for (let e = 0; e < mesh.nEdges; e++) {
      const i0 = mesh.edges[e * 2],
        i1 = mesh.edges[e * 2 + 1];
      const ea = 0.5 * (va[i0] + va[i1]);
      if (ea <= MIN_ALPHA) continue;
      const b = Math.max(0, Math.min(BUCKETS - 1, Math.floor(ea * BUCKETS)));
      bucketLines[b].push(xs[i0], ys[i0], xs[i1], ys[i1]);
    }

    ctx.lineWidth = 1.0;
    for (let b = 0; b < BUCKETS; b++) {
      const arr = bucketLines[b];
      if (arr.length === 0) continue;
      const alpha = 255 * Math.min(1, (b + 0.5) / BUCKETS);
      ctx.strokeStyle = this.shaded
        ? blendRgb(skinRgb, priRgb, alpha * 0.75)
        : blendRgb(bgRgb, priRgb, alpha);
      ctx.beginPath();
      for (let i = 0; i < arr.length; i += 4) {
        ctx.moveTo(arr[i], arr[i + 1]);
        ctx.lineTo(arr[i + 2], arr[i + 3]);
      }
      ctx.stroke();
    }

    // ── Eyes, Brows, Mouth ──
    const face = Math.pow(Math.max(0, Math.cos(this.yaw) * Math.cos(this.pitch)), 2);
    if (face < 0.02) return;

    const vis = Math.max(0, 1 - this.blink) * this.lids;
    for (const key of ['eye_l', 'eye_r'] as const) {
      const idx = LANDMARKS[key];
      let sumY = 0;
      let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity;
      for (const id of idx) sumY += ys[id];
      const midY = sumY / idx.length;
      const pts: Array<[number, number]> = idx.map((id) => {
        const px = xs[id];
        const py = vis < 0.999 ? midY + (ys[id] - midY) * Math.max(0.04, vis) : ys[id];
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
        return [px, py];
      });

      ctx.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.closePath();
      ctx.fillStyle = blendRgb(bgRgb, priRgb, 22);
      ctx.fill();
      ctx.strokeStyle = withAlpha(primaryHex, (210 / 255) * face);
      ctx.lineWidth = 1.3;
      ctx.stroke();

      if (vis > 0.35) {
        const bw = maxX - minX,
          bh = maxY - minY;
        const gx = (minX + maxX) / 2 + this.gaze[0] * bw * 0.16;
        const gy = (minY + maxY) / 2 + this.gaze[1] * bh * 0.2;
        const rad = Math.min(bh * 0.62, bw * 0.2);
        ctx.fillStyle = withAlpha(accentHex, ((70 + 60 * amp) / 255) * face * vis);
        ctx.beginPath();
        ctx.ellipse(gx, gy, rad, rad * vis, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = withAlpha(accentHex, (245 / 255) * face * vis);
        ctx.beginPath();
        ctx.ellipse(gx, gy, rad * 0.42, rad * 0.42 * vis, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Brows
    ctx.strokeStyle = withAlpha(primaryHex, (150 / 255) * face);
    ctx.lineWidth = 1.7;
    for (const key of ['brow_l', 'brow_r'] as const) {
      const idx = LANDMARKS[key];
      ctx.beginPath();
      idx.forEach((id, i) => (i === 0 ? ctx.moveTo(xs[id], ys[id]) : ctx.lineTo(xs[id], ys[id])));
      ctx.stroke();
    }

    // Mouth
    const lipsIn = LANDMARKS.lips_in;
    let inMinY = Infinity,
      inMaxY = -Infinity;
    for (const id of lipsIn) {
      if (ys[id] < inMinY) inMinY = ys[id];
      if (ys[id] > inMaxY) inMaxY = ys[id];
    }
    const openH = inMaxY - inMinY;

    ctx.beginPath();
    lipsIn.forEach((id, i) => (i === 0 ? ctx.moveTo(xs[id], ys[id]) : ctx.lineTo(xs[id], ys[id])));
    ctx.closePath();

    if (this.mouth > 0.02) {
      ctx.fillStyle = blendRgb(bgRgb, priRgb, 16 + 26 * this.mouth);
      ctx.fill();

      // Upper teeth
      const upperIdx = lipsIn.slice(10, 20);
      const th = openH * 0.3;
      ctx.beginPath();
      upperIdx.forEach((id, i) => (i === 0 ? ctx.moveTo(xs[id], ys[id]) : ctx.lineTo(xs[id], ys[id])));
      for (let i = upperIdx.length - 1; i >= 0; i--) {
        const id = upperIdx[i];
        ctx.lineTo(xs[id], ys[id] + th);
      }
      ctx.closePath();
      ctx.fillStyle = blendRgb(bgRgb, priRgb, 150 + 60 * this.mouth);
      ctx.fill();

      ctx.beginPath();
      lipsIn.forEach((id, i) => (i === 0 ? ctx.moveTo(xs[id], ys[id]) : ctx.lineTo(xs[id], ys[id])));
      ctx.closePath();
      ctx.fillStyle = withAlpha(accentHex, (40 / 255) * this.mouth * face);
      ctx.fill();
    }

    ctx.strokeStyle = withAlpha(primaryHex, ((150 + 70 * this.mouth) / 255) * face);
    ctx.lineWidth = 1.3;
    ctx.stroke();

    const lipsOut = LANDMARKS.lips_out;
    ctx.beginPath();
    lipsOut.forEach((id, i) => (i === 0 ? ctx.moveTo(xs[id], ys[id]) : ctx.lineTo(xs[id], ys[id])));
    ctx.closePath();
    ctx.strokeStyle = withAlpha(primaryHex, (110 / 255) * face);
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
}
