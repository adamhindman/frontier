// How the ruins are drawn (ruinSites.ts lays them out): the City's masonry on
// ground that isn't level, and what stands in them besides stones: statues,
// roofs, mosaics, painted walls, basins, trees. Lengths are in metres. Nothing
// here has collision of its own: that's in the layout.

import * as THREE from 'three';
import { BRONZE, DARK, IRON, TILES, TIMBER, VERDIGRIS, VERDIGRIS_DARK, type CityBuilder } from './cityKit';
import { gear } from './cityMachines';
import { effigy, leafDoor, letters, painted, sunburst } from './cityWonders';
import { writing } from './glyphs';
import { lineWidth } from './cityInscriptions';
import { pediment } from './cityHouses';
import { jar } from './homeShapes';
import { MOSS, OLD_BASE, OLD_BUFF, OLD_DEEP, OLD_PALE, fallenStones, oldStone, ringCourse } from './masonry';
import { turn, type Block } from './solids';

// A block of a layout, and how it's drawn. Left to itself, one that's round and
// slender is a column, and any other is coursed stone, bonded with its neighbours.
export interface Stone extends Block {
  as?: 'rubble' | 'slab' | 'hidden'; // hidden: only bumped into, as something else is drawn there
  rough?: boolean;                   // the broken top of a wall
  ivy?: number;                      // how likely ivy is to grow up it, 0 to 1
  paint?: { x: number; z: number; hex: string }; // the painted plaster left on its face towards (x, z)
}

// Something to be drawn at a spot, in world metres; y is the ground there unless
// given. h, in its drawing, is how high the ground is about it, from its own origin.
export interface Look {
  x: number; z: number; y?: number; rot: number;
  draw: (b: CityBuilder, h: (x: number, z: number) => number) => void;
  flat?: boolean;  // lies on the ground
  clear?: number;  // left out if a carving is nearer than this, so that it's never hidden
}

export const CLAY = '#a0654a', PLASTER = ['#93503f', '#b0904f', '#5f7f78', '#a8674a'], DADO = '#5a2f2a', MARBLE = '#b5ab94';
const BRICKS = ['#86644f', '#7d5a47', '#8f6d57', '#79604f'];
export const BRICK = BRICKS[0], TILE = '#94634c';
type Heights = (x: number, z: number) => number;

// ── Stones ────────────────────────────────────────────────────────────────────

// Where each course begins: the same at a given height all over a site, so that
// the courses of walls that meet run on from one to the next.
const COURSE = 0.62;
const courseAt = (k: number, scale: number) => (k + 0.16 * Math.sin(k * 12.9898)) * COURSE * scale;

