// What a Brennoi village is made of besides its houses: the great oak hung with
// arms, the ways in, what the great bell hangs from, and where each trade is
// followed. Each is drawn at the origin with its front on +z, with room as
// given in brennoiPlan.ts, and works out its own chance details from its builder.

import * as THREE from 'three';
import { beam, jar, roof } from './homeShapes';
import { hearth } from './humbleHomes';
import { Builder, SEASON, type Point } from './modelBuilder';
import { bell, charcoalMound, feltLine, helmet, helmetLamp, logHive, pen, shield, type Army } from './villageProps';
import { bough } from './woodland';
import type { BrennoiPlan, Trade } from './brennoiPlan';
import { GATE_LONG } from './brennoiPlan';

const LOG = ['#6b4f36', '#5f4630', '#755a3e'], BARK = '#5f4a35', DARK = '#3f2f22', CARVED = '#a0713f', PALE = '#c69a63', IRON = '#34302d', ROPE = '#c9b98f', GREY = '#857a68', OLD = '#746a59', MOSS = '#5c7036', STONE = '#7d7b6c';
const FLOWERS = ['#e8b14a', '#d9c9ea', '#e8e4d6', '#d98a94'];

// ── The oak ──────────────────────────────────────────────────────────────────

const STAIR = { from: 1, step: 0.21, treads: 24, rise: 0.3 }; // round the oak: angles from +z, towards +x
export const LOFT = { y: 7.4, from: 5.93, to: 8.3 };
const LEAVES = [['#567a35', '#64893e', '#4d7030', '#6f9145'], ['#7a8a3a', '#8a9645', '#6f7d34', '#989a48'], ['#466b3a', '#3d5f33', '#547a45', '#4a6f3c']];

// Its girth at each height.
const GIRTH: [number, number][] = [[-0.6, 3.3], [0.4, 2.55], [1.8, 2.1], [5, 1.92], [8.5, 1.85], [11.5, 1.45]];
const girth = (y: number) => { const i = Math.max(1, GIRTH.findIndex(([h]) => h >= y)), [a, ra] = GIRTH[i - 1], [c, rc] = GIRTH[i]; return ra + (rc - ra) * (y - a) / (c - a); };
const round = (a: number, r: number) => [Math.sin(a) * r, Math.cos(a) * r] as const;

function sword(b: Builder, at: Point, facing: number, roll: number) {
  b.posed(at, [0, facing, roll], () => b.box(0, -0.75, 0, 0.07, 0.8, 0.02, '#8d8f8c', false).box(0, 0.05, 0, 0.3, 0.05, 0.05, '#b39a5e', false).limb([[0, 0.1, 0], [0, 0.28, 0]], [0.022, 0.026], DARK, 5));
}

