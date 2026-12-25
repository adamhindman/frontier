// The City's great buildings, each drawn where cityPlan.ts puts it: walls and
// gates, the forum and its colossus, the observatory, the hall of the map, the
// twelve alcoves, the theatre, the aqueduct. The machines in them are in
// cityMachines.ts. All in the City's own frame.

import * as THREE from 'three';
import { broken, BRONZE, CUT, DARK, IRON, TIMBER, VERDIGRIS, VERDIGRIS_DARK, type CityBuilder } from './cityKit';
import { pediment } from './cityHouses';
import { COIL_TOP, ball, bar, coil, engine, gear, lamp, orrery, ring, skyship, standing, telescope, tram, trapped, wreckedEngine } from './cityMachines';
import { FOUNDER, MESSAGE, OVER_DOORWAY, OVER_GATE, STATUES, lineWidth, strokesOf, type Inscription } from './cityInscriptions';
import {
  AQUEDUCT, AVENUE, COLOSSUS, DOORWAY, ENGINE, FORUM, FOUNTAIN, GARDEN, MAP_HALL, NICHES, NORTH, PODIUM, ROTUNDA, SHIP, SIDES, STAIR, THEATRE, TRAM, WALL, cornerOf,
} from './cityPlan';
import { colossusBody, colossusFeet, colossusHand } from './cityColossus';
import { figure } from './landmarkShapes';
import { OLD_BASE, OLD_BUFF, OLD_DEEP, OLD_PALE, domeCourses, fallenStones, oldStone, ringCourse, roundWall, stack } from './masonry';
import { SEASON, type Point } from './modelBuilder';
import { turn } from './solids';

export const TOP = COIL_TOP; // metres to the top of the tallest thing in it
const HIGH = 8.5, THICK = 2.6, GRAND = { course: [0.7, 1] as [number, number], stone: [1.4, 2.6] as [number, number] };
const FINE = { course: [0.45, 0.75] as [number, number], stone: [0.9, 1.8] as [number, number] };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// Stonework along x with a hole of any shape through it, drawn in upright strips.
function pierced(b: CityBuilder, x0: number, x1: number, y0: number, top: (x: number) => number, deep: number, isOpen: (x: number, y: number) => boolean) {
  const n = Math.max(1, Math.round((x1 - x0) / 1.05)), w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * w, high = top(x);
    for (let y = y0; y < high - 0.1;) {
      const h = Math.min(high - y, 0.85);
      if (!isOpen(x, y + h / 2)) b.box(x, y, 0, w - 0.012, h - 0.015, deep + b.random(-0.05, 0.08), oldStone(b, [x, y, deep]), false);
      y += h;
    }
  }
}

// ── The wall ──────────────────────────────────────────────────────────────────

// Stretch i of it, and the tower at its far end.
export function stretch(b: CityBuilder, i: number, breach: boolean) {
  const from = cornerOf(i - 1), to = cornerOf(i), long = Math.hypot(to.x - from.x, to.z - from.z), isGate = i === 0 || i === SIDES / 2;
  if (!isGate) {
    const ship = i === SIDES / 8; // where the ship went through
    const top = i === STAIR ? HIGH : broken(b, long, HIGH, ship ? 0.3 : 0.9, ship ? [[0, 11]] : breach ? [[b.random(-8, 8), 6]] : b.random() < 0.6 ? [[b.random(-13, 13), 2.6]] : [], 0.3);
    b.run(from.x, from.z, to.x, to.z, { thick: THICK, top, ...GRAND, ivy: 0.3 });
    // Battlements along its outer edge, where it still stands to its full height.
    b.set((from.x + to.x) / 2, 0, (from.z + to.z) / 2, Math.atan2(-(to.z - from.z), to.x - from.x), () => {
      const at = typeof top === 'number' ? () => top : top;
      for (let u = -long / 2 + 5; u < long / 2 - 4; u += 2.1) if (Math.min(at(u - 0.7), at(u + 0.7)) > HIGH * 0.86 && b.random() < 0.8) b.box(u, Math.min(at(u - 0.7), at(u + 0.7)) - 0.1, THICK / 2 - 0.35, 1.25, b.random(0.7, 1.25), 0.65, OLD_PALE);
      if (ship || breach) { const n = ship ? 5 : 3; for (let k = 0; k < n; k++) b.heap((k - (n - 1) / 2) * 3.4 + (k > n / 2 ? 2.5 : -2.5), b.random(-3.5, 3.5), b.random(1.2, 2), 0.9); }
      if (i !== STAIR) return;
      // A stair up its inner side, still whole.
      const RISE = 0.5, RUN = 0.62, n = HIGH / RISE, x = -9, z = -THICK / 2 - 1;
      for (let k = 0; k < n; k++) b.box(x + k * RUN, -0.5, z, RUN + 0.01, 0.5 + (k + 1) * RISE, 2, k % 3 ? OLD_BASE : OLD_BUFF);
      b.box(x + n * RUN + 0.8, -0.5, z, 2.6, HIGH + 0.5, 2, OLD_BASE); // into the last step, or you could fall between
    });
  }
  // The tower.
  const { x, z } = to, stands = b.random(6, 13), side = b.random(0, 6), r = 3.7;
  b.set(x, 0, z, 0, () => {
    roundWall(b, { r0: r + 0.25, r1: r, y0: -1, y1: stands + 2.4, thick: 0.9, course: [0.8, 1.1], stone: [1.5, 2.3], open: (a, y) => y > stands + 1.2 * Math.cos(a - side) + 0.6 * Math.sin(a * 5) || (y > 4.5 && y < 6 && Math.abs(wrap(a - i * 0.3927)) < 0.09) });
    b.block(0, 0, r * 2, r * 2, -3, stands, true);
    b.drum(0, 0, 0, r - 0.8, r - 0.8, Math.max(1, stands - 1.2), OLD_DEEP, 12);
    if (stands < 9) b.heap(Math.sin(side) * 5, Math.cos(side) * 5, 1.8, 0.8);
  });
}

// ── The south gate ────────────────────────────────────────────────────────────

