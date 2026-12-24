// What the things beside the old roads look like (roadside.ts): the same cut
// stone as everything else the ancients built (masonry.ts), but low, none
// much above head height, and unlike any landmark, since directions never name
// them. Metres, base at the origin, the road towards +z.

import * as THREE from 'three';
import { OLD_DEEP, OLD_PALE, OLD_STONES, fallenStones, masonry, oldStone, stack } from './masonry';
import { Builder, type Model } from './modelBuilder';
import type { RoadsideKind } from './roadside';

const SHADOW = '#1b1814', CUT = '#5f5f5a', MOSS = '#5c6b3f', PEBBLE = '#d8d3c8';

// About how tall each is, for the gallery and to check the models by.
export const ROADSIDE_HEIGHT: Record<string, number> = {
  'cairn.upright': 2.4, 'cairn.leaning': 2.15, 'cairn.tumbled': 0.65,
  'niche.whole': 1.95, 'niche.broken': 1.55,
  'footings.room': 0.85, 'footings.rooms': 0.9, 'footings.columns': 1.15,
  'station.yard': 2.9, 'station.court': 2.9, 'station.tumbled': 1.6,
};

const anyStone = oldStone;

const SHAPES: Record<RoadsideKind, Record<string, (b: Builder) => void>> = {
  cairn: {
    upright(b) { cairn(b, 7); b.wall(0, 0, 1.3, 1.3, 2.2); },
    leaning(b) {
      b.posed([0, 0, 0], [0.05, 0, -0.13], () => cairn(b, 6));
      fallenStones(b, 1.3, 0.4, 3, 0.5, 0.9);
      b.wall(0, 0, 1.3, 1.3, 1.9);
    },
    tumbled(b) {
      cairn(b, 2);
      fallenStones(b, 0.2, 0.3, 9, 1.4, 1);
      b.wall(0, 0, 1.3, 1.3, 0.6);
    },
  },
  niche: {
    whole(b) { niche(b, false); b.wall(0, 0, 1.2, 0.8, 1.9); },
    broken(b) {
      niche(b, true);
      b.posed([0.9, 0.15, 0.7], [0.3, 0.8, 1.2], () => b.box(0, -0.2, 0, 0.45, 0.4, 0.55, OLD_PALE, false));
      b.wall(0, 0, 1.2, 0.8, 1.5);
    },
  },
  footings: {
    room(b) { rooms(b, [5.2], 4.4); },
    rooms(b) { rooms(b, [4.2, 3.6], 4.4); },
    columns(b) {
      // The front of a porch or a row of shops: a low step, the stumps of its
      // columns, and the back wall's footing behind.
      stack(b, { w: 7, d: 1.5, y0: -0.5, y1: 0.25, deep: -1.3, course: [0.35, 0.4], stone: 1.2 });
      b.wall(0, 0, 7, 1.5, 0.25);
      [-2.6, -0.85, 0.85, 2.6].forEach((x, i) => {
        if (i === 2) return;
        const h = b.random(0.3, 0.9);
        b.drum(x, 0.25, 0, 0.36, 0.34, h, OLD_PALE, 10).drum(x, 0.25, 0, 0.42, 0.42, 0.12, OLD_DEEP, 10);
        b.wall(x, 0, 0.7, 0.7, 0.25 + h);
      });
      b.posed([0.9, 0.3, 1.4], [0, 0.4, Math.PI / 2], () => b.drum(0, -0.6, 0, 0.34, 0.34, 1.2, OLD_PALE, 10));
      b.posed([0, 0, -2.8], [0, 0, 0], () => masonry(b, { long: 7, thick: 0.55, base: -1.1, top: brokenTop(b, 0.15, 0.6), mossy: 0.5 }));
      b.wall(0, -2.8, 7, 0.55, 0.5);
      fallenStones(b, -1.2, -1.4, 5, 1.2, 0.8);
    },
  },
  station: {
    yard(b) { station(b, false, false); },
    court(b) { station(b, true, false); },
    tumbled(b) { station(b, b.random(0, 1) < 0.5, true); },
  },
};

// A stack of cut blocks, each course smaller, laid a little askew of the one below.
function cairn(b: Builder, courses: number) {
  stack(b, { w: 1.4, d: 1.4, y0: -0.4, y1: 0.05, deep: -0.6, course: [0.45, 0.45], stone: 0.7 });
  let y = 0.05, x = 0, z = 0;
  for (let i = 0; i < courses; i++) {
    const t = i / 7, w = 1.25 - t * 0.7, h = b.random(0.26, 0.34);
    x += b.random(-0.04, 0.04); z += b.random(-0.04, 0.04);
    b.add(new THREE.BoxGeometry(w, h - 0.02, w * b.random(0.85, 1)).rotateY(b.random(-0.35, 0.35)).translate(x, y + h / 2, z), anyStone(b), 0.1);
    y += h;
  }
  if (courses >= 6) b.add(new THREE.ConeGeometry(0.36, 0.32, 4).rotateY(b.random(0, 1)).translate(x, y + 0.16, z), OLD_PALE, 0.08);
  for (let i = 0; i < 4; i++) { const a = b.random(0, Math.PI * 2); b.blob(Math.sin(a) * 0.7, 0.05, Math.cos(a) * 0.7, b.random(0.15, 0.3), b.random(0.08, 0.15), MOSS); }
}

