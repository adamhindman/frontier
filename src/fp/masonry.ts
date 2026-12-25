// The ancients' stonework, laid stone by stone: shared by the ruined houses you
// find (landmarkShapes.ts) and what the Aurenni still live in (homeShapes.ts,
// humbleHomes.ts), so that you can tell they're the same people's work.

import * as THREE from 'three';
import type { Builder, Point } from './modelBuilder';

// The stone is one weathered grey, so that most of a wall reads as a plain
// surface. Only here and there, in small patches, does the masonry show: there
// each stone is a shade lighter or darker than its neighbours, but still grey.
export const OLD_BASE = '#8b8882';
const SHADES = ['#827f7a', '#93908a', '#7b7974', '#99968f', '#878480', '#8f8b84'];
export const OLD_STONES = [OLD_BASE, ...SHADES];
export const OLD_PALE = '#94918a';  // dressed work: lintels, drums, caps
export const OLD_BUFF = '#87847e';  // the drum or course set among the pale, a shade off
export const OLD_DEEP = '#77746e';  // cores, troughs and plain blocks

// How much of the stonework shows its joints, and how big the patches are (m).
const SHOWING = 0.2, PATCH = 1.4;

// A stone for a spot in the model, `at` in its own metres: plain unless that
// spot falls in a patch where the masonry shows. With no spot, now and then a
// shade off. Always one draw, so the stones are laid the same either way.
export function oldStone(b: Builder, at?: Point): string {
  const t = b.random();
  const showing = at ? patchAt(at) : t < SHOWING;
  if (!showing) return OLD_BASE;
  return SHADES[Math.floor((at ? t : t / SHOWING) * SHADES.length) % SHADES.length];
}

// Smooth noise, 0 to 1, through space: above its cut, a patch.
const CUT = cutFor(SHOWING);
function patchAt([x, y, z]: Point): boolean { return noise(x / PATCH, y / PATCH, z / PATCH) > CUT; }
function hash(i: number, j: number, k: number): number {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const s = (v: number) => v * v * (3 - 2 * v), u = s(x - i), v = s(y - j), w = s(z - k);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const at = (di: number, dj: number, dk: number) => hash(i + di, j + dj, k + dk);
  return lerp(
    lerp(lerp(at(0, 0, 0), at(1, 0, 0), u), lerp(at(0, 1, 0), at(1, 1, 0), u), v),
    lerp(lerp(at(0, 0, 1), at(1, 0, 1), u), lerp(at(0, 1, 1), at(1, 1, 1), u), v), w);
}
// The level the noise is above over a share `of` of space, found by sampling.
function cutFor(of: number): number {
  const all: number[] = [];
  for (let n = 0; n < 4000; n++) all.push(noise(n * 0.731 + 0.13, n * 0.377 + 0.71, n * 0.191 + 0.37));
  all.sort((p, q) => p - q);
  return all[Math.floor(all.length * (1 - of))];
}
export const MOSS = ['#5c6b3f', '#6b7a48', '#4f5f3a'];

export interface Wall {
  long: number; thick: number; base?: number;
  top: number | ((u: number) => number);                 // a height, or by how far along from the middle
  holes?: [u0: number, u1: number, y0: number, y1: number][]; // doorways and windows
  mossy?: number;                                        // the share of broken tops grown over
  course?: [number, number]; stone?: [number, number];   // the least and most a stone is high and long
}

