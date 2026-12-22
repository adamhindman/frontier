// What's in an Aurenni village, each piece drawn at the origin facing +z (its
// front, where you'd go to it), for aurenniVillage.ts to set down wherever
// aurenniPlan.ts says. Collision is drawn with each piece. All of it is either
// the ancients' stonework, standing where it fell, or wood, cloth and clay.

import * as THREE from 'three';
import { GATE_HALF, WHOLE, outside, type AurenniPlan, type Podium, type Slab, type Trade } from './aurenniPlan';
import { beam, jar } from './homeShapes';
import { hearth } from './humbleHomes';
import { buildModel } from './landmarkShapes';
import { OLD_PALE, OLD_STONES, fallenStones, masonry, stack } from './masonry';
import type { Builder, Point } from './modelBuilder';
import type { Act } from './peopleMotion';
import { turn } from './solids';
import type { Who } from './village';
import { blanket, pen, peltRack, vines } from './villageProps';

export const WOOD = '#6f563c', EARTH = '#5b4632', CLAY = '#b86b45', RED = '#a3302a', CREAM = '#d8c9a8', OCHRE = '#b98a54', GREEN = '#4d6b62', IRON = '#34302d';
const stone = (b: Builder) => OLD_STONES[Math.floor(b.random(0, OLD_STONES.length))];

// A small clay lamp burning, its flame at (x, y, z).
function flame(b: Builder, x: number, y: number, z: number, light = 0) {
  b.rock(x, y - 0.03, z, 0.09, 0.04, 0.06, CLAY, 0.1, 1).limb([[x + 0.07, y - 0.01, z], [x + 0.08, y + 0.13, z]], [0.03, 0.004], '#ffc65a', 5, 0, { glow: 1 });
  if (light) b.light([x + 0.08, y + 0.2, z], light, '#ffb25a');
}

// ── The podium ────────────────────────────────────────────────────────────────
// What an old temple stood on, its own walls round it to a little above the
// top, and steps up the front. The chief's house is built on it.

export function podium(b: Builder, { w, d, h, half, long }: Podium) {
  const cheek = 0.9, side = w / 2 - half - cheek, wall = { thick: 0.6, mossy: 0.35, stone: [0.6, 1.4] as [number, number] };
  const top = (s: number) => (u: number) => h + 0.32 + 0.25 * Math.sin(u * 0.9 + s);
  for (const s of [1, -1]) {
    const x = s * (half + cheek + side / 2);
    b.posed([x, 0, d / 2], [0, 0, 0], () => masonry(b, { ...wall, long: side, top: top(s) }));
    b.wall(x, d / 2, side, 0.6, h + 0.75);
    b.posed([s * w / 2, 0, 0], [0, Math.PI / 2, 0], () => masonry(b, { ...wall, long: d + 0.6, top: top(s * 3) }));
    b.wall(s * w / 2, 0, 0.6, d + 0.6, h + 0.75);
    stack(b, { x: s * (half + cheek / 2), z: d / 2 + long / 2 - 0.2, w: cheek, d: long + 0.8, y0: -0.3, y1: h + 0.4, stone: 0.9 });
    b.wall(s * (half + cheek / 2), d / 2 + long / 2 - 0.2, cheek, long + 0.8, h + 0.4);
  }
  b.posed([0, 0, -d / 2], [0, 0, 0], () => masonry(b, { ...wall, long: w, top: top(5) }));
  b.wall(0, -d / 2, w, 0.6, h + 0.75);
  // The steps, each a little worn, between the cheeks.
  const n = Math.ceil(h / 0.2), deep = long / n, m = Math.max(2, Math.round(half * 2 / 1.3)), each = half * 2 / m;
  for (let i = 0; i < n; i++) {
    const y = h * (i + 1) / n, z = d / 2 + long - deep * (i + 0.5);
    for (let k = 0; k < m; k++) b.box(-half + each * (k + 0.5), y - 0.5, z, each - 0.03, 0.5 + b.random(-0.025, 0.01), deep + 0.06, stone(b), false);
    // Out in the world you stand on what you bump into, not on the village's own ground (aurenniPlan.ts `groundOf`).
    b.solid.push({ x: 0, z, w: half * 2, d: deep, y0: -8, y1: y });
  }
  b.solid.push({ x: 0, z: 0, w, d, y0: -8, y1: h });
  // A few stones fallen from the top, and jars by the door.
  fallenStones(b, w / 2 - 2, d / 2 + 1.4, 6, 1.2, 1.1);
  fallenStones(b, -w / 2 + 1.2, -d / 2 - 1.3, 5, 1.1, 1.1);
}

