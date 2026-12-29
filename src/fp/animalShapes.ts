// What the animals look like. One hoofed body, varied by proportions and
// extras (antlers, horns, a hump, a mane, a beard), makes deer, moose, bison,
// goats, sheep and horses. Metres, feet on the ground at the origin, facing +z,
// built with modelBuilder.ts like the landmarks. Each piece is tagged with the
// part it moves with (PART), and the rig says where those turn; animalMotion.ts
// poses them and animalModels.ts draws them.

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
  bounds?: boolean;     // runs in springy bounds rather than a gallop
  eye?: number;         // the radius of a round eye, for something too small for the usual
  hops?: boolean;      // hops at every pace, crouches to feed and sits up to look about (a rabbit)
  paws?: string;       // padded feet of this colour instead of hooves
  pricked?: boolean;    // ears stand up rather than out to the sides
  extras?: (b: Builder, head: Head) => void;
  // The barrel's shape, if not the usual: rings rump to chest as [share of the
  // length, half-width, half-depth (shares of W and D), how far the ring's middle
  // is lowered (a share of D)], and where along it the hump stands.
  barrel?: number[][];
  humpAt?: number;
  // Each leg's radii, hip to foot, as multiples of `leg`, if not the usual.
  legs?: { fore: number[]; hind: number[] };
  // The upper legs' muscle, if they're more than a tapering limb: rings from
  // inside the body down to the knee or hock, as [height, how far ahead of the
  // hip, half-depth fore and aft, half-width], in metres. The first closes to a
  // point, as the top can show through the back when the leg swings.
  muscle?: { fore: number[][]; hind: number[][] };
}

// Where the head is, for antlers and horns: the top of the skull, which way
// the head points, and its size.
interface Head { skull: Point; tip: Point; radius: number }

const add = (a: Point, b: Point, k = 1): Point => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mirror = ([x, y, z]: Point): Point => [-x, y, z];

// The moving parts, as modelBuilder's `part`, and the joint each turns about.
// The legs are fore left, fore right, hind left, hind right, each an upper
// and a lower half.
export const PART = { body: 0, neck: 1, head: 2, tail: 3, leg: 4 } as const;
export const PARTS = 12;
const legPart = (leg: number, lower: boolean) => PART.leg + leg * 2 + (lower ? 1 : 0);
// Builder.paint: what's recoloured for each animal (animalModels.ts): coat,
// mane and tail, lower legs.
const COAT = 1, POINTS = 2, SHINS = 3;

// Where the parts of a body turn: one joint per part (the body's own is its
// middle). The neck bends progressively along `reach` (a unit vector) from
// its joint, over `bend` metres, so its root stays in the shoulders. `graze`
// is how far it bows to bring the muzzle to the grass, and `tip` how far the
// head tips at the nape (+ nose down); `grazes` is false if it can't (a
// moose: it browses instead). `leg` is the length of a leg, hip to hoof, and
// `width` the body's. `heart` and `lungs` are where they lie and how big they
// are, as balls, for animalHits.ts: the heart low in the chest behind the
// forelegs, the lungs above and behind it.
export interface Rig {
  joints: Point[]; reach: Point; bend: number; graze: number; tip: number; grazes: boolean; shoulder: number; leg: number; width: number;
  bounds: boolean; hops: boolean; heart: { at: Point; r: number }; lungs: { at: Point; r: number };
  eyes: Point[]; // where each is, standing square, for eyeshine.ts
}