export function oak(b: Builder, { loft, leaves }: Pick<BrennoiPlan['oak'], 'loft' | 'leaves'>) {
  const green = LEAVES[leaves], on = (a: number, y: number, out = 0.2): Point => { const [x, z] = round(a, girth(y) + out); return [x, y, z]; };
  b.limb(GIRTH.map(([y, r]): Point => [Math.sin(y * 0.4) * 0.12, y, 0]), GIRTH.map(g => g[1]), BARK, 16, 0.1);
  for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; const low = (i * 7 % 11) * 0.22; bough(b, [0.2, 2 + low, 5 + low, 9].map((y): Point => { const t = a + Math.sin(y * 0.6 + i) * 0.07, r = girth(y); return [Math.sin(t) * r, y, Math.cos(t) * r]; }), [0.17, 0.13, 0.12, 0.1], i % 2 ? '#54412e' : '#69533c', 4); } // its furrowed bark
  for (let i = 0; i < 10; i++) {
    const a = (i + (loft ? 0 : 0.5)) / 10 * Math.PI * 2 + b.random(-0.1, 0.1), out = b.random(4.2, 5.8);
    bough(b, [[2.0, 0.75], [2.9, 0.32], [out * 0.8, 0.08], [out, -0.25]].map(([r, y]): Point => [Math.sin(a + r * 0.04) * r, y, Math.cos(a + r * 0.04) * r]), [0.75, 0.46, 0.27, 0.1], BARK, 7);
  }
  const crown = (x: number, y: number, z: number, r: number, h: number) => b.during(SEASON.leafy, () => b.add(new THREE.IcosahedronGeometry(1, 1).rotateY(x + z).scale(r, h, r).translate(x, y, z), green[Math.floor(b.random(0, 4))], 0.16));
  const twigs = new Builder('oak twigs'); // what its leaves hide, seen in winter; drawn apart, so that nothing else here is changed by it
  for (let i = 0; i < 9; i++) { // the first bough is the one for a swing
    const a = -Math.PI / 2 + (i + (i ? b.random(-0.2, 0.2) : 0)) / 9 * Math.PI * 2, out = i ? b.random(6.2, 8) : 8.6, up = i ? b.random(12.8, 14.5) : 11.4, [s, c] = [Math.sin(a), Math.cos(a)];
    bough(b, [[s, 9.4 + (i % 3) * 0.7, c], [s * out * 0.5, (9.4 + up) / 2 + 0.5, c * out * 0.5], [s * out, up, c * out]], [0.75, 0.48, 0.24], BARK, 7);
    // Each bough forks on towards the tip, and up.
    const tip: Point = [s * out, up, c * out], half: Point = [s * out * 0.5, (9.4 + up) / 2 + 0.5, c * out * 0.5];
    for (const [turned, far, rise] of [[0.22, 3.2, 1.6], [-0.2, 2.6, 2.6]]) bough(twigs, [tip, [Math.sin(a + turned) * (out + far), up + rise, Math.cos(a + turned) * (out + far)]], [0.2, 0.03], BARK, 4);
    for (const [turned, far, rise] of [[0.3, 2.4, 5.4], [-0.35, 1.2, 6.8]]) bough(twigs, [half, [Math.sin(a + turned) * (out * 0.5 + far), half[1] + rise, Math.cos(a + turned) * (out * 0.5 + far)]], [0.26, 0.04], BARK, 4);
    crown(s * (out + 1.4), up + 1.3, c * (out + 1.4), b.random(2.9, 3.6), b.random(1.9, 2.4));
    crown(Math.sin(a + 0.35) * out * 0.75, up + 3, Math.cos(a + 0.35) * out * 0.75, b.random(3, 3.8), 2.4);
    // Where there's no loft, the boughs themselves are hung with arms and bells.
    if (loft || !i) continue;
    for (const t of [0.6, 0.8]) {
      const x = s * out * t, z = c * out * t, y = (9.4 + up) / 2 + 0.5 + (up - 9.4) * (t - 0.5), low = b.random(4.6, 7.2);
      beam(b, [x, y, z], [x, low, z], 0.014, ROPE, 3);
      if (t > 0.7) { shield(b, [x, low - 0.5, z], a, i % 2 ? 'riders' : 'empire', b.random(0.85, 1.05)); shield(b, [x, low - 0.5, z], a + Math.PI, i % 2 ? 'riders' : 'empire', 0.9); }
      else if (i % 2) sword(b, [x, low - 0.28, z], a, 0);
      else bell(b, x, low, z, 0.1, b.random(0.14, 0.2));
    }
  }
  b.during(SEASON.bare, () => b.addColored(twigs.build().geometry));
  for (let i = 0; i < 5; i++) crown(Math.sin(i * 1.26) * 3, 18.6 + (i % 2), Math.cos(i * 1.26) * 3, 3.7, 2.8);
  crown(0, 20.6, 0, 3.4, 2.3);
  b.solid.push({ x: 0, z: 0, w: 4.2, d: 4.2, round: true, y0: -1, y1: 12 });

  const first: Army = b.random() < 0.5 ? 'empire' : 'riders', other: Army = first === 'empire' ? 'riders' : 'empire';
  const hang = (a: number, y: number, army: number, s: number) => shield(b, on(a, y), a, army ? other : first, s, b.random(-0.25, 0.25));
  if (!loft) {
    // Shields from the ground up, all the way round, and a hollow with a lamp that's never let go out.
    for (let row = 0; row < 4; row++) for (let i = 0; i < 8; i++) { const a = 0.5 + (i + (row % 2) / 2) / 8 * 5.6 + b.random(-0.08, 0.08); if (b.random() < 0.85) hang(a, 1.9 + row * 1.3 + b.random(-0.15, 0.15), (i + row) % 2, b.random(0.88, 1.1)); else sword(b, on(a, 2.2 + row * 1.3), a, b.random(-0.2, 0.2)); }
    b.posed([0, 1.75, girth(1.5) - 0.02], [-0.12, 0, 0], () => b.add(new THREE.SphereGeometry(1, 12, 10).scale(0.62, 1.15, 0.28), '#1d1611', 0.05));
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; b.rock(Math.cos(a) * 0.72, 1.75 + Math.sin(a) * 1.25, girth(1.5 + Math.sin(a)) + 0.08, 0.2, 0.22, 0.16, i % 2 ? '#69533c' : '#54412e', 0.15, 0); }
    helmetLamp(b, 0, 2.45, girth(1.5) + 0.22, first);
    for (let i = 0; i < 10; i++) b.rock(b.random(-0.8, 0.8), 0.25, girth(0.4) + b.random(0.2, 0.7), 0.07, 0.06, 0.07, FLOWERS[i % 4], 0, 0); // left there by whoever passes
    return;
  }

  // The shields, reaching up round it above the stair, with swords between.
  const arms: [number, number, number, number][] = [
    [-0.28, 2.3, 0, 1.1], [0.28, 2.0, 1, 1.05], [0.75, 2.5, 0, 0.95], [0.0, 3.6, 1, 1.05], [0.55, 3.7, 0, 1.1], [-0.5, 3.6, 1, 0.95], [0.28, 4.85, 0, 0.95], [0.85, 4.8, 1, 0.95],
    [-0.25, 4.95, 0, 0.9], [1.3, 3.6, 0, 1], [1.9, 4.6, 1, 1.1], [2.5, 5.3, 0, 1.05], [3.1, 6.2, 1, 1], [3.75, 7, 0, 1], [4.4, 7.9, 1, 1], [5, 8.7, 0, 0.9],
  ];
  for (const [a, y, army, s] of arms) hang(a + b.random(-0.05, 0.05), y, army, s);
  for (const [a, y] of [[-0.66, 2.6], [0.52, 2.6], [1.07, 3.4], [2.2, 6.4], [-0.02, 2.4]]) sword(b, on(a, y), a, b.random(-0.2, 0.2));

  // A stair of split logs wound round it, with a rope to hold.
  const rail: Point[] = [];
  for (let i = 0; i < STAIR.treads; i++) {
    const a = STAIR.from + i * STAIR.step, y = 0.3 + i * STAIR.rise, [x, z] = round(a, 2.65), rot = a - Math.PI / 2;
    b.posed([x, y, z], [0, rot, 0], () => {
      b.box(0, -0.12, 0, 1.75, 0.12, 0.6, i % 3 ? '#8b6a48' : '#7a5a3c', false);
      beam(b, [-0.75, -0.75, 0], [0.5, -0.1, 0], 0.06, DARK);
    });
    b.solid.push({ x, z, w: 1.75, d: 0.76, rot, y0: y - 0.15, y1: y });
    const [px, pz] = round(a, 3.45);
    if (i % 3 === 0 || i === STAIR.treads - 1) { b.limb([[px, y - 0.1, pz], [px, y + 1, pz]], [0.045, 0.035], LOG[2], 5); rail.push([px, y + 0.95, pz]); }
  }
  for (let i = 0; i + 1 < rail.length; i++) { const p = rail[i], q = rail[i + 1], m = p.map((v, k) => (v + q[k]) / 2 - (k === 1 ? 0.12 : 0)) as Point; beam(b, p, m, 0.022, ROPE, 4); beam(b, m, q, 0.022, ROPE, 4); }

  // And the watch's loft at the top, hung with bells.
  const { y, from, to } = LOFT, n = Math.round((to - from) / 0.1);
  for (let i = 0; i <= n; i++) { const a = from + (to - from) * i / n, [x, z] = round(a, 3.2); b.posed([x, y, z], [0, a - Math.PI / 2, 0], () => b.box(0, -0.1 + b.random(0, 0.02), 0, 3 + b.random(-0.1, 0.1), 0.1, 0.45, i % 3 ? '#8b6a48' : '#7a5a3c', false)); }
  for (let a = from; a < to; a += 0.3) { const [x, z] = round(a + 0.15, 3.2); b.solid.push({ x, z, w: 3, d: 1.42, rot: a + 0.15 - Math.PI / 2, y0: y - 0.2, y1: y }); }
  const posts = Array.from({ length: 7 }, (_, i) => from + 0.08 + (to - from - 0.1) * i / 6);
  posts.forEach((a, i) => {
    const [x, z] = round(a, 4.55), [ix, iz] = round(a, 1.9);
    beam(b, [ix, y - 1.9, iz], [x, y - 0.1, z], 0.1, LOG[1]);
    b.limb([[x, y - 0.2, z], [x, y + 1.05, z]], [0.06, 0.05], LOG[0], 6);
    if (i === posts.length - 1) return;
    const [qx, qz] = round(posts[i + 1], 4.55);
    for (const h of [0.5, 1]) beam(b, [x, y + h, z], [qx, y + h, qz], 0.04, LOG[2]);
    const mid = (a + posts[i + 1]) / 2, [mx, mz] = round(mid, 4.45);
    b.solid.push({ x: mx, z: mz, w: 0.15, d: 1.8, rot: mid - Math.PI / 2, y0: y - 0.1, y1: y + 1 });
    bell(b, (x + qx) / 2, y - 0.1, (z + qz) / 2, 0.3 + (i % 2) * 0.35, 0.13 + (i % 3) * 0.03);
  });
  const [ex, ez] = round(to + 0.02, 3.2), [ox, oz] = round(to, 1.9), [qx, qz] = round(to, 4.55);
  for (const h of [0.5, 1]) beam(b, [ox, y + h, oz], [qx, y + h, qz], 0.04, LOG[2]);
  b.solid.push({ x: ex, z: ez, w: 3, d: 0.12, rot: to - Math.PI / 2, y0: y - 0.1, y1: y + 1 });
}

// ── What the great bell hangs from ───────────────────────────────────────────
// The armies left siege engines rotting all over the country. Those that can be
// dragged into the trees make good bell-frames, and it's a fitting end for one.
// Where there was none to be had, two young trees are bent together instead.

// For each: where the bell hangs, how far down on its chain, and where the bell-keeper stands.
export const FRAMES: Record<BrennoiPlan['frame'], { at: Point; drop: number; keeper: [number, number]; draw: (b: Builder) => void }> = {
  engine: { at: [0, 10.6, 4.6], drop: 4.6, keeper: [0.45, 4.85], draw: engine },
  ram: { at: [0, 4.5, 4.55], drop: 0.9, keeper: [0.6, 4.9], draw: ram },
  tower: { at: [0, 9.2, 0], drop: 0.9, keeper: [0.35, 0.5], draw: tower },
  trees: { at: [0, 8.3, 0], drop: 2.4, keeper: [0.45, 0.3], draw: trees },
};

const wheel = (b: Builder, x: number, z: number, r: number) =>
  b.posed([x, r * 0.86, z], [0, 0, Math.PI / 2], () => b.drum(0, -0.11, 0, r, r, 0.22, OLD, 14).drum(0, -0.15, 0, r * 0.92, r * 0.92, 0.3, GREY, 14).drum(0, -0.22, 0, 0.17, 0.17, 0.44, IRON, 8));