// One great block on a plinth, a round-headed niche cut in its face with a
// ledge for offerings, and a few pebbles left on it.
function niche(b: Builder, broken: boolean) {
  stack(b, { w: 1.5, d: 1.1, y0: -0.4, y1: 0.25, deep: -0.6, course: [0.32, 0.33], stone: 0.75 });
  const W = 1.15, D = 0.75, y0 = 0.25, y1 = 1.85;
  if (broken) {
    // Its top split off on one side.
    b.box(0, y0, 0, W, 0.95, D, OLD_PALE, false);
    b.box(-W / 4, y0 + 0.95, 0, W / 2, 0.35, D, OLD_PALE, false);
    b.add(new THREE.BoxGeometry(W / 2, 0.3, D).rotateZ(-0.5).translate(W * 0.2, y0 + 1.02, 0), OLD_PALE, 0.08);
  } else {
    b.box(0, y0, 0, W, y1 - y0, D, OLD_PALE, false);
    b.box(0, y1, 0, W + 0.14, 0.1, D + 0.1, OLD_STONES[1], false);
  }
  // The niche: dark, a little proud of the face so it reads as hollow.
  const front = D / 2 + 0.005, n0 = y0 + 0.4, n1 = y0 + 0.95, r = 0.24;
  b.add(new THREE.PlaneGeometry(r * 2, n1 - n0).translate(0, (n0 + n1) / 2, front), SHADOW, 0);
  if (!broken) b.add(new THREE.CircleGeometry(r, 12, 0, Math.PI).translate(0, n1, front), SHADOW, 0);
  b.box(0, n0 - 0.06, D / 2, r * 2 + 0.16, 0.07, 0.22, OLD_STONES[0], false);
  for (const [px, s] of [[-0.12, 0.05], [0.04, 0.04], [0.15, 0.035]]) b.blob(px, n0 + s * 0.6, D / 2 + 0.05, s, s * 0.7, PEBBLE);
  // A line cut under the niche, worn nearly away.
  b.box(0, y0 + 0.2, front, 0.7, 0.05, 0.02, CUT, false);
}

const T = 0.55; // metres: how thick the walls are

// A wall from (cx, cz) along x, or turned a quarter along -z, broken down
// unevenly between least and most metres high, with doorways (from and to,
// along it from its middle) and collision for what's tall enough to matter.
function brokenWall(b: Builder, cx: number, cz: number, len: number, turned: boolean,
  { least, most, doors = [], base = -1.1, bumps = 3 }: { least: number; most: number; doors?: [number, number][]; base?: number; bumps?: number }) {
  const top = brokenTop(b, least, most, Math.min(3, len / 2), bumps);
  b.posed([cx, 0, cz], [0, turned ? Math.PI / 2 : 0, 0], () =>
    // Carried well down, as it may stand across a slope.
    masonry(b, { long: len, thick: T, base, top, holes: doors.map(([u0, u1]) => [u0, u1, base - 1, 4]), mossy: 0.45, course: [0.25, 0.38], stone: [0.4, 0.9] }));
  // A block about every pace and a half, in the stretches between the doorways.
  const edges = [-len / 2, ...[...doors].sort((p, q) => p[0] - q[0]).flat(), len / 2];
  for (let s = 0; s + 1 < edges.length; s += 2) {
    const a = edges[s], span = edges[s + 1] - a, pieces = Math.ceil(span / 1.6);
    for (let i = 0; i < pieces && span > 0.05; i++) {
      const u0 = a + span * i / pieces, u1 = u0 + span / pieces, u = (u0 + u1) / 2;
      const h = Math.max(top(u0), top(u), top(u1));
      if (h < 0.3) continue;
      // Turned a quarter, the wall's x runs towards -z.
      b.solid.push(turned ? { x: cx, z: cz - u, w: T, d: span / pieces, y0: -8, y1: h } : { x: cx + u, z: cz, w: span / pieces, d: T, y0: -8, y1: h });
    }
  }
}

