// What the animals look like. One hoofed body, varied by proportions and
// extras (antlers, horns, a hump, a mane, a beard), makes deer, moose, bison,
// goats, sheep and horses. Metres, feet on the ground at the origin, facing +z,
// built with modelBuilder.ts like the landmarks. No movement yet.

import { Builder, type Model, type Point } from './modelBuilder';

const HOOF = '#2a2520';

// A hoofed animal's build.
interface Hoofed {
  shoulder: number;     // metres from the ground to the top of the back at the shoulders, hump included
  length: number;       // the barrel of the body, rump to chest
  depth: number;        // and its height
  width: number;
  hump?: number;        // metres the shoulders rise above the line of the back
  neck: number;         // length
  neckRise: number;     // radians above level
  head: number;         // skull to muzzle
  headRadius: number;
  muzzle?: number;      // the muzzle's radius as a share of the head's
  headDrop: number;     // radians the head points below level
  ears?: number;        // length
  leg: number;          // radius at the top of a leg
  coat: string;
  belly?: string;
  shins?: string;       // the lower legs, if not the coat
  tail: { length: number; radius: number; hex?: string };
  extras?: (b: Builder, head: Head) => void;
}

// Where the head is, for antlers and horns: the top of the skull, which way
// the head points, and its size.
interface Head { skull: Point; tip: Point; radius: number }

const add = (a: Point, b: Point, k = 1): Point => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mirror = ([x, y, z]: Point): Point => [-x, y, z];

function hoofed(b: Builder, h: Hoofed) {
  const { length: L, depth: D, width: W, hump = 0 } = h;
  const centre = h.shoulder - hump - D / 2; // the barrel's middle
  // The barrel, from rump to chest, as rings: rounded at each end, the
  // shoulders raised by any hump.
  const profile = [[0, 0.3, 0.35], [0.06, 0.78, 0.82], [0.22, 0.96, 0.96], [0.45, 1, 1], [0.7, 0.98, 1], [0.88, 0.86, 0.92], [1, 0.32, 0.4]];
  // Rings through angles a0 to a1 (0 is the right side, a half turn up the top).
  const rings = (a0: number, a1: number, steps: number) => profile.map(([t, w, d]) => {
    const z = -L / 2 + t * L, lift = hump * Math.exp(-(((t - 0.78) / 0.2) ** 2));
    return Array.from({ length: steps + 1 }, (_, k): Point => {
      const a = a0 + (a1 - a0) * k / steps, up = Math.sin(a);
      return [Math.cos(a) * W / 2 * w, centre + up * D / 2 * d + Math.max(0, up) * lift, z];
    });
  });
  // The underside between the legs is the belly's colour, if it has one.
  const under = h.belly ? 0.28 : 0, PI = Math.PI;
  b.loft(rings(-PI / 2 + under * PI, 1.5 * PI - under * PI, 12), h.coat, 0.1);
  if (h.belly) b.loft(rings(1.5 * PI - under * PI, 1.5 * PI + under * PI, 4), h.belly, 0.08);

  // Legs: the forelegs nearly straight, the hind legs bent back at the hock.
  const top = centre, s = h.shoulder, shin = h.shins ?? h.coat;
  for (const side of [-1, 1]) {
    const x = side * W * 0.3;
    const fore = L / 2 - D * 0.35, hind = -L / 2 + D * 0.38;
    b.limb([[x, top, fore], [x, top * 0.55, fore + 0.02 * s], [x, top * 0.18, fore], [x, 0.04, fore + 0.01 * s]],
      [h.leg * 1.6, h.leg, h.leg * 0.7, h.leg * 0.65], shin, 6, 0.05);
    b.limb([[x, top, hind], [x, top * 0.62, hind + 0.07 * s], [x, top * 0.32, hind - 0.07 * s], [x, 0.04, hind - 0.04 * s]],
      [h.leg * 1.9, h.leg * 1.1, h.leg * 0.7, h.leg * 0.65], shin, 6, 0.05);
    for (const z of [fore + 0.01 * s, hind - 0.04 * s]) b.drum(x, 0, z, h.leg * 0.75, h.leg * 0.6, 0.06, HOOF, 6);
  }

  // The neck, rising from the chest, then the head.
  const base: Point = [0, centre + D * 0.15 + hump * 0.5, L / 2 - D * 0.15];
  const reach: Point = [0, Math.sin(h.neckRise), Math.cos(h.neckRise)];
  const nape = add(base, reach, h.neck);
  // Rooted deep in the shoulders, broad where it leaves them, with the breast
  // rounding off the join below.
  const withers: Point = [0, centre + hump * 0.3, L / 2 - D * 0.55];
  b.limb([withers, base, add(base, reach, h.neck * 0.55), nape], [D * 0.42, D * 0.4, D * 0.28, D * 0.22], h.coat, 8, 0.05);
  b.blob(0, centre + D * 0.02, L / 2 - D * 0.12, W * 0.42, D * 0.42, h.coat);
  const down: Point = [0, -Math.sin(h.headDrop), Math.cos(h.headDrop)];
  const skull = add(nape, [0, h.headRadius * 0.4, 0]);
  const tip = add(skull, down, h.head);
  muzzled(b, skull, down, h.head, h.headRadius, h.muzzle ?? 0.8, h.coat);
  for (const side of [-1, 1]) {
    const eye = add(skull, down, h.head * 0.3);
    b.box(eye[0] + side * h.headRadius * 0.85, eye[1] + h.headRadius * 0.25, eye[2], 0.03, 0.03, 0.03, HOOF, false);
    if (h.ears) b.limb([add(skull, [side * h.headRadius * 0.6, h.headRadius * 0.5, -h.headRadius * 0.3]),
      add(skull, [side * (h.headRadius * 0.6 + h.ears * 0.75), h.headRadius * 0.5 + h.ears * 0.6, -h.headRadius * 0.4])], [h.ears * 0.22, h.ears * 0.06], h.coat, 5);
  }

  // The tail, hanging from the rump.
  const root: Point = [0, centre + D * 0.3, -L / 2 + 0.02];
  b.limb([root, add(root, [0, -h.tail.length * 0.5, -h.tail.length * 0.3]), add(root, [0, -h.tail.length, -h.tail.length * 0.35])],
    [h.tail.radius, h.tail.radius * 0.9, h.tail.radius * 0.6], h.tail.hex ?? h.coat, 6, 0.1);

  h.extras?.(b, { skull, tip, radius: h.headRadius });
}