// A stone-thrower, its arm up.
function engine(b: Builder) {
  const AXLE = 5.2, tip = FRAMES.engine.at, heel: Point = [0, 3.5, -1.45];
  for (const s of [1, -1]) {
    b.box(s * 1.5, 0, 0, 0.4, 0.42, 7.4, GREY, false);
    for (const t of [1, -1]) beam(b, [s * 1.5, 0.3, t * 2.5], [s * 1.5, AXLE + 0.25, t * 0.05], 0.17, GREY, 6);
    beam(b, [s * 1.5, 2.5, -1.4], [s * 1.5, 2.5, 1.4], 0.11, OLD, 5);
    beam(b, [s * 2.6, 0.25, 0], [s * 1.55, 3.4, 0], 0.11, OLD, 5);
    for (const z of [-2.7, 2.7]) wheel(b, s * 1.95, z, 0.72);
  }
  for (const z of [-3.3, -1.2, 1.2, 3.3]) b.box(0, 0.15, z, 3.4, 0.28, 0.32, OLD, false);
  beam(b, [-1.85, AXLE, 0], [1.85, AXLE, 0], 0.16, IRON, 8);
  beam(b, heel, [0, AXLE, 0], 0.3, GREY, 7); bough(b, [[0, AXLE - 0.3, -0.25], [0, (AXLE + tip[1]) / 2, 2.2], tip], [0.28, 0.21, 0.14], GREY, 7);
  for (const t of [0.15, 0.3, 0.6, 0.8, 0.97]) b.rock(0, AXLE + (tip[1] - AXLE) * t, tip[2] * t, 0.27 - t * 0.1, 0.12, 0.27 - t * 0.1, ROPE, 0.05, 1);
  // Its counterweight, full of stones, and now of flowers.
  b.box(0, 1.5, -1.5, 1.9, 1.5, 1.3, OLD, false);
  for (const x of [-0.75, 0.75]) b.box(x, 1.45, -1.5, 0.12, 1.65, 1.4, IRON, false);
  for (const s of [1, -1]) beam(b, [s * 0.8, 2.9, -1.5], [s * 0.1, 3.6, -1.45], 0.06, IRON);
  overgrown(b, 0, 3.02, -1.5, 0.85, 0.55);
  for (const [x, z] of [[1.5, 1.8], [-1.5, -0.6], [1.5, -2.6], [-1.5, 2.9]]) b.blob(x, 0.42, z, 0.4, 0.1, MOSS);
  b.wall(0, 0, 4, 7.4, 4.4);
}

// Leaves and flowers growing along the top of something, and trailing down its front.
function overgrown(b: Builder, x: number, y: number, z: number, w: number, d: number) {
  for (let i = 0; i < 16; i++) { const px = x + b.random(-w, w), pz = z + b.random(-d, d); b.blob(px, y, pz, 0.26, 0.2, i % 3 ? '#5f7a38' : '#6d8540'); if (i % 2) b.rock(px, y + 0.26, pz, 0.07, 0.06, 0.07, FLOWERS[i % 4], 0, 0); }
  for (let i = 0; i < 8; i++) { const px = x - w + i * w / 3.5; b.limb([[px, y, z + d + 0.12], [px, y - 0.8 - (i % 3) * 0.3, z + d + 0.16]], [0.05, 0.015], '#5f7a38', 4); }
}

// The shed of a battering ram. What broke gates is swung now to ring the bell (see `ramLog`).
function ram(b: Builder) {
  const TOP = 4.6;
  for (const s of [1, -1]) {
    b.box(s * 1.5, 0.3, -0.6, 0.34, 0.36, 6.6, GREY, false);
    for (const z of [-3.6, -0.6, 2.4]) { beam(b, [s * 1.5, 0.4, z], [0, TOP, z], 0.15, GREY, 6); beam(b, [s * 1.1, 1.5, z], [-s * 0.2, 3.9, z], 0.07, OLD, 5); }
    for (const z of [-2.7, 1.5]) wheel(b, s * 1.95, z, 0.66);
    // What's left of its roof of hides and planks, grown over.
    for (let i = 0; i < 16; i++) { if (i % 5 === 3) continue; const z = -3.7 + i * 0.4, t = i % 3 ? 0.3 : 0.45; b.loft([[s * 1.5 * (1 - t), 0.4 + (TOP - 0.4) * t + 0.15, z], [s * 0.04, TOP + 0.2, z]].map(([x, y, q]): Point[] => [[x, y, q], [x, y, q + 0.37]]), i % 4 ? '#6b5f4f' : '#56693a', 0.2); }
  }
  for (const z of [-3.6, -0.6, 2.4]) b.box(0, 0.32, z, 3.1, 0.28, 0.3, OLD, false);
  beam(b, [0, TOP, -4], [0, TOP, 5.1], 0.16, GREY, 7);
  for (const s of [1, -1]) beam(b, [s * 0.78, 2.4, 2.4], [s * 0.05, TOP - 0.1, 4.2], 0.08, OLD, 5); // a brace for where it reaches out
  overgrown(b, 0, TOP + 0.22, -1.6, 0.12, 1.8);
  for (const s of [1, -1]) b.solid.push({ x: s * 1.55, z: -0.6, w: 1, d: 6.7, y0: -1, y1: 2 });
  b.wall(0, -0.6, 2.4, 6.4, 1.4);
}

// The ram itself, hung from the shed's ridge at RAM_AT.
export const RAM_AT: Point = [0, 4.5, 0.2], RAM_LONG = 1.75;
export function ramLog(b: Builder) {
  for (const z of [-2.4, 1.6]) for (const s of [1, -1]) beam(b, [s * 0.05, 0, z], [s * 0.2, -RAM_LONG, z], 0.022, IRON, 4);
  bough(b, [[0, -RAM_LONG, -3.4], [0, -RAM_LONG, 0], [0, -RAM_LONG, 2.9]], [0.3, 0.29, 0.26], LOG[1], 9);
  bough(b, [[0, -RAM_LONG, 2.8], [0, -RAM_LONG, 3.15], [0, -RAM_LONG, 3.55]], [0.34, 0.32, 0.2], IRON, 9);
  for (const z of [-3, -1.2, 1]) b.posed([0, -RAM_LONG, z], [Math.PI / 2, 0, 0], () => b.drum(0, -0.1, 0, 0.32, 0.32, 0.2, IRON, 10));
}