function hoofed(b: Builder, h: Hoofed): Rig {
  const joints: Point[] = Array.from({ length: PARTS }, () => [0, 0, 0]);
  const { length: L, depth: D, width: W, hump = 0 } = h;
  const centre = h.shoulder - hump - D / 2; // the barrel's middle
  // The barrel, from rump to chest, as rings: rounded at each end, the
  // shoulders raised by any hump.
  const profile = h.barrel ?? [[0, 0.3, 0.35], [0.06, 0.78, 0.82], [0.22, 0.96, 0.96], [0.45, 1, 1], [0.7, 0.98, 1], [0.88, 0.86, 0.92], [1, 0.32, 0.4]];
  const humpAt = h.humpAt ?? 0.78;
  // Rings through angles a0 to a1 (0 is the right side, a half turn up the top).
  const rings = (a0: number, a1: number, steps: number) => profile.map(([t, w, d, low = 0]) => {
    const z = -L / 2 + t * L, lift = hump * Math.exp(-(((t - humpAt) / 0.2) ** 2));
    return Array.from({ length: steps + 1 }, (_, k): Point => {
      const a = a0 + (a1 - a0) * k / steps, up = Math.sin(a);
      return [Math.cos(a) * W / 2 * w, centre - low * D + up * D / 2 * d + Math.max(0, up) * lift, z];
    });
  });
  // The underside between the legs is the belly's colour, if it has one.
  const under = h.belly ? 0.28 : 0, PI = Math.PI;
  b.part = PART.body;
  joints[PART.body] = [0, centre, 0];
  b.paint = COAT;
  b.loft(rings(-PI / 2 + under * PI, 1.5 * PI - under * PI, 12), h.coat, 0.1);
  b.paint = 0;
  if (h.belly) b.loft(rings(1.5 * PI - under * PI, 1.5 * PI + under * PI, 4), h.belly, 0.08);

  // Legs: the forelegs nearly straight, bending at the knee; the hind legs
  // bent back at the hock. Each turns at the top, and its lower half at the
  // knee or hock.
  const top = centre, s = h.shoulder, shin = h.shins ?? h.coat;
  const fore = L / 2 - D * 0.35, hind = -L / 2 + D * 0.38;
  [-1, 1].forEach((side, i) => {
    const x = side * W * 0.3;
    const legs = [
      { leg: i, points: [[x, top, fore], [x, top * 0.6, fore + 0.02 * s], [x, top * 0.3, fore], [x, 0.04, fore + 0.01 * s]] as Point[], radii: h.legs?.fore ?? [1.6, 1, 0.72, 0.65] },
      { leg: 2 + i, points: [[x, top, hind], [x, top * 0.62, hind + 0.07 * s], [x, top * 0.32, hind - 0.07 * s], [x, 0.04, hind - 0.04 * s]] as Point[], radii: h.legs?.hind ?? [1.9, 1.1, 0.7, 0.65] },
    ];
    const sides = h.legs ? 8 : 6; // a heavy leg needs to be rounder
    for (const { leg, points, radii } of legs) {
      // The upper leg is the coat; the lower may be darker (or paler).
      b.paint = COAT;
      b.part = legPart(leg, false);
      joints[b.part] = points[0];
      const muscle = h.muscle?.[leg < 2 ? 'fore' : 'hind'];
      if (muscle) b.loft(muscle.map(([y, ahead, deep, wide]) => Array.from({ length: 11 }, (_, k): Point => {
        const a = k / 10 * Math.PI * 2;
        return [x + Math.cos(a) * wide, y, points[0][2] + ahead + Math.sin(a) * deep];
      })), h.coat, 0.08);
      else b.limb(points.slice(0, 3), radii.slice(0, 3).map(r => r * h.leg), h.coat, sides, 0.05);
      b.paint = h.shins ? SHINS : COAT;
      b.part = legPart(leg, true);
      joints[b.part] = points[2];
      b.limb(points.slice(2), radii.slice(2).map(r => r * h.leg), shin, sides, 0.05);
      b.paint = 0;
      const hoof = points[3];
      if (h.paws) {
        b.paint = h.shins ? SHINS : COAT;
        b.blob(hoof[0], 0.03, hoof[2] + h.leg * 0.8, h.leg * 1.1, 0.035, h.paws);
        b.paint = 0;
      } else b.drum(hoof[0], 0, hoof[2], h.leg * 0.75, h.leg * 0.6, 0.06, HOOF, 6);
    }
  });

  // The neck, rising from the chest, then the head.
  const base: Point = [0, centre + D * 0.15 + hump * 0.5, L / 2 - D * 0.15];
  const reach: Point = [0, Math.sin(h.neckRise), Math.cos(h.neckRise)];
  const nape = add(base, reach, h.neck);
  // Rooted deep in the shoulders, broad where it leaves them, with the breast
  // rounding off the join below.
  const withers: Point = [0, centre + hump * 0.3, L / 2 - D * 0.55];
  b.part = PART.body;
  b.paint = COAT;
  b.blob(0, centre + D * 0.02, L / 2 - D * 0.12, W * 0.42, D * 0.42, h.coat);
  b.part = PART.neck;
  joints[PART.neck] = [0, centre + hump * 0.3, L / 2 - D * 0.3]; // low, where the neck leaves the chest
  b.limb([withers, base, add(base, reach, h.neck * 0.55), nape], [D * 0.42, D * 0.4, D * 0.28, D * 0.22], h.coat, 8, 0.05);
  const down: Point = [0, -Math.sin(h.headDrop), Math.cos(h.headDrop)];
  const skull = add(nape, [0, h.headRadius * 0.4, 0]);
  const tip = add(skull, down, h.head);
  b.part = PART.head;
  joints[PART.head] = nape;
  muzzled(b, skull, down, h.head, h.headRadius, h.muzzle ?? 0.8, h.coat);
  const eyes: Point[] = [];
  for (const side of [-1, 1]) {
    const eye = add(skull, down, h.head * 0.3);
    b.paint = 0;
    const ex = eye[0] + side * h.headRadius * 0.85, ey = eye[1] + h.headRadius * 0.25;
    eyes.push([ex, ey, eye[2]]);
    if (h.eye) b.blob(ex, ey, eye[2], h.eye, h.eye, HOOF);
    else b.box(ex, ey, eye[2], 0.03, 0.03, 0.03, HOOF, false);
    b.paint = COAT;
    const [outward, upward] = h.pricked ? [0.3, 0.95] : [0.75, 0.6];
    if (h.ears) b.limb([add(skull, [side * h.headRadius * 0.6, h.headRadius * 0.5, -h.headRadius * 0.3]),
      add(skull, [side * (h.headRadius * 0.6 + h.ears * outward), h.headRadius * 0.5 + h.ears * upward, -h.headRadius * 0.4])],
      [h.ears * (h.pricked ? 0.35 : 0.22), h.ears * 0.06], h.coat, 5);
  }

  // The tail, hanging from the rump.
  const root: Point = [0, centre + D * 0.3, -L / 2 + 0.02];
  b.part = PART.tail;
  joints[PART.tail] = root;
  b.paint = h.tail.hex ? POINTS : COAT;
  b.limb([root, add(root, [0, -h.tail.length * 0.5, -h.tail.length * 0.3]), add(root, [0, -h.tail.length, -h.tail.length * 0.35])],
    [h.tail.radius, h.tail.radius * 0.9, h.tail.radius * 0.6], h.tail.hex ?? h.coat, 6, 0.1);

  // Antlers, horns and beards go with the head unless the extras say
  // otherwise, and keep their colours.
  b.part = PART.head;
  b.paint = 0;
  h.extras?.(b, { skull, tip, radius: h.headRadius });
  b.part = PART.body;
  b.paint = 0;

  // How far the neck bows before the muzzle is in the grass (which stands
  // about 30 cm), and how the head tips at the nape to get it there: down
  // if it can, straightening in line with the neck if it must. A neck may bow
  // until it points well below level, no further; if that's not enough (a
  // moose) it browses instead.
  // Of the ways that reach, the one that bows the neck least without bending
  // the head far from how it's carried.
  // (Something small crops nearer the ground.)
  const pivot = joints[PART.neck], MOST = h.neckRise + 1.2, sward = Math.min(0.22, h.shoulder * 0.25);
  const rig = { joints, eyes, reach, bend: h.neck * 0.95, graze: 0.3, tip: -0.25, grazes: false, shoulder: h.shoulder, leg: centre, width: W, bounds: !!h.bounds || !!h.hops, hops: !!h.hops,
    heart: { at: [0, centre - D * 0.17, fore - D * 0.06] as Point, r: D * 0.19 }, lungs: { at: [0, centre + D * 0.06, fore - D * 0.22] as Point, r: D * 0.36 } };
  let best = Infinity;
  for (let tipped = 0.4; tipped >= -1.2; tipped -= 0.05) {
    let graze = 0;
    while (graze < MOST && pitched(pitched(tip, nape, tipped), pivot, graze)[1] > sward) graze += 0.01;
    const cost = graze + 0.6 * Math.abs(tipped);
    if (graze < MOST && cost < best) Object.assign(rig, { graze, tip: tipped, grazes: true }), best = cost;
  }
  return rig;
}