// ── Paving and colonnades ─────────────────────────────────────────────────────

// The paving, in the village's own frame: worn and gappy towards the edges, and
// not under anything for which `under` is true. Its top is just clear of the
// village's turf (at 0.03 m); out in the world, draw it with `Village.flatMaterial`.
export function paving(b: Builder, slabs: Slab[], under: (x: number, z: number) => boolean) {
  slabs.forEach((s, i) => b.posed([s.x, 0, s.z], [0, s.facing, 0], () => {
    for (let v = -s.d / 2; v < s.d / 2 - 0.3; v += 1.15) for (let u = -s.w / 2; u < s.w / 2 - 0.3;) {
      const w = Math.min(b.random(0.9, 1.7), s.w / 2 - u), cu = u + w / 2, cv = v + 0.575, [ox, oz] = turn(cu, cv, s.facing), at = { x: s.x + ox, z: s.z + oz };
      const edge = Math.min(s.w / 2 - Math.abs(cu), s.d / 2 - Math.abs(cv)), gone = 0.1 + Math.max(0, 1 - edge / 2.2) * 0.5;
      if (b.random() > gone && !slabs.slice(0, i).some(o => outside(o, at) < 0) && !under(at.x, at.z))
        b.add(new THREE.BoxGeometry(w - 0.05, 0.2, 1.1).translate(cu, -0.045 + b.random(-0.01, 0.01), cv), stone(b), 0.08);
      u += w;
    }
  }));
}

// A column, or what's left of one, in the village's own frame, and the stones fallen from it.
function column(b: Builder, x: number, z: number, h: number, whole: boolean) {
  stack(b, { x, z, w: 1.2, d: 1.2, y0: -0.3, y1: 0.35, stone: 1.2 });
  for (let k = 0; k * 0.9 < h - 0.1; k++) b.drum(x + b.random(-0.03, 0.03), 0.35 + k * 0.9, z, 0.44 - k * 0.012, 0.43 - k * 0.012, Math.min(0.88, h - k * 0.9), k % 3 === 1 ? '#c9b59a' : OLD_PALE, 14);
  if (whole) b.box(x, h + 0.35, z, 1.15, 0.3, 1.15, OLD_PALE, false);
  else if (b.random() < 0.5) fallenStones(b, x + b.random(-1, 1), z + b.random(-1, 1), 3, 0.6, 0.8);
  b.solid.push({ x, z, w: 1.2, d: 1.2, rot: 0, y0: -8, y1: h + 0.35, round: true });
}

export function colonnades(b: Builder, { columns, lintels }: Pick<AurenniPlan, 'columns' | 'lintels'>) {
  for (const c of columns) column(b, c.x, c.z, c.h, c.whole);
  // Where two still stand whole, the stone across them.
  for (const [i, k] of lintels) {
    const p = columns[i], q = columns[k], long = Math.hypot(q.x - p.x, q.z - p.z) + 1.1;
    b.posed([(p.x + q.x) / 2, WHOLE + 0.65, (p.z + q.z) / 2], [0, Math.atan2(q.x - p.x, q.z - p.z), 0], () => b.box(0, 0, 0, 1.0, 0.7, long, OLD_PALE, false).box(0, 0.7, 0, 1.2, 0.2, long + 0.2, '#c9b59a', false));
  }
}

// ── The common fire and the long table ────────────────────────────────────────