// The stones of a block about the origin, from y0 to y1. `bond` gives how high its
// neighbours reach at either end, whose stones are laid into its own.
function coursed(b: CityBuilder, w: number, d: number, y0: number, y1: number, { bond = [-Infinity, -Infinity], rough = false, tones, at = [0, 0] }: { bond?: [number, number]; rough?: boolean; tones?: string[]; at?: [number, number] } = {}) {
  const big = Math.max(w, d), scale = big > 9 ? 1.5 : 1, stone = big > 9 ? big / 11 : tones ? 0.7 : 1.1, thin = 1.45, TOOTH = 0.26;
  const edges = [y0];
  for (let k = Math.floor(y0 / COURSE / scale); courseAt(k, scale) < y1 - 0.2; k++) if (courseAt(k, scale) > y0 + 0.2) edges.push(courseAt(k, scale));
  edges.push(y1);
  const cuts = (long: number, odd: boolean, from = 0, to = 0) => {
    const n = Math.max(1, Math.round(long / stone)), out = [-long / 2 + from], shift = odd && !from && !to && n > 1 ? 0.5 : 0;
    for (let i = 1 - shift; i < n; i++) out.push(-long / 2 + (i + b.random(-0.1, 0.1)) * long / n + (from + to) / 2);
    return [...out, long / 2 + to];
  };
  for (let r = 0; r + 1 < edges.length; r++) {
    const y = edges[r], h = edges[r + 1] - y, mid = y + h / 2, last = r + 2 === edges.length, odd = Math.round(mid / COURSE / scale) % 2 !== 0;
    const xs = w < 0.9 ? [-w / 2, w / 2] : cuts(w, odd, odd && bond[0] > mid ? TOOTH : 0, odd && bond[1] > mid ? TOOTH : 0), zs = d < thin ? [-d / 2, d / 2] : cuts(d, !odd);
    for (let i = 0; i + 1 < xs.length; i++) for (let k = 0; k + 1 < zs.length; k++) {
      if (!last && i > 0 && k > 0 && i + 2 < xs.length && k + 2 < zs.length) continue; // inside, never seen
      const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[k] + zs[k + 1]) / 2, proud = b.random(-0.02, 0.04), high = last && rough ? h * b.random(0.65, 1) : h;
      b.add(new THREE.BoxGeometry(Math.max(0.08, xs[i + 1] - xs[i] - 0.02), high - 0.015, zs[k + 1] - zs[k] + proud).translate(cx, y + high / 2, cz), tones ? b.pick(tones) : oldStone(b, [cx + at[0], mid, cz + at[1]]), 0.08);
      if (!last || !rough) continue;
      const roll = b.random(), wide = xs[i + 1] - xs[i];
      if (roll < 0.3) b.add(new THREE.BoxGeometry(wide * b.random(0.6, 1), 0.07, (zs[k + 1] - zs[k]) * b.random(0.8, 1.12)).translate(cx, y + high + 0.01, cz), b.pick(MOSS), 0.12);
      else if (roll < 0.5) b.add(new THREE.BoxGeometry(wide * b.random(0.4, 0.75), b.random(0.14, 0.3), (zs[k + 1] - zs[k]) * 0.92).translate(cx, y + high + 0.08, cz), OLD_BUFF, 0.08);
    }
  }
}

// A block as it's drawn: turned so that the wall it's part of, or its longer
// side, runs along its own x, with how high the blocks either end of it reach.
export interface Laid { s: Stone; bond: [number, number] }
export function arranged(stones: Stone[]): Laid[] {
  const isCoursed = (s: Stone) => !s.round && !s.as && !s.top, walls = stones.filter(isCoursed);
  return stones.map(a => {
    const none: [number, number] = [-Infinity, -Infinity];
    if (!isCoursed(a)) return { s: a, bond: none };
    const x: [number, number] = [...none], z: [number, number] = [...none], far = a.w + a.d;
    for (const o of walls) {
      if (o === a || Math.abs(o.x - a.x) + Math.abs(o.z - a.z) > far + o.w + o.d || Math.abs(Math.sin(o.rot - a.rot)) > 1e-4) continue;
      const [lx, lz] = turn(o.x - a.x, o.z - a.z, -a.rot);
      if (Math.abs(lz) < 0.05 && Math.abs(o.d - a.d) < 0.02 && Math.abs(Math.abs(lx) - (a.w + o.w) / 2) < 0.12) x[lx > 0 ? 1 : 0] = Math.max(x[lx > 0 ? 1 : 0], o.y1);
      if (Math.abs(lx) < 0.05 && Math.abs(o.w - a.w) < 0.02 && Math.abs(Math.abs(lz) - (a.d + o.d) / 2) < 0.12) z[lz > 0 ? 0 : 1] = Math.max(z[lz > 0 ? 0 : 1], o.y1);
    }
    const along = Math.max(...x) > -Infinity, turned = !along && (Math.max(...z) > -Infinity || a.d > a.w);
    return turned ? { s: { ...a, rot: a.rot + Math.PI / 2, w: a.d, d: a.w }, bond: z } : { s: a, bond: x };
  });
}

