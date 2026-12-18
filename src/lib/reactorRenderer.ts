import { withAlpha } from './theme';

const PITCH = (17.0 * Math.PI) / 180;
const CAM_D = 4.2;
const N_RING = 72;
const N_GLOBE = 44;
const FLOOR_Y = -1.02;
const SPHERE = 0.46;

type Mat3 = [number, number, number, number, number, number, number, number, number];

function rx(a: number): Mat3 {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [1, 0, 0, 0, c, -s, 0, s, c];
}
function ry(a: number): Mat3 {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
}
function rz(a: number): Mat3 {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}
function mul(a: Mat3, b: Mat3): Mat3 {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
    a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
    a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
    a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
    a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
    a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
    a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
}

interface ProjRing {
  X: Float32Array;
  Y: Float32Array;
  Z: Float32Array;
}

export class Reactor3DRenderer {
  public static readonly TOP = 1.05;
  public static readonly BOTTOM = 2.05;

  private ringPts: Float32Array;
  private glat: Float32Array[];
  private glon: Float32Array[];
  private motes: Array<[number, number, number, number]>;
  private view: Mat3;
  private floorRingBufs: ProjRing[];
  private latBufs: ProjRing[];
  private lonBufs: ProjRing[];
  private gyroBufs: ProjRing[];
  public spin = 0;

  constructor() {
    this.ringPts = new Float32Array(N_RING * 3);
    for (let i = 0; i < N_RING; i++) {
      const t = (i / N_RING) * Math.PI * 2;
      this.ringPts[i * 3] = Math.cos(t);
      this.ringPts[i * 3 + 1] = 0;
      this.ringPts[i * 3 + 2] = Math.sin(t);
    }

    this.glat = [-58, -30, 0, 30, 58].map((lat) => {
      const la = (lat * Math.PI) / 180;
      const arr = new Float32Array(N_GLOBE * 3);
      for (let i = 0; i < N_GLOBE; i++) {
        const g = (i / N_GLOBE) * Math.PI * 2;
        arr[i * 3] = Math.cos(g) * Math.cos(la);
        arr[i * 3 + 1] = Math.sin(la);
        arr[i * 3 + 2] = Math.sin(g) * Math.cos(la);
      }
      return arr;
    });

    this.glon = [];
    for (let k = 0; k < 6; k++) {
      const lo = (k * Math.PI) / 6;
      const arr = new Float32Array(N_GLOBE * 3);
      for (let i = 0; i < N_GLOBE; i++) {
        const g = (i / N_GLOBE) * Math.PI * 2;
        arr[i * 3] = Math.cos(g) * Math.cos(lo);
        arr[i * 3 + 1] = Math.sin(g);
        arr[i * 3 + 2] = Math.cos(g) * Math.sin(lo);
      }
      this.glon.push(arr);
    }

    // Deterministic seeded motes (seed 57)
    let seed = 57;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    this.motes = Array.from({ length: 22 }, () => [
      1.18 + rand() * (1.55 - 1.18),
      rand() * Math.PI * 2,
      -0.55 + rand() * 1.1,
      0.25 + rand() * 0.65,
    ]);
    this.view = rx(PITCH);
    const makeBuf = (n: number): ProjRing => ({
      X: new Float32Array(n),
      Y: new Float32Array(n),
      Z: new Float32Array(n),
    });
    this.floorRingBufs = Array.from({ length: 4 }, () => makeBuf(N_RING));
    this.latBufs = Array.from({ length: 5 }, () => makeBuf(N_GLOBE));
    this.lonBufs = Array.from({ length: 6 }, () => makeBuf(N_GLOBE));
    this.gyroBufs = Array.from({ length: 3 }, () => makeBuf(N_RING));
  }

  public step(dt: number, speaking: boolean, thinking: boolean, muted: boolean): void {
    const d = Math.min(0.1, Math.max(0, dt));
    const rate = muted ? 0.12 : 0.38 + (thinking ? 1.5 : 0) + (speaking ? 0.8 : 0);
    this.spin += d * rate;
  }

