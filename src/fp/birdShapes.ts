// Bird models: mallard drake and hen, Canada goose, crow and sparrow. Metres,
// facing +z. Water birds have their waterline at y = 0, land birds their feet.
//
// Each wing is drawn spread, out along x from the shoulder, and tagged with its
// side (Builder.part: 1 the +x wing, 2 the -x wing) so birdModels.ts can beat
// it up and down about the shoulder, and fold it back along the body.

import type * as THREE from 'three';
import { Builder, type Point } from './modelBuilder';

export interface BirdShape {
  geometry: THREE.BufferGeometry;
  shoulder: Point;     // where the wings hinge
  span: number;        // wingtip to wingtip, metres
  length: number;      // bill to tail
}

// A round tube lying along z, at height y, through (z, radius) stations,
// rising by `rise` (radians) towards its front end.
function tube(b: Builder, y: number, stations: [number, number][], hex: string, x = 0, rise = 0) {
  const z0 = stations[0][0];
  b.posed([x, y, z0], [Math.PI / 2 - rise, 0, 0], () =>
    b.limb(stations.map(([z]) => [0, z - z0, 0] as Point), stations.map(([, r]) => r), hex, 8, 0, { cap: 0.3 }));
}

// A neck: a tube from `at`, leaning forward by `lean` from upright.
function neck(b: Builder, at: Point, lean: number, stations: [number, number][], hex: string) {
  b.posed(at, [lean, 0, 0], () => b.limb(stations.map(([h]) => [0, h, 0] as Point), stations.map(([, r]) => r), hex, 7, 0, { cap: 0.2 }));
}

// A wing on `side` (+1 or -1), `half` long from the body's side, `chord` deep:
// broad at the shoulder, tapering to a swept-back point. Dark above, paler
// beneath, with a band of `mark` along the trailing edge if given.
function wing(b: Builder, side: number, root: Point, half: number, chord: number, top: string, under: string, tip: string, mark?: string) {
  b.part = side > 0 ? 1 : 2;
  const plan: [number, number, number][] = [[0, 0.3, -0.7], [0.45, 0.38, -0.72], [0.78, 0.22, -0.55], [1, -0.12, -0.38]];
  const edge = (t0: number, t1: number, lift: number, from = 0, to = plan.length - 1) => plan.slice(from, to + 1).map(([s, lead, trail]) =>
    Array.from({ length: 4 }, (_, k): Point => {
      const t = t0 + (t1 - t0) * k / 3;
      return [root[0] + side * s * half, root[1] + lift * Math.sin(Math.PI * Math.sqrt(t)) * (1 - s * 0.6), root[2] + chord * (lead + (trail - lead) * t)];
    }));
  const thick = chord * 0.06;
  b.loft(edge(0, 1, thick, 0, 2), top, 0.05);
  b.loft(edge(0, 1, thick, 2), tip, 0.05);
  b.loft(edge(0, mark ? 0.7 : 1, -thick), under, 0.05);
  if (mark) b.loft(edge(0.7, 1, -thick * 0.5, 0, 2), mark, 0.05);
  if (mark) b.loft(edge(0.62, 0.92, thick * 1.05, 0, 1), mark, 0.05); // the speculum, seen from above too
  b.part = 0;
}

function bothWings(b: Builder, root: Point, half: number, chord: number, top: string, under: string, tip: string, mark?: string) {
  for (const side of [1, -1]) wing(b, side, [side * root[0], root[1], root[2]], half, chord, top, under, tip, mark);
}

const legs = (b: Builder, z: number, height: number, apart: number, hex: string) => {
  for (const side of [1, -1]) b.limb([[side * apart, 0, z], [side * apart, height, z]], [0.004 + height * 0.04, 0.004 + height * 0.05], hex, 4);
};

export const BIRD_MODELS = ['drake', 'hen', 'goose', 'crow', 'sparrow'] as const;
export type BirdModel = typeof BIRD_MODELS[number];

const cache = new Map<string, BirdShape>();
export function buildBird(model: BirdModel): BirdShape {
  let shape = cache.get(model);
  if (!shape) cache.set(model, shape = build(model));
  return shape;
}