export function southGate(b: CityBuilder) {
  b.set(0, 0, WALL, 0, () => {
    for (const s of [-1, 1]) {
      b.run(s * 13.8, 0, s * 17, 0, { thick: THICK, top: HIGH, ...GRAND });
      const whole = s < 0, high = whole ? 15 : 9;
      stack(b, { x: s * 9.6, w: 9, d: 9, y0: -0.6, y1: high, stone: 2.2, course: [0.8, 1.1], deep: -3 });
      b.block(s * 9.6, 0, 9, 9, -3, high);
      if (whole) {
        b.box(s * 9.6, high, 0, 9.8, 0.5, 9.8, OLD_PALE, false);
        for (let k = 0; k < 4; k++) for (const e of [-1, 1]) if (b.random() < 0.85) { b.box(s * 9.6 + (k - 1.5) * 2.5, high + 0.5, e * 4.5, 1.4, 1.3, 0.7, OLD_BASE, false); b.box(s * 9.6 + e * 4.5, high + 0.5, (k - 1.5) * 2.5, 0.7, 1.3, 1.4, OLD_BASE, false); }
      } else {
        // The other came down on the town side.
        b.set(s * 9.6, high, 0, 0, () => { b.run(-4.2, 4.1, 4.2, 4.1, { thick: 0.8, base: 0, top: broken(b, 8.4, 5, 0.6, [[-3, 2]]), ...FINE }); b.run(4.1, -4.2, 4.1, 4.2, { thick: 0.8, base: 0, top: broken(b, 8.4, 4, 0.3, [[-3.5, 3.4]]), ...FINE }); });
        for (const [x, z, r] of [[8, -7.5, 2.2], [12, -6.4, 1.8], [14.5, -8, 1.4]]) b.heap(x, z, r, 1.1);
      }
      b.set(s * 9.6, 0, 4.5, 0, () => { b.ivy(0, 0.1, 5, whole ? 9 : 6); if (whole) sunburst(b, 0, 10.6, 0.1, 1.7); });
    }
    // The arch, and what's above it.
    const R = 5, SPRING = 6.2, deep = 5.4;
    pierced(b, -5.1, 5.1, SPRING, x => x < 1.5 ? 13.6 : 13.6 - (x - 1.5) * 0.45, deep, (x, y) => Math.hypot(x, y - SPRING) < R + 0.25);
    for (let i = 0; i < 17; i++) { const a = (i + 0.5) / 17 * Math.PI; b.add(new THREE.BoxGeometry(1.06, 0.95, deep + 0.5).rotateZ(a + Math.PI / 2).translate(Math.cos(a) * R, SPRING + Math.sin(a) * R, 0), i === 8 ? OLD_PALE : i % 2 ? OLD_BASE : OLD_BUFF, 0.07); }
    b.block(0, 0, 10.2, deep, SPRING + 4, 12.5);
    // An inscription over it, in letters nobody reads now.
    b.posed([-0.4, 12.15, deep / 2 + 0.06], [0, 0, 0], () => letters(b, OVER_GATE, 0.5));
    for (let i = 0; i < 5; i++) b.creeper(b.random(-4.5, 4.5), 11.4, deep / 2 + 0.35, b.random(1.5, 4));
    // Its doors: one ajar on its hinges, the other flat in the road.
    b.set(4.9, 0, -2.6, 0.5, () => { leafDoor(b); b.block(-2.4, 0, 4.8, 0.4, -1, 8); });
    b.posed([-1.6, 0.3, -11], [-Math.PI / 2, 0, 0.35], () => leafDoor(b));
    // An engine like those at the north gate stood just inside, and is in pieces all over the road.
    b.set(-10.2, 0, -8.4, 0, () => wreckedEngine(b));
  });
}
// One leaf of a gate, bronze, hinged on its right.
export function leafDoor(b: CityBuilder) {
  b.box(-2.4, 0, 0, 4.7, 7.8, 0.22, VERDIGRIS_DARK, false);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) b.box(-1.25 - c * 2.3, 0.5 + r * 1.85, 0, 1.8, 1.4, 0.3, VERDIGRIS, false);
  for (let r = 0; r < 5; r++) b.box(-2.4, 0.15 + r * 1.85, 0, 4.7, 0.16, 0.36, BRONZE, false);
}
// The ancients' emblem: a sun with a gear's teeth.
export function sunburst(b: CityBuilder, x: number, y: number, z: number, r: number) {
  b.add(new THREE.TorusGeometry(r * 0.6, r * 0.1, 5, 24).translate(x, y, z), OLD_PALE);
  b.rock(x, y, z, r * 0.36, r * 0.36, 0.16, OLD_PALE, 0.03, 2);
  for (let i = 0; i < 12; i++) b.posed([x, y, z], [0, 0, i * Math.PI / 6], () => b.box(0, r * 0.68, 0, r * 0.2, r * 0.3, 0.16, OLD_PALE, false));
}
// A line of their letters `high` tall, about the origin, on a face looking along z.
export function letters(b: CityBuilder, text: string, high: number) {
  for (const { x, y, w, h } of strokesOf(text, high)) b.box(x, y - h / 2, 0, w, h, 0.06, CUT, false);
}
// A dressed tablet on a plinth, its lines spaced evenly down it, with a rule before the last.
function tablet(b: CityBuilder, { w, h, cut }: Inscription) {
  b.box(0, -h / 2, 0, w, h, 0.12, OLD_PALE, false);
  const gap = (h - cut.reduce((t, [, high]) => t + high, 0)) / (cut.length + 1);
  let y = h / 2;
  cut.forEach(([text, high], i) => {
    if (i === cut.length - 1) b.box(0, y - gap / 2 - h * 0.008, 0.04, w * 0.84, h * 0.016, 0.06, CUT, false);
    y -= gap + high;
    b.posed([0, y + high / 2, 0.04], [0, 0, 0], () => letters(b, text, high));
  });
}

// The same letters slapped on a wall in paint by someone in a hurry, about the
// origin, on a face looking along z: crooked, uneven, and run where it was thick.
// proud: how far out, to be clear of the stones, which stand out by as much as a few
// centimetres. scale: all of it, brush and runs too, that many times the size.
const PAINT = '#f1eee4'; // white: red, where it's run, looks like a threat
export function painted(b: CityBuilder, { w, h, cut }: Pick<Inscription, 'w' | 'h' | 'cut'>, proud = 0.07, scale = 1) {
  const gap = (h - cut.reduce((t, [, high]) => t + high, 0)) / (cut.length - 1), marks: number[] = [];
  let layer = 0;
  // One pull of the brush from a to b, its edges ragged and its end dry.
  const pull = (ax: number, ay: number, bx: number, by: number, wide: number) => {
    const long = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / long, ny = (bx - ax) / long, n = Math.max(2, Math.round(long / 0.06)), bow = b.random(-0.015, 0.015);
    const z = proud + (layer = (layer + 1) % 40) * 0.0005; // so that strokes that cross don't flicker
    const edge = Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n, off = bow * Math.sin(t * Math.PI), half = wide / 2 * (1.1 - 0.35 * t);
      const at = (s: number) => { const o = off + s * half * b.random(0.8, 1.2); return [(ax + (bx - ax) * t + nx * o) * scale, (ay + (by - ay) * t + ny * o) * scale, z]; };
      return [at(-1), at(1)];
    });
    for (let i = 0; i < n; i++) { const [p, q] = edge[i], [r, s] = edge[i + 1]; marks.push(...p, ...r, ...q, ...q, ...r, ...s); }
  };
  let y = h / 2;
  for (const [text, high] of cut) {
    const slope = b.random(-0.025, 0.025), left = -w / 2 + b.random(0, 0.17) + lineWidth(text, high) / 2, line = y - high / 2;
    for (const s of strokesOf(text, high)) {
      const level = s.w > s.h, half = (level ? s.w : s.h) / 2 * b.random(0.95, 1.12), wide = high * b.random(0.13, 0.19);
      const cx = left + s.x + b.random(-0.01, 0.01), cy = line + s.y + s.x * slope + b.random(-0.01, 0.01), lean = b.random(-0.07, 0.07) * half;
      if (level) pull(cx - half, cy - lean, cx + half, cy + lean, wide); else pull(cx + lean, cy + half, cx - lean, cy - half, wide);
      if (b.random() < 0.13) pull(cx, cy - (level ? 0 : half * 0.9), cx, cy - (level ? 0 : half * 0.9) - b.random(0.07, 0.27), 0.015); // a run
    }
    y -= high + gap;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(marks, 3));
  g.computeVertexNormals();
  b.add(g, PAINT, 0.12);
}

// ── The avenue ────────────────────────────────────────────────────────────────

function statue(b: CityBuilder, { state, inscription }: (typeof STATUES)[number]) {
  stack(b, { w: 1.7, d: 1.7, y0: -0.3, y1: 1.5, stone: 1, course: [0.45, 0.65] }); b.box(0, 1.5, 0, 1.9, 0.2, 1.9, OLD_PALE, false);
  b.block(0, 0, 1.8, 1.8, -1, 1.7);
  b.posed([0, inscription.y, 0.86], [0, 0, 0], () => tablet(b, inscription));
  b.posed([0, 1.7, 0], [0, 0, 0], () => effigy(b, 4.4, state));
  if (state === 'headless') b.rock(0.9, 0.25, 1.3, 0.32, 0.3, 0.38, OLD_PALE, 0.06, 2);
}

/** Someone in stone, H tall, standing at the origin: what's left of them. */
export function effigy(b: CityBuilder, H: number, state: 'whole' | 'headless' | 'shins') {
  const k = H / 4.4;
  if (state === 'shins') { for (const s of [-1, 1]) { b.box(s * 0.3 * k, 0, 0.18 * k, 0.4 * k, 0.18 * k, 0.8 * k, OLD_PALE, false); b.limb([[s * 0.3 * k, 0.1 * k, 0], [s * 0.3 * k, (0.6 + s * 0.2) * k, 0]], [0.21 * k, 0.23 * k], OLD_PALE, 8, 0.08); } return; }
  figure(b, H);
  if (state === 'whole') { b.rock(0, H * 0.885, 0.05 * k, 0.31 * k, 0.37 * k, 0.32 * k, OLD_PALE, 0.05, 2); b.add(new THREE.TorusGeometry(0.3 * k, 0.06 * k, 5, 14).rotateX(Math.PI / 2).translate(0, H * 0.92, 0.04 * k), OLD_BUFF); }
}