// The footings of rooms side by side along x, each `deep` deep: knee-high at
// most, broken down unevenly, a doorway in the front of each, towards the road.
function rooms(b: Builder, widths: number[], deep: number) {
  const long = widths.reduce((s, w) => s + w, 0), left = -long / 2, low = { least: 0.08, most: 0.9 };
  brokenWall(b, 0, -deep / 2, long + T, false, low);
  let x = left;
  for (const w of widths) {
    brokenWall(b, x + w / 2, deep / 2, w, false, { ...low, doors: [[-0.55, 0.55]] });
    b.box(x + w / 2, -0.35, deep / 2, 1.2, 0.42, T + 0.35, OLD_PALE, false); // the doorstep
    x += w;
  }
  for (let i = 0, at = left; i <= widths.length; at += widths[i] ?? 0, i++) brokenWall(b, at, 0, deep - T, true, low);
  fallenStones(b, left + long * 0.3, 0.3, 6, 1.6, 0.8);
  fallenStones(b, left + long * 0.8, -deep / 2 - 0.9, 4, 1, 0.8);
}

// A way station: a walled yard with its gateway on the road, a row of rooms
// along the back opening on it, and in the larger, more along one side and a
// trough. Walls still head-high in places, the gateway's piers higher;
// tumbled, little above the knee and one pier standing.
const YARD_W = 13, YARD_D = 11, GATE = 1.3; // metres: across, deep, half the gateway
function station(b: Builder, court: boolean, tumbled: boolean) {
  const hw = YARD_W / 2, hd = YARD_D / 2, base = -1.9;
  const high = tumbled ? { least: 0.1, most: 0.85, base } : { least: 0.35, most: 2.2, base, bumps: 4 };
  const inner = { least: high.least * 0.6, most: high.most * 0.75, base };
  brokenWall(b, 0, hd, YARD_W + T, false, { ...high, doors: [[-GATE, GATE]] });
  brokenWall(b, 0, -hd, YARD_W + T, false, high);
  brokenWall(b, -hw, 0, YARD_D - T, true, high);
  brokenWall(b, hw, 0, YARD_D - T, true, high);
  b.box(0, -0.35, hd, GATE * 2 - 0.1, 0.43, T + 0.5, OLD_PALE, false); // the threshold, worn hollow by wheels once

  // Rooms along the back, each with a door on the yard.
  const deep = 3.6, front = -hd + deep, n = 3, w = YARD_W / n;
  brokenWall(b, 0, front, YARD_W - T, false, { ...inner, doors: [-w, 0, w].map(c => [c - 0.5, c + 0.5] as [number, number]) });
  for (let i = 1; i < n; i++) brokenWall(b, -hw + w * i, -hd + deep / 2, deep - T, true, inner);
  if (court) {
    // More along the left side, from the back rooms to the front wall, and a trough in the yard.
    const side = -hw + deep, long = hd - front - T;
    brokenWall(b, side, (front + hd) / 2, long, true, { ...inner, doors: [[-long / 4 - 0.5, -long / 4 + 0.5], [long / 4 - 0.5, long / 4 + 0.5]] });
    brokenWall(b, -hw + deep / 2, (front + hd) / 2, deep - T, false, inner);
    b.box(2.6, -0.3, 0.3, 2.4, 0.95, 0.95, OLD_DEEP, false);
    b.add(new THREE.PlaneGeometry(2.1, 0.62).rotateX(-Math.PI / 2).translate(2.6, 0.66, 0.3), SHADOW, 0);
    b.wall(2.6, 0.3, 2.4, 0.95, 0.65);
  }

  // The gateway's piers, a little out from the wall; tumbled, one is a stump.
  const piers = tumbled ? [1.55, 0.45] : [b.random(2.4, 2.6), b.random(2.65, 2.85)];
  piers.forEach((h, i) => {
    const x = (i ? 1 : -1) * (GATE + 0.45);
    stack(b, { x, z: hd + 0.1, w: 0.95, d: 1.05, y0: -0.5, y1: h, deep: base, course: [0.38, 0.48], stone: 0.95 });
    if (h > 2) b.box(x, h, hd + 0.1, 1.12, 0.13, 1.22, OLD_STONES[1], false);
    b.wall(x, hd + 0.1, 0.95, 1.05, h);
  });

  const heaps = tumbled ? 7 : 4;
  for (let i = 0; i < heaps; i++) fallenStones(b, b.random(-hw + 1, hw - 1), b.random(-hd + 1, hd - 1), 5, 1.4, 0.9);
  if (tumbled) fallenStones(b, GATE + 1.4, hd + 1.2, 6, 1.2, 1);
}

// A broken top for a stretch of wall, by how far along from its middle: low
// with a few higher stretches, between least and most metres.
function brokenTop(b: Builder, least: number, most: number, spread = 3, count = 3): (u: number) => number {
  const bumps = Array.from({ length: count }, () => ({ at: b.random(-spread, spread), wide: b.random(0.8, 2.2), high: b.random(0.3, 1) }));
  return u => least + (most - least) * Math.min(1, Math.max(0, ...bumps.map(k => k.high * (1 - Math.abs(u - k.at) / k.wide))));
}

export function buildRoadside(kind: RoadsideKind, variant: string, look = 0): Model {
  const b = new Builder(`roadside:${kind}:${variant}:${look}`);
  SHAPES[kind][variant](b);
  return b.build();
}