// A tower for going over walls, with its sides off and its bridge let down.
function tower(b: Builder) {
  const half = (y: number) => 1.75 - y * 0.055, TOP = 9.6;
  for (const sx of [1, -1]) {
    for (const sz of [1, -1]) { beam(b, [sx * half(0), 0, sz * half(0)], [sx * half(TOP), TOP, sz * half(TOP)], 0.17, GREY, 6); b.wall(sx * 1.75, sz * 1.75, 0.4, 0.4, 6); }
    for (const z of [-1.1, 1.1]) wheel(b, sx * 2.1, z, 0.7);
    b.wall(sx * 2.1, 0, 0.5, 3.7, 1.3);
    for (const y of [2.6, 5.4]) beam(b, [sx * half(y), y - 2.4, 1.6], [sx * half(y + 2), y + 0.1, -1.5], 0.08, OLD, 5);
  }
  for (const y of [2.9, 5.7, 8.4]) {
    const h = half(y);
    for (const s of [1, -1]) { beam(b, [-h, y, s * h], [h, y, s * h], 0.12, OLD, 6); beam(b, [s * h, y, -h], [s * h, y, h], 0.12, OLD, 6); }
    // Its floors, with a well down the middle for the rope.
    if (y < 8) for (let i = 0; i < 8; i++) { const x = -h + 0.2 + i * (h * 2 - 0.4) / 7; if (Math.abs(x) > 0.5) b.box(x, y + 0.08, 0, 0.36, 0.07, h * 2, i % 3 ? '#7a6e5c' : OLD, false); }
  }
  // Boards left on the back and here and there, a pointed roof, and ivy.
  for (let i = 0; i < 9; i++) { const x = -1.4 + i * 0.35, tall = 2.2 + (i * 7 % 5) * 0.75; b.box(x, 0.4, -half(1.5) - 0.12, 0.31, tall, 0.07, i % 3 ? '#7a6e5c' : OLD, false); }
  b.wall(0, -1.75, 3.5, 0.3, 4);
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) if ((i + s) % 3) b.box(s * (half(4) + 0.1), 3.1, -1.2 + i * 0.75, 0.07, 1.4 + (i % 2) * 0.7, 0.5, OLD, false);
  b.posed([0, TOP - 0.1, 0], [0, Math.PI / 4, 0], () => b.drum(0, 0, 0, 2.35, 0.05, 1.9, '#4d4034', 4).drum(0, -0.12, 0, 2.45, 2.4, 0.14, '#56693a', 4));
  beam(b, [-half(9.3), 9.35, 0], [half(9.3), 9.35, 0], 0.13, IRON, 7);
  const foot = half(5.7);
  for (let i = 0; i < 6; i++) beam(b, [-0.95 + i * 0.38, 5.75, foot], [-0.95 + i * 0.38, 3.55, foot + 0.55], 0.13, i % 2 ? OLD : '#7a6e5c', 4); // the bridge, hanging
  for (const s of [1, -1]) beam(b, [s * 0.95, 3.6, foot + 0.55], [s * 1.1, 7.6, half(7.6)], 0.025, IRON, 4);
  for (let i = 0; i < 26; i++) { const t = b.random(0, 6), s = i % 2 ? 1 : -1; b.blob(s * half(t) + b.random(-0.15, 0.15), t, -half(t) + b.random(-0.2, 0.3), b.random(0.2, 0.42) * (1 - t * 0.07), 0.24, i % 3 ? '#4f6e33' : '#5f7a38'); }
}

// Two living trees bent together and bound, so that they've grown into an arch.
function trees(b: Builder) {
  for (const s of [1, -1]) {
    bough(b, [[s * 4, -0.4, 0], [s * 4.05, 2.4, s * 0.1], [s * 3.5, 5.2, s * 0.15], [s * 2.1, 7.5, s * 0.1], [0, 8.6, 0], [-s * 1.6, 9.5, -s * 0.2], [-s * 2.6, 11.2, -s * 0.3]], [0.5, 0.4, 0.35, 0.3, 0.25, 0.18, 0.08], s > 0 ? '#75604a' : '#6b563f', 9);
    for (let i = 0; i < 5; i++) { const a = i * 1.26 + s; bough(b, [[s * 4, 0.35, 0], [s * 4 + Math.cos(a) * 0.9, 0.05, Math.sin(a) * 0.9], [s * 4 + Math.cos(a) * 1.5, -0.2, Math.sin(a) * 1.5]], [0.28, 0.17, 0.06], '#6b563f', 6); }
    for (const [x, y, r] of [[3.9, 8.4, 1.9], [2.2, 10.4, 2.0], [0.7, 11.8, 1.9], [4.6, 6.4, 1.2]]) b.during(SEASON.leafy, () => b.add(new THREE.IcosahedronGeometry(1, 1).rotateY(x * s).scale(r, r * 0.72, r).translate(s * x, y, s * 0.3), ['#64893e', '#567a35', '#6f9145'][Math.floor(b.random(0, 3))], 0.16));
    for (const [x, y, px, py] of [[3.5, 5.2, 4.5, 6.3], [2.5, 7, 3.6, 8.2]]) bough(b, [[s * x, y, 0], [s * px, py, s * 0.3]], [0.16, 0.08], '#6b563f', 6);
    b.wall(s * 4, 0, 1, 1, 5);
    helmetLamp(b, s * 3.1, 5.4, 0, s > 0 ? 'empire' : 'riders');
    for (let i = 0; i < 4; i++) bell(b, s * (2.75 - i * 0.42), 6.6 + i * 0.35, s * 0.08, 0.25 + (i % 2) * 0.25, 0.09 + (i % 3) * 0.025);
  }
  for (let i = 0; i < 6; i++) b.rock(-0.5 + i * 0.2, 8.48 + (i % 2) * 0.05, 0, 0.12, 0.34, 0.34, ROPE, 0.05, 1);
}

// The bell, its chain `drop` metres long, and a rope reaching almost down to the ground `high` metres below.
export function greatBell(b: Builder, drop: number, high: number) {
  const top = -drop, r = 0.62, BRONZE = '#94803f';
  for (let i = 0; i < drop / 0.3; i++) b.posed([0, top + 0.1 + i * 0.3, 0], [0, i % 2 * Math.PI / 2, 0], () => b.add(new THREE.TorusGeometry(0.075, 0.022, 4, 8).scale(1, 2.1, 1), IRON, 0.1));
  b.limb([[0, top - 1.35, 0], [0, top - 1.2, 0], [0, top - 0.75, 0], [0, top - 0.25, 0], [0, top - 0.05, 0], [0, top, 0]], [r * 1.16, r, r * 0.74, r * 0.62, r * 0.42, 0.1], BRONZE, 16);
  for (const y of [-1.18, -0.42]) b.drum(0, top + y, 0, r * (y < -1 ? 1.02 : 0.69), r * (y < -1 ? 1 : 0.68), 0.05, '#b59e58', 16);
  b.limb([[0, top - 1.5, 0], [0, top - 0.6, 0]], [0.12, 0.05], IRON, 7);
  beam(b, [0, top - 1.45, 0], [0, -high + 1.15, 0], 0.02, ROPE, 4); b.rock(0, -high + 1.15, 0, 0.05, 0.1, 0.05, '#96382c', 0, 0);
}

// ── The ways in ──────────────────────────────────────────────────────────────
// Each runs along z, GATE_LONG metres from end to end, with its outer end on +z.

const END = GATE_LONG / 2;
type Grow = { fern: (b: Builder, x: number, z: number, s: number) => void; toadstools: (b: Builder, x: number, z: number, y?: number) => void };
export const GATES: Record<BrennoiPlan['way'], (b: Builder, grow: Grow) => void> = { trunk, hazels, boulders };

// Banks and boulders, so there's no going round it but through the trees.
function banks(b: Builder, { fern }: Grow) {
  for (const [x, z, s] of [[-3.6, 2, 1.5], [-3.2, -1.5, 1.1], [3.9, 0.8, 1.6], [3.3, -3, 1.1], [-5.4, 0.2, 1.2], [5.8, -1.6, 1.2]]) { b.rock(x, s * 0.3, z, s, s * 0.75, s * 0.95, STONE, 0.22).blob(x, s * 0.85, z, s * 0.7, s * 0.25, MOSS).wall(x, z, s * 1.5, s * 1.5, s); fern(b, x + s, z + s, 0.8); }
}