export function avenue(b: CityBuilder) {
  for (const s of STATUES) b.set(s.x, 0, s.z, s.facing, () => statue(b, s));
  const lamps = ['lit', 'dark', 'leaning', 'dark', 'fallen', 'dark', 'lit', 'dark'] as const;
  lamps.forEach((state, k) => { const s = k % 2 ? 1 : -1; b.set(s * 4.7, 0, AVENUE.z1 - 8.4 - Math.floor(k / 2) * 11.5, k === 1 || k === 7 ? 0 : s, () => lamp(b, state)); });
  b.set(TRAM.x, 0, TRAM.z, 0.32, () => tram(b));
}

// Where the automaton was caught: a public building on the avenue, down on top of it.
export function doorway(b: CityBuilder) {
  const { x, z, w, d, facing } = DOORWAY, high = 6.5;
  b.set(x, 0, z, facing, () => {
    b.run(-w / 2, d / 2, w / 2, d / 2, { thick: 0.9, ...FINE, top: broken(b, w, high, 2.4, [[0.8, 3.4]], 0.15), holes: [[-2.4, 2.4, -0.6, 5]] });
    b.run(-w / 2, -d / 2, w / 2, -d / 2, { thick: 0.9, ...FINE, top: broken(b, w, high, 1, [[2, 4]]), ivy: 0.5 });
    for (const s of [-1, 1]) b.run(s * (w / 2 - 0.45), -d / 2, s * (w / 2 - 0.45), d / 2, { thick: 0.9, ...FINE, top: broken(b, d, high, 1.4, [[-s * 2, 2.5]]), ivy: 0.3, holes: [[-2, -0.8, 1.6, 3.4], [1, 2.2, 1.6, 3.4]] });
    // The jambs, one knocked out of true, and the lintel come down across its back.
    stack(b, { x: -2.9, z: d / 2 + 0.15, w: 1.1, d: 1.4, y0: -0.3, y1: 4.2, stone: 1.1 }); b.block(-2.9, d / 2 + 0.15, 1.1, 1.4, -1, 4.2);
    b.posed([3.1, 0, d / 2 + 0.3], [0.05, 0.1, -0.16], () => stack(b, { w: 1.1, d: 1.4, y0: -0.3, y1: 3, stone: 1.1 })); b.block(3.2, d / 2 + 0.3, 1.4, 1.5, -1, 3);
    b.posed([0.25, 2.55, d / 2 + 0.05], [0.12, 0.1, -0.38], () => { b.box(0, -0.5, 0, 6.3, 1, 1.35, OLD_PALE, false); b.posed([0, 0, 0.69], [0, 0, 0], () => letters(b, OVER_DOORWAY, 0.46)); });
    b.block(0.2, d / 2, 5, 1.3, 1.7, 3.4);
    for (const [hx, hz, r, h] of [[0, d / 2 - 1.8, 2, 1.7], [-1.9, d / 2 + 0.6, 0.9, 0.9], [2.1, d / 2 + 0.9, 1, 0.9], [0.4, 0, 2.6, 1.2]]) b.heap(hx, hz, r, h);
    b.set(0, 0, d / 2 + 1.9, 0.1, () => trapped(b));
    b.tiles(0, 0, w - 2, d - 2, 44).tiles(2.6, d / 2 + 2.6, 3, 3, 8);
    for (let i = 0; i < 5; i++) b.timber([b.random(-5, 5), 0.2, b.random(-4, 3)], [b.random(-4, 4), b.random(1.6, 3.2), b.random(-2, 4)], 0.16);
    b.tree(-3.4, -2, 0.95);
  });
}

// ── The forum ─────────────────────────────────────────────────────────────────

export function forum(b: CityBuilder) {
  // Colonnades down both sides, and what they still hold up.
  for (const s of [-1, 1]) {
    const x = s * (FORUM.w / 2 - 1.4), H = 6.4, left: number[] = [], z = (k: number) => FORUM.z - FORUM.d / 2 + 2 + k * 4;
    for (let k = 0; k < 10; k++) {
      if (s > 0 && k > 7) { left.push(0); continue; } // the colossus's head came down there
      if (s < 0 && k === 2) { left.push(0); continue; } // the way to the garden
      const roll = b.random();
      if (roll < 0.16) { b.fallenColumn(x - s * 1.4, z(k), -s * Math.PI / 2 + b.random(-0.5, 0.5), H * 0.8); left.push(0); b.column(x, z(k), H, { left: 0.8 }); continue; }
      left.push(roll < 0.62 ? H : b.random(1.2, 5));
      b.column(x, z(k), H, { left: left[k] });
    }
    for (let k = 0; k + 1 < 10; k++) if (left[k] === H && left[k + 1] === H) b.box(x, H + 0.35, z(k) + 2, 1.1, 0.8, 4.9, OLD_PALE, false).box(x, H + 1.15, z(k) + 2, 1.35, 0.25, 5.1, OLD_BUFF, false);
  }
  colossus(b);
  // The fountain, dry, with a willow for its water.
  b.set(FOUNTAIN.x, 0, FOUNTAIN.z, 0, () => {
    ringCourse(b, { r: 3.7, y: -0.3, h: 0.95, thick: 0.6, stone: [1.1, 1.8] }); ringCourse(b, { r: 3.7, y: 0.64, h: 0.14, thick: 0.85, stone: [1.1, 1.8] });
    b.drum(0, -0.3, 0, 3.5, 3.5, 0.42, '#4d5440', 20).drum(0, 0, 0, 0.8, 0.6, 1.6, OLD_BUFF, 12);
    b.posed([0.5, 1.5, 0], [0.2, 0, -0.35], () => b.drum(0, 0, 0, 0.5, 1.5, 0.45, OLD_PALE, 14));
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; b.block(Math.sin(a) * 3.7, Math.cos(a) * 3.7, 1.55, 0.8, -1, 0.78); Object.assign(b.solid[b.solid.length - 1], { rot: a }); }
    b.block(0, 0, 1.6, 1.6, -1, 1.9, true);
    b.tree(-1.8, 0.8, 0.8).scrub(1.8, -1.3, 0.7);
  });
  for (const [x, z, f] of [[-12, 27, 0.2], [-20, 18, 1.5], [12, 1.5, 0]]) b.set(x, 0, z, f, () => { b.box(0, 0.42, 0, 2.6, 0.16, 0.7, OLD_PALE); for (const s of [-1, 1]) b.box(s * 0.9, -0.1, 0, 0.35, 0.52, 0.6, OLD_BUFF, false); });
}

// A figure that held up a globe, broken off at the ankles: its feet on their
// plinth, the rest across the forum (cityColossus.ts).
function colossus(b: CityBuilder) {
  const { x, z } = COLOSSUS;
  stack(b, { x, z, w: 7.6, d: 7.6, y0: -0.4, y1: 0.7, stone: 1.9 }); stack(b, { x, z, w: 6.4, d: 6.4, y0: 0.7, y1: 2.8, stone: 1.7, course: [0.6, 0.8] }); b.box(x, 2.8, z, 6.9, 0.35, 6.9, OLD_PALE, false);
  b.block(x, z, 7.6, 7.6, -2, 0.7).block(x, z, 6.6, 6.6, 0, 3.15);
  b.posed([FOUNDER.x, FOUNDER.y, FOUNDER.z - 0.03], [0, 0, 0], () => tablet(b, FOUNDER));
  colossusFeet(b, x, 3.15, z);
  // On its back, its head towards the way it fell.
  colossusBody(b, x + 4.8, z + 2.8, -2.05);
  b.set(x + 4.8, 0, z + 2.8, -2.05, () => {
    for (let i = 0; i < 9; i++) b.rock(b.random() < 0.5 ? b.random(-4.8, -3.2) : b.random(3.8, 5.2), 0.15, b.random(-13, 1), b.random(0.3, 0.6), b.random(0.25, 0.5), b.random(0.3, 0.6), OLD_PALE, 0.25);
    b.scrub(4.6, -8, 0.8).scrub(-4, -5, 0.6);
  });
  // The hand, and the globe it held, stove in, its lands picked out in green.
  colossusHand(b, -7.6, 22.5, 0.6);
  b.set(9.5, 0, 9, 0.7, () => {
    ball(b, [0, 1.5, 0], 1.75, BRONZE, 0, true);
    for (let i = 0; i < 9; i++) { const a = b.random(0, 6.28), u = b.random(-0.6, 0.9), r = 1.5; b.rock(Math.cos(a) * r * Math.sqrt(1 - u * u), 1.5 + u * r, Math.sin(a) * r * Math.sqrt(1 - u * u), 0.6, 0.45, 0.6, VERDIGRIS, 0.3, 1); }
    ring(b, [0, 1.5, 0], 2, 0.09, IRON, [1.2, 0, 0.3], 4.7, 5, 28);
    b.block(0, 0, 3.3, 3.3, -1, 3.1, true);
  });
}