// Draws a block at the origin, its heights from the site's own `level`. foot is
// how far down it can be seen, isClear whether ivy may grow on a face, and `at`
// where in the site it is, for the patches in the stone.
export function drawStone(b: CityBuilder, { s, bond }: Laid, foot: number, level: number, isClear: (side: 1 | -1) => boolean, at: [number, number]) {
  const y0 = s.y0 - level, y1 = s.y1 - level;
  if (s.as === 'hidden') return;
  const { w, d } = s, from = Math.max(y0, foot), h = y1 - from;
  if (h <= 0.02) return;
  if (s.as === 'rubble') {
    const thick = Math.max(0.18, y1 - foot);
    b.posed([0, y1 - thick / 2, 0], [b.random(-0.16, 0.16), 0, b.random(-0.16, 0.16)], () => {
      const hex = s.tint ?? oldStone(b);
      if (s.tint || b.random() < 0.6) b.add(new THREE.BoxGeometry(w, thick, d), hex, 0.08);
      else b.rock(0, 0, 0, w * 0.56, thick * 0.62, d * 0.6, hex, 0.18);
    });
    if (!s.tint && b.random() < 0.12) b.add(new THREE.BoxGeometry(w * 0.7, 0.05, d * 0.7).translate(0, y1 + 0.01, 0), b.pick(MOSS), 0.12);
    return;
  }
  if (s.top === 'ridge' && s.tint === TILE) { b.posed([0, from, 0], [0, Math.PI / 2, 0], () => gabled(b, d, w, h)); return; }
  if (s.top === 'point' && s.tint === TILE) { hipped(b, w, from, h); return; }
  if (s.top) {
    const g = s.round ? new THREE.CylinderGeometry(0, w * 0.54, h, 18).toNonIndexed() : new THREE.BoxGeometry(w, h, d).toNonIndexed(), p = g.getAttribute('position');
    if (!s.round) for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, s.top === 'point' ? 0 : p.getX(i), p.getY(i), 0);
    g.computeVertexNormals();
    b.add(g.translate(0, from + h / 2, 0), s.tint ?? OLD_PALE, 0.08);
    return;
  }
  if (s.round) {
    if (s.tint) { b.drum(0, from, 0, w * 0.54, w * 0.46, h, s.tint, w > 2 ? 20 : 10); return; }
    if (w > 1.45) { // a well-head, or the drum of a tomb
      for (let k = 0, n = Math.max(1, Math.round(h / 0.7)); k < n; k++) ringCourse(b, { r: w / 2 - 0.25, y: from + k * h / n, h: h / n, thick: 0.5, stone: [0.7, 1.2] });
      b.drum(0, from, 0, w / 2 - 0.3, w / 2 - 0.3, h - 0.06, w < 2.6 ? DARK : OLD_DEEP, 16);
      return;
    }
    if (h < 0.8) { // one drum of a column, lying where it rolled
      b.posed([0, from + h / 2, 0], [b.random(-0.1, 0.1), 0, b.random(-0.1, 0.1)], () => b.drum(0, -h / 2, 0, w * 0.5, w * 0.48, h, b.random() < 0.5 ? OLD_PALE : OLD_BUFF, 12));
      return;
    }
    const r = w * 0.45, whole = h > 2.6, tall = whole ? h - r * 0.7 : h * 1.8;
    b.column(0, 0, tall, { r, y: from, left: whole ? tall : h });
    return;
  }
  if (s.tint) {
    if (s.tint === BRICK && Math.max(w, d) > 0.6) coursed(b, w, d, from, y1, { tones: BRICKS }); else b.box(0, from, 0, w, h, d, s.tint, false);
    return;
  }
  if (s.as === 'slab') { // a step or a lintel: dressed stones on top, plain below
    const top = Math.min(h, 0.5), n = Math.max(1, Math.round(Math.max(w, d) / 1.6)), long = w > d;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n - 0.5;
      b.add(new THREE.BoxGeometry((long ? w / n : w) - 0.012, top, (long ? d : d / n) - 0.012).translate(long ? u * w : 0, y1 - top / 2, long ? 0 : u * d), b.random() < 0.3 ? OLD_BUFF : b.random() < 0.3 ? OLD_PALE : OLD_BASE, 0.06);
    }
    if (h > top) b.add(new THREE.BoxGeometry(w - 0.04, h - top, d - 0.04).translate(0, from + (h - top) / 2, 0), OLD_BASE, 0.05);
    return;
  }
  coursed(b, w, d, from, y1, { bond: [bond[0] - level, bond[1] - level], rough: s.rough, at });
  // Rubble in the middle of the wall, where it meets the next block, or you'd see daylight between them.
  const core = Math.min(y1, bond[1] - level) - (s.rough ? 0.9 : 0.12) - from;
  if (core > 0.1) b.box(w / 2, from, 0, 0.3, core, d * 0.6, OLD_DEEP, false);
  const inner = !s.paint ? 0 : turn(s.paint.x - s.x, s.paint.z - s.z, -s.rot)[1] > 0 ? 1 : -1;
  if (s.paint && inner) {
    // Kept short of a wall's own ends, or at corners it would show outside through the joints of the next.
    const [u0, u1] = bond.map(top => top > -Infinity ? 0.05 : Math.min(d + 0.04, w * 0.3));
    b.posed([(u0 - u1) / 2, 0, 0], [0, 0, 0], () => plaster(b, inner, w - u0 - u1, d, from, y1, s.paint!.hex));
  }
  if (s.ivy && w > 1.2 && h > 1.2) for (const side of [1, -1] as const) {
    if (inner === side || b.random() > s.ivy || !isClear(side)) continue;
    b.posed([0, from + 0.2, 0], [0, 0, 0], () => b.ivy(b.random(-0.3, 0.3), side * (d / 2 + 0.05), Math.min(w * 1.3, 3.2), Math.min(h, 9) * b.random(0.5, 1), side));
  }
}