// A fallen trunk: hollow, mossy, and wider than a cart.
function trunk(b: Builder, grow: Grow) {
  const y = 1.1, r = 1.6, n = 18, outer = 2.05;
  const shell = (radius: number, rough: number) => Array.from({ length: 9 }, (_, i) => {
    const z = -END + GATE_LONG * i / 8, ring = Array.from({ length: n }, (_, k): Point => { const a = k / n * Math.PI * 2, q = radius * (1 + Math.sin(k * 2.3) * rough + Math.sin(k * 1.1 + i * 0.5) * rough); return [Math.sin(a) * q, y + Math.cos(a) * q, z + (i === 0 ? Math.sin(k * 1.9) * 0.4 : 0)]; });
    return [...ring, ring[0]];
  });
  const out = shell(outer, 0.035), inside = shell(r, 0.02);
  b.loft(out, BARK, 0.2).loft(inside, '#7a5f44', 0.16);
  b.loft([out[0], inside[0]], PALE, 0.12).loft([out[8], inside[8]], '#8b6a48', 0.12);
  for (let i = 0; i < 24; i++) { const a = b.random(-0.9, 0.9), z = b.random(0.4 - END, END - 0.4); b.posed([Math.sin(a) * outer * 1.02, y + Math.cos(a) * outer * 1.02, z], [0, 0, -a], () => b.blob(0, 0, 0, b.random(0.4, 0.8), 0.12, i % 3 ? MOSS : '#6d8540')); }
  for (const [x, z] of [[0.3, -2.5], [-0.5, 1.4]]) grow.toadstools(b, x, z, y + outer * 0.98);
  for (const [x, z] of [[0.5, -0.4], [-0.3, 3], [0.1, -4]]) b.posed([0, y + outer * 0.95, 0], [0, 0, 0], () => grow.fern(b, x, z, 0.7));
  // Its roots, torn up with the earth still in them, knotted and sagging every way.
  for (let i = 0; i < 17; i++) {
    const a = -1.9 + i / 16 * 3.8, s = Math.sin(a), c = Math.cos(a), big = b.random(0.55, 1);
    b.rock(s * 2.25, y + c * 2.2, END - b.random(0.1, 0.5), big * 0.75, big * 0.65, 0.5, i % 3 ? '#574635' : '#4a3b2c', 0.28, 1);
    if (i % 4 === 1) b.blob(s * 2.6, y + c * 2.6 + 0.25, END - 0.3, 0.5, 0.2, MOSS);
  }
  for (let i = 0; i < 46; i++) { // short and thin and crooked: a few long ones looked like a spider
    const a = b.random(-1.9, 1.9), long = b.random(0.35, i % 6 ? 1 : 1.5), thick = 0.07 + long * 0.09, from = b.random(2.1, 2.6);
    let q = from, t = a, z = END + b.random(-0.5, 0);
    const points: Point[] = [], radii: number[] = [];
    for (let k = 0; k < 4; k++) { points.push([Math.sin(t) * q, y + Math.cos(t) * q, z]); radii.push(thick * (1 - k * 0.29)); q += long / 3; t += b.random(-0.13, 0.13); z += b.random(-0.1, 0.35); }
    bough(b, points, radii, i % 2 ? '#54412e' : '#6b563f', 5);
  }
  // Bells hung inside, low enough for a hand to set going, and a lamp at the inner end.
  for (let i = 0; i < 7; i++) bell(b, i % 2 ? 1 : -1, y + 1.18, 1.1 - END + i * 1.3, 0.1 + (i % 3) * 0.08, 0.075 + (i % 3) * 0.02);
  helmetLamp(b, 1.15, y + 1.05, 0.5 - END, 'riders');
  banks(b, grow);
  for (const s of [1, -1]) b.solid.push({ x: s * (r + 0.2), z: 0, w: 0.5, d: GATE_LONG, y0: -1, y1: 2.8 });
  b.solid.push({ x: 0, z: 0, w: 3.4, d: GATE_LONG, y0: 2.65, y1: 3.1 });
}

// Hazels planted in two rows and bent over to meet, so close that it looks like one more thicket from outside.
function hazels(b: Builder, { fern }: Grow) {
  const TOP = 2.75, WIDE = 1.65, arch = (t: number, r = 1): [number, number] => { const a = (t - 0.5) * Math.PI; return [Math.sin(a) * WIDE * r, Math.max(0, Math.cos(a)) ** 0.6 * TOP * r]; };
  for (let i = 0; i <= 12; i++) {
    const z = -END + i * GATE_LONG / 12, lean = b.random(-0.25, 0.25);
    bough(b, [0, 0.14, 0.3, 0.5, 0.7, 0.86, 1].map((t): Point => { const [x, y] = arch(t); return [x, y - (t % 1 ? 0 : 0.3), z + lean * Math.sin(t * Math.PI)]; }), [0.1, 0.085, 0.07, 0.055, 0.07, 0.085, 0.1], i % 2 ? '#7a6448' : '#69533c', 5);
  }
  for (const t of [0.2, 0.35, 0.5, 0.65, 0.8]) { const [x, y] = arch(t, 1.02); beam(b, [x, y, -END], [x, y, END], 0.03, '#69533c', 4); } // withies tying them
  for (let i = 0; i < 210; i++) {
    const t = b.random(0.02, 0.98), [x, y] = arch(t, b.random(1.16, 1.3)), r = b.random(0.34, 0.62);
    b.rock(x, Math.max(0.3, y), b.random(-END - 0.2, END + 0.2), r, r * 0.8, r, ['#4f6e33', '#5d7d38', '#446030', '#6b8a40'][i % 4], 0.25, 1);
  }
  for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const z = -END + 0.6 + i * 1.75, r = b.random(0.9, 1.4); b.rock(s * (2.9 + r * 0.3), r * 0.7, z, r, r * 1.2, r, i % 2 ? '#3f5f2e' : '#4a6b35', 0.18, 1); }
  for (const s of [1, -1]) for (const z of [-END - 0.6, END + 0.5]) fern(b, s * 1.9, z, 0.8);
  for (let i = 0; i < 8; i++) { const s = i % 2 ? 0.55 : -0.55; bell(b, s, 2.5, -END + 0.8 + i * 1.2, 0.08 + (i % 3) * 0.09, 0.07 + (i % 3) * 0.02); }
  helmetLamp(b, 0, 2.7, 1 - END, 'empire'); helmetLamp(b, 0, 2.7, END - 2.2, 'riders');
  for (const s of [1, -1]) b.solid.push({ x: s * 2.2, z: 0, w: 1, d: GATE_LONG, y0: -1, y1: 3 }, { x: s * 3.4, z: 0, w: 1.8, d: GATE_LONG - 1, y0: -1, y1: 2 });
}

// A cleft between boulders as big as houses, with one fallen across the top.
function boulders(b: Builder, { fern, toadstools }: Grow) {
  const bend = (z: number) => Math.sin(z * 0.6) * 0.45;
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) {
    const z = -END + 1 + i * 2.7 + s * 0.5, rx = b.random(2, 2.5), ry = b.random(2.6, 4), x = bend(z) + s * (1.3 + rx * 0.9);
    b.rock(x, ry * 0.45, z, rx, ry, 1.9, i % 2 ? STONE : '#757262', 0.13, 2);
    b.blob(x, ry * 1.36, z, rx * 0.65, 0.35, MOSS);
    b.wall(x + s * 0.1, z, rx * 2 - 0.2, 2.75, 5);
  }
  b.rock(bend(0.6) + 0.2, 4.5, 0.6, 2.9, 0.95, 1.7, '#86836f', 0.16, 2).blob(0.2, 5.3, 0.6, 1.7, 0.28, MOSS).blob(-0.9, 5.2, 0.9, 0.9, 0.3, '#6d8540');
  for (let i = 0; i < 9; i++) { const x = -1.9 + i * 0.5; b.limb([[x, 4, 2], [x + 0.05, 3.1 - (i % 3) * 0.35, 2.1]], [0.05, 0.012], '#5f7a38', 4); } // trailing off it
  // The smaller army of stones at its feet, with bells strung between the walls.
  for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, z = b.random(-END - 0.8, END + 0.8), r = b.random(0.16, 0.34); b.rock(bend(z) + s * b.random(1.15, 1.4), r * 0.4, z, r, r * 0.8, r, '#8a8776', 0.25); }
  for (const s of [1, -1]) { toadstools(b, s * 2, END + 0.7); fern(b, s * 2.6, END + 0.9, 1); fern(b, s * 2.4, -END - 0.9, 0.9); }
  for (const z of [-3.4, 2.9]) {
    const c = bend(z);
    for (let k = 0; k < 6; k++) { const at = (t: number): Point => [c + (t - 0.5) * 3.2, 3.05 - Math.sin(t * Math.PI) * 0.3, z]; beam(b, at(k / 6), at((k + 1) / 6), 0.014, ROPE, 4); if (k) bell(b, ...at(k / 6), 0.08 + (k % 2) * 0.1, 0.08 + (k % 3) * 0.02); }
  }
  helmetLamp(b, bend(-1.2) + 0.9, 2.95, -1.2, 'empire');
}