// ── The observatory ───────────────────────────────────────────────────────────

const DOME = 9, FELL = 0.82; // where its dome springs, and the angle at which it fell in
export function observatory(b: CityBuilder) {
  const { x, z, w, d, h, stair, long } = PODIUM;
  b.set(x, 0, z, 0, () => {
    const face = { thick: 0.9, top: h + 0.02, ...GRAND, ivy: 0.35 };
    for (const s of [-1, 1]) { b.run(s * w / 2, -d / 2, s * w / 2, d / 2, face); b.run(s * w / 2, d / 2, s * stair, d / 2, face); }
    b.run(-w / 2, -d / 2, w / 2, -d / 2, face);
    b.block(0, 0, w, d, -4, h);
    for (let i = -w / 2 + 1.2; i < w / 2; i += 2.3) for (let k = -d / 2 + 1.2; k < d / 2; k += 2.3) b.box(i, h - 0.35, k, 2.27, 0.35 + b.random(-0.02, 0.015), 2.27, oldStone(b, [i, h, k]), false);
    const n = 8;
    for (let i = 0; i < n; i++) b.box(0, -0.4, d / 2 + long - (i + 0.5) * long / n, stair * 2, 0.4 + h * (i + 1) / n, long / n + 0.03, i % 2 ? OLD_BASE : OLD_BUFF);
    for (const s of [-1, 1]) { stack(b, { x: s * (stair + 0.8), z: d / 2 + long / 2, w: 1.6, d: long + 0.4, y0: -0.4, y1: h + 0.4, stone: 1.6 }); b.block(s * (stair + 0.8), d / 2 + long / 2, 1.6, long + 0.4, -1, h + 0.4); ball(b, [s * (stair + 0.8), h + 1.2, d / 2 + long - 0.9], 0.8, OLD_PALE, 0, true); }
  });
  b.set(x, h, z, 0, () => rotunda(b));
}

function rotunda(b: CityBuilder) {
  const R = ROTUNDA, door = 3 / R;
  const isOpen = (a: number, y: number) => {
    if (Math.abs(a) < door && y < 7) return true;
    if (y > 3.2 && y < 6.4) for (let k = 1; k < 8; k++) if (Math.abs(wrap(a - k * Math.PI / 4)) < 0.055) return true;
    return Math.abs(wrap(a - FELL)) < 0.34 && y > 1 + 24 * Math.abs(wrap(a - FELL)) + Math.sin(a * 31) * 0.7;
  };
  roundWall(b, { r0: R, y0: -0.3, y1: DOME, thick: 1.4, course: [0.8, 1.05], stone: [1.6, 2.4], open: isOpen });
  for (let i = 0, n = 56; i < n; i++) {
    const a = i / n * Math.PI * 2, r = R - 0.7;
    if (Math.abs(wrap(a)) < door + 0.02) continue;
    let top = 0;
    while (top < DOME && (!isOpen(a, top + 0.3) || (top > 3 && top < 6.6 && !isOpen(a, 8)))) top += 0.4;
    if (top > 0.3) { b.block(Math.sin(a) * r, Math.cos(a) * r, Math.PI * 2 * R / n + 0.1, 1.4, -1, top); Object.assign(b.solid[b.solid.length - 1], { rot: a }); }
  }
  // Pilasters and a cornice round the outside.
  for (let k = 0; k < 16; k++) { const a = (k + 0.5) * Math.PI / 8; if (Math.abs(wrap(a - FELL)) > 0.45) b.posed([Math.sin(a) * (R + 0.2), 0, Math.cos(a) * (R + 0.2)], [0, a, 0], () => b.box(0, -0.2, 0, 1.1, DOME - 0.2, 0.5, OLD_PALE, false)); }
  ringCourse(b, { r: R - 0.4, y: DOME - 0.45, h: 0.7, thick: 2, stone: [1.8, 2.6], open: a => Math.abs(wrap(a - FELL)) < 0.42 });
  // The dome: open along a slit to the north, and fallen in on one side.
  const lost = (a: number, up: number) => {
    const far = Math.hypot(wrap(a - FELL) * Math.cos(up), (up - 0.35) * 0.85), rag = 0.09 * Math.sin(a * 13 + up * 9) + 0.06 * Math.sin(a * 29);
    if (far + rag < 0.84) return true;
    const other = Math.hypot(wrap(a + 1.5) * Math.cos(up), up - 0.85);
    return other + rag < 0.24 || (Math.abs(Math.sin(a) * Math.cos(up)) * R < 2.5 && Math.cos(a) < 0 && up > 0.03);
  };
  domeCourses(b, { r: R - 0.1, y: DOME, thick: 0.7, bands: 13, stone: 2.2, open: lost });
  // Its ribs of bronze still reach over where the stone has gone.
  for (const a of [FELL - 0.5, FELL, FELL + 0.5]) for (let i = 0, n = a === FELL ? 4 : 9; i < n; i++) {
    const at = (t: number): Point => { const up = t / 10 * Math.PI / 2; return [Math.sin(a) * Math.cos(up) * (R - 0.6), DOME + Math.sin(up) * (R - 0.6), Math.cos(a) * Math.cos(up) * (R - 0.6)]; };
    bar(b, at(i), at(i + 1), 0.17, 0.17, VERDIGRIS_DARK, 5);
  }
  // Stars set in its inner side, and some of them still lit.
  for (let i = 0; i < 190; i++) {
    const a = b.random(-Math.PI, Math.PI), up = Math.asin(b.random(0.06, 0.97)), r = R - 0.95, isLit = b.random() < 0.6, size = b.random(0.07, 0.15);
    if (lost(a, up) || lost(a, up + 0.05)) continue;
    b.add(new THREE.OctahedronGeometry(size).translate(Math.sin(a) * Math.cos(up) * r, DOME + Math.sin(up) * r, Math.cos(a) * Math.cos(up) * r), isLit ? '#ffe9b0' : BRONZE, 0.1, isLit ? 1 : 0);
  }
  // The porch, half of it down.
  const front = 18.6;
  for (const [x, left] of [[-10.5, 7.6], [-6.8, 7.6], [-3.2, 7.6], [3.2, 7.6], [6.8, 3.1], [10.5, 1.2]]) b.column(x, front, 7.6, { r: 0.62, left });
  b.box(-3.65, 8.05, front, 15, 0.9, 1.5, OLD_PALE, false);
  b.set(-6.85, 0, front - 0.2, 0, () => pediment(b, 8.6, 9.4, 0, 2.2));
  b.set(7.5, 0, 17.6, 1.9, () => { for (let i = 0; i < 4; i++) b.posed([0.2 - i * 0.1, 0.5, i * 1.15 - 3.4], [Math.PI / 2, 0, 0.05 * i], () => b.drum(0, 0, 0, 0.6, 0.6, 1.1, OLD_PALE, 12)); b.block(0, -1, 1.1, 4.8, -1, 1); });

  b.set(0, 0, -1, Math.PI, () => telescope(b, 0.8));

  // Under the hole: what fell through it, and the wood that's grown up since.
  const under = (r: number, a: number): [number, number] => [Math.sin(a) * r, Math.cos(a) * r];
  for (const [r, a, size] of [[9.5, FELL, 2.4], [13, FELL + 0.35, 2], [12, FELL - 0.4, 1.8], [18.6, FELL, 2], [6.5, FELL + 0.9, 1.3]]) b.heap(...under(r, a), size, 1);
  for (const [r, a, size] of [[10.8, FELL + 0.05, 2.1], [11, FELL - 0.5, 1.1], [10.6, FELL + 0.65, 1.3], [11.8, 2.1, 0.95], [11.6, 3.9, 1.05], [12, 4.5, 0.85], [12.6, 5.75, 0.7], [20.8, FELL + 0.3, 1]]) b.tree(...under(r, a), size, b.random());
  for (let i = 0; i < 12; i++) b.scrub(...under(b.random(8, 14), b.random(0.4, 5.9)), b.random(0.4, 0.9));
  for (let i = 0; i < 90; i++) {
    const a = FELL + (i < 62 ? b.random(-0.95, 0.95) : b.random(1.5, 3.4)), up = b.random(0.3, 1.15);
    if (!lost(a, up) && (lost(a, up + 0.18) || lost(a + 0.14, up) || lost(a - 0.14, up))) b.creeper(...[Math.sin(a) * Math.cos(up) * (R - 0.9), DOME + Math.sin(up) * (R - 0.9), Math.cos(a) * Math.cos(up) * (R - 0.9)] as Point, b.random(3, 8));
  }
  for (let k = 0; k < 14; k++) { const a = k * 0.45 + 0.3; if (Math.abs(wrap(a - FELL)) > 0.4) b.set(Math.sin(a) * R, 0, Math.cos(a) * R, a, () => b.ivy(0, 0.1, b.random(2.5, 4), b.random(3, 8.5))); }
  for (let k = 0; k < 6; k++) { const a = k * 0.95 + 0.6; if (Math.abs(wrap(a - FELL)) > 0.4) b.set(Math.sin(a) * (R - 1.5), 0, Math.cos(a) * (R - 1.5), a, () => b.ivy(0, -0.06, 3, b.random(2.5, 6), -1)); }
  // Desks, and a chair still pulled up to one.
  for (const a of [-1.1, -2.1, 2.7]) b.set(...[Math.sin(a) * 12, 0, Math.cos(a) * 12] as Point, a, () => { b.box(0, 0.7, 0, 1.9, 0.12, 0.95, OLD_BUFF); for (const s of [-1, 1]) b.box(s * 0.7, 0, 0, 0.25, 0.7, 0.8, OLD_BASE, false); b.box(0.2, 0, -0.9, 0.5, 0.45, 0.45, TIMBER, false).box(0.2, 0.45, -1.1, 0.5, 0.5, 0.07, TIMBER, false); b.posed([-0.4, 0.86, 0], [0, 0.4, 0], () => gear(b, 0.24, 0.05, 12, BRONZE)); });
}