// Point p turned about o by a, nose-down for positive a (about the x axis).
export function pitched(p: Point, o: Point, a: number): Point {
  const y = p[1] - o[1], z = p[2] - o[2], c = Math.cos(a), s = Math.sin(a);
  return [p[0], o[1] + y * c - z * s, o[2] + y * s + z * c];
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
  const end = add(add(skull, along, length), up, -r * 0.15), paint = b.paint;
  b.paint = 0;
  b.posed(end, [Math.atan2(along[2], along[1]), 0, 0], () => // a disc facing along the head
    b.blob(0, 0, 0, muzzle * r * 0.46, muzzle * r * 0.24, HOOF));
  b.paint = paint;
}

// A curve of limbs, for antler beams and horns: points relative to a start, mirrored for the left.
function pair(b: Builder, start: Point, points: Point[], radii: number[], hex: string) {
  for (const side of [1, -1]) {
    const at = side > 0 ? start : mirror(start);
    b.limb([at, ...points.map(p => add(at, side > 0 ? p : mirror(p)))], radii, hex, 6, 0.06);
  }
}

const ANTLER = '#c9b48e', HORN = '#2b2622';

// A big grizzly's frame, which its extras are fitted to: tall on thick legs,
// the body shallow for its size, so there's daylight under it.
const GRIZZLY = { shoulder: 1.65, length: 2, depth: 0.8, width: 0.86, hump: 0.26, leg: 0.17, neck: 0.5, neckRise: -0.12 };