// What's left of the paint on a wall: a dark band along its foot, and a colour above.
function plaster(b: CityBuilder, s: 1 | -1, w: number, d: number, from: number, y1: number, hex: string) {
  const n = Math.max(1, Math.round(w / 0.42)), wide = w / n, z = s * (d / 2 + 0.035), foot = from + 0.3;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * wide - w / 2;
    if (b.random() < 0.8) b.box(x, foot, z, wide, Math.min(0.75, y1 - foot - 0.1) * b.random(0.75, 1), 0.05, DADO, false);
    const top = foot + 0.82 + (y1 - foot - 1) * b.random(0.35, 0.95);
    if (top > foot + 1.05 && b.random() < 0.78) b.box(x, foot + 0.82, z, wide, top - foot - 0.82, 0.05, hex, false).box(x, foot + 0.75, z, wide, 0.07, 0.055, MARBLE, false);
  }
}

// ── Roofs ─────────────────────────────────────────────────────────────────────

// Tiled, w across and d along its ridge, which runs along z; the eaves at the
// origin. `keeps` says where it still holds.
export function gabled(b: CityBuilder, w: number, d: number, rise: number, keeps: (x: number, z: number) => boolean = () => true) {
  const half = w / 2, rows = Math.max(3, Math.round(Math.hypot(half, rise) / 0.55)), pieces = Math.max(2, Math.round(d / 0.85)), tilt = Math.atan2(rise, half);
  for (const s of [-1, 1]) for (let i = 0; i < rows; i++) for (let k = 0; k < pieces; k++) {
    const t = (i + 0.5) / rows, x = s * half * (1 - t), z = -d / 2 + (k + 0.5) * d / pieces;
    if (!keeps(x, z) || b.random() < 0.05) continue;
    b.add(new THREE.BoxGeometry(Math.hypot(half, rise) / rows * 1.12, 0.09, d / pieces * 0.98).rotateZ(-s * tilt).translate(x, rise * t + 0.06 + b.random(0, 0.04), z), b.pick(TILES), 0.09);
  }
  for (let z = -d / 2 + 0.5; z < d / 2; z += 1.3) for (const s of [-1, 1]) {
    const reach = keeps(s * half * 0.4, z) ? 1 : keeps(s * half * 0.8, z) ? b.random(0.35, 0.7) : 0;
    if (reach) b.timber([s * half * 0.98, -0.05, z], [s * half * (1 - reach), rise * reach - 0.06, z], 0.07);
  }
}