// ── The hall of the map ───────────────────────────────────────────────────────

export function mapHall(b: CityBuilder) {
  const { x, z, w, d, facing } = MAP_HALL, high = 7.5;
  b.set(x, 0, z, facing, () => {
    b.run(-w / 2, d / 2, w / 2, d / 2, { thick: 0.9, ...FINE, top: broken(b, w, high, 3.5, [[7, 2.5]], 0.12), holes: [[-1.6, 1.6, -0.6, 4.4]], ivy: 0.4 });
    b.run(-w / 2, -d / 2, w / 2, -d / 2, { thick: 0.9, ...FINE, top: broken(b, w, high, 2, [[-4, 3]]) });
    for (const s of [-1, 1]) b.run(s * (w / 2 - 0.45), -d / 2, s * (w / 2 - 0.45), d / 2, { thick: 0.9, ...FINE, top: broken(b, d, high, 1.8, [[s * 5, 3.5]]), ivy: 0.25 });
    b.box(0, 4.4, d / 2 + 0.1, 4.4, 0.7, 1.3, OLD_PALE, false);
    for (const s of [-1, 1]) { b.column(s * 2.6, d / 2 + 1.5, 5, { r: 0.42, left: s < 0 ? 5 : 2.6 }); for (const k of [-6, 0, 6]) b.column(s * (w / 2 - 1.6), k, 6, { r: 0.36, left: b.random() < 0.5 ? 6 : b.random(0.8, 4) }); }
    // Shelves for thousands of scrolls. They're bare: someone took them, every one.
    for (const s of [-1, 1]) b.set(s * 5, 0, -d / 2 + 0.75, 0, () => { b.box(0, 0, 0, 5.4, 3.4, 0.5, OLD_BUFF); for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) b.box(-2.25 + c * 0.75, 0.3 + r * 0.76, 0.2, 0.56, 0.54, 0.14, DARK, false); });
    b.set(0, 0, -0.5, 0, () => b.during(SEASON.swept, () => floorMap(b))); // no snow lies on it: there's something left in it yet
    b.tiles(-5, 7, 6, 4, 22).tiles(6, -7, 5, 5, 16).heap(6.8, 7.6, 1.2, 0.6);
    b.tree(-6.4, 6.6, 0.55);
  });
}

// The continent in relief, 13 m by 14, the coast at -x and its heart at +x.
function floorMap(b: CityBuilder) {
  const W = 13, D = 14, Y = 0.34, SEA = '#3f6468', LAND = ['#8f8a76', '#878a70', '#96907c'], HIGHS = '#a39f96', LINE = BRONZE;
  b.block(0, 0, W + 0.8, D + 0.8, -1, Y);
  for (const s of [-1, 1]) b.box(s * (W / 2 + 0.2), -0.2, 0, 0.4, Y + 0.22, D + 0.8, OLD_PALE, false).box(0, -0.2, s * (D / 2 + 0.2), W, Y + 0.22, 0.4, OLD_PALE, false);
  const coast = (v: number) => -4.4 + Math.sin(v * 0.8) * 0.7 + Math.sin(v * 1.9 + 1) * 0.35;
  for (let u = -W / 2 + 0.25; u < W / 2; u += 0.5) for (let v = -D / 2 + 0.25; v < D / 2; v += 0.5) {
    const isSea = u < coast(v);
    b.box(u, -0.1, v, 0.49, Y + (isSea ? 0.05 : 0.1) + (isSea ? 0 : b.random(0, 0.02)), 0.49, isSea ? SEA : b.pick(LAND), false);
  }
  const ground = Y + 0.02;
  // Mountains, in ranges that close round the middle.
  for (let i = 0; i < 46; i++) {
    const t = b.random(-1, 1), ringed = i % 2, a = b.random(0.5, 5.8), u = ringed ? 4 + Math.cos(a + Math.PI) * 1.9 : -0.6 + Math.sin(t * 4) * 0.8, v = ringed ? -1 + Math.sin(a + Math.PI) * 2.5 : t * 6.3;
    if (u > W / 2 - 0.4) continue;
    b.add(new THREE.ConeGeometry(b.random(0.22, 0.42), b.random(0.25, 0.62), 5).translate(u + b.random(-0.25, 0.25), ground + 0.2, v + b.random(-0.25, 0.25)), HIGHS, 0.16);
  }
  const line = (points: [number, number][], hex: string, wide: number, y: number) => points.slice(1).forEach(([u, v], i) => { const [pu, pv] = points[i], long = Math.hypot(u - pu, v - pv); b.posed([(u + pu) / 2, y, (v + pv) / 2], [0, Math.atan2(u - pu, v - pv), 0], () => b.box(0, 0, 0, wide, 0.035, long + wide * 0.6, hex, false)); });
  line([[2, 4.5], [0.4, 3.6], [-1.6, 3.9], [-3.2, 3.2], [-4.6, 3.4]], SEA, 0.14, ground); line([[1.5, -4.6], [-0.2, -3.4], [-2, -3.8], [-4.4, -3]], SEA, 0.12, ground);
  // The cities, a tower to each, and the roads between them.
  const HERE: [number, number] = [-2.9, 0.4], HEART: [number, number] = [4, -1];
  const CITIES: [number, number, number][] = [[-1.4, 5.2, 0.3], [0.6, 1.6, 0.42], [-1.7, -5.4, 0.3], [1.2, -2.6, 0.5], [2.3, 5.6, 0.36], [5.2, 4.2, 0.42], [3.4, -5.6, 0.46]];
  line([HERE, [0.6, 1.6], [2.3, 0.4], HEART], LINE, 0.06, ground + 0.02); line([[-1.4, 5.2], [0.6, 1.6], [1.2, -2.6], [-1.7, -5.4]], LINE, 0.05, ground + 0.02); line([[2.3, 5.6], [5.2, 4.2], HEART, [3.4, -5.6], [1.2, -2.6]], LINE, 0.05, ground + 0.02);
  for (const [u, v, h] of CITIES) b.drum(u, ground, v, 0.14, 0.09, h, VERDIGRIS, 7).drum(u, ground + h, v, 0.12, 0.01, 0.16, BRONZE, 7);
  b.drum(HERE[0], ground, HERE[1], 0.16, 0.1, 0.42, '#a3302a', 8).drum(HERE[0], ground + 0.42, HERE[1], 0.13, 0.01, 0.18, BRONZE, 8); // this one, in red
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, r = i ? 0.36 : 0; b.drum(HEART[0] + Math.sin(a) * r, ground, HEART[1] + Math.cos(a) * r, 0.1, 0.07, i ? 0.55 + (i % 3) * 0.12 : 1.5, '#e0b04a', 7, 0.55).drum(HEART[0] + Math.sin(a) * r, ground + (i ? 0.55 + (i % 3) * 0.12 : 1.5), HEART[1] + Math.cos(a) * r, 0.09, 0.01, 0.2, '#e0b04a', 7, 0.55); }
  b.light([HEART[0], ground + 1.2, HEART[1]], 1.6, '#ffcf6a');
}