export const FIRE_SEATS = 2.3; // how far from the fire its seats are
export const COOK: [number, number, number] = [0, 1.05, Math.PI];
// The fire everyone cooks on, a pot hung over it from three poles, and drums of old columns to sit on round it.
export function commonFire(b: Builder, seats: number[]) {
  hearth(b, 0, 0);
  for (let i = 0; i < 3; i++) { const a = i * 2.09 + 0.4; beam(b, [Math.cos(a) * 0.75, 0, Math.sin(a) * 0.75], [0, 1.75, 0], 0.03, WOOD); }
  beam(b, [0, 1.7, 0], [0, 0.95, 0], 0.012, IRON, 3);
  b.limb([[0, 0.58, 0], [0, 0.7, 0], [0, 0.95, 0]], [0.14, 0.27, 0.25], IRON, 10, 0, { cap: 0 });
  for (const a of seats) {
    const x = Math.sin(a) * FIRE_SEATS, z = Math.cos(a) * FIRE_SEATS;
    b.drum(x, -0.1, z, 0.36, 0.37, 0.55, b.random() < 0.5 ? OLD_PALE : '#c9b59a', 12);
    b.solid.push({ x, z, w: 0.72, d: 0.72, rot: 0, y0: -8, y1: 0.45, round: true });
  }
  jar(b, -0.9, 0, -1.1, 0.6, CLAY);
}

// Where people sit at the table: x, z.
export const TABLE_SEATS: [number, number][] = [[-2.3, -1.2], [-0.9, -1.2], [0.6, -1.2], [2.1, -1.2], [-1.6, 1.2], [0, 1.2], [1.5, 1.2]];
// Where everyone eats: an old architrave laid on drums, with benches either side.
export function longTable(b: Builder) {
  for (const x of [-2.4, 0, 2.4]) b.drum(x, 0, 0, 0.36, 0.36, 0.66, OLD_PALE, 12);
  b.box(0, 0.66, 0, 6.6, 0.16, 1.0, OLD_PALE);
  for (const s of [1, -1]) b.box(0, 0.36, s * 1.15, 6.0, 0.1, 0.4, WOOD).box(-2.3, 0, s * 1.15, 0.2, 0.36, 0.36, WOOD, false).box(2.3, 0, s * 1.15, 0.2, 0.36, 0.36, WOOD, false);
  for (let i = 0; i < 8; i++) b.drum(-2.7 + i * 0.75, 0.82, i % 2 ? 0.28 : -0.28, 0.07, 0.12, 0.07, CLAY, 9);
  b.drum(-1, 0.82, 0, 0.2, 0.3, 0.12, '#a08450', 10);
  for (let i = 0; i < 6; i++) b.blob(-1 + Math.cos(i) * 0.13, 0.96, Math.sin(i) * 0.13, 0.08, 0.07, i % 2 ? '#b85c3a' : '#8a9a3c');
  jar(b, 1.1, 0.82, 0.05, 0.45, CLAY);
}

// ── The lamp ──────────────────────────────────────────────────────────────────
// Every Aurenni village keeps a lamp burning in something the ancients built,
// filled with the oil they press, and someone to keep it. `keeper` is where they
// stand: x, z, facing.