// Tiled up to a point over a square.
function hipped(b: CityBuilder, w: number, y: number, rise: number) {
  const half = w / 2, rows = Math.max(3, Math.round(Math.hypot(half, rise) / 0.5)), tilt = Math.atan2(rise, half);
  for (let side = 0; side < 4; side++) b.posed([0, y, 0], [0, side * Math.PI / 2, 0], () => {
    for (let i = 0; i < rows; i++) {
      const t = (i + 0.5) / rows, wide = w * (1 - i / rows), n = Math.max(1, Math.round(wide / 0.7));
      for (let k = 0; k < n; k++) if (b.random() > 0.04) b.add(new THREE.BoxGeometry(wide / n * 0.98, 0.09, Math.hypot(half, rise) / rows * 1.15).rotateX(tilt).translate((k + 0.5) * wide / n - wide / 2, rise * t + b.random(0, 0.03), half * (1 - t)), b.pick(TILES), 0.09);
    }
  });
  b.rock(0, y + rise + 0.05, 0, 0.22, 0.3, 0.22, OLD_PALE, 0.05);
}

// A house's gable end over a wall w wide.
export function gableEnd(b: CityBuilder, w: number, rise: number) {
  for (let y = 0; y < rise - 0.2; y += 0.42) {
    const wide = w * (1 - (y + 0.21) / rise), n = Math.max(1, Math.round(wide / 0.9));
    for (let i = 0; i < n; i++) b.add(new THREE.BoxGeometry(wide / n - 0.015, 0.405, 0.55).translate((i + 0.5) * wide / n - wide / 2, y + 0.21, 0), oldStone(b), 0.08);
  }
}

// ── Floors ────────────────────────────────────────────────────────────────────

// Paving over ground as it lies, w by d, with stones gone here and there, and more
// of them the further it's `worn`, 0 to 1.
export function paving(b: CityBuilder, w: number, d: number, h: Heights, worn = 0.25) {
  const E = 0.6;
  for (let z = -d / 2; z < d / 2 - 0.3; z += 1.25) for (let x = -w / 2; x < w / 2 - 0.3;) {
    const wide = Math.min(b.random(1, 1.8), w / 2 - x), cx = x + wide / 2, cz = z + 0.62;
    x += wide;
    if (b.random() < 0.08 + worn * (0.55 + 0.75 * Math.sin(cx * 0.41 + 1.7 * Math.sin(cz * 0.27)) * Math.cos(cz * 0.33 - cx * 0.11))) continue;
    b.posed([cx, h(cx, cz) - 0.04, cz], [-Math.atan2(h(cx, cz + E) - h(cx, cz - E), E * 2), 0, Math.atan2(h(cx + E, cz) - h(cx - E, cz), E * 2)], () =>
      b.add(new THREE.BoxGeometry(wide - 0.05, 0.2, 1.19).translate(0, b.random(-0.02, 0.015), 0), oldStone(b, [cx, 0, cz]), 0.08));
  }
}