// ── The trades ───────────────────────────────────────────────────────────────

type Work = 'work' | 'talk' | 'stand';
export interface Hand { role: string; x: number; z: number; facing: number; act: Work; woman?: boolean; dye?: number }
export interface Workplace { draw: (b: Builder) => void; hands: Hand[]; smoke?: { at: Point; tall: number }; hives?: [number, number, number][]; hinds?: [number, number, number][] }

const HIVES: [number, number, number][] = [[-4, -2.4, 1], [-2.4, -3.1, 1.1], [-0.7, -3.4, 0.95], [1, -3.2, 1.05], [-4.3, 0.2, 1.05], [-2.6, -0.5, 0.95], [-0.9, -0.8, 1.1], [0.7, -0.9, 1]];

export const WORKPLACES: Record<Trade, Workplace> = {
  foundry: { draw: foundry, smoke: { at: [0.9, 3.4, 0.4], tall: 9 }, hands: [{ role: 'the bell-founder', x: -0.8, z: -0.35, facing: 0, act: 'work', dye: 1 }, { role: 'a bell-founder', x: 0.4, z: 3.4, facing: Math.PI, act: 'talk', woman: true }] },
  carver: { draw: carving, hands: [{ role: 'the carver', x: 1.8, z: 1, facing: Math.PI, act: 'work', woman: true, dye: 2 }, { role: 'a carver', x: -1, z: 3.3, facing: Math.PI, act: 'work' }] },
  bees: { draw: beeYard, hives: HIVES, hands: [{ role: 'the bee-keeper', x: 2.6, z: 4.9, facing: Math.PI, act: 'work', woman: true, dye: 0 }, { role: 'a bee-keeper', x: -0.9, z: 0.6, facing: Math.PI, act: 'work' }] },
  charcoal: { draw: burners, smoke: { at: [0.8, 2, -0.8], tall: 11 }, hands: [{ role: 'a charcoal burner', x: -1.6, z: -2.9, facing: 0.85, act: 'work' }, { role: 'a charcoal burner', x: -2.6, z: 1.8, facing: 2, act: 'talk', woman: true }] },
  dyer: { draw: dyer, smoke: { at: [1.7, 1.5, 0.5], tall: 7 }, hands: [{ role: 'the dyer', x: 1.7, z: 1.75, facing: Math.PI, act: 'work', woman: true, dye: 1 }, { role: 'a dyer', x: -2.2, z: 2, facing: 2.4, act: 'work' }] },
  mushrooms: { draw: mushrooms, hands: [{ role: 'the mushroom grower', x: 0.9, z: 0.1, facing: Math.PI, act: 'work', dye: 2 }] },
  hinds: { draw: fold, hinds: [[-1.6, -0.6, 0.7], [0.4, -1.5, 2.4], [1.7, 0.6, -1.2]], hands: [{ role: 'the hind-herd', x: 0.6, z: 3.5, facing: Math.PI, act: 'work', woman: true, dye: 1 }] },
};

// Where what's on the oak goes in the end: swords and helmets one side, bells the other.
function foundry(b: Builder) {
  for (const px of [-2, 2]) for (const pz of [-1.5, 1.5]) b.limb([[px, -0.4, pz], [px, 2.5, pz]], [0.11, 0.09], LOG[0], 7, 0.08).wall(px, pz, 0.2, 0.2, 2.4);
  for (const s of [1, -1]) beam(b, [s * 2, 2.45, -1.9], [s * 2, 2.45, 1.9], 0.09, LOG[1], 6);
  roof(b, { w: 4, d: 3.4, y: 2.35, rise: 1.15, over: 0.45, rows: 4, pieces: 7, hexes: ['#4d4034', '#443a30', '#574838', '#56693a'], thick: 0.1 });
  beam(b, [0, 3.5, -2], [0, 3.5, 2], 0.12, LOG[1], 6);
  // A pit of coals banked with stone, the bellows at its back, and a pot of bronze in it.
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; for (const h of [0.14, 0.42]) b.rock(0.9 + Math.cos(a + h) * 0.72, h, 0.4 + Math.sin(a + h) * 0.72, 0.21, 0.16, 0.19, '#7d786c', 0.2, 0); }
  b.drum(0.9, 0.05, 0.4, 0.62, 0.62, 0.4, '#ff7a2c', 12, 0.8);
  b.limb([[0.9, 0.4, 0.4], [0.9, 0.55, 0.4], [0.9, 0.82, 0.4]], [0.16, 0.24, 0.2], '#4a4038', 10, 0, { cap: 0 }).drum(0.9, 0.78, 0.4, 0.17, 0.17, 0.04, '#ffd27a', 10, 1);
  b.posed([0.9, 0.5, -0.85], [0.1, 0, 0], () => b.loft([[-0.5, 0.36, 0.22], [0.1, 0.3, 0.16], [0.5, 0.07, 0.05]].map(([t, w, h]): Point[] => [[-w, -h, t], [-w, h, t], [w, h, t], [w, -h, t], [-w, -h, t]]), '#5f4129', 0.1));
  // An anvil on a stump.
  b.drum(-0.8, 0, 0.5, 0.3, 0.27, 0.55, LOG[2], 9).box(-0.8, 0.55, 0.5, 0.24, 0.1, 0.2, IRON, false).box(-0.8, 0.65, 0.5, 0.62, 0.15, 0.22, '#55585a', false);
  // The heap waiting to be melted.
  for (let i = 0; i < 9; i++) helmet(b, -2.6 + b.random(-0.45, 0.45), 0.02 + (i % 3) * 0.13, -0.6 + b.random(-0.5, 0.5), i % 2 ? 'riders' : 'empire');
  for (let i = 0; i < 9; i++) b.posed([-2.6 + b.random(-0.4, 0.4), 0.4, 0.5 + b.random(-0.3, 0.3)], [1.2 + b.random(-0.25, 0.25), b.random(-0.7, 0.7), 0], () => b.box(0, -0.6, 0, 0.07, 1, 0.02, i % 2 ? '#8d8f8c' : '#7d6a55', false).box(0, 0.4, 0, 0.26, 0.05, 0.05, '#a58a4c', false));
  // And those just cast, in a row to be tried.
  for (const px of [-1.5, 1.5]) beam(b, [px, 0, 2.7], [px, 1.75, 2.7], 0.06, LOG[1]);
  beam(b, [-1.7, 1.7, 2.7], [1.7, 1.7, 2.7], 0.055, LOG[0]);
  for (let i = 0; i < 6; i++) bell(b, -1.2 + i * 0.48, 1.68, 2.7, 0.1, 0.1 + i * 0.024);
  b.light([0.9, 0.9, 0.4], 3, '#ff8a3a', true);
  b.wall(0.9, 0.4, 1.6, 1.6, 0.7).wall(-0.8, 0.5, 0.5, 0.5, 0.8).wall(-2.6, 0, 1.1, 1.8, 0.75).wall(0, 2.7, 3, 0.2, 1.7);
}