// `scale`: built from `build` and then made that much bigger all over.
export const HOOFED: Record<string, { name: string; build: Hoofed; scale?: number }> = {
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
      b.part = PART.body;
      b.paint = COAT;
      b.blob(0, 1.18, 0.62, 0.55, 0.58, '#3e2c1f');
      b.blob(0, 0.95, 0.95, 0.42, 0.45, '#3e2c1f');
      b.part = PART.head;
      b.blob(skull[0], skull[1] + radius * 0.2, skull[2] + 0.05, radius * 1.25, radius * 1.1, '#352619');
      b.limb([add(tip, [0, -radius * 0.4, -0.18]), add(tip, [0, -radius * 0.4 - 0.25, -0.24])], [0.09, 0.04], '#2e2119', 6);
      b.paint = 0;
      pair(b, add(skull, [radius * 1.05, radius * 0.4, 0]), [[0.12, 0.02, 0], [0.16, 0.14, -0.02]], [0.045, 0.03, 0.008], HORN);
    },
  } },
  goat: { name: 'Mountain goat', build: {
    shoulder: 1.0, length: 0.95, depth: 0.55, width: 0.44, hump: 0.08, neck: 0.32, neckRise: 0.7, head: 0.3, headRadius: 0.085, headDrop: 0.75, ears: 0.1,
    leg: 0.055, coat: '#e9e4d8', tail: { length: 0.08, radius: 0.04 }, bounds: true,
    extras: (b, { skull, tip, radius }) => {
      b.limb([add(tip, [0, -radius * 0.5, -0.12]), add(tip, [0, -radius * 0.5 - 0.17, -0.15])], [0.04, 0.012], '#e9e4d8', 5);
      pair(b, add(skull, [radius * 0.4, radius * 0.8, -radius * 0.1]), [[0.01, 0.12, -0.06], [0.02, 0.19, -0.16]], [0.022, 0.016, 0.004], HORN);
    },
  } },
  sheep: { name: 'Bighorn sheep, ram', build: {
    shoulder: 0.98, length: 1.0, depth: 0.52, width: 0.42, neck: 0.34, neckRise: 0.75, head: 0.3, headRadius: 0.1, muzzle: 0.85, headDrop: 0.6, ears: 0.09,
    leg: 0.05, coat: '#8c735a', belly: '#e3d9c6', tail: { length: 0.08, radius: 0.04 }, bounds: true,
    extras: (b, { skull, radius }) => {
      b.part = PART.body;
      b.blob(0, 0.74, -0.47, 0.13, 0.15, '#e3d9c6'); // the pale rump
      b.part = PART.head;
      // Heavy horns sweeping up and back, down behind the ears, then forward.
      const R = 0.16, a0 = Math.PI * 0.45;
      const curl: Point[] = Array.from({ length: 10 }, (_, i) => {
        const a = a0 + (i + 1) / 10 * Math.PI * 1.5, r = R * (1 - (i + 1) * 0.025);
        return [0.04 + (i + 1) * 0.012, Math.sin(a) * r - Math.sin(a0) * R, Math.cos(a) * r - Math.cos(a0) * R];
      });
      pair(b, add(skull, [radius * 0.55, radius * 0.6, -radius * 0.1]), curl, Array.from({ length: 11 }, (_, i) => 0.07 - i * 0.0055), '#b9a581');
    },
  } },
  // Lean and long in the leg, deep in the chest, head carried low and level,
  // with a ruff, a darker saddle and a bushy tail hanging.
  wolf: { name: 'Grey wolf', build: {
    shoulder: 0.8, length: 0.95, depth: 0.34, width: 0.26, neck: 0.3, neckRise: 0.5, head: 0.32, headRadius: 0.1, muzzle: 0.58, headDrop: 0.2,
    ears: 0.1, pricked: true, leg: 0.032, coat: '#7d7466', belly: '#d6ccb8', shins: '#c2b195', paws: '#8f806a',
    tail: { length: 0.45, radius: 0.065, hex: '#6a6155' },
    extras: b => {
      b.part = PART.body;
      b.paint = COAT;
      b.blob(0, 0.56, 0.3, 0.12, 0.14, '#a59a88'); // the deep, pale chest
      // The thick, ruffed neck: a tube laid forward and up from the shoulders.
      b.part = PART.neck;
      const rise = 0.5;
      b.posed([0, 0.62, 0.28], [Math.PI / 2 - rise, 0, 0], () =>
        b.limb([[0, 0, 0], [0, 0.2, 0], [0, 0.4, 0]], [0.15, 0.14, 0.095], '#857d70', 10, 0.05));
      b.paint = 0;
    },
  } },
  // Small and round, with long ears laid back a little, heavy haunches, a
  // short round head and a white scut that shows as it runs.
  rabbit: { name: 'Rabbit', build: {
    shoulder: 0.19, length: 0.25, depth: 0.16, width: 0.15, neck: 0.06, neckRise: 1.15, head: 0.085, headRadius: 0.046, muzzle: 0.8, headDrop: 0.65, eye: 0.009,
    leg: 0.014, coat: '#86705a', belly: '#d8ccb8', paws: '#a8957c', hops: true,
    tail: { length: 0.035, radius: 0.028, hex: '#f1ede4' },
    extras: (b, { skull, radius }) => {
      // The haunches, folded along the flanks.
      b.part = PART.body;
      b.paint = COAT;
      for (const side of [-1, 1]) b.blob(side * 0.055, 0.1, -0.06, 0.055, 0.07, '#7c6651');
      b.blob(0, 0.12, -0.07, 0.07, 0.075, '#86705a'); // the round rump
      // The ears, rising from the crown and swept well back, broad in the middle.
      b.part = PART.head;
      for (const side of [-1, 1]) {
        const at = add(skull, [side * radius * 0.4, radius * 0.1, -radius * 0.1]);
        b.limb([at, add(at, [side * 0.01, 0.035, -0.022]), add(at, [side * 0.018, 0.072, -0.05]), add(at, [side * 0.02, 0.088, -0.064])],
          [0.008, 0.014, 0.011, 0.004], '#7f6a55', 6);
        b.paint = 0;
        b.blob(at[0] + side * 0.02, at[1] + 0.087, at[2] - 0.063, 0.006, 0.005, '#3b3028'); // dark tips
        b.paint = COAT;
      }
      b.paint = 0;
    },
  } },
  // Massive and low, with the shoulder hump, a broad dished face, small round
  // ears, and dark legs on big clawed paws.
  grizzly: { name: 'Grizzly bear', build: {
    shoulder: GRIZZLY.shoulder, length: GRIZZLY.length, depth: GRIZZLY.depth, width: GRIZZLY.width, hump: GRIZZLY.hump,
    neck: GRIZZLY.neck, neckRise: GRIZZLY.neckRise, head: 0.5, headRadius: 0.22, muzzle: 0.56, headDrop: 0.3,
    leg: GRIZZLY.leg, coat: '#7a5434', shins: '#4c321f', paws: '#2a1d14', eye: 0.02,
    tail: { length: 0.08, radius: 0.06 },
    // The hump high over the shoulders, the back falling away behind it to a
    // lower rump, and a deep, hanging belly.
    barrel: [[0, 0.4, 0.55, 0.04], [0.05, 0.8, 0.82, 0.07], [0.17, 0.96, 0.95, 0.06], [0.34, 1, 1.02, 0.03], [0.52, 1, 1.05, 0.01],
      [0.7, 1, 1.02, -0.01], [0.85, 0.92, 0.96, 0], [0.95, 0.68, 0.78, 0.04], [1, 0.32, 0.4, 0.08]],
    humpAt: 0.72,
    // Thick, straight legs like columns, the thighs and forearms heavy with fur.
    legs: { fore: [1.15, 1.5, 1.15, 1.1], hind: [1.25, 1.65, 1.12, 1.05] },
    extras: (b, { skull, radius }) => {
      const { shoulder: S, length: L, depth: D, width: W, hump: H, leg } = GRIZZLY, centre = S - H - D / 2;
      const fore = L / 2 - D * 0.35, hind = -L / 2 + D * 0.38, COAT_HEX = '#7a5434';
      b.part = PART.body;
      b.paint = COAT;
      // The thick neck, sloping down from the hump: a tube laid along it.
      b.part = PART.neck;
      const rise = GRIZZLY.neckRise, base = [0, centre + D * 0.15 + H * 0.5, L / 2 - D * 0.15] as const;
      b.posed([base[0], base[1] - 0.1 - Math.sin(rise) * 0.4, base[2] - Math.cos(rise) * 0.4], [Math.PI / 2 - rise, 0, 0], () =>
        b.limb([[0, 0, 0], [0, 0.4, 0], [0, 0.75, 0], [0, 0.95, 0]], [D * 0.48, D * 0.52, D * 0.42, D * 0.32], COAT_HEX, 10, 0.06));
      b.part = PART.head;
      for (const side of [-1, 1]) {
        b.blob(skull[0] + side * radius * 0.7, skull[1] - radius * 0.15, skull[2] + radius * 0.25, radius * 0.72, radius * 0.7, COAT_HEX); // full cheeks
        b.blob(skull[0] + side * radius * 0.95, skull[1] + radius * 0.75, skull[2] - radius * 0.2, 0.075, 0.07, '#6a4930'); // round ears
      }
      b.blob(skull[0], skull[1] + radius * 0.1, skull[2] + radius * 0.15, radius * 1.05, radius * 0.5, COAT_HEX); // the broad crown
      b.paint = 0;
      // Claws, pale and long, out in front of the forepaws; shorter on the hind.
      const s = S;
      for (const [i, side] of [[0, -1], [1, 1], [2, -1], [3, 1]] as const) {
        b.part = PART.leg + i * 2 + 1;
        const front = i < 2, x0 = side * W * 0.3, toe = (front ? fore + 0.01 * s : hind - 0.04 * s) + leg * 0.8 + leg * 0.95, long = front ? 0.09 : 0.05;
        for (let c = -2; c <= 2; c++) b.limb([[x0 + c * 0.038, 0.04, toe], [x0 + c * 0.044, 0.005, toe + long]], [0.014, 0.003], '#d6c8a8', 4);
      }
      b.part = PART.body;
    },
  } },
  horse: { name: 'Wild horse', build: {
    shoulder: 1.5, length: 1.5, depth: 0.66, width: 0.5, neck: 0.8, neckRise: 0.9, head: 0.6, headRadius: 0.13, muzzle: 0.85, headDrop: 1.15, ears: 0.13,
    leg: 0.06, coat: '#7a4b2e', shins: '#2e2420', tail: { length: 0.75, radius: 0.08, hex: '#231c18' },
    // Deep shoulders narrowing to the forearm, and great round haunches that
    // taper through the thigh to a lean hock.
    muscle: {
      fore: [[1.32, -0.04, 0, 0], [1.3, -0.04, 0.08, 0.05], [1.15, -0.02, 0.17, 0.1], [0.98, 0.01, 0.17, 0.105], [0.84, 0.01, 0.125, 0.085], [0.7, 0.015, 0.088, 0.064], [0.5, 0.01, 0.062, 0.052], [0.35, 0, 0.052, 0.046]],
      hind: [[1.38, 0.04, 0, 0], [1.36, 0.03, 0.1, 0.03], [1.26, 0.01, 0.21, 0.09], [1.1, 0.01, 0.265, 0.125], [0.92, 0.02, 0.25, 0.12], [0.76, 0.03, 0.185, 0.1], [0.6, -0.01, 0.115, 0.072], [0.46, -0.08, 0.07, 0.052], [0.37, -0.105, 0.055, 0.044]],
    },
    extras: b => {
      // The mane, standing along the top of the neck.
      const base: Point = [0, 1.5 - 0.66 / 2 + 0.66 * 0.15, 0.75 - 0.66 * 0.15];
      const rise: Point = [0, Math.sin(0.9), Math.cos(0.9)];
      b.part = PART.neck;
      b.paint = POINTS;
      for (let i = 1; i <= 7; i++) {
        const p = add(base, rise, 0.8 * i / 8);
        b.box(0, p[1] + 0.66 * 0.25 - 0.06 * i / 8, p[2] - 0.08, 0.05, 0.14, 0.12, '#231c18', false);
      }
    },
  } },
};
// The wolf that leads a pack: a wolf, but bigger, and white or black (LEADER_COATS), so it can be picked out.
HOOFED.alpha = { name: 'Grey wolf, pack leader', build: HOOFED.wolf.build, scale: 1.18 };
const WOLVES = new Set(['wolf', 'alpha']);