const SEA = '#5b7f86', RED = '#84574a', NIGHT = '#565b5c', GOLD = '#a68a55';
export type Design = 'star' | 'sun' | 'sea';
// A mosaic floor: small stones in a pattern, with patches gone. `within` says what
// floor there is for it.
export function mosaic(b: CityBuilder, w: number, d: number, design: Design, within: (x: number, z: number) => boolean = () => true) {
  const S = 0.24, nx = Math.floor(w / S / 2), nz = Math.floor(d / S / 2), sets = new Map<string, number[]>(), bald = b.random(0, 6), R = Math.min(nx, nz);
  const tint = (i: number, k: number): string => {
    const edge = Math.min(nx - Math.abs(i), nz - Math.abs(k)), r = Math.hypot(i, k) / R, a = Math.atan2(i, k);
    if (edge < 1) return NIGHT;
    if (edge < 2) return MARBLE;
    if (edge < 3) return (i + k) % 2 ? RED : MARBLE;
    if (design === 'sea') { // waves, and fish in them
      const row = Math.floor((k + 200) / 6), u = i + (row % 2) * 5, fx = ((u % 15) + 15) % 15 - 7, fz = (k + 200) % 6 - 2.5;
      if (Math.abs(fx) < 4 && Math.abs(fz) < 1.7 * (1 - Math.abs(fx) / 5) + (fx < -2.5 ? 1.2 : 0)) return row % 3 ? GOLD : RED;
      return Math.sin(i * 0.7 + k * 1.1) > 0.55 ? MARBLE : (i + k * 2) % 7 ? SEA : '#4c6c74';
    }
    if (r > 0.86) return (i * 3 + k) % 4 ? MARBLE : GOLD;
    if (r > 0.78) return NIGHT;
    if (design === 'sun') return r < 0.24 ? GOLD : r < 0.3 ? RED : Math.cos(a * 12) > 0.1 + r * 0.9 - 0.3 ? GOLD : r > 0.68 ? RED : SEA;
    return r < 0.12 ? GOLD : Math.abs(Math.cos(a * 4)) > 0.35 + r * 0.75 ? (r < 0.4 ? RED : NIGHT) : r > 0.62 ? RED : MARBLE;
  };
  for (let i = -nx; i <= nx; i++) for (let k = -nz; k <= nz; k++) {
    const x = i * S, z = k * S;
    if (!within(x, z)) continue;
    const lost = 0.5 + 0.5 * Math.sin(x * 1.3 + bald + 1.4 * Math.sin(z * 0.9)) * Math.cos(z * 1.1 - bald);
    if (b.random() < (lost > 0.86 ? 0.95 : 0.04)) continue;
    const hex = tint(i, k), e = S / 2 - 0.008;
    let set = sets.get(hex);
    if (!set) sets.set(hex, set = []);
    set.push(x - e, 0, z - e, x - e, 0, z + e, x + e, 0, z + e, x - e, 0, z - e, x + e, 0, z + e, x + e, 0, z - e);
  }
  for (const [hex, p] of sets) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    b.add(g, hex, 0.07);
  }
}

// ── What stands in them ───────────────────────────────────────────────────────

export type State = 'whole' | 'headless' | 'shins';
// A statue on a plinth `foot` high, with a name cut on it.
export function statue(b: CityBuilder, H: number, state: State, foot: number, name = '') {
  const w = H * 0.38;
  coursed(b, w * 0.94, w * 0.94, -0.6, foot - 0.18);
  b.box(0, foot - 0.18, 0, w * 1.08, 0.18, w * 1.08, OLD_PALE, false);
  if (name && foot > 0.8) {
    const high = Math.min(0.2, w * 0.78 / lineWidth(name, 1));
    b.box(0, foot * 0.35, w * 0.47, w * 0.86, foot * 0.4, 0.1, OLD_PALE, false).posed([0, foot * 0.55, w * 0.47 + 0.05], [0, 0, 0], () => letters(b, name, high));
  }
  b.posed([0, foot, 0], [0, 0, 0], () => effigy(b, H, state));
  if (state === 'headless') b.rock(w * 0.75, 0.15, w * 0.8, H * 0.072, H * 0.07, H * 0.085, OLD_PALE, 0.06, 2);
  if (b.random() < 0.4) b.posed([0, foot, 0], [0, 0, 0], () => b.creeper(-H * 0.12, 0.1, w * 0.52, Math.min(foot, 1.4)));
}