// A gable's beast, coming out of a trunk laid on trestles.
function carving(b: Builder) {
  for (const px of [-2, 1.4]) for (const s of [1, -1]) beam(b, [px, 0, s * 0.45], [px, 0.85, -s * 0.18], 0.06, LOG[1]);
  bough(b, [[-3.2, 1, 0], [0.4, 1, 0], [1.6, 1.05, 0]], [0.32, 0.29, 0.27], BARK, 9);
  beast(b, [1.5, 1.05, 0], PALE);
  for (let i = 0; i < 45; i++) { const a = b.random(0, 6.28), r = b.random(0.3, 1.9); b.posed([1.7 + Math.cos(a) * r, 0.05, Math.sin(a) * r * 0.8], [b.random(-0.4, 0.4), a, 0], () => b.box(0, 0, 0, 0.14, 0.02, 0.06, i % 2 ? '#d9b27c' : PALE, false)); }
  // Small things on a bench: bowls, and birds and beasts for the trader.
  b.box(-1, 0.6, 2.5, 2.4, 0.09, 0.6, '#8b6a48', false);
  for (const px of [-2, 0]) b.box(px, 0, 2.5, 0.12, 0.6, 0.45, LOG[1], false);
  for (let i = 0; i < 6; i++) { const px = -2 + i * 0.4; if (i % 2) b.limb([[px, 0.69, 2.5], [px, 0.82, 2.5]], [0.06, 0.13], CARVED, 9, 0, { cap: -0.5 }); else b.rock(px, 0.8, 2.5, 0.12, 0.08, 0.07, PALE, 0, 1).rock(px + 0.12, 0.9, 2.5, 0.055, 0.05, 0.045, PALE, 0, 0); }
  b.wall(-0.3, 0, 5.6, 0.7, 1.4).wall(-1, 2.5, 2.4, 0.6, 0.7);
}

// The head of a beast for a gable's end, carved in the round, looking along +x from its neck at `at`.
function beast(b: Builder, [x, y, z]: Point, hex: string) {
  bough(b, [[x, y, z], [x + 0.55, y + 0.25, z], [x + 0.95, y + 0.55, z]], [0.27, 0.25, 0.22], hex, 8);
  b.rock(x + 1.1, y + 0.66, z, 0.32, 0.25, 0.22, hex, 0.04, 1).rock(x + 1.5, y + 0.58, z, 0.3, 0.14, 0.15, hex, 0.04, 1).rock(x + 1.42, y + 0.4, z, 0.24, 0.07, 0.12, hex, 0.04, 1);
  for (const s of [1, -1]) {
    bough(b, [[x + 1.0, y + 0.85, z + s * 0.12], [x + 0.72, y + 1.08, z + s * 0.2], [x + 0.4, y + 1.1, z + s * 0.24]], [0.07, 0.05, 0.015], hex, 6);
    b.rock(x + 1.24, y + 0.75, z + s * 0.17, 0.05, 0.05, 0.04, DARK, 0, 0);
  }
}

// Hives of hollow trunk among flowers, and a table for the honey.
function beeYard(b: Builder) {
  for (const [x, z, s] of HIVES) logHive(b, x, z, s);
  b.box(2.6, 0.6, 4, 1.7, 0.1, 0.8, '#8b6a48');
  for (const s of [1, -1]) b.box(2.6 + s * 0.65, 0, 4, 0.12, 0.6, 0.6, LOG[1], false);
  jar(b, 2.1, 0.7, 4, 0.5, '#c98a5c'); jar(b, 2.5, 0.7, 3.9, 0.42, '#b86b45');
  b.box(3, 0.7, 4, 0.42, 0.12, 0.3, '#e0a93f', false);
  for (let i = 0; i < 70; i++) { const a = b.random(0, 6.28), r = b.random(1.5, 6.2), x = Math.cos(a) * r, z = Math.sin(a) * r, h = b.random(0.2, 0.45); b.limb([[x, 0, z], [x, h, z]], [0.015, 0.008], '#5f7a38', 3).rock(x, h, z, 0.06, 0.05, 0.06, FLOWERS[i % 4], 0, 0); }
}

// The charcoal burners: one mound alight, and the next stacked ready.
function burners(b: Builder) {
  charcoalMound(b, 0.8, -0.8, 2.3);
  for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, r = i % 2 ? 1.25 : 0.95; beam(b, [-0.2 + Math.sin(a) * r, 0, 4.2 + Math.cos(a) * r], [-0.2 + Math.sin(a) * 0.2, 1.75, 4.2 + Math.cos(a) * 0.2], 0.085, LOG[i % 3], 6); }
  b.wall(-0.2, 4.2, 2, 2, 1.5);
  for (let i = 0; i < 22; i++) { const r = b.random(0, 0.9); b.rock(-0.7 + Math.cos(i * 2.4) * r, 0.28 * (1 - r), -5 + Math.sin(i * 2.4) * r, 0.2, 0.15, 0.18, '#26221e', 0.3, 0); }
  beam(b, [-2.2, 0.02, -3.8], [-1.4, 1.6, -2.2], 0.025, LOG[2]);
}

// Vats of dye sunk in hollow stumps, one of them on the boil, and cloth hung up to dry: the colours of both armies.
function dyer(b: Builder) {
  const COLOURS = ['#96382c', '#3f5a78', '#c08a3a', '#5f6f3a'];
  feltLine(b, 3.8, -2.6, ['#a5473a', '#4a6888', '#cfa050', '#a5473a']);
  for (const [i, [x, z]] of [[-2.6, 0.4], [-0.9, -0.5], [0, 1.2]].entries()) {
    b.limb([[x, -0.1, z], [x, 0.4, z], [x, 0.78, z]], [0.75, 0.62, 0.66], BARK, 12, 0.08, { cap: -0.15 });
    b.drum(x, 0.68, z, 0.58, 0.58, 0.05, COLOURS[i], 14).wall(x, z, 1.2, 1.2, 0.8);
    beam(b, [x + 0.2, 0.5, z + 0.1], [x + 0.75, 1.55, z + 0.35], 0.03, LOG[2]);
  }
  hearth(b, 1.7, 0.5);
  b.limb([[1.7, 0.35, 0.5], [1.7, 0.6, 0.5], [1.7, 1.0, 0.5]], [0.3, 0.55, 0.5], IRON, 12, 0, { cap: 0 }).drum(1.7, 0.98, 0.5, 0.45, 0.45, 0.05, COLOURS[3], 14).wall(1.7, 0.5, 1.2, 1.2, 1);
  // Baskets of what the colours are got from: roots, berries and bark.
  for (const [i, x] of [-3.4, -2.7, 2.9].entries()) { b.limb([[x, 0, 2.6], [x, 0.4, 2.6]], [0.22, 0.32], '#a08450', 9, 0, { cap: -0.3 }); for (let k = 0; k < 7; k++) b.rock(x + Math.cos(k * 2.4) * 0.16, 0.42, 2.6 + Math.sin(k * 2.4) * 0.16, 0.1, 0.09, 0.1, ['#8e2f3c', '#3a4a78', '#c08a3a'][i], 0.1, 0); }
}