export const HOLDERS: Record<AurenniPlan['holder'], { draw: (b: Builder) => void; keeper: [number, number, number] }> = {
  // On the altar of an old shrine, and more lamps on its step.
  shrine: {
    draw(b) {
      const m = buildModel('shrine', 'peaked');
      b.addColored(m.geometry.clone());
      b.solid.push(...m.solid);
      flame(b, 0, 1.55, 0, 3);
      for (const x of [-1.6, -0.9, 1.0, 1.7]) flame(b, x, 0.44, 2.6);
      jar(b, 2.4, 0.4, 2.2, 0.7, CLAY);
    },
    keeper: [1.0, 4.0, Math.PI],
  },
  // In a bronze bowl on top of a column that still stands, with a ladder up to it.
  column: {
    draw(b) {
      stack(b, { w: 1.6, d: 1.6, y0: -0.3, y1: 0.6, stone: 0.8 });
      for (let k = 0; k < 7; k++) b.drum(b.random(-0.03, 0.03), 0.6 + k * 0.86, 0, 0.42 - k * 0.012, 0.41 - k * 0.012, 0.84, k % 3 === 1 ? '#c9b59a' : OLD_PALE, 14);
      b.box(0, 6.62, 0, 1.15, 0.3, 1.15, OLD_PALE, false);
      b.drum(0, 6.92, 0, 0.25, 0.55, 0.3, '#8a6a3a', 12).drum(0, 7.18, 0, 0.5, 0.5, 0.04, '#3a2e22', 12);
      b.limb([[0, 7.1, 0], [0.05, 7.6, 0], [0, 7.85, 0]], [0.28, 0.16, 0.01], '#ffb347', 6, 0, { glow: 1 });
      b.light([0, 7.9, 0], 7, '#ffb25a');
      for (const x of [-0.27, 0.27]) beam(b, [x, 0, 1.9], [x * 0.8, 6.5, 0.48], 0.035, WOOD);
      for (let i = 1; i < 18; i++) { const t = i / 18; beam(b, [-0.27 + t * 0.054, t * 6.5, 1.9 - t * 1.42], [0.27 - t * 0.054, t * 6.5, 1.9 - t * 1.42], 0.022, WOOD); }
      jar(b, -1.1, 0, 0.6, 0.8, CLAY);
      b.wall(0, 0, 1.6, 1.6, 7);
    },
    keeper: [1.25, 1.35, -2.4],
  },
  // A row of little lamps in a niche in a stretch of old wall.
  niche: {
    draw(b) {
      masonry(b, { long: 6.2, thick: 0.8, top: u => 3.6 - Math.abs(u + 0.8) * 0.35 + Math.sin(u * 2.3) * 0.2, holes: [[-0.75, 0.75, 1.0, 2.3]], mossy: 0.5, course: [0.4, 0.6], stone: [0.6, 1.3] });
      b.box(0, 1.0, -0.36, 1.5, 1.3, 0.1, '#3b342c', false); // the back of the niche, in shadow
      b.box(0, 0.88, 0.05, 1.7, 0.14, 0.9, OLD_PALE, false);
      for (const x of [-0.5, 0, 0.5]) flame(b, x - 0.05, 1.06, 0, x === 0 ? 3 : 0);
      jar(b, 1.3, 0, 0.85, 0.7, CLAY); jar(b, 1.75, 0, 0.6, 0.5, '#c98a5c');
      b.wall(0, 0, 6.2, 0.8, 3);
    },
    keeper: [1.0, 1.7, Math.PI + 0.4],
  },
};

// ── The way in ────────────────────────────────────────────────────────────────

// A tomb by the old road, its writing to the front: a block on a plinth, and an
// urn on top. For looks only: it's TOMB across and high, for collision.
export const TOMB = { w: 2, h: 2.6 };
export function tomb(b: Builder) {
  stack(b, { w: 2, d: 2, y0: -0.3, y1: 0.45, stone: 1 });
  stack(b, { w: 1.6, d: 1.6, y0: 0.45, y1: 2.1 + b.random(-0.3, 0.4), stone: 0.8 });
  const top = 2.6;
  b.box(0, top - 0.5, 0, 1.8, 0.25, 1.8, OLD_PALE, false);
  if (b.random() < 0.6) jar(b, 0, top - 0.25, 0, 0.9, '#c9b59a'); else b.rock(0.4, top - 0.1, 0.2, 0.35, 0.25, 0.3, OLD_PALE, 0.2, 1);
  b.box(0, 0.9, 0.81, 1.1, 0.8, 0.04, '#c4bba6', false);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) b.box(-0.4 + i * 0.2, 1.48 - r * 0.22, 0.84, b.random(0.06, 0.14), 0.1, 0.015, '#6b665c', false);
}