// A wall along x, its middle at the origin, in uneven courses. Where the top
// varies it's broken off in steps, stone by stone. For looks only: add
// collision with b.wall.
export function masonry(b: Builder, { long, thick, base = -0.5, top, holes = [], mossy = 0, course = [0.28, 0.5], stone = [0.4, 1.1] }: Wall) {
  const at = typeof top === 'number' ? () => top : top, ends = long / 2;
  const highest = typeof top === 'number' ? top : Math.max(...Array.from({ length: 41 }, (_, i) => at(-ends + i / 40 * long)));
  const edges = [...new Set(holes.flatMap(h => [h[2], h[3]]))].sort((p, q) => p - q);
  const shift = long * 3.7 + base * 5.3, aside = thick * 17; // so that walls of other sizes show other patches
  for (let y = base; y < highest - 0.08;) {
    // Courses meet the tops and bottoms of openings, and a level top.
    let h = b.random(...course);
    const edge = edges.find(e => e > y + 0.02 && e < y + h + 0.15);
    if (edge !== undefined) h = edge - y;
    if (typeof top === 'number' && y + h > top - 0.15) h = top - y;
    const mid = y + h / 2;
    const gaps = holes.filter(o => mid > o[2] && mid < o[3]).sort((p, q) => p[0] - q[0]);
    const runs: [number, number][] = [];
    let from = -ends;
    for (const [u0, u1] of gaps) { runs.push([from, u0]); from = u1; }
    runs.push([from, ends]);
    for (const [u0, u1] of runs) for (let u = u0; u < u1 - 0.02;) {
      let w = b.random(...stone);
      if (u + w > u1 - stone[0] * 0.6) w = u1 - u;
      const x = u + w / 2, reach = at(x);
      if (reach > y + h * 0.55) {
        b.add(new THREE.BoxGeometry(w - 0.02, h - 0.015, thick + b.random(-0.03, 0.06)).translate(x, mid, b.random(-0.015, 0.015)), oldStone(b, [x + shift, mid, aside]), 0.08);
        if (mossy && reach < y + h * 1.8 && b.random() < mossy) b.add(new THREE.BoxGeometry(w * b.random(0.6, 1), 0.07, thick * b.random(0.8, 1.15)).translate(x, y + h + 0.01, 0), MOSS[Math.floor(b.random(0, 3))], 0.12);
      }
      u += w;
    }
    y += h;
  }
}

// A course of stones round a circle of radius r, from height y, leaving out
// whatever `open` says is missing at an angle (0 is +z, the front).
export function ringCourse(b: Builder, { r, y, h, thick, open = () => false, stone = [0.45, 0.95] }: { r: number; y: number; h: number; thick: number; open?: (angle: number) => boolean; stone?: [number, number] }) {
  const start = b.random(0, 1), all = Math.PI * 2;
  for (let a = start; a < start + all - 0.01;) {
    let turn = b.random(...stone) / r;
    if (a + turn > start + all - stone[0] * 0.6 / r) turn = start + all - a;
    const mid = a + turn / 2;
    if (!open(Math.atan2(Math.sin(mid), Math.cos(mid))))
      b.add(new THREE.BoxGeometry(Math.max(0.1, turn * (r + thick / 2) * 1.0), h - 0.015, thick + b.random(-0.03, 0.06)).translate(0, y + h / 2, r).rotateY(mid), oldStone(b, [Math.sin(mid) * r, y + h / 2, Math.cos(mid) * r]), 0.08);
    a += turn;
  }
}

// Stones fallen from a wall, lying about (x, z).
export function fallenStones(b: Builder, x: number, z: number, count: number, spread: number, size = 1) {
  for (let i = 0; i < count; i++) {
    const a = b.random(0, Math.PI * 2), r = spread * b.random(0, 1) ** 0.6, s = size * b.random(0.28, 0.62);
    b.posed([x + Math.cos(a) * r, s * 0.18, z + Math.sin(a) * r], [b.random(-0.35, 0.35), b.random(0, 3), b.random(-0.35, 0.35)], () =>
      b.add(new THREE.BoxGeometry(s * 1.5, s * 0.8, s), oldStone(b), 0.08));
  }
}

