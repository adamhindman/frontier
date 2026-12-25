// The City's houses, shops and baths, as the Aurenni still remember how to build
// them (homeShapes.ts): grey masonry, red tiles and columns by the door. Each
// drawn at the origin, its front at +z. What's come down of each came down in one
// place, so walls, floor and roof all break off round the same hole.

import * as THREE from 'three';
import { broken, DARK, TILES, TIMBER, type CityBuilder, type Heights } from './cityKit';
import type { Lot } from './cityPlan';
import { gable, jar } from './homeShapes';
import { OLD_BASE, OLD_BUFF, OLD_PALE } from './masonry';

const STOREY = 3.3, THICK = 0.55;
const CLAY = '#a0654a', CLOTHS = ['#7d3b34', '#8d8166', '#8b6d45', '#4a625b'];

export function building(b: CityBuilder, lot: Lot) {
  if (lot.kind === 'bare') { yard(b, lot); return; }
  if (lot.kind === 'baths') { baths(b, lot); return; }
  const { w, d, storeys, fallen } = lot, high = STOREY * storeys, hw = w / 2 - THICK / 2, hd = d / 2 - THICK / 2, rise = w * 0.2;
  // Where it fell in, and how far about.
  const cx = b.random(-0.5, 0.5) * w, cz = b.random(-0.5, 0.3) * d, hole = 1 + fallen * Math.hypot(w, d) * 0.62;
  const stands = (x: number, z: number, full: number) => {
    const far = Math.hypot(x - cx, z - cz) / hole, rag = 0.5 * Math.sin(x * 2.3 + z * 1.7 + cx * 9) + 0.35 * Math.sin(x * 4.1 - z * 3.3);
    return Math.max(0.35 + rag * 0.2, Math.min(full, (far - 0.75) * high * 2.2 + rag + 0.6));
  };
  const wall = { thick: THICK, course: [0.36, 0.6] as [number, number], stone: [0.7, 1.5] as [number, number], ivy: 0.22 };
  const window = (u: number, floor: number): [number, number, number, number] => [u - 0.45, u + 0.45, floor * STOREY + 1.15, floor * STOREY + 2.35];
  const front: Heights = u => stands(u, hd, high + rise * (1 - Math.abs(u) / (w / 2)));
  const isShop = lot.kind === 'shop', door = isShop ? w / 2 - 1.6 : b.random(-0.2, 0.2) * w;
  const upper = Array.from({ length: storeys - 1 }, (_, i) => [window(-w * 0.26, i + 1), window(w * 0.26, i + 1)]).flat();
  // A shop is open across most of its front, over a counter.
  const holes: [number, number, number, number][] = isShop ? [[door - 0.65, door + 0.65, -0.6, 2.4], [-w / 2 + 1, door - 1.2, 0.95, 2.5], ...upper]
    : [[door - 0.7, door + 0.7, -0.6, 2.4], ...[-w * 0.32, w * 0.32].filter(u => Math.abs(u - door) > 1.4).map(u => window(u, 0)), ...upper];
  b.run(-w / 2, hd, w / 2, hd, { ...wall, top: front, holes });
  b.run(-w / 2, -hd, w / 2, -hd, { ...wall, top: u => stands(u, -hd, high + rise * (1 - Math.abs(u) / (w / 2))), holes: upper });
  for (const s of [-1, 1]) b.run(s * hw, -hd, s * hw, hd, { ...wall, top: u => stands(s * hw, u, high), holes: Array.from({ length: storeys }, (_, i) => window(d * 0.12, i)) });
  // A wall across the middle, with a way through.
  if (d > 9) b.run(-w / 2, -0.8, w / 2, -0.8, { ...wall, thick: 0.4, ivy: 0, top: u => stands(u, -0.8, high * 0.9), holes: [[-0.6, 0.6, -0.6, 2.2]] });

  // The door's lintel and jambs, and columns by it.
  if (front(door) > 2.5) {
    b.box(door, 2.4, hd + 0.05, 2, 0.34, THICK + 0.2, OLD_PALE, false);
    for (const s of [-1, 1]) b.box(door + s * 0.78, 0, hd + 0.05, 0.22, 2.4, THICK + 0.12, OLD_PALE, false);
  }
  if (!isShop && w > 10) for (const s of [-1, 1]) b.column(door + s * 1.35, d / 2 + 0.35, 2.7, { r: 0.2, left: b.random() < 0.6 ? 2.7 : b.random(0.6, 2) });

  // What's left of the roof, its ridge front to back, the rafters under it, and the upper floor.
  const rows = 6, pieces = Math.round(d / 0.85), piece = (d + 0.5) / pieces, half = w / 2 + 0.3, tilt = Math.atan2(rise, half);
  const holds = (x: number, z: number, more = 0) => stands(x, z, high) >= high - 0.05 && Math.hypot(x - cx, z - cz) > hole * 1.35 + more;
  for (const s of [-1, 1]) {
    for (let i = 0; i < rows; i++) for (let k = 0; k < pieces; k++) {
      const t = (i + 0.5) / rows, x = s * half * (1 - t), z = -(d + 0.5) / 2 + piece * (k + 0.5);
      if (!holds(x, z) || b.random() < 0.05) continue;
      b.add(new THREE.BoxGeometry(Math.hypot(half, rise) / rows * 1.12, 0.09, piece * 0.98).rotateZ(-s * tilt).translate(x, high + rise * t + 0.16 + b.random(0, 0.04), z), b.pick(TILES), 0.09);
    }
    for (let z = -hd + 0.6; z < hd; z += 1.5) {
      if (!holds(s * hw, z, -1.2)) continue;
      const reach = holds(0, z, -0.5) ? 1 : b.random(0.25, 0.7);
      b.timber([s * hw, high + rise * 0.05, z], [s * hw * (1 - reach), high + rise * reach, z], 0.08);
    }
  }
  if (storeys > 1) for (let z = -hd + 0.7; z < hd - 0.3; z += 0.62) for (const s of [-1, 1]) {
    if (stands(s * hw, z, high) < STOREY + 0.6) continue;
    const reach = holds(0, z, -1) ? hw : hw * b.random(0.2, 0.75);
    b.add(new THREE.BoxGeometry(reach, 0.1, 0.56).translate(s * (hw - reach / 2), STOREY - 0.12, z), TIMBER, 0.16);
  }

  // What came down lies under where it was.
  const inX = THREE.MathUtils.clamp(cx, -w / 2 + 2, w / 2 - 2), inZ = THREE.MathUtils.clamp(cz, -d / 2 + 2, d / 2 - 2.4);
  b.tiles(inX, inZ, w * 0.55, d * 0.5, Math.round(10 + fallen * 26));
  b.heap(inX, inZ, 0.9 + fallen * 1.1, 0.35 + fallen * 0.3);
  if (Math.abs(cx) > w * 0.3) b.heap(Math.sign(cx) * (w / 2 + 0.3), inZ, 1, 0.45);
  for (let i = 0; i < 1 + storeys; i++) {
    const a = b.random(0, 6.28), long = b.random(2, 3.4), x = THREE.MathUtils.clamp(inX + Math.cos(a) * long, -hw + 0.4, hw - 0.4), z = THREE.MathUtils.clamp(inZ + Math.sin(a) * long, -hd + 0.4, hd - 0.4);
    b.timber([inX, 0.3, inZ], [x, Math.min(stands(x, z, high), b.random(1, 2.8)), z], 0.12);
  }
  if (lot.tree) { // no wider than there's room for between the walls
    const room = Math.min(hw - Math.abs(inX * 0.6), hd - Math.abs(inZ * 0.6)) - THICK;
    b.tree(inX * 0.6, inZ * 0.6, Math.min(b.random(0.6, 0.95), room / 3.8));
  }

  if (isShop) shopfront(b, w, d, door, front);
  else if (lot.laid) laidTable(b, inX > 0 ? -w * 0.22 : w * 0.22, d * 0.2);
  for (let i = 0; i < 3; i++) if (b.random() < 0.5) jar(b, b.random(-hw + 0.6, hw - 0.6), 0, -hd + 0.6, b.random(0.6, 1), CLAY);
}