// Coats. Horses come in the colours wild and feral horses do, each with its own
// mane, tail and legs; everything else varies only a little, lighter or
// darker, redder or greyer.
// `legs` says whether the lower legs are dark like the mane (bay, dun) or the
// body's colour (chestnut, palomino).
interface Coat { name: string; coat: string; points: string; legs: 'points' | 'coat'; weight: number }
export const HORSE_COATS: Coat[] = [
  { name: 'bay', coat: '#7a4b2e', points: '#231c18', legs: 'points', weight: 5 },
  { name: 'dark bay', coat: '#4e2f20', points: '#1c1714', legs: 'points', weight: 2 },
  { name: 'chestnut', coat: '#94502a', points: '#8a4a26', legs: 'coat', weight: 3 },
  { name: 'flaxen chestnut', coat: '#9a5a2e', points: '#d2b27a', legs: 'coat', weight: 1 },
  { name: 'black', coat: '#2a2321', points: '#1a1615', legs: 'points', weight: 1.5 },
  { name: 'grey', coat: '#b9b5ad', points: '#8e8a83', legs: 'points', weight: 1.5 },
  { name: 'dun', coat: '#b08a5c', points: '#2a211b', legs: 'points', weight: 2 },
  { name: 'palomino', coat: '#c9a35e', points: '#eadfc2', legs: 'coat', weight: 1 },
];
// Wolves are mostly grey, some tawny. Only a pack's leader is white or black, one as often as the other.
export const WOLF_COATS: Coat[] = [
  { name: 'grey', coat: '#7d7466', points: '#6a6155', legs: 'coat', weight: 5 },
  { name: 'tawny', coat: '#8a7155', points: '#6f5a44', legs: 'coat', weight: 2 },
];
export const LEADER_COATS: Coat[] = [
  { name: 'black', coat: '#26221f', points: '#1c1917', legs: 'points', weight: 1 },
  { name: 'white', coat: '#dcd7cc', points: '#ccc6ba', legs: 'coat', weight: 1 },
];