export const GATES: Record<AurenniPlan['way'], (b: Builder) => void> = {
  // An arch the road still runs under.
  arch(b) {
    const m = buildModel('arch', 'single');
    b.addColored(m.geometry.clone());
    b.solid.push(...m.solid);
  },
  // The stumps of the two towers of a gate, and what's fallen from them.
  gate(b) {
    for (const s of [1, -1]) {
      const h = s > 0 ? b.random(3.6, 5.2) : b.random(1.8, 3.2);
      b.posed([s * GATE_HALF.gate, 0, 0], [0, 0, 0], () => stack(b, { x: s * 0.4, w: 2.4, d: 2.4, y0: -0.3, y1: h, stone: 1.1 }));
      b.wall(s * (GATE_HALF.gate + 0.4), 0, 2.4, 2.4, h);
      fallenStones(b, s * (GATE_HALF.gate + 2.6), b.random(-1.5, 1.5), 8, 1.4, 1.3);
    }
    b.posed([GATE_HALF.gate + 3.1, 0.35, 2.3], [0, 0.4, 0.08], () => b.box(0, -0.35, 0, 3.6, 0.7, 0.8, OLD_PALE, false));
  },
  // Tombs either side, as they lined every road out of a town.
  tombs(b) {
    for (const s of [1, -1]) {
      b.posed([s * GATE_HALF.tombs, 0, 0], [0, -s * Math.PI / 2, 0], () => tomb(b));
      b.wall(s * GATE_HALF.tombs, 0, TOMB.w, TOMB.w, TOMB.h);
    }
  },
};

// ── The trader and the hunter ─────────────────────────────────────────────────

export const TRADER_AT: [number, number] = [0.1, -1.75];
export function traderPlace(b: Builder) {
  blanket(b, 0, 0, [RED, CREAM]);
  b.posed([0.1, 0.24, -1.75], [0, 0.1, Math.PI / 2], () => b.drum(0, -0.6, 0, 0.36, 0.36, 1.2, OLD_PALE, 14));
  for (let i = 0; i < 3; i++) jar(b, -1.6 + i * 0.3, 0, -1.2 + (i % 2) * 0.3, 0.55 + i * 0.1, i % 2 ? '#c98a5c' : CLAY); // wine and oil
}
export { peltRack };

// ── Trades ────────────────────────────────────────────────────────────────────

export interface Hand extends Who { role: string; x: number; z: number; facing: number; act: Act }
export interface Workplace {
  draw: (b: Builder) => void;
  hands: Hand[];
  goats?: [number, number, number][]; // x, z, facing
}

const PLANTS = ['#6c8a3c', '#4f7a3e', '#5f7a3a'];