// Logs stood in rows in the shade, with mushrooms growing all up them.
function mushrooms(b: Builder) {
  for (const z of [-2, -0.9]) {
    for (const x of [-3, 0, 3]) b.limb([[x, -0.3, z - 0.35], [x, 1.1, z - 0.35]], [0.07, 0.06], LOG[0], 6);
    beam(b, [-3.1, 1.02, z - 0.35], [3.1, 1.02, z - 0.35], 0.05, LOG[1]);
    for (let i = 0; i < 11; i++) {
      const x = -2.75 + i * 0.55, s = i % 2 ? 1 : -1, foot = z - 0.35 + s * 0.42, top = z - 0.35 - s * 0.1;
      beam(b, [x, 0, foot], [x, 1.35, top], 0.15, i % 3 ? BARK : '#6b563f', 7);
      // Caps all up its outer side, stem to the log.
      for (let k = 0; k < 6; k++) { const t = 0.14 + k * 0.14 + b.random(-0.03, 0.03), cap = b.random(0.1, 0.16); b.drum(x + (k % 2 ? 0.09 : -0.09) + b.random(-0.03, 0.03), t * 1.35, foot + (top - foot) * t + s * 0.19, cap, cap * 0.35, cap * 0.5, ['#f0dcb4', '#e0a868', '#e8c48c'][k % 3], 8); }
    }
    b.wall(0, z - 0.35, 6.2, 0.9, 1.3);
  }
  // Baskets of them, and some threaded up to dry.
  for (const [x, z] of [[-1.6, 1.6], [-0.8, 1.9]]) { b.limb([[x, 0, z], [x, 0.4, z]], [0.22, 0.32], '#a08450', 9, 0, { cap: -0.3 }); for (let k = 0; k < 8; k++) b.drum(x + Math.cos(k * 2.4) * 0.17, 0.38 + (k % 3) * 0.04, z + Math.sin(k * 2.4) * 0.17, 0.03, 0.1, 0.06, '#d9b27c', 8); }
  for (const x of [1.4, 3.2]) b.limb([[x, -0.3, 2], [x, 1.7, 2]], [0.06, 0.045], LOG[1], 6).wall(x, 2, 0.15, 0.15, 1.6);
  beam(b, [1.4, 1.6, 2], [3.2, 1.6, 2], 0.02, ROPE, 4);
  for (let i = 0; i < 6; i++) { const x = 1.6 + i * 0.28; beam(b, [x, 1.6, 2], [x, 0.8, 2], 0.008, ROPE, 3); for (let k = 0; k < 5; k++) b.drum(x, 0.82 + k * 0.15, 2, 0.06, 0.08, 0.04, '#b98a5c', 7); }
}

// Hinds kept for their milk, in a fold of woven withies.
function fold(b: Builder) {
  pen(b, [[-3, -2.8], [3, -2.8], [3, 2.2], [-3, 2.2]]);
  b.box(-1.4, 0.15, -2.2, 1.8, 0.25, 0.4, LOG[0]); // a trough
  for (let i = 0; i < 12; i++) b.rock(b.random(1, 2.6), 0.12, b.random(-2.4, -1.2), 0.4, 0.18, 0.35, i % 2 ? '#c2aa5e' : '#b39a50', 0.3, 0);
  for (const x of [-1.6, -1.1]) jar(b, x, 0, 3.1, 0.55, '#c98a5c');
  b.drum(-0.5, 0, 3.2, 0.2, 0.24, 0.34, '#8b6a48', 10).drum(-0.5, 0.3, 3.2, 0.2, 0.2, 0.03, '#f0ead8', 10);
  bell(b, 2.95, 1.6, 2.2, 0.1, 0.09); b.limb([[3, 1, 2.2], [3, 1.6, 2.2]], [0.04, 0.03], LOG[1], 5);
}

// ── Where they eat ───────────────────────────────────────────────────────────

// Split logs round a fire with a cauldron, as many as `seats` gives angles for.
export const FIRE_SEATS = 3.3;
export function commonFire(b: Builder, seats: number[]) {
  hearth(b, 0, 0); hearth(b, 0.6, 0.2);
  for (let i = 0; i < 3; i++) { const a = i * 2.09 + 0.5; beam(b, [Math.sin(a) * 1.15, 0, Math.cos(a) * 1.15], [-Math.sin(a) * 0.1, 2.35, -Math.cos(a) * 0.1], 0.05, LOG[1]); }
  beam(b, [0, 2.2, 0], [0, 1.15, 0], 0.014, IRON, 3);
  b.limb([[0, 0.65, 0], [0, 0.8, 0], [0, 1.12, 0]], [0.18, 0.38, 0.33], IRON, 11, 0, { cap: 0 });
  for (const a of seats) {
    const x = Math.sin(a) * FIRE_SEATS, z = Math.cos(a) * FIRE_SEATS;
    b.posed([x, 0.27, z], [0, a, 0], () => b.posed([0, 0, 0], [0, 0, Math.PI / 2], () => b.drum(0, -0.95, 0, 0.25, 0.24, 1.9, LOG[0], 9)).box(0, 0.16, -0.02, 1.85, 0.05, 0.34, PALE, false));
    b.solid.push({ x, z, w: 1.9, d: 0.5, rot: a, y0: -1, y1: 0.5 });
  }
}

// One long table, made from the trunk of a single tree, laid for anyone who comes.
export const TABLE_SEATS: [number, number][] = [[-1.7, -0.95], [0.3, -0.95], [1.6, -0.95], [-0.9, 0.95], [1.1, 0.95]];
export function longTable(b: Builder) {
  for (const x of [-2, 0, 2]) b.drum(x, 0, 0, 0.3, 0.26, 0.72, LOG[1], 9);
  b.box(0, 0.72, 0, 5.4, 0.12, 0.95, PALE, false).box(0, 0.66, 0, 5.2, 0.07, 1.02, BARK, false);
  for (const s of [1, -1]) {
    b.posed([0, 0.27, s * 1.15], [0, 0, Math.PI / 2], () => b.drum(0, -2.5, 0, 0.23, 0.22, 5, LOG[0], 9)).box(0, 0.45, s * 1.15, 4.9, 0.05, 0.34, '#b58a58', false);
    b.solid.push({ x: 0, z: s * 1.15, w: 5, d: 0.45, y0: -1, y1: 0.5 });
    // A barrel of mead at each end.
    b.drum(s * 3.1, 0, 0.1, 0.3, 0.3, 0.8, '#8b6a48', 10).wall(s * 3.1, 0.1, 0.5, 0.5, 0.8);
    for (const y of [0.12, 0.6]) b.drum(s * 3.1, y, 0.1, 0.315, 0.315, 0.06, IRON, 10);
  }
  for (let i = 0; i < 9; i++) { const x = -2.3 + i * 0.57, z = i % 2 ? 0.26 : -0.26; if (i % 3) b.limb([[x, 0.84, z], [x, 0.95, z]], [0.06, 0.13], CARVED, 9, 0, { cap: -0.5 }); else b.rock(x, 0.9, z * 0.3, 0.2, 0.1, 0.14, ['#c99a55', '#8f4a3c', '#c2aa5e'][i / 3], 0.1, 1); }
  jar(b, 0.9, 0.84, 0, 0.4, '#b86b45');
  helmetLamp(b, -0.4, 1.75, 0, 'empire'); beam(b, [-0.4, 0.84, -0.1], [-0.4, 1.8, 0], 0.025, LOG[1]);
  b.wall(0, 0, 5.4, 1, 0.85);
}

// Bells strung across between two posts, from `p` to `q`.
export function bellString(b: Builder, p: Point, q: Point) {
  const at = (t: number): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - Math.sin(t * Math.PI) * 0.55, p[2] + (q[2] - p[2]) * t], n = Math.round(Math.hypot(q[0] - p[0], q[2] - p[2]));
  for (const e of [p, q]) { b.limb([[e[0], -0.5, e[2]], [e[0], e[1] + 0.25, e[2]]], [0.13, 0.09], LOG[0], 7, 0.08); b.wall(e[0], e[2], 0.25, 0.25, 4); }
  for (let i = 0; i < 12; i++) beam(b, at(i / 12), at((i + 1) / 12), 0.015, ROPE, 4);
  for (let i = 1; i < n; i++) bell(b, ...at(i / n), 0.12 + (i * 7 % 4) * 0.12, 0.08 + (i * 5 % 4) * 0.025);
}

// A crooked post with a helmet for a lamp, hung out towards `facing`.
export function lampPost(b: Builder, x: number, z: number, facing: number, army: Army) {
  const at = (out: number, y: number): Point => [x + Math.sin(facing) * out, y, z + Math.cos(facing) * out];
  b.limb([at(0, -0.4), at(-0.05, 1.5), at(0.04, 2.45)], [0.08, 0.065, 0.05], LOG[1], 6, 0.1);
  beam(b, at(0.04, 2.35), at(0.5, 2.55), 0.035, LOG[1]);
  const [lx, ly, lz] = at(0.45, 2.52);
  helmetLamp(b, lx, ly, lz, army);
  b.wall(x, z, 0.15, 0.15, 2.4);
}