// ── The garden, the twelve, the theatre ───────────────────────────────────────

export function garden(b: CityBuilder) {
  b.set(GARDEN.x, 0, GARDEN.z, 0, () => {
    orrery(b);
    for (let k = 0; k < 14; k++) {
      const a = (k + 0.5) / 14 * Math.PI * 2, x = Math.sin(a) * 11.8, z = Math.cos(a) * 11.8;
      if (Math.abs(wrap(a)) < 0.3) continue;
      b.column(x, z, 4.4, { r: 0.34, left: b.random() < 0.55 ? 4.4 : b.random(0.6, 3) });
      if (k % 3 === 0) b.scrub(x * 0.9, z * 0.9, 1);
    }
    for (const [x, z, s] of [[-8.4, -8.2, 1.15], [9, -7.6, 1.05], [-10, 5, 0.9], [3, -10.4, 1.2]]) b.tree(x, z, s);
    for (const a of [0.8, 2.4, 4, 5.4]) b.set(Math.sin(a) * 10.6, 0, Math.cos(a) * 10.6, a, () => { b.box(0, 0.4, 0, 2.2, 0.16, 0.6, OLD_PALE); for (const s of [-1, 1]) b.box(s * 0.8, -0.1, 0, 0.3, 0.5, 0.5, OLD_BUFF, false); });
  });
}

const LEFT_BEHIND = 8; // which alcove still has someone in it
export function twelve(b: CityBuilder) {
  const { x, z, w, d } = NICHES;
  b.set(x, 0, z, Math.PI, () => {
    b.run(-w / 2, -d / 2 + 0.5, w / 2, -d / 2 + 0.5, { thick: 1, ...FINE, top: broken(b, w, 7, 5.6, [[-9, 3]], 0.12), ivy: 0.3 });
    for (const s of [-1, 1]) b.run(s * (w / 2 - 0.45), -d / 2, s * (w / 2 - 0.45), d / 2, { thick: 0.9, ...FINE, top: broken(b, d, 6.6, 1.5, [[4, 3]]), ivy: 0.3 });
    const each = (w - 2) / 12;
    for (let i = 0; i <= 12; i++) { const px = -w / 2 + 1 + i * each; b.box(px, -0.2, -d / 2 + 1.8, 0.5, 5.4, 1.7, OLD_PALE); }
    for (let i = 0; i < 12; i++) {
      const px = -w / 2 + 1 + (i + 0.5) * each, pz = -d / 2 + 1.8;
      if (i !== 2 && i !== 3) b.box(px, 5.2, pz, each + 0.1, 0.55, 1.9, OLD_BUFF, false);
      b.box(px, -0.2, pz, each - 0.4, 0.55, 1.7, OLD_BUFF).box(px, 0.35, pz - 0.7, each - 0.5, 4.8, 0.1, '#5a5751', false);
      for (let k = 0; k <= i; k++) b.box(px - 0.7 + (k % 6) * 0.26, 0.2 - Math.floor(k / 6) * 0.15, pz + 0.87, 0.05, 0.11, 0.04, CUT, false); // its number, in strokes
      if (i === LEFT_BEHIND) b.set(px, 0.35, pz + 0.1, 0, () => standing(b));
      else for (const s of [-1, 1]) b.box(px + s * 0.38, 0.34, pz + 0.15, 0.4, 0.02, 0.8, DARK, false); // where its feet stood
    }
    for (let i = 0; i < 9; i++) if (i !== 4) b.column(-w / 2 + 1.2 + i * (w - 2.4) / 8, d / 2 - 0.7, 5.6, { r: 0.48, left: b.random() < 0.5 ? 5.6 : b.random(0.7, 4) });
    b.tiles(0, 0.5, w - 4, 6, 60).heap(-9.5, 0.5, 1.8, 0.7).heap(10, 1.5, 1.4, 0.6);
    for (let i = 0; i < 6; i++) { const at = b.random(-13, 13); b.timber([at, 0.15, b.random(-2, 1)], [at + b.random(-3, 3), b.random(0.2, 2.6), b.random(1, 5)], 0.15); }
    b.tree(-12.4, 2.6, 0.9).tree(13, 0.6, 0.7);
  });
}

export function theatre(b: CityBuilder) {
  b.set(THEATRE.x, 0, THEATRE.z, -Math.PI / 2, () => {
    const TIERS = 9, half = Math.PI / 2 + 0.12, isOpen = (a: number) => Math.abs(a) < Math.PI - half;
    for (let i = 0; i < TIERS; i++) {
      const r = 8 + i * 1.25, top = (i + 1) * 0.5, gone = (a: number) => Math.abs(a - 2.2 - i * 0.03) < 0.05 + i * 0.016;
      // The stones and what you stand on are the same boxes, and overlap, so there's nothing to fall
      // between. The last row runs on back to the wall.
      const behind = i === TIERS - 1 ? 0.75 : 0.05, deep = 1.3 + behind, mid = r + behind / 2;
      for (let k = 0, n = Math.ceil(half * 2 * r / 2.2); k < n; k++) {
        const a = Math.PI - half + (k + 0.5) / n * half * 2, wide = 2 * (r + 0.65 + behind) * Math.tan(half / n) + 0.04;
        // Where the rows have broken down each has sunk to the height of the one below, so you can always climb out.
        const sunk = gone(wrap(a)), high = sunk ? top - 0.5 : top;
        if (high < 0.1) continue;
        b.block(Math.sin(a) * mid, Math.cos(a) * mid, wide, deep, -1, high); Object.assign(b.solid[b.solid.length - 1], { rot: a });
        const cut = b.random(0.35, 0.65) * wide, held = k === 0 || k === n - 1 || i === TIERS - 1; // its underside would show
        b.posed([Math.sin(a) * mid, 0, Math.cos(a) * mid], [0, a, 0], () => {
          for (let y1 = high, y0 = high - 0.95; y1 > -0.2; y1 = y0, y0 -= 0.95) {
            for (const [x, w] of [[(cut - wide) / 2, cut], [cut / 2, wide - cut]]) b.posed([x, (y0 + y1) / 2, 0], sunk ? [b.random(-0.05, 0.05), 0, b.random(-0.04, 0.04)] : [0, 0, 0], () =>
              b.add(new THREE.BoxGeometry(w - 0.012, y1 - y0 - 0.01, deep), oldStone(b, [Math.sin(a) * r + x, y0, Math.cos(a) * r]), 0.08));
            if (!held) break;
          }
        });
        if (i < 2 && !sunk) for (const u of [-0.6, 0, 0.6]) b.posed([Math.sin(a) * (r - 0.66), top - 0.24, Math.cos(a) * (r - 0.66)], [0, a, 0], () => b.box(u, 0, 0, 0.36, 0.06, 0.04, CUT, false).box(u, 0.1, 0, 0.26, 0.05, 0.04, CUT, false)); // names
      }
    }
    roundWall(b, { r0: 19.7, y0: -0.5, y1: 7, thick: 0.9, course: [0.7, 0.95], stone: [1.4, 2.3], open: (a, y) => isOpen(a) || y > 5.6 + 1.6 * Math.sin(a * 3 + 1) || Math.abs(a - 2.4) < 0.2 });
    for (let k = 0, n = 26; k < n; k++) { const a = Math.PI - half + (k + 0.5) / n * half * 2; if (Math.abs(wrap(a) - 2.4) < 0.22) continue; b.block(Math.sin(a) * 19.7, Math.cos(a) * 19.7, 2.75, 0.9, -1, 5.4 + 1.6 * Math.sin(wrap(a) * 3 + 1)); Object.assign(b.solid[b.solid.length - 1], { rot: a }); }
    // The stage, its back wall mostly down.
    b.box(0, -0.3, 6.6, 15, 1.2, 4.6, OLD_BUFF); for (const s of [-1, 1]) b.box(s * 6, -0.3, 3.95, 1.8, 0.75, 0.7, OLD_BASE);
    for (const [cx, left] of [[-6.5, 5.4], [-3.4, 5.4], [0, 2.2], [3.4, 5.4], [6.5, 1.1]]) b.column(cx, 8, 5.4, { r: 0.42, left, y: 0.9 });
    b.box(-4.95, 6.6, 8, 4.4, 0.7, 1, OLD_PALE, false);
    fallenStones(b, 1, 3.6, 12, 2.6, 1.6);
    b.tree(Math.sin(2.2) * 14.5, Math.cos(2.2) * 14.5, 1.1).tree(-8, -9.5, 0.75, undefined, 2.5).scrub(3, -9, 0.8, 1).scrub(-2.5, 1, 0.8).tree(-3.4, 1.4, 0.65);
  });
}

