// The fur bedroll you make in camp (crafting.ts), drawn by campModel.ts in
// place of the plain one: a bag of brown hide, stitched together from a few
// pieces, its top folded back to show the paler fur it's lined with. Faceted
// like everything else. In metres, the head end towards -z.

import * as THREE from 'three';
import { Builder, type Point } from './modelBuilder';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const HEAD = -1, FOOT = 1, OPENING = -0.38; // where the cover begins
const RIM = 0.065; // how high the sides stand
// Half its width along its length: widest at the shoulders, its ends cut off at the corners.
const OUTLINE: [number, number][] = [[HEAD, 0.25], [-0.93, 0.34], [-0.8, 0.4], [-0.35, 0.43], [0.4, 0.39], [0.8, 0.34], [0.93, 0.28], [FOOT, 0.19]];
function halfAt(z: number): number {
  const i = Math.max(1, OUTLINE.findIndex(([end]) => z <= end)), [z0, w0] = OUTLINE[i - 1], [z1, w1] = OUTLINE[i];
  return lerp(w0, w1, Math.min(1, Math.max(0, (z - z0) / (z1 - z0))));
}

// A faceted sheet: rows of points across (u, -1 to 1), one row for each z.
class Sheet {
  constructor(readonly rows: Point[][], private zs: number[]) {}

  // The spot on its facets at u across and z along, so that stitches lie right on them.
  at(u: number, z: number): THREE.Vector3 {
    const across = this.rows[0].length - 1;
    const i = Math.min(this.zs.length - 2, Math.max(0, this.zs.findIndex(end => z < end) - 1 + (z >= this.zs[this.zs.length - 1] ? this.zs.length : 0)));
    const s = (u + 1) / 2 * across, k = Math.min(across - 1, Math.max(0, Math.floor(s)));
    const fu = s - k, fv = (z - this.zs[i]) / (this.zs[i + 1] - this.zs[i]);
    const [a, b, c, d] = [this.rows[i][k], this.rows[i][k + 1], this.rows[i + 1][k], this.rows[i + 1][k + 1]].map(p => new THREE.Vector3(...p));
    return fu + fv <= 1 ? a.clone().addScaledVector(b.sub(a), fu).addScaledVector(c.sub(a), fv)
      : d.clone().addScaledVector(c.sub(d), 1 - fu).addScaledVector(b.sub(d), 1 - fv);
  }
}

// Draws rows of points as facets that shade gently from one colour to another
// over the hide, as fur does, rather than each being a colour of its own.
function skin(b: Builder, rows: Point[][], dark: string, pale: string, varied: number) {
  const from = new THREE.Color(dark), to = new THREE.Color(pale), positions: number[] = [], colors: number[] = [];
  const face = (...corners: Point[]) => {
    const x = (corners[0][0] + corners[1][0] + corners[2][0]) / 3, z = (corners[0][2] + corners[1][2] + corners[2][2]) / 3;
    const c = from.clone().lerp(to, 0.5 + 0.3 * Math.sin(x * 9 + z * 4 + 1) + 0.2 * Math.sin(z * 11 - x * 6)).multiplyScalar(1 + b.random(-varied, varied));
    for (const p of corners) { positions.push(...p); colors.push(c.r, c.g, c.b); }
  };
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k + 1 < rows[i].length; k++) {
    const [p, q, r, s] = [rows[i][k], rows[i][k + 1], rows[i + 1][k], rows[i + 1][k + 1]];
    face(p, r, q); face(q, r, s);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  b.addColored(g);
}

const HIDE = ['#5f3f28', '#7f5838'] as const, FUR = ['#94806f', '#b3a08c'] as const, FOLDED = ['#6f5a4a', '#8f7864'] as const, THREAD = '#533824', CREASE = '#67462d';
const ACROSS = 10;
// The seams between the pieces, as u across and z along. Each starts and ends on another, or at the edge.
const SEAMS: [number, number][][] = [
  [[-1, 0.15], [-0.25, 0.22], [0.35, 0.13], [1, 0.21]],
  [[-1, 0.63], [-0.4, 0.55], [0.2, 0.65], [1, 0.56]],
  [[-0.25, 0.22], [-0.14, 0.38], [-0.4, 0.55]],
  [[0.35, 0.13], [0.22, -0.38]],
  [[0.2, 0.65], [0.08, 0.82], [0.12, 0.99]],
];
const STITCH = { apart: 0.021, long: 0.024, thick: 0.0036, rim: 0.03 }; // rim: how far apart they are round the edge