// A round wall, from radius r0 at the foot to r1 at the top. `open` says
// what's missing, by angle (0 is +z) and height.
export function roundWall(b: Builder, { r0, r1 = r0, y0, y1, thick, course = [0.5, 0.8], stone = [0.9, 1.8], open }: {
  r0: number; r1?: number; y0: number; y1: number; thick: number; course?: [number, number]; stone?: [number, number]; open?: (angle: number, y: number) => boolean;
}) {
  for (let y = y0; y < y1 - 0.05;) {
    let h = b.random(...course);
    if (y + h > y1 - course[0] * 0.5) h = y1 - y;
    const mid = y + h / 2;
    ringCourse(b, { r: r0 + (r1 - r0) * (mid - y0) / (y1 - y0) - thick / 2, y, h, thick, stone, open: open && (a => open(a, mid)) });
    y += h;
  }
}

// A solid block of stonework: a pillar, a step or a plinth. Only its outer
// stones are drawn. `deep` carries it on down as one plain block, for footings.
export function stack(b: Builder, { x = 0, z = 0, w, d, y0, y1, course = [0.5, 0.8], stone = 1.2, deep }: {
  x?: number; z?: number; w: number; d: number; y0: number; y1: number; course?: [number, number]; stone?: number; deep?: number;
}) {
  if (deep !== undefined) b.add(new THREE.BoxGeometry(w - 0.08, y0 - deep + 0.05, d - 0.08).translate(x, (y0 + deep) / 2, z), OLD_DEEP, 0.08);
  // Where a course is cut, the joints falling between those of the one below.
  const cuts = (long: number, odd: boolean) => {
    const n = Math.max(1, Math.round(long / stone)), at = [0];
    for (let i = odd ? 0.5 : 1; i < n; i++) at.push((i + b.random(-0.12, 0.12)) / n);
    return [...at, 1].map(t => (t - 0.5) * long);
  };
  for (let y = y0, row = 0; y < y1 - 0.02; row++) {
    let h = b.random(...course);
    if (y + h > y1 - course[0] * 0.5) h = y1 - y;
    const xs = cuts(w, row % 2 === 0), zs = cuts(d, row % 2 === 1), last = y + h >= y1 - 0.02;
    for (let i = 0; i + 1 < xs.length; i++) for (let k = 0; k + 1 < zs.length; k++) {
      if (!last && i > 0 && k > 0 && i + 2 < xs.length && k + 2 < zs.length) continue;
      const proud = b.random(-0.02, 0.05), cx = x + (xs[i] + xs[i + 1]) / 2, cz = z + (zs[k] + zs[k + 1]) / 2;
      b.add(new THREE.BoxGeometry(xs[i + 1] - xs[i] + proud, h - 0.015, zs[k + 1] - zs[k] + proud).translate(cx, y + h / 2, cz), oldStone(b, [cx, y + h / 2, cz]), 0.08);
    }
    y += h;
  }
}

// A dome in courses, its springing at height y. `open` says what has fallen
// in, by angle and by how far up (radians, a quarter turn at the crown).
export function domeCourses(b: Builder, { r, y, thick, bands = 9, stone = 1.7, open = () => false }: {
  r: number; y: number; thick: number; bands?: number; stone?: number; open?: (angle: number, up: number) => boolean;
}) {
  const band = Math.PI / 2 / bands;
  for (let i = 0; i < bands; i++) {
    const up = (i + 0.5) * band, round = Math.PI * 2 * r * Math.cos(i * band), n = Math.max(5, Math.round(round / stone)), start = b.random(0, 1);
    for (let k = 0; k < n; k++) {
      const a = start + k / n * Math.PI * 2;
      if (open(Math.atan2(Math.sin(a), Math.cos(a)), up)) continue;
      b.add(new THREE.BoxGeometry(round / n * 1.01, r * band * 1.04, thick + b.random(-0.04, 0.08)).translate(0, 0, r - thick / 2).rotateX(-up).rotateY(a).translate(0, y, 0), oldStone(b, [Math.sin(a) * Math.cos(up) * r, y + Math.sin(up) * r, Math.cos(a) * Math.cos(up) * r]), 0.07);
    }
  }
}