// A head from the skull along `along` (a unit vector), `length` long: deeper
// than it is wide, full at the cheeks, narrowing a little to a blunt, rounded
// muzzle `muzzle` times the head's radius, with a dark nose on the end.
function muzzled(b: Builder, skull: Point, along: Point, length: number, r: number, muzzle: number, coat: string) {
  const up: Point = [0, along[2], -along[1]]; // square to `along`, in the upright plane
  // [share of the length, half-width, half-depth], the depth's middle dropping a little towards the jaw.
  const profile = [[-0.05, 0.7, 0.75], [0.2, 1, 1], [0.45, 0.8, 0.9], [0.75, muzzle * 0.72, muzzle * 0.86], [0.93, muzzle * 0.66, muzzle * 0.76], [1, muzzle * 0.45, muzzle * 0.5]];
  const rings = profile.map(([t, w, d]) => {
    const centre = add(add(skull, along, t * length), up, -r * 0.15 * t);
    return Array.from({ length: 11 }, (_, k): Point => {
      const a = k / 10 * Math.PI * 2;
      return add(add(centre, [Math.cos(a) * w * r, 0, 0]), up, Math.sin(a) * d * r);
    });
  });
  b.loft(rings, coat, 0.08);
  // The blunt end, closed with the nose.
  const end = add(add(skull, along, length), up, -r * 0.15);
  b.posed(end, [Math.atan2(along[2], along[1]), 0, 0], () => // a disc facing along the head
    b.blob(0, 0, 0, muzzle * r * 0.46, muzzle * r * 0.24, HOOF));
}

// A curve of limbs, for antler beams and horns: points relative to a start, mirrored for the left.
function pair(b: Builder, start: Point, points: Point[], radii: number[], hex: string) {
  for (const side of [1, -1]) {
    const at = side > 0 ? start : mirror(start);
    b.limb([at, ...points.map(p => add(at, side > 0 ? p : mirror(p)))], radii, hex, 6, 0.06);
  }
}

const ANTLER = '#c9b48e', HORN = '#2b2622';