export function buildFurBedroll(): THREE.BufferGeometry {
  const b = new Builder('fur-bedroll');
  // Domed across, and down to the rim at its ends.
  const sheet = (zs: number[], height: (u: number, z: number) => number) => new Sheet(zs.map((z, i) => Array.from({ length: ACROSS + 1 }, (_, k): Point => {
    const u = k / ACROSS * 2 - 1, loose = i > 0 && i < zs.length - 1 && k > 0 && k < ACROSS ? 1 : 0;
    return [u * halfAt(z) + loose * b.random(-0.012, 0.012), height(u, z) + loose * b.random(-0.005, 0.005), z + loose * b.random(-0.015, 0.015)];
  })), zs);
  const dome = (u: number) => 1 - Math.abs(u) ** 2.6;

  // What you lie on, padded up a little under your head.
  const bed = sheet([HEAD, -0.93, -0.8, -0.67, -0.54, -0.42, -0.3], (u, z) =>
    RIM + 0.004 + dome(u) * (0.02 * Math.min(1, (z - HEAD) / 0.1) + 0.05 * Math.max(0, 1 - ((z + 0.76) / 0.24) ** 2)));
  skin(b, bed.rows, ...FUR, 0.05);
  const cover = sheet([OPENING, -0.25, -0.1, 0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.93, FOOT], (u, z) =>
    RIM + 0.004 + dome(u) * 0.095 * (1 - Math.max(0, (z - 0.45) / 0.55) ** 2.5));
  skin(b, cover.rows, ...HIDE, 0.04);

  // The sides, all the way round, drawn in a little at the ground.
  const round: Point[] = [...OUTLINE.map(([z, w]): Point => [w, RIM + 0.004, z]), ...OUTLINE.map(([z, w]): Point => [-w, RIM + 0.004, z]).reverse()];
  round.push(round[0]);
  skin(b, [round, round.map(([x, , z]): Point => [x * 1.015, RIM * 0.5, z * 1.006]), round.map(([x, , z]): Point => [x * 0.97, -0.01, z * 0.985])], ...HIDE, 0.04);

  // The top folded back: up round the fold, then down over the cover to an
  // edge that dips towards the foot in the middle.
  const FOLD: [number, number][] = [[-0.02, -0.03], [-0.055, 0.004], [-0.045, 0.036], [0.01, 0.05], [0.11, 0.048], [0.22, 0.04], [0.29, 0.024], [0.31, 0.001]]; // z from the opening, and height over the cover
  skin(b, FOLD.map(([along, up], i) => Array.from({ length: ACROSS + 1 }, (_, k): Point => {
    const u = k / ACROSS * 2 - 1, back = Math.max(0, along) / 0.31, z = OPENING + along + back * (0.07 * (1 - u * u) + 0.04 * u);
    const on = cover.at(u, Math.max(OPENING, z)), loose = i > 2 && i < FOLD.length - 1 && k > 0 && k < ACROSS ? 1 : 0;
    return [on.x * 1.015, on.y + (up > 0 ? up * (1 - 0.75 * Math.abs(u) ** 6) : up) + loose * b.random(-0.004, 0.004), z + loose * b.random(-0.01, 0.01)];
  })), ...FOLDED, 0.06);

  // Sewn with thin strips of dark leather: stitches across every seam, which
  // is itself a faint crease, and over the rim.
  const stitch = (from: THREE.Vector3, to: THREE.Vector3, hex = THREAD, lift = 0.002) => {
    const run = to.clone().sub(from), g = new THREE.BoxGeometry(STITCH.thick, STITCH.thick, run.length());
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), run.normalize()));
    b.add(g.translate((from.x + to.x) / 2, (from.y + to.y) / 2 + lift, (from.z + to.z) / 2), hex, 0.1);
  };
  for (const seam of SEAMS) for (let i = 0; i + 1 < seam.length; i++) {
    const [[u0, z0], [u1, z1]] = [seam[i], seam[i + 1]], half = halfAt((z0 + z1) / 2);
    const dx = (u1 - u0) * half, dz = z1 - z0, long = Math.hypot(dx, dz), n = Math.round(long / STITCH.apart);
    const on = (t: number, off: number) => {
      const z = Math.min(FOOT, lerp(z0, z1, t) + dx / long * off), u = lerp(u0, u1, t) - dz / long * off / half;
      return cover.at(Math.min(1, Math.max(-1, u)), z);
    };
    for (let k = 0; k < n; k++) {
      stitch(on(k / n, 0), on((k + 1) / n, 0), CREASE, 0);
      const t = (k + 0.5) / n, reach = STITCH.long / 2 * b.random(0.85, 1.15);
      stitch(on(t + b.random(-0.1, 0.1) / n, -reach), on(t + b.random(-0.1, 0.1) / n, reach));
    }
  }
  for (let i = 0; i + 1 < round.length; i++) {
    const [p, q] = [round[i], round[i + 1]], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[2] - p[2]) / STITCH.rim));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, x = lerp(p[0], q[0], t), z = lerp(p[2], q[2], t);
      if (z < OPENING + 0.3) continue; // under the fold, or the lining
      // In from the edge over the cover, then down the side.
      const over = new THREE.Vector3(x * 1.006, RIM + 0.004, z * 1.003), inward = cover.at(x / halfAt(z) * 0.96, z * 0.99);
      stitch(inward, over);
      stitch(over, new THREE.Vector3(x * 1.014, RIM * 0.75, z * 1.006));
    }
  }
  return b.build().geometry;
}