// A round basin r across the middle, its water gone green, and what fed it.
export function basin(b: CityBuilder, r: number, y = 0) {
  ringCourse(b, { r: r - 0.25, y: y - 1.2, h: 1.7, thick: 0.5, stone: [0.9, 1.5] }); ringCourse(b, { r: r - 0.25, y: y + 0.5, h: 0.14, thick: 0.7, stone: [0.9, 1.5] });
  b.drum(0, y - 1, 0, r - 0.4, r - 0.4, 1.35, '#46564d', 20).drum(0, y, 0, 0.5, 0.34, 1.6, OLD_BUFF, 12);
  b.posed([0.1, y + 1.55, 0], [0.09, 0, -0.14], () => b.drum(0, 0, 0, 0.3, 1.05, 0.34, OLD_PALE, 14));
  lilies(b, r * 0.8, r * 0.8, y + 0.36, Math.round(r * 4), 0.7);
}
export function lilies(b: CityBuilder, hw: number, hd: number, y: number, count: number, hole = 0) {
  for (let i = 0; i < count; i++) {
    const x = b.random(-hw, hw), z = b.random(-hd, hd), r = b.random(0.12, 0.24);
    if (Math.hypot(x, z) < hole || (hole && Math.hypot(x, z) > hw)) continue;
    b.drum(x, y, z, r, r, 0.02, '#6f8f3c', 7);
    if (b.random() < 0.25) b.blob(x, y + 0.08, z, 0.08, 0.07, '#d9c3c8');
  }
}

// Their emblem over a gate, its name in their letters, on whichever faces look along z.
export function overGate(b: CityBuilder, name: string, w: number, h: number, deep: number, crowned: boolean) {
  const high = Math.min(0.46, (w - 0.6) / lineWidth(name || 'x', 1));
  for (const s of [0, Math.PI]) b.posed([0, h / 2, 0], [0, s, 0], () => b.posed([0, 0, deep / 2 + 0.05], [0, 0, 0], () => letters(b, name, high)));
  if (crowned) b.posed([0, h + 0.45, 0], [0, 0, 0], () => pediment(b, w - 0.5, 0, 0, 1.25));
  else b.creeper(w * 0.3, h, deep / 2 + 0.12, 1.8);
}
export function emblem(b: CityBuilder, r: number) { sunburst(b, 0, 0, 0, r); }

// A bronze door off its hinges, flat on the ground.
export function fallenDoor(b: CityBuilder) { b.posed([0, 0.16, 0], [-Math.PI / 2, 0, 0], () => b.set(1.1, -1.9, 0, 0, () => leafDoor(b), 0.48)); }

// A shop's counter, sockets worn in its top for jars.
export function counter(b: CityBuilder, long: number) {
  coursed(b, long, 0.8, -0.5, 0.88);
  b.box(0, 0.88, 0, long + 0.15, 0.13, 0.95, OLD_PALE, false);
  for (let x = -long / 2 + 0.5; x < long / 2 - 0.3; x += 0.85) { b.drum(x, 0.99, 0, 0.24, 0.24, 0.05, DARK, 10); if (b.random() < 0.45) jar(b, x, 0.9, 0, b.random(0.6, 0.85), CLAY); }
}
export function jars(b: CityBuilder, count: number, spread: number, h: Heights) {
  for (let i = 0; i < count; i++) {
    const x = b.random(-spread, spread), z = b.random(-spread, spread), size = b.random(0.6, 1.15);
    if (b.random() < 0.7) jar(b, x, h(x, z), z, size, b.random() < 0.5 ? CLAY : '#8d5b45');
    else b.posed([x, h(x, z) + size * 0.2, z], [Math.PI / 2, b.random(0, 6), 0], () => jar(b, 0, -size * 0.4, 0, size, CLAY));
  }
}
// A stone table with cups still on it.
export function table(b: CityBuilder) {
  b.box(0, 0.68, 0, 1.9, 0.12, 0.95, OLD_BUFF, false);
  for (const s of [-1, 1]) b.box(s * 0.6, -0.3, 0, 0.3, 0.98, 0.6, OLD_BASE, false);
  for (const [x, z] of [[-0.6, 0.25], [0.1, 0.28], [0.65, 0.2], [-0.3, -0.27]]) b.drum(x, 0.8, z, 0.07, 0.13, 0.05, CLAY, 9);
  jar(b, 0.3, 0.8, -0.15, 0.4, CLAY);
}
export function bench(b: CityBuilder) { b.box(0, 0.42, 0, 2.2, 0.16, 0.65, OLD_PALE, false); for (const s of [-1, 1]) b.box(s * 0.75, -0.3, 0, 0.32, 0.72, 0.55, OLD_BUFF, false); }