// The counter, sockets worn in its top for jars, the posts of an awning, and a
// sign over it: what was sold, carved for those who couldn't read.
function shopfront(b: CityBuilder, w: number, d: number, door: number, front: Heights) {
  const x0 = -w / 2 + 1, x1 = door - 1.2, mid = (x0 + x1) / 2, long = x1 - x0;
  b.box(mid, 0.95, d / 2 - 0.2, long, 0.14, 0.95, OLD_PALE, false).block(mid, d / 2 - 0.2, long, 0.95, -1, 1.09);
  for (let x = x0 + 0.7; x < x1 - 0.5; x += 1.25) {
    b.drum(x, 1.06, d / 2 - 0.2, 0.26, 0.26, 0.05, DARK, 10);
    if (b.random() < 0.3) jar(b, x, 0.9, d / 2 - 0.2, 0.75, CLAY);
  }
  for (const x of [x0, x1]) {
    const up = b.random() < 0.55;
    if (up) b.timber([x, 0, d / 2 + 1.7], [x + b.random(-0.2, 0.2), 2.4, d / 2 + 1.7], 0.06);
    else b.timber([x, 0.08, d / 2 + 1.5], [x + b.random(0.8, 2), 0.08, d / 2 + 2], 0.06);
  }
  // A rag of the awning.
  if (b.random() < 0.5) {
    const hex = b.pick(CLOTHS), at = b.random(x0 + 0.5, x1 - 0.8);
    b.loft([0, 1, 2, 3].map(i => [0, 1, 2, 3].map((k): [number, number, number] => [at + k * 0.45, 2.55 - i * 0.28 - (k % 2) * i * 0.08, d / 2 + 0.15 + i * 0.3 + Math.sin(k + i) * 0.08])), hex, 0.12);
  }
  if (front(mid) < 3.2) return;
  b.box(mid, 2.55, d / 2 + 0.06, 1.7, 0.85, 0.16, OLD_PALE, false);
  const z = d / 2 + 0.16, cut = '#6b675f';
  [
    () => b.limb([[mid, 2.62, z], [mid, 2.85, z], [mid, 3.1, z], [mid, 3.3, z]], [0.06, 0.2, 0.18, 0.08], cut, 8),       // a jar
    () => { b.drum(mid - 0.3, 2.95, z, 0.17, 0.17, 0.06, cut, 9).drum(mid + 0.3, 2.95, z, 0.17, 0.17, 0.06, cut, 9); b.box(mid, 3.2, z, 0.95, 0.06, 0.08, cut, false); }, // scales
    () => { for (let i = 0; i < 8; i++) b.posed([mid, 2.97, z], [0, 0, i * Math.PI / 4], () => b.box(0, 0.16, 0, 0.09, 0.17, 0.08, cut, false)); b.add(new THREE.TorusGeometry(0.16, 0.05, 4, 12).translate(mid, 2.97, z), cut); }, // a gear
    () => b.add(new THREE.OctahedronGeometry(0.3).scale(0.6, 1, 0.3).translate(mid, 2.97, z), cut),                         // a lamp's glass
  ][Math.floor(b.random(0, 4))]();
}

