import rawFaceModel from '../data/faceModel.json';

/**
 * Exact TypeScript port of core/avatar_mesh.py:
 * Builds the 3D holographic human head mesh around MediaPipe's canonical
 * face model (468 vertices, 898 triangles) with generated cranium, tapering
 * neck stub, area-weighted outward normals, jaw/brow/lip rigs, and thinned wireframe.
 */

export const JAW_PIVOT: [number, number, number] = [0.0, 0.06, -0.34];
export const JAW_MAX = 0.115;

const SKULL_C: [number, number, number] = [0.0, 2.0, -1.0];
const SKULL_R: [number, number, number] = [8.4, 12.4, 8.2];
const SKULL_POLE: [number, number, number] = [0.0, 0.42, -1.0];
const SKULL_RINGS = 6;
const SKULL_BLEND = 1.7;
const SKULL_BULGE = 1.04;
const NECK_RINGS = 9;
const NECK_SEGS = 14;
const NECK_Z = -1.6;
const WIRE_STRIDE = 3;

export const LANDMARKS = {
  eye_l: [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246],
  eye_r: [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466],
  brow_l: [70, 63, 105, 66, 107],
  brow_r: [300, 293, 334, 296, 336],
  lips_out: [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185],
  lips_in: [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191],
};

export interface HeadMesh {
  verts: Float32Array;
  normals: Float32Array;
  faces: Int32Array;
  faceGroup: Uint8Array;
  edges: Int32Array;
  jaw: Float32Array;
  brow: Float32Array;
  lips: Float32Array;
  lipCentre: [number, number, number];
  fade: Float32Array;
  nFace: number;
  nHead: number;
  nVerts: number;
  nFaces: number;
  nEdges: number;
  span: [number, number];
}

type Vec3 = [number, number, number];