// Grizzlies run from pale blond to nearly black, always darker in the legs.
export const BEAR_COATS: Coat[] = [
  { name: 'brown', coat: '#7a5434', points: '#4c321f', legs: 'points', weight: 5 },
  { name: 'dark', coat: '#3f2c1f', points: '#2a1c12', legs: 'points', weight: 2 },
  { name: 'cinnamon', coat: '#8a5a32', points: '#58391f', legs: 'points', weight: 1.5 },
  { name: 'blond', coat: '#a88a5e', points: '#6a4c2e', legs: 'points', weight: 1 },
];

// How to recolour one animal, from two numbers in [0, 1): multipliers for its
// coat, its mane and tail, and its lower legs.
export type Tint = [number, number, number];
export function coatFor(kind: string, pick: number, shade: number): { coat: Tint; points: Tint; shins: Tint; name: string } {
  // Vertex colours are linear, so the ratios must be too.
  const rgb = (hex: string) => [1, 3, 5].map(i => ((parseInt(hex.slice(i, i + 2), 16) / 255 + 0.055) / 1.055) ** 2.4) as [number, number, number];
  const ratio = (to: string, from: string) => rgb(to).map((v, i) => v / Math.max(0.002, rgb(from)[i])) as [number, number, number];
  const build = HOOFED[kind].build, light = 0.88 + shade * 0.24;
  const coats = kind === 'horse' ? HORSE_COATS : kind === 'alpha' ? LEADER_COATS : kind === 'wolf' ? WOLF_COATS : kind === 'grizzly' ? BEAR_COATS : null;
  if (coats) {
    const total = coats.reduce((s, c) => s + c.weight, 0);
    let at = pick * total, coat = coats[0];
    for (const c of coats) { if ((at -= c.weight) < 0) { coat = c; break; } }
    const shin = build.shins ?? build.coat, lit = (t: Tint) => t.map(v => v * light) as Tint;
    // A wolf's legs are paler than its coat, whatever its coat.
    const legs = WOLVES.has(kind) ? lit(ratio(coat.coat, build.coat)) : lit(ratio(coat.coat, shin));
    return { name: coat.name, coat: lit(ratio(coat.coat, build.coat)), points: ratio(coat.points, build.tail.hex ?? build.coat),
      shins: coat.legs === 'coat' ? legs : ratio(coat.points, shin) };
  }
  // A little warmer or cooler, lighter or darker.
  const warm = (pick - 0.5) * 0.12;
  const tint: Tint = [light * (1 + warm), light, light * (1 - warm)];
  return { name: '', coat: tint, points: tint, shins: tint };
}