// A table still set: whoever lived here got up in the middle of a meal.
function laidTable(b: CityBuilder, x: number, z: number) {
  b.box(x, 0.68, z, 1.9, 0.12, 0.95, OLD_BUFF, false).block(x, z, 1.9, 0.95, -1, 0.8);
  for (const s of [-1, 1]) b.box(x + s * 0.6, 0, z, 0.3, 0.68, 0.6, OLD_BASE, false);
  for (const [dx, dz] of [[-0.6, 0.25], [0.1, 0.28], [0.65, 0.2], [-0.3, -0.27], [0.45, -0.26]]) b.drum(x + dx, 0.8, z + dz, 0.07, 0.13, 0.05, CLAY, 9);
  jar(b, x, 0.8, z, 0.4, CLAY);
  b.box(x - 0.5, 0, z + 0.95, 0.5, 0.42, 0.4, TIMBER, false);
  b.posed([x + 0.6, 0.22, z + 1.1], [Math.PI / 2, 0.4, 0], () => b.box(0, -0.2, 0, 0.5, 0.42, 0.4, TIMBER, false)); // and one knocked over
}

// Where a house was cleared, or fell and was never put back: a garden wall, a well, trees.
function yard(b: CityBuilder, { w, d }: Lot) {
  const wall = { thick: 0.45, course: [0.3, 0.5] as [number, number], stone: [0.6, 1.3] as [number, number], ivy: 0.35 };
  b.run(-w / 2, d / 2 - 0.3, -1.2, d / 2 - 0.3, { ...wall, top: broken(b, w / 2, 1.5, 0.3) });
  b.run(1.2, d / 2 - 0.3, w / 2, d / 2 - 0.3, { ...wall, top: broken(b, w / 2, 1.5, 0.2, [[1, 1.5]]) });
  b.run(-w / 2 + 0.3, -d / 2, -w / 2 + 0.3, d / 2, { ...wall, top: broken(b, d, 1.9, 0.3, [[-1, 2]]) });
  b.drum(w * 0.2, 0, -0.5, 0.85, 0.8, 0.75, OLD_BUFF, 12).drum(w * 0.2, 0.72, -0.5, 0.58, 0.58, 0.05, DARK, 12).block(w * 0.2, -0.5, 1.7, 1.7, -1, 0.75, true);
  b.tree(-w * 0.2, -d * 0.18, b.random(0.8, 1.15)).scrub(w * 0.3, -d * 0.3, 0.9).scrub(-w * 0.35, d * 0.2, 0.7);
}