export const WORKPLACES: Record<Trade, Workplace> = {
  // Rows of vines on poles, for the wine they make.
  vines: {
    draw(b) {
      vines(b, -3.15, -2.85, 4, 4);
      b.drum(-2.1, 0, 3.3, 0.32, 0.26, 0.42, '#a08450', 10);
      for (let i = 0; i < 7; i++) b.blob(-2.1 + b.random(-0.15, 0.15), 0.46, 3.3 + b.random(-0.15, 0.15), 0.08, 0.1, '#5a2f52');
    },
    hands: [{ role: 'someone tending the vines', x: -2.1, z: 0.5, facing: 1.4, act: 'work', woman: true }, { role: 'a child', x: 0, z: -1.9, facing: 0.3, act: 'work', child: true }],
  },
  // A beam press for grapes and olives: a stone bed with a lip, the beam pulled down onto it and weighted with a stone.
  press: {
    draw(b) {
      b.drum(0, 0, -0.4, 1.0, 1.05, 0.55, OLD_PALE, 16).drum(0, 0.55, -0.4, 0.82, 0.82, 0.03, '#5a2f52', 16);
      b.box(0, 0.25, 0.65, 0.2, 0.12, 0.45, OLD_PALE, false);
      jar(b, 0, 0, 1.1, 0.75, CLAY);
      for (let i = 0; i < 3; i++) b.box(0, 0.6 + i * 0.12, -0.4, 1.1 - i * 0.12, 0.1, 1.1 - i * 0.12, i % 2 ? '#8a7350' : '#6e5a3e', false); // the bags of pulp
      for (const z of [-0.75, -0.05]) stack(b, { x: -2.2, z, w: 0.5, d: 0.5, y0: -0.3, y1: 2.6, stone: 0.5 });
      beam(b, [-2.5, 1.55, -0.4], [2.6, 1.15, -0.4], 0.14, WOOD, 6);
      beam(b, [2.45, 1.15, -0.4], [2.45, 0.45, -0.4], 0.015, '#c9bd9a', 3);
      b.rock(2.45, 0.32, -0.4, 0.4, 0.3, 0.35, '#8f887a', 0.2, 1);
      for (const [x, z, s] of [[-1.2, 1.1, 0.9], [-1.65, 0.8, 0.7], [1.3, 1.2, 1.1]] as const) jar(b, x, 0, z, s, x < 0 ? '#c98a5c' : CLAY);
      b.wall(0, -0.4, 2.1, 2.1, 0.6).wall(-2.2, -0.4, 0.5, 1.2, 2.6).wall(2.45, -0.4, 0.8, 0.7, 0.6);
    },
    hands: [{ role: 'the presser', x: 2.6, z: 0.75, facing: Math.PI + 0.3, act: 'work' }, { role: 'someone filling jars', x: -0.5, z: 1.55, facing: Math.PI - 0.3, act: 'work', woman: true }],
  },
  // A mill for olives: a stone on its edge rolled round a trough, pushed by a pole.
  mill: {
    draw(b) {
      b.drum(0, 0, 0, 1.3, 1.35, 0.75, OLD_PALE, 18).drum(0, 0.75, 0, 1.1, 1.1, 0.02, '#4f5530', 18);
      b.drum(0, 0.75, 0, 0.16, 0.16, 0.6, WOOD, 8);
      b.posed([0.55, 1.15, 0], [0, 0, Math.PI / 2], () => b.drum(0, -0.18, 0, 0.5, 0.5, 0.36, '#c9b59a', 14));
      beam(b, [-0.2, 1.15, 0], [2.4, 1.0, 0], 0.05, WOOD, 6);
      for (let i = 0; i < 2; i++) { b.drum(-1.9 + i * 0.6, 0, 1.2, 0.3, 0.24, 0.4, '#a08450', 10); for (let k = 0; k < 6; k++) b.blob(-1.9 + i * 0.6 + b.random(-0.13, 0.13), 0.44, 1.2 + b.random(-0.13, 0.13), 0.06, 0.06, i ? '#3d3a2a' : '#5d6a32'); }
      jar(b, -1.6, 0, -1.2, 0.9, CLAY);
      b.wall(0, 0, 2.7, 2.7, 0.75);
    },
    hands: [{ role: 'someone at the mill', x: 2.2, z: 0.55, facing: -Math.PI / 2 - 0.5, act: 'work' }],
  },
  // A pen of goats, for milk and cheese.
  goats: {
    draw(b) {
      pen(b, [[-3.6, -2.7], [3.3, -3], [3.9, 1.6], [0.9, 3.1], [-3.2, 2.4]]);
      for (let i = 0; i < 5; i++) b.blob(-2 + b.random(-0.6, 0.6), 0.1, -1.8 + b.random(-0.4, 0.4), 0.35, 0.18, '#c2aa5e');
    },
    hands: [{ role: 'a goatherd', x: 2.4, z: 3.6, facing: Math.PI + 0.4, act: 'stand' }],
    goats: [[-1.6, -0.6, 0.5], [0.5, -1.4, 2], [1.8, 0.5, 4], [-0.6, 1.0, 3], [2.4, -1.6, 5.5]],
  },
  // Rows of greens and beans.
  garden: {
    draw(b) {
      for (let r = 0; r < 5; r++) {
        const x = -1.8 + r * 0.9;
        b.box(x, -0.1, 0, 0.5, 0.18, 4.4, EARTH, false);
        for (let i = 0; i < 9; i++) b.blob(x, 0.17, -2 + i * 0.5, 0.17, r % 2 ? 0.22 : 0.13, PLANTS[(r + i) % 3]);
      }
      for (let i = 0; i < 3; i++) b.limb([[-2.6, 0, -1.5 + i * 1.5], [-2.6, 1.3, -1.5 + i * 1.5]], [0.025, 0.02], WOOD, 4);
      jar(b, 2.6, 0, 2.2, 0.8, CLAY);
    },
    hands: [{ role: 'a gardener', x: 0.45, z: 0.6, facing: 0.3, act: 'work', woman: true }],
  },
  // An old wall being built up again from the stones that fell from it.
  mason: {
    draw(b) {
      masonry(b, { long: 4.6, thick: 0.5, top: u => 1.5 - Math.max(0, u + 0.3) * 0.5, stone: [0.4, 0.8] });
      fallenStones(b, 1.8, 1.6, 9, 0.8, 1.1);
      for (let i = 0; i < 6; i++) b.box(-1.8 + (i % 3) * 0.5, Math.floor(i / 3) * 0.25, 1.4, 0.45, 0.25, 0.35, stone(b), false);
      b.box(0.4, 0, 1.9, 0.9, 0.25, 0.6, WOOD, false).box(0.4, 0.2, 1.9, 0.8, 0.06, 0.5, '#bfb6a2', false); // mortar
      b.wall(0, 0, 4.6, 0.5, 1.5);
    },
    hands: [{ role: 'the builder', x: 0.5, z: 0.9, facing: Math.PI, act: 'work' }],
  },
  // A loom with weights hung on the warp, under an awning, and cloth woven on it.
  loom: {
    draw(b) {
      for (const s of [1, -1]) b.limb([[s * 1.1, 0, -0.3], [s * 1.1, 2.3, -0.55]], [0.06, 0.05], WOOD, 6);
      beam(b, [-1.3, 2.15, -0.52], [1.3, 2.15, -0.52], 0.06, WOOD, 6);
      b.posed([0, 2.1, -0.5], [0.11, 0, 0], () => {
        b.box(0, -0.75, 0, 1.9, 0.75, 0.03, CREAM, false).box(0, -0.55, 0.02, 1.9, 0.12, 0.02, RED, false);
        for (let i = 0; i < 24; i++) b.box(-0.92 + i * 0.08, -1.7, 0, 0.012, 0.95, 0.012, '#e8dfc8', false);
        for (let i = 0; i < 12; i++) b.drum(-0.88 + i * 0.16, -1.86, 0.02 * (i % 2), 0.06, 0.06, 0.14, '#9a6a4a', 7);
      });
      for (const [x, z] of [[-1.5, 1.6], [1.5, 1.6], [-1.5, -1.2], [1.5, -1.2]]) b.limb([[x, 0, z], [x, 2.6 - (z < 0 ? 0 : 0.3), z]], [0.04, 0.035], WOOD, 5);
      b.loft([0, 1, 2].map(v => [-1.6, 0, 1.6].map((x): Point => [x, 2.6 - v * 0.15 - Math.abs(x) * 0.02, -1.25 + v * 1.45])), OCHRE, 0.06);
      b.box(1.9, 0, 0.6, 0.7, 0.4, 0.7, OLD_PALE, false);
      for (let i = 0; i < 3; i++) b.box(1.9, 0.4 + i * 0.07, 0.6, 0.6, 0.06, 0.5, [RED, CREAM, GREEN][i], false);
      b.wall(0, -0.45, 2.4, 0.4, 2.3).wall(1.9, 0.6, 0.7, 0.7, 0.6);
    },
    hands: [{ role: 'the weaver', x: 0.2, z: 0.75, facing: Math.PI, act: 'work', woman: true }],
  },
};