function build(model: BirdModel): BirdShape {
  const b = new Builder(`bird-${model}`);
  switch (model) {
    case 'drake':
    case 'hen': {
      // A mallard, 58 cm. The drake grey with a green head, white collar and
      // chestnut breast; the hen mottled brown. Both with a blue speculum.
      const drake = model === 'drake';
      const body = drake ? '#b8b4aa' : '#8d6c4a', breast = drake ? '#6b3a2a' : '#8a6a48';
      tube(b, 0.07, [[-0.27, 0.012], [-0.2, 0.055], [-0.08, 0.1], [0.04, 0.105]], body);
      tube(b, 0.07, [[0.04, 0.105], [0.14, 0.088], [0.2, 0.045]], breast);
      tube(b, 0.1, [[-0.3, 0.006], [-0.22, 0.03], [-0.17, 0.02]], drake ? '#1c1c1c' : '#6e5238', 0, -0.35); // tail, cocked up
      neck(b, [0, 0.1, 0.15], 0.3, [[0, 0.045], [0.12, 0.038]], drake ? '#1f5a39' : '#7d5f40');
      if (drake) neck(b, [0, 0.1, 0.15], 0.3, [[0.025, 0.047], [0.04, 0.047]], '#f0efe8'); // white collar
      b.blob(0, 0.23, 0.205, 0.048, 0.044, drake ? '#1f5a39' : '#7a5c3e');
      tube(b, 0.225, [[0.235, 0.019], [0.29, 0.011]], drake ? '#d8c23a' : '#b8793a', 0, 0.12); // bill
      for (const side of [1, -1]) b.blob(side * 0.036, 0.24, 0.225, 0.007, 0.007, '#111111'); // eyes
      bothWings(b, [0.06, 0.12, 0.1], 0.36, 0.14, drake ? '#8b867c' : '#7f6246', drake ? '#e0ddd5' : '#cdbba2', drake ? '#5e5a52' : '#5e4a36', '#2d43a0');
      return { geometry: b.build().geometry, shoulder: [0, 0.12, 0.08], span: 0.9, length: 0.58 };
    }
    case 'goose': {
      // A Canada goose, 95 cm: brown-grey back, pale breast, black neck and
      // head with a white chinstrap, white under the tail.
      tube(b, 0.11, [[-0.42, 0.02], [-0.32, 0.1], [-0.12, 0.17], [0.08, 0.175], [0.22, 0.13], [0.28, 0.07]], '#7c6c5a');
      tube(b, 0.07, [[-0.1, 0.12], [0.12, 0.13], [0.24, 0.08]], '#d2c7b4'); // breast and belly
      tube(b, 0.13, [[-0.46, 0.01], [-0.38, 0.05], [-0.3, 0.06]], '#1a1a1a', 0, -0.1);  // tail
      b.blob(0, 0.09, -0.32, 0.07, 0.05, '#f2f0ea');                                      // white under the tail
      neck(b, [0, 0.17, 0.25], 0.18, [[0, 0.055], [0.12, 0.04], [0.3, 0.036]], '#141414');
      b.blob(0, 0.48, 0.32, 0.055, 0.05, '#141414');
      for (const side of [1, -1]) b.blob(side * 0.034, 0.47, 0.31, 0.03, 0.035, '#f2f0ea'); // chinstrap
      tube(b, 0.47, [[0.35, 0.022], [0.42, 0.012]], '#141414', 0, 0.15);
      bothWings(b, [0.1, 0.2, 0.12], 0.68, 0.26, '#6f604f', '#9a8d7c', '#3b322a');
      return { geometry: b.build().geometry, shoulder: [0, 0.2, 0.08], span: 1.6, length: 0.95 };
    }
    case 'crow': {
      // A carrion crow, 46 cm, black all over, standing.
      const black = '#17171a';
      tube(b, 0.14, [[-0.12, 0.03], [-0.04, 0.07], [0.06, 0.072], [0.13, 0.05]], black, 0, 0.25);
      tube(b, 0.12, [[-0.3, 0.008], [-0.2, 0.035], [-0.11, 0.03]], black, 0, 0.25);      // tail, down behind
      b.blob(0, 0.22, 0.16, 0.045, 0.045, black);
      tube(b, 0.215, [[0.19, 0.018], [0.25, 0.006]], '#101012', 0, 0.1);                // heavy bill
      for (const side of [1, -1]) b.blob(side * 0.032, 0.235, 0.18, 0.007, 0.007, '#3a3020');
      legs(b, 0.02, 0.1, 0.03, '#202022');
      bothWings(b, [0.05, 0.17, 0.08], 0.4, 0.17, black, '#24242a', '#0e0e10');
      return { geometry: b.build().geometry, shoulder: [0, 0.17, 0.04], span: 0.95, length: 0.46 };
    }
    case 'sparrow': {
      // A small brown bird, 15 cm: streaked back, pale breast, grey crown.
      tube(b, 0.05, [[-0.05, 0.01], [-0.02, 0.026], [0.03, 0.027], [0.055, 0.017]], '#86684a', 0, 0.3);
      tube(b, 0.04, [[-0.02, 0.018], [0.03, 0.02]], '#d8cdb8');
      tube(b, 0.05, [[-0.1, 0.004], [-0.06, 0.012], [-0.04, 0.01]], '#5e4834', 0, -0.1);
      b.blob(0, 0.08, 0.06, 0.017, 0.017, '#8a7f74');
      tube(b, 0.077, [[0.075, 0.006], [0.09, 0.002]], '#2a2622');
      legs(b, 0.005, 0.03, 0.008, '#6a5848');
      bothWings(b, [0.018, 0.065, 0.02], 0.09, 0.05, '#6e5238', '#cbbca4', '#3e3024');
      return { geometry: b.build().geometry, shoulder: [0, 0.065, 0.015], span: 0.23, length: 0.15 };
    }
  }
}