// ── The aqueduct ──────────────────────────────────────────────────────────────

// Spans i to j of it, coming in over the wall.
export const SPANS = Math.round((AQUEDUCT.x1 - AQUEDUCT.x0) / AQUEDUCT.span);
export function aqueduct(b: CityBuilder, i0: number, i1: number) {
  const { span, h } = AQUEDUCT, r = span / 2 - 1.1, top = h + r + 1.5, down = new Set([3, 7]);
  b.set(AQUEDUCT.x0, 0, AQUEDUCT.z, 0, () => {
    for (let i = i0; i < i1; i++) {
      const x = i * span, stump = down.has(i) && down.has(i - 1);
      stack(b, { x, w: 2.1, d: 3, y0: -0.6, y1: stump ? 4 : h, stone: 1.5, course: [0.8, 1.1], deep: -6 }); b.block(x, 0, 2.1, 3, -6, stump ? 4 : h);
      b.box(x, h, 0, 2.5, 0.45, 3.4, OLD_PALE, false);
      if (down.has(i)) {
        for (const s of [0, 1]) pierced(b, x + s * (span - 1.4), x + s * (span - 1.4) + 1.4, h + 0.45, () => top - 0.6, 2.7, () => false); // stubs either side
        b.heap(x + span * 0.35, 0.5, 2, 1.1); b.heap(x + span * 0.65, -0.8, 1.7, 0.9);
        continue;
      }
      const mid = x + span / 2;
      pierced(b, x, x + span, h + 0.45, () => top, 2.7, (px, y) => Math.hypot(px - mid, y - h - 0.45) < r);
      for (const s of [-1, 1]) b.box(mid, top, s * 1.1, span, 0.9, 0.45, OLD_PALE, false);
      b.block(mid, 0, span, 2.7, top - 1.2, top);
      if (b.random() < 0.6) b.creeper(x + b.random(1, 7), top - 0.2, 1.5, b.random(3, 7));
      if (b.random() < 0.7) b.set(x, 0, 1.5, 0, () => b.ivy(0, 0.05, 2.2, b.random(4, 9)));
    }
    if (i1 < SPANS) return;
    // The cistern it filled.
    b.set(SPANS * span + 1.2, 0, 0, 0, () => { stack(b, { w: 4.6, d: 6, y0: -0.6, y1: h + 2.4, stone: 1.9, course: [0.8, 1.1], deep: -4 }); b.block(0, 0, 4.6, 6, -4, h + 2.4); b.box(0, h + 2.4, 0, 5.2, 0.5, 6.6, OLD_PALE, false); b.ivy(0, 3.1, 4, 8); });
  });
}

// ── The coil's yard, and the ship ─────────────────────────────────────────────

export function engineYard(b: CityBuilder) {
  b.set(ENGINE.x, 0, ENGINE.z, 0, () => {
    coil(b);
    // Trees killed where they stood, all leaning away.
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + 0.2, r = 13.5 + (i % 3) * 1.8, x = Math.sin(a) * r, z = Math.cos(a) * r, h = b.random(3.5, 6), out = h * 0.35;
      const at = (t: number): Point => [x + Math.sin(a) * out * t * t, h * t - 0.2, z + Math.cos(a) * out * t * t];
      b.limb([at(0), at(0.4), at(0.75), at(1)], [0.26, 0.19, 0.12, 0.03], '#2f2a26', 6, 0.15);
      for (let k = 0; k < 5; k++) { const t = 0.4 + k * 0.12, p = at(t), way = a + b.random(-1.3, 1.3), long = b.random(0.8, 1.9); b.limb([p, [p[0] + Math.sin(way) * long, p[1] + long * 0.5, p[2] + Math.cos(way) * long]], [0.08, 0.015], '#2f2a26', 4); }
      b.block(x, z, 0.5, 0.5, -1, 3, true);
    }
    // What's left of the yard's wall.
    for (let k = 0; k < 4; k++) { const a = k * 1.5 + 0.55, x = Math.sin(a) * 17.4, z = Math.cos(a) * 17.4, [ox, oz] = turn(4, 0, a); b.run(x - ox, z - oz, x + ox, z + oz, { thick: 0.8, ...FINE, mossy: 0, top: broken(b, 8, 3.4, 0.4, [[b.random(-2, 2), 2]]) }); }
  });
}
// The burned ground, for the flat parts.
export function burnt(b: CityBuilder) {
  const N = 40, edge = (k: number, r: number): Point => { const a = k % N / N * Math.PI * 2, far = r * (1 + 0.1 * Math.sin(a * 5) + 0.07 * Math.sin(a * 11 + 1)); return [ENGINE.x + Math.sin(a) * far, 0.03, ENGINE.z + Math.cos(a) * far]; };
  const rounds = [0.02, 0.45, 0.72, 0.9].map(t => Array.from({ length: N + 1 }, (_, k) => edge(k, ENGINE.r * t)));
  b.loft(rounds.slice(0, 2).reverse(), '#2b2826', 0.2).loft(rounds.slice(1, 3).reverse(), '#38332e', 0.25).loft(rounds.slice(2).reverse(), '#4a4338', 0.35);
}

export function ship(b: CityBuilder) {
  const { from, to, r } = SHIP;
  b.set(from.x, 0, from.z, Math.atan2(to.x - from.x, to.z - from.z), () => {
    skyship(b, Math.hypot(to.x - from.x, to.z - from.z), r);
    b.tree(2.2, 24, 1.1).tree(-1.6, 38, 0.8).scrub(1, 12, 1).scrub(-2, 30, 0.9).scrub(0.5, 47, 0.9);
    for (let i = 0; i < 7; i++) b.creeper(b.random(-3, 3), b.random(6, 8), b.random(8, 40), b.random(1.5, 4));
  });
}

// ── The north gate ────────────────────────────────────────────────────────────