  private project(
    pts: Float32Array,
    scale: number,
    yOffset: number,
    mat: Mat3 | null,
    cx: number,
    cy: number,
    r: number,
    out: ProjRing
  ): ProjRing {
    const n = pts.length / 3;
    const { X, Y, Z } = out;
    const m = mat ? mul(this.view, mat) : this.view;

    for (let i = 0; i < n; i++) {
      const px = pts[i * 3] * scale;
      const py = pts[i * 3 + 1] * scale + yOffset;
      const pz = pts[i * 3 + 2] * scale;
      const vx = m[0] * px + m[1] * py + m[2] * pz;
      const vy = m[3] * px + m[4] * py + m[5] * pz;
      const vz = m[6] * px + m[7] * py + m[8] * pz;
      const s = CAM_D / (CAM_D - vz);
      X[i] = cx + vx * s * r;
      Y[i] = cy - vy * s * r;
      Z[i] = vz;
    }
    return out;
  }

  private cued(
    ctx: CanvasRenderingContext2D,
    ring: ProjRing,
    col: string,
    aFront: number,
    aBack: number,
    width: number,
    part: 'front' | 'back'
  ): void {
    const n = ring.X.length;
    ctx.lineWidth = width;
    for (let b = 0; b < 3; b++) {
      const alpha =
        part === 'back'
          ? aBack * (0.35 + (0.65 * (b + 0.5)) / 3)
          : aFront * (0.55 + (0.45 * (b + 0.5)) / 3);
      ctx.strokeStyle = withAlpha(col, alpha);
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const zm = (ring.Z[i] + ring.Z[j]) * 0.5;
        if (part === 'back' ? zm >= 0 : zm < 0) continue;
        const t = part === 'back' ? Math.max(0, 1 + zm) : Math.min(1, zm);
        const bucket = Math.min(2, Math.floor(t * 2.99));
        if (bucket !== b) continue;
        ctx.moveTo(ring.X[i], ring.Y[i]);
        ctx.lineTo(ring.X[j], ring.Y[j]);
      }
      ctx.stroke();
    }
  }

  public paint(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    mainHex: string,
    accHex: string,
    whiteHex: string,
    ampRaw: number,
    live: boolean,
    name = ''
  ): void {
    const spin = this.spin;
    const amp = Math.max(0, Math.min(1, ampRaw));

    // Platform center
    const fx = cx;
    const fy = cy - (this.view[4] * FLOOR_Y) * (CAM_D / (CAM_D - this.view[7] * FLOOR_Y)) * r;

    // Platform disc glow
    ctx.save();
    ctx.translate(fx, fy);
    ctx.scale(1, Math.sin(PITCH) * 1.25);
    const glowR = r * 1.3;
    const pg = ctx.createRadialGradient(0, 0, 0, 0, 0, glowR);
    pg.addColorStop(0, withAlpha(mainHex, 0.24));
    pg.addColorStop(0.45, withAlpha(mainHex, 0.08));
    pg.addColorStop(1, withAlpha(mainHex, 0));
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(0, 0, glowR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Platform rings
    const floorSpecs = [
      [1.2, 0.55, 1.4],
      [1.02, 0.32, 1.0],
      [0.74, 0.4, 1.2],
      [0.46, 0.22, 1.0],
    ];
    for (let idx = 0; idx < floorSpecs.length; idx++) {
      const [rr, a, w] = floorSpecs[idx];
      const pr = this.project(this.ringPts, rr, FLOOR_Y, null, cx, cy, r, this.floorRingBufs[idx]);
      this.cued(ctx, pr, mainHex, a, a * 0.75, w, 'back');
      this.cued(ctx, pr, mainHex, a, a * 0.75, w, 'front');
    }

    // Spectrum ticks on platform rim
    const nTicks = 64;
    const colT = live ? accHex : mainHex;
    for (const wantFront of [false, true]) {
      ctx.strokeStyle = withAlpha(colT, (wantFront ? 0.65 : 0.25) * (0.5 + amp));
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < nTicks; i++) {
        const ang = (i / nTicks) * Math.PI * 2 + spin * 0.25;
        const wob =
          0.5 + 0.5 * Math.sin(ang * 5 + spin * 6) * Math.cos(ang * 3 - spin * 2.3);
        const h = 0.03 + (live ? 0.2 * amp * wob : 0);
        const px = Math.cos(ang) * 1.2;
        const pz = Math.sin(ang) * 1.2;
        const py0 = FLOOR_Y;
        const py1 = FLOOR_Y + h;
        const bz = this.view[6] * px + this.view[7] * py0 + this.view[8] * pz;
        if ((bz >= 0) !== wantFront) continue;

        const bx = this.view[0] * px + this.view[1] * py0 + this.view[2] * pz;
        const by = this.view[3] * px + this.view[4] * py0 + this.view[5] * pz;
        const bs = CAM_D / (CAM_D - bz);

        const tx = this.view[0] * px + this.view[1] * py1 + this.view[2] * pz;
        const ty = this.view[3] * px + this.view[4] * py1 + this.view[5] * pz;
        const tz = this.view[6] * px + this.view[7] * py1 + this.view[8] * pz;
        const ts = CAM_D / (CAM_D - tz);

        ctx.moveTo(cx + bx * bs * r, cy - by * bs * r);
        ctx.lineTo(cx + tx * ts * r, cy - ty * ts * r);
      }
      ctx.stroke();
    }

    // Light beam from platform into core
    const beamW = r * 0.3;
    const topY = cy - r * 0.05;
    const hg = ctx.createLinearGradient(fx - beamW, 0, fx + beamW, 0);
    hg.addColorStop(0, withAlpha(mainHex, 0));
    hg.addColorStop(0.5, withAlpha(mainHex, 0.16 + 0.22 * amp));
    hg.addColorStop(1, withAlpha(mainHex, 0));
    const steps = 8;
    const hgt = fy - topY;
    ctx.fillStyle = hg;
    for (let k = 0; k < steps; k++) {
      ctx.globalAlpha = Math.pow((k + 1) / steps, 1.6);
      ctx.fillRect(fx - beamW, topY + (hgt * k) / steps, beamW * 2, hgt / steps + 0.5);
    }
    ctx.globalAlpha = 1;

    // Back halves of latitudes, meridians, and gyroscope rings
    for (let i = 0; i < this.glat.length; i++) {
      this.project(this.glat[i], SPHERE, 0, null, cx, cy, r, this.latBufs[i]);
    }
    const spinG = ry(spin * 0.6);
    for (let i = 0; i < this.glon.length; i++) {
      this.project(this.glon[i], SPHERE, 0, spinG, cx, cy, r, this.lonBufs[i]);
    }
    const lats = this.latBufs;
    const meridians = this.lonBufs;
    const rings: Array<[ProjRing, string, number, number]> = [
      [
        this.project(
          this.ringPts,
          0.9,
          0,
          mul(ry(spin * 0.9), rz((64 * Math.PI) / 180)),
          cx,
          cy,
          r,
          this.gyroBufs[0]
        ),
        accHex,
        0.8,
        1.7,
      ],
      [
        this.project(
          this.ringPts,
          0.78,
          0,
          mul(ry(-spin * 1.25), rx((58 * Math.PI) / 180)),
          cx,
          cy,
          r,
          this.gyroBufs[1]
        ),
        mainHex,
        0.62,
        1.3,
      ],
      [this.project(this.ringPts, 1.08, 0, null, cx, cy, r, this.gyroBufs[2]), mainHex, 0.45, 1.1],
    ];

    for (const [pr, col, a, w] of rings) this.cued(ctx, pr, col, a, a * 0.55, w, 'back');
    for (const pr of lats) this.cued(ctx, pr, mainHex, 0.5, 0.16, 1.0, 'back');
    for (const pr of meridians) this.cued(ctx, pr, mainHex, 0.5, 0.16, 1.0, 'back');

    // Translucent holographic sphere
    const sr = r * SPHERE;
    const shade = ctx.createRadialGradient(
      cx - sr * 0.38,
      cy - sr * 0.42,
      0,
      cx,
      cy,
      sr
    );
    shade.addColorStop(0, withAlpha(whiteHex, 0.55 + 0.3 * amp));
    shade.addColorStop(0.18, withAlpha(mainHex, 0.55 + 0.25 * amp));
    shade.addColorStop(0.7, withAlpha(mainHex, 0.16));
    shade.addColorStop(1, withAlpha(mainHex, 0.05));
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(cx, cy, sr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = withAlpha(mainHex, 0.65);
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Glowing heart
    const hr = sr * (0.2 + 0.16 * amp) * 2.4;
    const heart = ctx.createRadialGradient(cx, cy, 0, cx, cy, hr);
    heart.addColorStop(0, withAlpha(whiteHex, 0.95));
    heart.addColorStop(0.25, withAlpha(live ? accHex : mainHex, 0.75));
    heart.addColorStop(1, withAlpha(mainHex, 0));
    ctx.fillStyle = heart;
    ctx.beginPath();
    ctx.arc(cx, cy, hr, 0, Math.PI * 2);
    ctx.fill();

    // Front halves
    for (const pr of lats) this.cued(ctx, pr, mainHex, 0.46, 0.16, 1.0, 'front');
    for (const pr of meridians) this.cued(ctx, pr, mainHex, 0.46, 0.16, 1.0, 'front');
    for (const [pr, col, a, w] of rings) this.cued(ctx, pr, col, a, a * 0.55, w, 'front');

    // Orbit tracers
    const orbit = rings[2][0];
    for (let k = 0; k < 3; k++) {
      const i = Math.floor((k * (N_RING / 3) + spin * 7) % N_RING);
      const depth = orbit.Z[i];
      const rad = (2.2 + 1.6 * Math.max(0, depth)) * 3;
      const x = orbit.X[i],
        y = orbit.Y[i];
      const tg = ctx.createRadialGradient(x, y, 0, x, y, rad);
      tg.addColorStop(0, withAlpha(whiteHex, depth >= 0 ? 0.9 : 0.35));
      tg.addColorStop(0.35, withAlpha(accHex, depth >= 0 ? 0.6 : 0.2));
      tg.addColorStop(1, withAlpha(accHex, 0));
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Drifting motes
    for (const [r0, ph, y0, sp] of this.motes) {
      const a = ph + spin * sp;
      const mx = Math.cos(a) * r0;
      const mz = Math.sin(a) * r0;
      const vx = this.view[0] * mx + this.view[1] * y0 + this.view[2] * mz;
      const vy = this.view[3] * mx + this.view[4] * y0 + this.view[5] * mz;
      const vz = this.view[6] * mx + this.view[7] * y0 + this.view[8] * mz;
      const s = CAM_D / (CAM_D - vz);
      const d = Math.max(0, vz);
      ctx.fillStyle = withAlpha(mainHex, 0.25 + 0.35 * d);
      ctx.beginPath();
      ctx.arc(cx + vx * s * r, cy - vy * s * r, 1.1 + 0.8 * d, 0, Math.PI * 2);
      ctx.fill();
    }

    // Assistant name on floor
    if (name) {
      const fz = this.view[6] * 0 + this.view[7] * FLOOR_Y + this.view[8] * 1.2;
      const fy2 = this.view[3] * 0 + this.view[4] * FLOOR_Y + this.view[5] * 1.2;
      const ny = cy - fy2 * (CAM_D / (CAM_D - fz)) * r + r * 0.1;
      const px = Math.max(10, Math.round(r * 0.11));
      ctx.font = `300 ${px}px 'Bahnschrift', 'Segoe UI', sans-serif`;
      ctx.fillStyle = withAlpha(whiteHex, 0.78 + 0.2 * Math.min(1, amp * 2));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(name.split('').join(' '), cx, ny);
    }
  }
}