// An engine of war, its arms sprung: it threw bolts along z.
export function ballista(b: CityBuilder) {
  for (const s of [-1, 1]) {
    b.timber([s * 0.75, 0, -1], [s * 0.2, 1.05, 0], 0.09).timber([s * 0.75, 0, 0.9], [s * 0.2, 1.05, 0.2], 0.09);
    b.box(s * 0.42, 1.05, 0.7, 0.16, 0.95, 0.24, TIMBER, false).drum(s * 0.62, 1.05, 0.7, 0.13, 0.13, 0.95, BRONZE, 9);
    b.timber([s * 0.62, 1.5, 0.7], [s * 1.75, 1.45, s > 0 ? 0.15 : 1.1], 0.06);
  }
  b.box(0, 1.05, 0.7, 1.5, 0.14, 0.34, TIMBER, false).box(0, 1.95, 0.7, 1.5, 0.12, 0.34, TIMBER, false);
  b.posed([0, 1.2, -0.3], [0.1, 0, 0], () => b.box(0, 0, 0, 0.24, 0.16, 3.4, TIMBER, false).box(0, 0.16, 0, 0.1, 0.04, 3.2, VERDIGRIS, false));
  b.drum(0, 1.02, -1.75, 0.2, 0.2, 0.3, IRON, 8);
  for (let i = 0; i < 4; i++) b.timber([1.6 + i * 0.16, 0.08, -1.2], [1.5 + i * 0.2, 0.08, 0.5], 0.035);
}

// A crane of two legs, with a statue on its back beneath that was never raised.
export function crane(b: CityBuilder) {
  for (const s of [-1, 1]) b.timber([s * 1.9, -0.2, 0], [s * 0.12, 6.2, 1], 0.14);
  b.timber([0, -0.2, -3.6], [0, 6, 0.95], 0.1).timber([-1.35, 1.7, 0.28], [1.35, 1.7, 0.28], 0.12);
  b.posed([-0.5, 1.7, 0.28], [0, 0, Math.PI / 2], () => b.drum(0, -0.9, 0, 0.26, 0.26, 0.8, TIMBER, 9));
  b.timber([0, 6.1, 1], [0, 3, 1.05], 0.025).drum(0, 5.7, 1, 0.2, 0.2, 0.18, BRONZE, 9);
  b.posed([0, 2.8, 1.05], [Math.PI / 2, 0, 0], () => b.add(new THREE.TorusGeometry(0.14, 0.04, 5, 10), IRON));
  b.posed([-0.4, 0.62, 3.4], [-Math.PI / 2, 0, 0.12], () => { effigy(b, 3.6, 'whole'); b.box(0, -0.35, 0, 1.5, 0.4, 1, OLD_BUFF, false); });
  for (const z of [0.9, 2.6]) b.box(-0.4, -0.2, z, 1.7, 0.42, 0.3, TIMBER, false);
  fallenStones(b, 0.8, 3, 14, 2.2, 0.5);
}

// A toothed wheel of bronze, fallen against whatever's behind it.
export function lostGear(b: CityBuilder, r: number) { b.posed([0, r * 0.72, 0], [-1.1, 0, 0.1], () => gear(b, r, 0.24, 18, VERDIGRIS_DARK)); }

// ── The inscriptions ──────────────────────────────────────────────────────────

// Brushed straight onto the stone in white, as by the City's north gate but smaller,
// about the origin, on a face looking along z. Each seed gives its own words.
export function inscription(b: CityBuilder, seed: string, w: number, h: number) {
  const scale = 0.4, big = { w: w / scale, h: h / scale };
  painted(b, { ...big, cut: writing(seed, big.w - 0.25, big.h) }, 0.04, scale); // clear of plaster, too
}