// An arch with a pair of doors. It was barred from within, and then the bars were
// taken down and the doors swung out: it stands open. What's drawn faces the City, at +z. message: whether
// anything's painted by it.
export function northGate(b: CityBuilder, message = true) {
  if (message) b.posed([MESSAGE.x, MESSAGE.y, MESSAGE.z - 0.05], [0, 0, 0], () => painted(b, MESSAGE));
  b.set(0, 0, NORTH.z, 0, () => {
    const high = 16, { r: R, spring: SPRING } = NORTH;
    for (const s of [-1, 1]) {
      const top = s < 0 ? 19 : 16.5;
      stack(b, { x: s * 14.6, w: 10.4, d: 10, y0: -0.6, y1: top, stone: 2.5, course: [0.9, 1.2], deep: -3 }); b.block(s * 14.6, 0, 10.4, 10, -3, top);
      for (let k = 0; k < 4; k++) if (b.random() < 0.8) b.box(s * 14.6 + (k - 1.5) * 2.8, top, 4.6, 1.5, 1.4, 0.7, OLD_BASE, false);
      b.set(s * 14.6, 0, 5, 0, () => { sunburst(b, 0, 12, 0.15, 2); if (s > 0) b.ivy(s * 2, 0.1, 4, 8); }); // none over what's painted
    }
    pierced(b, -9.5, 9.5, -0.8, x => high - Math.max(0, x - 5) * 0.4, 4.4, (x, y) => y > 0 && Math.hypot(x, Math.max(0, y - SPRING)) < R + (y > SPRING ? 0.6 : 0.1));
    // Dressed stone up its sides and round the arch.
    for (const s of [-1, 1]) {
      for (let k = 0; k < 7; k++) b.box(s * (R + 0.6), k * SPRING / 7, 0, k % 2 ? 1.2 : 1.45, SPRING / 7 - 0.015, 4.9, k % 2 ? OLD_BUFF : OLD_PALE, false);
      b.block(s * (R + 9.5) / 2, 0, 9.5 - R, 4.8, -3, high - 2);
    }
    for (let i = 0; i < 17; i++) { const a = (i + 0.5) / 17 * Math.PI, r = R + 0.7; b.add(new THREE.BoxGeometry(r * Math.PI / 17 + 0.1, 1.4, i === 8 ? 5.3 : 4.9).rotateZ(a + Math.PI / 2).translate(Math.cos(a) * r, SPRING + Math.sin(a) * r, 0), i % 2 ? OLD_BUFF : OLD_PALE, 0.07); }
    for (let x = -R + 0.26; x < R; x += 0.52) b.block(x, 0, 0.52, 4.8, SPRING + Math.sqrt(Math.max(0, R * R - x * x)), high - 2);
    // Its doors, a leaf hinged at either side, swung out, away from the City.
    for (const s of [-1, 1]) {
      for (const y of [0.8, SPRING - 1.6]) b.drum(s * (R + 0.05), y, -2.65, 0.24, 0.24, 1, IRON, 10);
      b.set(s * R, 0, -2.65, -s * (s < 0 ? 1.28 : 1.42), () => archedLeaf(b, s, R - 0.04, SPRING));
    }
    // The brackets on the towers for the three bars the doors were made fast to.
    for (const y of [3, 6.6, 10]) for (const s of [-1, 1]) b.box(s * 8.7, y - 0.55, 3.1, 1.2, 1.1, 1.7, IRON, false);
    // What had been heaped against them, dragged aside to clear the way out: some
    // to the left, short of what's painted, and the rest to the right.
    for (const [x, z] of [[-7.4, 6.2], [-7.8, 8.6], [9.6, 7.2], [11.8, 6.8], [14.2, 7.4], [16.6, 6.9]]) b.heap(x, z, b.random(1.2, 1.6), b.random(1.1, 1.5));
    for (const [x, z, f] of [[-6.6, 11.8, 0.5], [13.6, 10.6, -0.7]]) b.set(x, 0, z, f, () => cart(b));
    b.fallenColumn(13.6, 14.4, 1.35, 6.4, 0.5);
    b.set(17, 0.3, 9.4, 2.2, () => b.posed([0, 0.8, 0], [Math.PI / 2 - 0.35, 0, 0], () => figure(b, 4.4)));
    for (let i = 0; i < 12; i++) {
      const [x0, x1, z0, z1] = i % 3 ? [9.5, 17, 6, 8] : [-8.4, -6.6, 5.6, 9.2];
      b.posed([b.random(x0, x1), b.random(0.8, 1.5), b.random(z0, z1)], [b.random(-0.8, 0.8), b.random(0, 3), b.random(-0.8, 0.8)], () => b.box(0, 0, 0, b.random(0.8, 1.9), 0.12, b.random(0.5, 1), i % 2 ? TIMBER : '#6b5238', false));
    }
    b.posed([13, 1.7, 6.8], [0.4, 0.3, -1.2], () => lampPost(b));
    for (const s of [-1, 1]) b.set(s * 8.4, 0, 17.5, Math.PI + s * 0.22, () => engine(b));
    for (const s of [-1, 1]) b.set(s * 10.6, 0, 12.6, 0, () => lamp(b, s < 0 ? 'lit' : 'leaning'));
  });
}
// Half of a door that fills an arch `r` across to its middle, springing at
// `spring`: hinged at the origin, on the side s, and the same on both faces.
function archedLeaf(b: CityBuilder, s: number, r: number, spring: number) {
  const rim = Array.from({ length: 11 }, (_, i): Point => { const a = i / 20 * Math.PI; return [-s * r * (1 - Math.cos(a)), spring + r * Math.sin(a), 0]; });
  const shape = new THREE.Shape([[0, 0.08], [-s * r, 0.08], ...[...rim].reverse()].map(([x, y]) => new THREE.Vector2(x, y)));
  b.add(new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: false }).translate(0, 0, -0.11), VERDIGRIS_DARK, 0.1);
  for (let i = 0; i < 10; i++) bar(b, rim[i], rim[i + 1], 0.2, 0.2, BRONZE, 6);
  for (const x of [0.16, r - 0.16]) b.box(-s * x, 0.08, 0, 0.32, spring, 0.38, BRONZE, false);
  const rows = 3, tall = spring / rows;
  for (let k = 0; k <= rows; k++) b.box(-s * r / 2, 0.08 + k * tall - (k ? 0.12 : 0), 0, r, 0.24, 0.42, BRONZE, false);
  for (let k = 0; k < rows; k++) for (const c of [0.27, 0.73]) b.box(-s * r * c, 0.5 + k * tall, 0, r * 0.38, tall - 0.75, 0.32, VERDIGRIS, false);
  // Ribs spread from the middle of the arch, so that the two make a fan when they're shut.
  for (const i of [2, 4, 6, 8]) bar(b, [-s * r, spring, 0], rim[i], 0.17, 0.17, BRONZE, 6);
  for (const z of [-0.24, 0.24]) b.posed([-s * r / 2, 0.08 + tall * 1.5, z], [Math.PI / 2, 0, 0], () => gear(b, 0.8, 0.16, 14, BRONZE));
  b.block(-s * r / 2, 0, r, 0.5, -1, spring + r * 0.7);
}
function lampPost(b: CityBuilder) { b.drum(0, -2, 0, 0.1, 0.07, 4, VERDIGRIS_DARK, 7); }
// A handcart, tipped up on its shafts.
function cart(b: CityBuilder) {
  b.posed([0, 0.9, 0], [0.5, 0, 0.12], () => {
    b.box(0, 0, 0, 1.5, 0.1, 2.4, TIMBER, false);
    for (const s of [-1, 1]) { b.box(s * 0.75, 0.1, 0, 0.07, 0.5, 2.4, TIMBER, false); b.timber([s * 0.6, 0, 1.2], [s * 0.5, 0.1, 2.8], 0.05); ring(b, [s * 0.92, -0.15, 0], 0.62, 0.06, TIMBER, [0, Math.PI / 2, 0], undefined, 4, 16); for (let i = 0; i < 4; i++) b.posed([s * 0.92, -0.15, 0], [i * Math.PI / 4, 0, 0], () => b.box(0, -0.6, 0, 0.05, 1.2, 0.06, TIMBER, false)); }
  });
  b.block(0, 0, 1.8, 2.4, -1, 1.4);
}