// A bath house: a pool gone green under what's left of its vault, and the
// pipes that once heated it, though there's no furnace.
function baths(b: CityBuilder, { w, d }: Lot) {
  const high = 5, wall = { thick: 0.7, course: [0.45, 0.7] as [number, number], stone: [0.8, 1.6] as [number, number], ivy: 0.3 }, hw = w / 2 - 0.35, hd = d / 2 - 0.35;
  b.run(-w / 2, hd, w / 2, hd, { ...wall, top: broken(b, w, high, 1.2, [[w * 0.35, 2]]), holes: [[-0.9, 0.9, -0.6, 3]] });
  b.run(-w / 2, -hd, w / 2, -hd, { ...wall, top: broken(b, w, high, 1, [[-w * 0.2, 2.4]]) });
  for (const s of [-1, 1]) b.run(s * hw, -hd, s * hw, hd, { ...wall, top: broken(b, d, high, 1, [[s * 2, 1.4]]) });
  b.box(0, 3, hd, 2.4, 0.4, 0.95, OLD_PALE, false);
  // The pool: its rim to sit on, and still water.
  const pw = w - 5, pd = d - 5;
  for (const s of [-1, 1]) b.box(0, 0, s * pd / 2, pw + 0.8, 0.45, 0.5, OLD_PALE).box(s * pw / 2, 0, 0, 0.5, 0.45, pd, OLD_PALE);
  b.box(0, -0.2, 0, pw, 0.42, pd, '#3d4f3d', false).block(0, 0, pw, pd, -1, 0.22);
  for (let i = 0; i < 9; i++) b.drum(b.random(-pw / 2 + 0.4, pw / 2 - 0.4), 0.22, b.random(-pd / 2 + 0.4, pd / 2 - 0.4), 0.2, 0.2, 0.02, '#6f8f3c', 7); // lily pads
  for (const x of [-hw + 0.7, hw - 0.7]) for (let i = 0; i < 3; i++) b.timber([x, 0.5 + i * 0.35, -hd + 0.6], [x, 0.5 + i * 0.35, hd - 0.6], 0.07);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.column(x * (pw / 2 + 0.75), z * (pd / 2 + 0.7), 3.8, { r: 0.28, left: b.random() < 0.5 ? 3.8 : b.random(0.8, 3) });
  b.scrub(hw - 1, -hd + 1, 1);
}

// Something the Aurenni still do: a carved face over the gable of a public building.
export function pediment(b: CityBuilder, w: number, y: number, z: number, rise: number) {
  gable(b, w, y, rise, z, 0.5, OLD_BASE);
  b.box(0, y - 0.45, z + 0.05, w + 0.5, 0.5, 0.8, OLD_PALE, false);
  b.rock(0, y + rise * 0.4, z + 0.35, rise * 0.22, rise * 0.3, 0.25, OLD_PALE, 0.04, 2);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; b.posed([0, y + rise * 0.4, z + 0.3], [0, 0, a], () => b.box(0, rise * 0.33, 0, 0.12, rise * 0.14, 0.1, OLD_BUFF, false)); }
}