export function buildHoofed(kind: string): Model & { rig: Rig } {
  const b = new Builder(`animal:${kind}`);
  const { build, scale = 1 } = HOOFED[kind];
  const rig = hoofed(b, build), model = b.build();
  if (scale === 1) return { ...model, rig };
  // Built as another kind, then made bigger all over: its angles stay as they were.
  const big = (p: Point): Point => [p[0] * scale, p[1] * scale, p[2] * scale];
  model.geometry.scale(scale, scale, scale);
  return { ...model, rig: {
    ...rig, joints: rig.joints.map(big), eyes: rig.eyes.map(big), bend: rig.bend * scale, shoulder: rig.shoulder * scale, leg: rig.leg * scale, width: rig.width * scale,
    heart: { at: big(rig.heart.at), r: rig.heart.r * scale }, lungs: { at: big(rig.lungs.at), r: rig.lungs.r * scale },
  } };
}

// A person 1.7 m tall, to judge sizes by.
export function buildPerson(): Model {
  const b = new Builder('person');
  b.limb([[0, 0, 0], [0, 1.0, 0], [0, 1.45, 0]], [0.16, 0.2, 0.17], '#5b5f66', 8);
  b.blob(0, 1.6, 0, 0.11, 0.12, '#c8a98a');
  return b.build();
}