export const HOOFED: Record<string, { name: string; build: Hoofed }> = {
  stag: { name: 'Red deer, stag', build: {
    shoulder: 1.15, length: 1.25, depth: 0.54, width: 0.42, neck: 0.55, neckRise: 0.95, head: 0.36, headRadius: 0.11, muzzle: 0.72, headDrop: 0.55, ears: 0.15,
    leg: 0.05, coat: '#8a6446', belly: '#cbb79a', tail: { length: 0.12, radius: 0.04, hex: '#d8ccb6' },
    extras: (b, { skull, radius }) => {
      const at = add(skull, [radius * 0.5, radius * 0.7, -radius * 0.2]);
      pair(b, at, [[0.12, 0.25, -0.12], [0.2, 0.5, -0.12], [0.22, 0.72, 0]], [0.03, 0.026, 0.02, 0.012], ANTLER);
      for (const [from, to] of [[[0.05, 0.12, -0.06], [0.08, 0.22, 0.16]], [[0.17, 0.4, -0.13], [0.2, 0.5, 0.1]], [[0.2, 0.56, -0.1], [0.32, 0.7, -0.14]]] as [Point, Point][]) {
        pair(b, add(at, from), [to.map((v, i) => v - from[i]) as Point], [0.016, 0.008], ANTLER);
      }
    },
  } },
  doe: { name: 'Red deer, hind', build: {
    shoulder: 1.0, length: 1.1, depth: 0.48, width: 0.37, neck: 0.5, neckRise: 0.95, head: 0.32, headRadius: 0.095, muzzle: 0.72, headDrop: 0.55, ears: 0.16,
    leg: 0.045, coat: '#957052', belly: '#cbb79a', tail: { length: 0.1, radius: 0.035, hex: '#d8ccb6' },
  } },
  moose: { name: 'Moose, bull', build: {
    shoulder: 1.95, length: 1.75, depth: 0.85, width: 0.72, hump: 0.22, neck: 0.42, neckRise: 0.5, head: 0.66, headRadius: 0.2, muzzle: 1.1, headDrop: 0.85, ears: 0.22,
    leg: 0.085, coat: '#3b2f26', shins: '#8d7f6c', tail: { length: 0.1, radius: 0.05 },
    extras: (b, { skull, radius }) => {
      // A short beam out to each side, then a broad palm cupped upwards,
      // its outer edge in points.
      for (const side of [1, -1]) {
        const at = add(skull, [side * radius * 0.7, radius * 0.5, -radius * 0.2]);
        const elbow = add(at, [side * 0.22, 0.02, -0.02]);
        b.limb([at, elbow], [0.05, 0.045], ANTLER, 6);
        const palm = add(elbow, [side * 0.26, 0.04, -0.02]);
        b.posed(palm, [0, 0, side * 0.4], () => b.blob(0, 0, 0, 0.3, 0.045, ANTLER));
        for (let i = 0; i < 5; i++) {
          const a = -0.9 + i * 0.45, edge = add(palm, [side * (0.12 + Math.cos(a) * 0.15), 0.08 + Math.cos(a) * 0.08, Math.sin(a) * 0.27]);
          b.limb([edge, add(edge, [side * 0.05, 0.13, 0])], [0.022, 0.006], ANTLER, 5);
        }
      }
      // The bell, hanging under the throat.
      const throat = add(skull, [0, -radius * 1.2, radius * 0.4]);
      b.limb([throat, add(throat, [0, -0.28, -0.04])], [0.05, 0.03], '#3b2f26', 5);
    },
  } },
  bison: { name: 'Bison', build: {
    shoulder: 1.8, length: 2.1, depth: 1.0, width: 0.9, hump: 0.45, neck: 0.32, neckRise: -0.1, head: 0.55, headRadius: 0.27, muzzle: 0.95, headDrop: 1.25, ears: 0.1,
    leg: 0.09, coat: '#5a4130', shins: '#3a2a1e', tail: { length: 0.45, radius: 0.035, hex: '#2e2119' },
    extras: (b, { skull, tip, radius }) => {
      // A shaggy cape over the shoulders and forelegs, a beard, short hooked horns.
      b.blob(0, 1.18, 0.62, 0.55, 0.58, '#3e2c1f');
      b.blob(0, 0.95, 0.95, 0.42, 0.45, '#3e2c1f');
      b.blob(skull[0], skull[1] + radius * 0.2, skull[2] + 0.05, radius * 1.25, radius * 1.1, '#352619');
      b.limb([add(tip, [0, -radius * 0.4, -0.18]), add(tip, [0, -radius * 0.4 - 0.25, -0.24])], [0.09, 0.04], '#2e2119', 6);
      pair(b, add(skull, [radius * 1.05, radius * 0.4, 0]), [[0.12, 0.02, 0], [0.16, 0.14, -0.02]], [0.045, 0.03, 0.008], HORN);
    },
  } },
  goat: { name: 'Mountain goat', build: {
    shoulder: 1.0, length: 0.95, depth: 0.55, width: 0.44, hump: 0.08, neck: 0.32, neckRise: 0.7, head: 0.3, headRadius: 0.085, headDrop: 0.75, ears: 0.1,
    leg: 0.055, coat: '#e9e4d8', tail: { length: 0.08, radius: 0.04 },
    extras: (b, { skull, tip, radius }) => {
      b.limb([add(tip, [0, -radius * 0.5, -0.12]), add(tip, [0, -radius * 0.5 - 0.17, -0.15])], [0.04, 0.012], '#e9e4d8', 5);
      pair(b, add(skull, [radius * 0.4, radius * 0.8, -radius * 0.1]), [[0.01, 0.12, -0.06], [0.02, 0.19, -0.16]], [0.022, 0.016, 0.004], HORN);
    },
  } },
  sheep: { name: 'Bighorn sheep, ram', build: {
    shoulder: 0.98, length: 1.0, depth: 0.52, width: 0.42, neck: 0.34, neckRise: 0.75, head: 0.3, headRadius: 0.1, muzzle: 0.85, headDrop: 0.6, ears: 0.09,
    leg: 0.05, coat: '#8c735a', belly: '#e3d9c6', tail: { length: 0.08, radius: 0.04 },
    extras: (b, { skull, radius }) => {
      b.blob(0, 0.74, -0.47, 0.13, 0.15, '#e3d9c6'); // the pale rump
      // Heavy horns sweeping up and back, down behind the ears, then forward.
      const R = 0.16, a0 = Math.PI * 0.45;
      const curl: Point[] = Array.from({ length: 10 }, (_, i) => {
        const a = a0 + (i + 1) / 10 * Math.PI * 1.5, r = R * (1 - (i + 1) * 0.025);
        return [0.04 + (i + 1) * 0.012, Math.sin(a) * r - Math.sin(a0) * R, Math.cos(a) * r - Math.cos(a0) * R];
      });
      pair(b, add(skull, [radius * 0.55, radius * 0.6, -radius * 0.1]), curl, Array.from({ length: 11 }, (_, i) => 0.07 - i * 0.0055), '#b9a581');
    },
  } },
  horse: { name: 'Wild horse', build: {
    shoulder: 1.5, length: 1.5, depth: 0.66, width: 0.5, neck: 0.8, neckRise: 0.9, head: 0.6, headRadius: 0.13, muzzle: 0.85, headDrop: 1.15, ears: 0.13,
    leg: 0.06, coat: '#7a4b2e', shins: '#2e2420', tail: { length: 0.75, radius: 0.08, hex: '#231c18' },
    extras: b => {
      // The mane, standing along the top of the neck.
      const base: Point = [0, 1.5 - 0.66 / 2 + 0.66 * 0.15, 0.75 - 0.66 * 0.15];
      const rise: Point = [0, Math.sin(0.9), Math.cos(0.9)];
      for (let i = 1; i <= 7; i++) {
        const p = add(base, rise, 0.8 * i / 8);
        b.box(0, p[1] + 0.66 * 0.25 - 0.06 * i / 8, p[2] - 0.08, 0.05, 0.14, 0.12, '#231c18', false);
      }
    },
  } },
};

export function buildHoofed(kind: string): Model {
  const b = new Builder(`animal:${kind}`);
  hoofed(b, HOOFED[kind].build);
  return b.build();
}

// A person 1.7 m tall, to judge sizes by.
export function buildPerson(): Model {
  const b = new Builder('person');
  b.limb([[0, 0, 0], [0, 1.0, 0], [0, 1.45, 0]], [0.16, 0.2, 0.17], '#5b5f66', 8);
  b.blob(0, 1.6, 0, 0.11, 0.12, '#c8a98a');
  return b.build();
}