function norm3(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1e-9;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function slerpVec(a: Vec3, b: Vec3, t: number): Vec3 {
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const om = Math.acos(dot);
  const so = Math.sin(om);
  let out: Vec3;
  if (so < 1e-6) {
    out = [a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t, a[2] * (1 - t) + b[2] * t];
  } else {
    const s1 = Math.sin((1 - t) * om) / so;
    const s2 = Math.sin(t * om) / so;
    out = [s1 * a[0] + s2 * b[0], s1 * a[1] + s2 * b[1], s1 * a[2] + s2 * b[2]];
  }
  return norm3(out);
}

function boundaryLoop(faces: number[][]): number[] {
  const counts = new Map<string, { a: number; b: number; n: number }>();
  for (const [a, b, c] of faces) {
    const es: Array<[number, number]> = [
      [a, b],
      [b, c],
      [c, a],
    ];
    for (const [u, v] of es) {
      const lo = Math.min(u, v);
      const hi = Math.max(u, v);
      const k = `${lo}:${hi}`;
      const existing = counts.get(k);
      if (existing) existing.n += 1;
      else counts.set(k, { a: lo, b: hi, n: 1 });
    }
  }
  const adj = new Map<number, number[]>();
  let start = 0;
  for (const item of counts.values()) {
    if (item.n === 1) {
      start = item.a;
      if (!adj.has(item.a)) adj.set(item.a, []);
      if (!adj.has(item.b)) adj.set(item.b, []);
      adj.get(item.a)!.push(item.b);
      adj.get(item.b)!.push(item.a);
    }
  }
  const loop = [start];
  let prev: number | null = null;
  let cur = start;
  while (true) {
    const neighbors = (adj.get(cur) || []).filter((v) => v !== prev);
    if (neighbors.length === 0 || neighbors[0] === start) break;
    prev = cur;
    cur = neighbors[0];
    loop.push(cur);
  }
  return loop;
}

function buildHeadMesh(): HeadMesh {
  const verts: Vec3[] = (rawFaceModel.verts as number[][]).map((v) => [v[0], v[1], v[2]]);
  const faces: number[][] = (rawFaceModel.faces as number[][]).map((f) => [f[0], f[1], f[2]]);
  const nFace = verts.length;

  // ── Cranium sweep ──
  let loop = boundaryLoop(faces);
  const cx2 = loop.reduce((s, idx) => s + verts[idx][0], 0) / loop.length;
  const cy2 = loop.reduce((s, idx) => s + verts[idx][1], 0) / loop.length;
  const ang = loop.map((idx) => Math.atan2(verts[idx][1] - cy2, verts[idx][0] - cx2));
  let unwrapSum = 0;
  for (let i = 1; i < ang.length; i++) {
    let d = ang[i] - ang[i - 1];
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    unwrapSum += d;
  }
  if (unwrapSum < 0) loop = [...loop].reverse();

  const nLoop = loop.length;
  const pole = norm3(SKULL_POLE);
  const chinRawY = Math.min(...verts.map((v) => v[1]));
  const rimR: number[] = [];
  const rimD: Vec3[] = [];
  for (const idx of loop) {
    const rx = verts[idx][0] - SKULL_C[0];
    const ry = verts[idx][1] - SKULL_C[1];
    const rz = verts[idx][2] - SKULL_C[2];
    const len = Math.hypot(rx, ry, rz) || 1e-9;
    rimR.push(len);
    rimD.push([rx / len, ry / len, rz / len]);
  }
  const ellRadius = (d: Vec3) =>
    1.0 /
    Math.sqrt(
      (d[0] / SKULL_R[0]) ** 2 + (d[1] / SKULL_R[1]) ** 2 + (d[2] / SKULL_R[2]) ** 2
    );

  let prevRing = loop;
  for (let ri = 1; ri <= SKULL_RINGS; ri++) {
    const t = ri / SKULL_RINGS;
    const isLast = ri === SKULL_RINGS;
    if (isLast) {
      const poleR = ellRadius(pole);
      const poleIdx = verts.length;
      verts.push([
        SKULL_C[0] + pole[0] * poleR,
        SKULL_C[1] + pole[1] * poleR,
        SKULL_C[2] + pole[2] * poleR,
      ]);
      for (let j = 0; j < nLoop; j++) {
        faces.push([prevRing[j], prevRing[(j + 1) % nLoop], poleIdx]);
      }
      break;
    }
    const ringStart = verts.length;
    const curRing: number[] = [];
    for (let j = 0; j < nLoop; j++) {
      const d = slerpVec(pole, rimD[j], 1.0 - t);
      const rEll = ellRadius(d) * (1.0 + (SKULL_BULGE - 1.0) * Math.sin(Math.PI * t));
      const rBlend = rimR[j] * (1 - t) ** SKULL_BLEND + rEll * (1 - (1 - t) ** SKULL_BLEND);
      let vx = SKULL_C[0] + d[0] * rBlend;
      let vy = SKULL_C[1] + d[1] * rBlend;
      let vz = SKULL_C[2] + d[2] * rBlend;
      if (vy < chinRawY + 0.6 && vz < 0.0) {
        vy = Math.max(vy, chinRawY + 1.2 * t);
      }
      verts.push([vx, vy, vz]);
      curRing.push(ringStart + j);
    }
    for (let j = 0; j < nLoop; j++) {
      const a = prevRing[j];
      const b = prevRing[(j + 1) % nLoop];
      const c = curRing[(j + 1) % nLoop];
      const e = curRing[j];
      faces.push([a, b, c], [a, c, e]);
    }
    prevRing = curRing;
  }

  const nHead = verts.length;

  // ── Neck tube ──
  const neckBase = verts.length;
  const fadeArr: number[] = new Array(nHead).fill(1.0);
  for (let i = 0; i < NECK_RINGS; i++) {
    const u = i / (NECK_RINGS - 1);
    const y = -5.5 + u * (-13.0 - -5.5);
    const d = (y + 5.5) / -7.5;
    const rx = 4.6 * (1.0 + 0.52 * d ** 1.9);
    const rz = 4.1 * (1.0 + 0.38 * d ** 1.9);
    const fVal = 1.0 - 0.72 * Math.max(0, Math.min(1, d)) ** 1.5;
    for (let j = 0; j < NECK_SEGS; j++) {
      const ph = (j / NECK_SEGS) * Math.PI * 2;
      verts.push([rx * Math.cos(ph), y, NECK_Z + rz * Math.sin(ph)]);
      fadeArr.push(fVal);
    }
  }
  for (let i = 0; i < NECK_RINGS - 1; i++) {
    for (let j = 0; j < NECK_SEGS; j++) {
      const a = neckBase + i * NECK_SEGS + j;
      const b = neckBase + i * NECK_SEGS + ((j + 1) % NECK_SEGS);
      const c = neckBase + (i + 1) * NECK_SEGS + ((j + 1) % NECK_SEGS);
      const e = neckBase + (i + 1) * NECK_SEGS + j;
      faces.push([a, b, c], [a, c, e]);
    }
  }

  // ── Normalise: crown -> +1, chin -> -1 ──
  let crown = -Infinity;
  let chin = Infinity;
  for (let i = 0; i < nHead; i++) {
    if (verts[i][1] > crown) crown = verts[i][1];
    if (verts[i][1] < chin) chin = verts[i][1];
  }
  const scale = 2.0 / (crown - chin);
  const centreY = (crown + chin) * 0.5;
  for (let i = 0; i < verts.length; i++) {
    verts[i] = [verts[i][0] * scale, (verts[i][1] - centreY) * scale, verts[i][2] * scale];
  }

  let headMeanY = 0;
  for (let i = 0; i < nHead; i++) headMeanY += verts[i][1];
  headMeanY /= nHead;

  // ── Vertex normals ──
  const nVerts = verts.length;
  const normals = new Float32Array(nVerts * 3);
  for (const [ia, ib, ic] of faces) {
    const a = verts[ia];
    const b = verts[ib];
    const c = verts[ic];
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2];
    const vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2];
    const fx = uy * vz - uz * vy;
    const fy = uz * vx - ux * vz;
    const fz = ux * vy - uy * vx;
    normals[ia * 3] += fx;
    normals[ia * 3 + 1] += fy;
    normals[ia * 3 + 2] += fz;
    normals[ib * 3] += fx;
    normals[ib * 3 + 1] += fy;
    normals[ib * 3 + 2] += fz;
    normals[ic * 3] += fx;
    normals[ic * 3 + 1] += fy;
    normals[ic * 3 + 2] += fz;
  }
  for (let i = 0; i < nVerts; i++) {
    const ox = verts[i][0];
    const oy = i < nHead ? verts[i][1] - headMeanY : 0;
    const oz = i < nHead ? verts[i][2] : verts[i][2] - NECK_Z * scale;
    let nx = normals[i * 3];
    let ny = normals[i * 3 + 1];
    let nz = normals[i * 3 + 2];
    const len = Math.hypot(nx, ny, nz) || 1e-9;
    nx /= len;
    ny /= len;
    nz /= len;
    if (nx * ox + ny * oy + nz * oz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    normals[i * 3] = nx;
    normals[i * 3 + 1] = ny;
    normals[i * 3 + 2] = nz;
  }

  // ── Jaw rig ──
  const mouthY =
    LANDMARKS.lips_out.reduce((s, i) => s + verts[i][1], 0) / LANDMARKS.lips_out.length;
  let chinNormY = Infinity;
  for (let i = 0; i < nHead; i++) {
    if (verts[i][1] < chinNormY) chinNormY = verts[i][1];
  }
  const jaw = new Float32Array(nVerts);
  for (let i = 0; i < nHead; i++) {
    const j1 = Math.max(0, Math.min(1, (mouthY - verts[i][1]) / (mouthY - chinNormY))) ** 0.8;
    const j2 = Math.max(0, Math.min(1, 0.3 + 0.85 * (verts[i][2] / 0.55)));
    jaw[i] = j1 * j2;
  }
  for (const idx of LANDMARKS.lips_in.slice(0, 10)) jaw[idx] = 1.0;
  for (const idx of LANDMARKS.lips_out.slice(0, 10)) jaw[idx] = 0.95;

  // ── Brow rig ──
  const browAll = [...LANDMARKS.brow_l, ...LANDMARKS.brow_r];
  const browY = browAll.reduce((s, i) => s + verts[i][1], 0) / browAll.length;
  const brow = new Float32Array(nVerts);
  for (let i = 0; i < nHead; i++) {
    const b1 = Math.exp(-(((verts[i][1] - browY) / 0.115) ** 2));
    const b2 = Math.max(0, Math.min(1, verts[i][2] / 0.35));
    const b3 = Math.exp(-((verts[i][0] / 0.42) ** 2));
    brow[i] = b1 * b2 * b3;
  }

  // ── Lip rig ──
  const lipCentre: [number, number, number] = [0, 0, 0];
  for (const idx of LANDMARKS.lips_out) {
    lipCentre[0] += verts[idx][0];
    lipCentre[1] += verts[idx][1];
    lipCentre[2] += verts[idx][2];
  }
  lipCentre[0] /= LANDMARKS.lips_out.length;
  lipCentre[1] /= LANDMARKS.lips_out.length;
  lipCentre[2] /= LANDMARKS.lips_out.length;

  const lips = new Float32Array(nVerts);
  for (let i = 0; i < nHead; i++) {
    const l1 = Math.exp(-(((verts[i][1] - lipCentre[1]) / 0.155) ** 2));
    const l2 = Math.exp(-((verts[i][0] / 0.3) ** 2));
    const l3 = Math.max(0, Math.min(1, verts[i][2] / 0.4));
    lips[i] = l1 * l2 * l3;
  }

  // ── Unique edges thinned by stride ──
  const edgeSet = new Map<string, [number, number]>();
  for (const [a, b, c] of faces) {
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const lo = Math.min(u, v);
      const hi = Math.max(u, v);
      const k = `${lo}:${hi}`;
      if (!edgeSet.has(k)) edgeSet.set(k, [lo, hi]);
    }
  }
  const sortedEdges = Array.from(edgeSet.values()).sort((e1, e2) =>
    e1[0] !== e2[0] ? e1[0] - e2[0] : e1[1] - e2[1]
  );
  const thinned: number[] = [];
  for (let i = 0; i < sortedEdges.length; i += WIRE_STRIDE) {
    thinned.push(sortedEdges[i][0], sortedEdges[i][1]);
  }

  const flatVerts = new Float32Array(nVerts * 3);
  let minY = Infinity;
  for (let i = 0; i < nVerts; i++) {
    flatVerts[i * 3] = verts[i][0];
    flatVerts[i * 3 + 1] = verts[i][1];
    flatVerts[i * 3 + 2] = verts[i][2];
    if (verts[i][1] < minY) minY = verts[i][1];
  }

  const flatFaces = new Int32Array(faces.length * 3);
  const faceGroup = new Uint8Array(faces.length);
  for (let i = 0; i < faces.length; i++) {
    flatFaces[i * 3] = faces[i][0];
    flatFaces[i * 3 + 1] = faces[i][1];
    flatFaces[i * 3 + 2] = faces[i][2];
    const isNeck = faces[i][0] >= nHead && faces[i][1] >= nHead && faces[i][2] >= nHead;
    faceGroup[i] = isNeck ? 0 : 1; // 0 = neck drawn first, 1 = head
  }

  return {
    verts: flatVerts,
    normals,
    faces: flatFaces,
    faceGroup,
    edges: new Int32Array(thinned),
    jaw,
    brow,
    lips,
    lipCentre,
    fade: new Float32Array(fadeArr),
    nFace,
    nHead,
    nVerts,
    nFaces: faces.length,
    nEdges: thinned.length / 2,
    span: [1.0, minY],
  };
}

let cachedMesh: HeadMesh | null = null;
export function getHeadMesh(): HeadMesh {
  if (!cachedMesh) cachedMesh = buildHeadMesh();
  return cachedMesh;
}
