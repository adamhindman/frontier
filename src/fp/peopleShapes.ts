// What people look like: one simple body, with a simple face (nose, eyes, brows and mouth), dressed as
// each nation in peoples.ts dresses. Metres, feet at the origin, facing +z, so
// their left is +x. Each piece is tagged with the joint it moves with
// (peopleMotion.ts), and peopleModels.ts hangs them on a skeleton. Skirts,
// coats and aprons are SKIRT: they follow both legs, so they drape when sitting.

import * as THREE from 'three';
import { Builder, type Point } from './modelBuilder';
import { JOINT, POLING, SHIN, THIGH, type Joint } from './peopleMotion';
import { dressMeridian } from './meridianShapes';
import type { Look, NationId, PeopleId, Role } from './peoples';

export const SKIRT = 12; // a part, after the joints
const HIP = THIGH + SHIN;

// Where each joint is when standing straight, and what it hangs from.
export const SKELETON: Record<Joint, { at: Point; from: Joint | null }> = {
  hips:   { at: [0, HIP, 0], from: null },
  spine:  { at: [0, 1.0, 0], from: 'hips' },
  head:   { at: [0, 1.5, 0], from: 'spine' },
  armL:   { at: [0.19, 1.4, 0], from: 'spine' },
  foreL:  { at: [0.215, 1.13, 0], from: 'armL' },
  armR:   { at: [-0.19, 1.4, 0], from: 'spine' },
  foreR:  { at: [-0.215, 1.13, 0], from: 'armR' },
  thighL: { at: [0.085, HIP, 0], from: 'hips' },
  shinL:  { at: [0.085, SHIN, 0], from: 'thighL' },
  thighR: { at: [-0.085, HIP, 0], from: 'hips' },
  shinR:  { at: [-0.085, SHIN, 0], from: 'thighR' },
  cape:   { at: [0, 1.42, -0.08], from: 'spine' },
};

const GOLD = '#c9a13e', SILVER = '#c3c7ca', LEATHER = '#5f4129', BOOT = '#3b2a1e', WOOD = '#8a6238', EYE = '#241a16';
const LIPS = new THREE.Color('#2e1512');
export const GLASS = ['#e2553f', '#f1c84c', '#39a6a3', '#f3ead2', '#7a4fa0']; // the Lethmari's beads
const SIDES = [['L', 1], ['R', -1]] as const;

// A row of a garment: its height, half its width, half its depth and how far
// forward it sits.
export type Row = [y: number, rx: number, rz: number, z?: number];

// Cloth round the body through rows. pleat is how deep its folds are, in metres.
// It runs all the way round, or from angle a0 to a1 (0 is their left, a quarter turn the front).
export function cloth(b: Builder, rows: Row[], hex: string, { sides = 14, pleat = 0, a0 = 0, a1 = Math.PI * 2, varied = 0.06 } = {}) {
  const first = rows[0][0], last = rows[rows.length - 1][0];
  b.loft(rows.map(([y, rx, rz, z = 0]) => Array.from({ length: sides + 1 }, (_, k): Point => {
    const a = a0 + (a1 - a0) * k / sides, fold = (k % 2 ? 1 : -1) * pleat * Math.abs(y - first) / Math.abs(last - first || 1);
    return [Math.cos(a) * (rx + fold), y, z + Math.sin(a) * (rz + fold)];
  })), hex, varied);
}

// A flat band along points on the body, such as a sash over the shoulder.
export function strap(b: Builder, points: Point[], width: number, hex: string) {
  const v = points.map(p => new THREE.Vector3(...p));
  b.loft(v.map((p, i) => {
    const along = v[Math.min(i + 1, v.length - 1)].clone().sub(v[Math.max(i - 1, 0)]);
    const out = new THREE.Vector3(p.x, (p.y - 1.22) * 0.9, p.z * 2);
    const across = along.cross(out).normalize().multiplyScalar(width / 2);
    return [p.clone().add(across).toArray() as Point, p.clone().sub(across).toArray() as Point];
  }), hex, 0.05);
}

// Beads strung round the neck, hanging to `low`.
function beads(b: Builder, low: number, colors: string[], size = 0.013, count = 17) {
  for (let i = 0; i < count; i++) {
    const a = (i / (count - 1)) * Math.PI, drop = Math.sin(a);
    b.rock(Math.cos(a) * 0.095, 1.455 - (1.455 - low) * drop ** 1.5, 0.045 + 0.085 * drop ** 0.5, size, size, size, colors[i % colors.length], 0, 0);
  }
}

// A ring, lying flat or facing forward. tilt leans it, left side up.
const ring = (b: Builder, x: number, y: number, z: number, r: number, thick: number, hex: string, flat = true, tilt = 0) =>
  b.add(new THREE.TorusGeometry(r, thick, 4, 12).rotateX(flat ? Math.PI / 2 : 0).rotateZ(tilt).translate(x, y, z), hex, 0.05);

// A plait of hair hanging through points.
function plait(b: Builder, points: Point[], r: number, hex: string, tie: string) {
  const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), n = Math.round(path.getLength() / (r * 1.5));
  for (let i = 0; i <= n; i++) {
    const p = path.getPoint(i / n);
    b.rock(p.x + (i % 2 ? 1 : -1) * r * 0.25, p.y, p.z, r, r * 1.05, r, i === n ? tie : hex, 0, 0);
  }
}

interface Sleeves { hex: string; upper?: number; fore?: number; cuff?: string } // without `fore`, the forearm is bare
interface Legs { hex: string | null; thigh?: number; shin?: number; shoe: string; boot?: number } // boot: how high, in metres

// The body, in what everyone wears: a bodice, sleeves, and something on the legs.
export function body(b: Builder, look: Look, bodice: string, sleeves: Sleeves, legs: Legs) {
  const { skin, woman } = look, part = (j: Joint) => { b.part = JOINT[j]; };
  part('hips');
  cloth(b, [[0.8, 0.1, 0.08], [0.87, 0.155, 0.115], [1.0, woman ? 0.135 : 0.15, 0.108], [1.05, 0.12, 0.09]], legs.hex ?? bodice);
  part('spine');
  const w = woman ? 0.93 : 1;
  cloth(b, [[0.95, 0.14 * w, 0.105], [1.06, 0.14 * w, 0.105], [1.24, 0.178 * w, woman ? 0.132 : 0.122, woman ? 0.012 : 0], [1.36, 0.19 * w, 0.112], [1.425, 0.15 * w, 0.09], [1.465, 0.095, 0.072], [1.49, 0.06, 0.06]], bodice);
  b.limb([[0, 1.42, 0], [0, 1.56, 0.005]], [0.056, 0.05], skin, 8);

  part('head');
  b.rock(0, 1.645, 0.012, 0.102, 0.138, 0.118, skin, 0, 2);
  b.rock(0, 1.585, 0.05, 0.07, 0.07, 0.075, skin, 0, 1); // the jaw
  b.add(new THREE.ConeGeometry(0.021, 0.06, 4).translate(0, 1.64, 0.135), skin, 0.04); // and nose
  for (const s of [1, -1]) b.rock(s * 0.103, 1.635, 0.005, 0.014, 0.03, 0.02, skin, 0, 0);
  // Eyes: dark and narrow, with no whites, which would make them stare, and a brow over each.
  for (const s of [1, -1]) {
    b.rock(s * 0.036, 1.662, 0.118, 0.012, 0.0055, 0.008, EYE, 0, 1);
    b.rock(s * 0.038, 1.683, 0.115, 0.022, 0.0055, 0.01, look.hair, 0, 1);
  }
  // A mouth, drawn: thin lines flat on the face, curving up a little at the ends
  // and thinning towards them. Anything with depth catches the light and looks like lips.
  const onFace = (x: number) => 0.05 + 0.0765 * Math.sqrt(1 - (x / 0.07) ** 2); // just in front of the jaw
  const drawLine = (half: number, y0: number, rise: number, thick: number, darken: number) => {
    const strip: number[] = [], y = (x: number) => y0 + rise * (x / half) ** 2, t = (x: number) => thick * (1 - 0.4 * (x / half) ** 2);
    for (let i = 0; i < 8; i++) {
      const [x0, x1] = [i, i + 1].map(k => (k / 8 * 2 - 1) * half);
      const a = [x0, y(x0) - t(x0), onFace(x0)], b2 = [x1, y(x1) - t(x1), onFace(x1)], c = [x0, y(x0) + t(x0), onFace(x0)], d = [x1, y(x1) + t(x1), onFace(x1)];
      strip.push(...a, ...b2, ...c, ...c, ...b2, ...d);
    }
    const drawn = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(strip, 3));
    drawn.computeVertexNormals();
    b.add(drawn, `#${new THREE.Color(skin).lerp(LIPS, darken).getHexString()}`, 0);
  };
  drawLine(0.034, 1.588, 0.0018, 0.002, 0.8); // between the lips
  drawLine(0.013, 1.5785, 0.0012, 0.0014, 0.7); // under the lower lip

  for (const [side, s] of SIDES) {
    part(`arm${side}`);
    const upper = sleeves.upper ?? 0.058, fore = sleeves.fore;
    b.rock(s * 0.172, 1.385, 0, 0.07, 0.062, 0.07, sleeves.hex, 0, 1); // the shoulder
    b.limb([[s * 0.188, 1.385, 0], [s * 0.2, 1.3, 0], [s * 0.215, 1.12, 0]], [0.062, upper, fore ?? upper * 1.05], sleeves.hex, 8);
    part(`fore${side}`);
    b.limb([[s * 0.215, 1.15, 0], [s * 0.22, 0.89, 0]], [0.041, 0.03], skin, 7);
    if (fore) b.limb([[s * 0.215, 1.16, 0], [s * 0.218, 1.1, 0], [s * 0.22, 0.9, 0]], [fore * 0.8, fore, fore * 0.95], sleeves.hex, 8);
    if (!fore) part(`arm${side}`); // at the elbow, it goes with the sleeve
    if (sleeves.cuff) b.limb([[s * 0.22, fore ? 0.95 : 1.17, 0], [s * 0.22, fore ? 0.895 : 1.11, 0]], fore ? [fore * 1.08, fore * 1.1] : [upper * 1.1, upper * 1.12], sleeves.cuff, 8, 0, { cap: 0 });
    part(`fore${side}`);
    b.rock(s * 0.22, 0.835, 0.006, 0.026, 0.056, 0.038, skin, 0);
    b.rock(s * 0.205, 0.85, 0.036, 0.013, 0.032, 0.014, skin, 0, 0); // a thumb

    const x = s * 0.085, thigh = legs.thigh ?? 0.078, shin = legs.shin ?? 0.056;
    part(`thigh${side}`);
    b.limb([[x, HIP, 0], [x, 0.66, 0.005], [x, SHIN - 0.02, 0]], [thigh, thigh * 0.95, Math.max(shin, 0.058)], legs.hex ?? skin, 9);
    part(`shin${side}`);
    b.limb([[x, SHIN + 0.03, 0], [x, 0.32, -0.008], [x, 0.07, 0]], [shin, shin, legs.hex ? shin * 0.75 : 0.036], legs.hex ?? skin, 9);
    if (legs.boot) b.limb([[x, 0.05, 0], [x, legs.boot * 0.6, -0.005], [x, legs.boot, 0]], [0.05, 0.058, 0.072], legs.shoe, 9, 0, { cap: 0 });
    b.rock(x + s * 0.008, 0.045, 0.05, 0.048, 0.048, 0.125, legs.shoe, 0);
    b.box(x + s * 0.008, 0, 0.045, 0.085, 0.022, 0.23, BOOT, false);
  }
}

// Hair close to the head, above and behind the face.
export const hair = (b: Builder, look: Look, long = false) => {
  b.part = JOINT.head;
  b.rock(0, 1.675, -0.02, 0.113, 0.122, 0.118, look.hair, 0.04, 2);
  if (long) b.rock(0, 1.6, -0.06, 0.1, 0.12, 0.07, look.hair, 0.04, 1);
  else b.rock(0, 1.6, -0.05, 0.085, 0.07, 0.06, look.hair, 0.04, 1);
};

// ── How each nation dresses ───────────────────────────────────────────────────

const DRESS: Record<PeopleId, (b: Builder, look: Look) => void> = {
  meridian: (b, look) => dressMeridian(b, look), // from over the sea: meridianShapes.ts

  // Long and pleated, in pale wool, with a wide red sash over one shoulder.
  aurenni(b, look) {
    const wool = ['#e4d9bd', '#d8c9a8', '#cfd0bd'][look.dye], red = '#a3302a', hem = ['#a3302a', '#b8862f', '#4d6b62'][look.dye];
    body(b, look, wool, { hex: wool, upper: 0.072, fore: look.woman ? 0.066 : undefined, cuff: hem }, { hex: null, shoe: LEATHER });
    b.part = SKIRT;
    const long = look.woman ? 0.07 : 0.13;
    cloth(b, [[1.04, 0.142, 0.108], [0.9, 0.172, 0.14], [0.68, 0.195, 0.165], [0.46, 0.212, 0.185], [0.3, 0.226, 0.2], [long + 0.05, 0.238, 0.215]], wool, { sides: 36, pleat: 0.013 });
    cloth(b, [[long + 0.05, 0.24, 0.217], [long, 0.243, 0.221]], hem, { sides: 36, pleat: 0.013 });
    b.part = JOINT.spine;
    cloth(b, [[0.97, 0.158, 0.124], [1.03, 0.157, 0.125], [1.1, 0.158, 0.124]], red);
    strap(b, [[-0.1, 1.06, 0.122], [-0.04, 1.2, 0.142], [0.04, 1.32, 0.14], [0.1, 1.42, 0.1], [0.115, 1.465, 0.01], [0.1, 1.4, -0.1], [0.02, 1.24, -0.135], [-0.09, 1.06, -0.118]], 0.12, red);
    b.part = SKIRT;
    strap(b, [[0.1, 1.02, 0.14], [0.112, 0.84, 0.172], [0.118, 0.62, 0.2]], 0.11, red);
    strap(b, [[0.118, 0.62, 0.2], [0.119, 0.585, 0.204]], 0.115, GOLD);
    hair(b, look, look.woman);
    if (look.woman) {
      // Hair plaited into a crown, gold in the ears.
      for (let i = 0; i < 18; i++) {
        const a = i / 18 * Math.PI * 2;
        b.rock(Math.cos(a) * 0.1, 1.755 + Math.sin(a) * 0.025, -0.015 + Math.sin(a) * 0.1, 0.028, 0.026, 0.028, look.hair, 0, 0);
      }
      b.rock(0, 1.68, -0.135, 0.055, 0.055, 0.045, look.hair, 0.05, 1);
      for (const s of [1, -1]) b.rock(s * 0.112, 1.585, 0.01, 0.011, 0.024, 0.011, GOLD, 0, 0);
    } else {
      // A flat cap, and a full beard: over the jaw and cheeks, down past the chin, and a moustache.
      if (look.child) return;
      b.drum(0, 1.74, -0.012, 0.122, 0.142, 0.06, '#3d2b2a', 16).drum(0, 1.725, -0.012, 0.122, 0.122, 0.025, red, 16);
      b.rock(0, 1.565, 0.06, 0.082, 0.07, 0.075, look.hair, 0.04, 1);
      b.rock(0, 1.51, 0.085, 0.06, 0.06, 0.045, look.hair, 0.04, 1);
      for (const s of [1, -1]) b.rock(s * 0.082, 1.605, 0.035, 0.026, 0.055, 0.055, look.hair, 0.04, 1);
      b.rock(0, 1.6, 0.122, 0.042, 0.013, 0.018, look.hair, 0.02, 1);
    }
  },

  // Riders: a long robe wrapped across and tied with a wide sash, its hem and
  // cuffs banded, and over it, for some, a sleeveless felt mantle, open down the
  // front, its edges stitched in colour. Loose trousers, and shins bound in
  // wraps. Each wears their hair bare (a tail, or for women two plaits strung
  // with beads), or a riding hood, or a felt cap lined with fur and flapped over
  // the ears; the men are clean-shaven, or plait their chin, or grow long
  // sideburns.
  hargan(b, look) {
    const coat = ['#2f4f7d', '#b5702a', '#6d2f3c'][look.dye], trim = ['#e0b04a', '#2c3f58', '#d9c9a0'][look.dye], loose = ['#8c7a58', '#57513f', '#7a7468'][look.dye];
    const sash = ['#c9873a', '#3c5878', '#cdbb8e'][look.dye], felt = ['#bfb08e', '#9c8d70', '#c9bd9f'][look.dye], dark = '#2a2420';
    const wrap = '#ad9f80', long = look.woman ? 0.22 : 0.36, w = look.woman ? 0.93 : 1;
    const head = look.child ? 0 : Math.floor(look.style * 3), face = look.woman || look.child ? 0 : Math.floor(look.style * 9) % 3;
    const mantle = head !== 1 && !look.child && Math.floor(look.style * 27) % 2 === 0;
    body(b, look, coat, { hex: coat, fore: 0.058, cuff: trim }, { hex: loose, thigh: 0.1, shin: 0.058, shoe: '#6b3a22' });

    // The robe's skirt, banded at the hem: a dark line, then a broad band.
    b.part = SKIRT;
    const at = (y: number): Row => { const t = (1.04 - y) / (1.04 - long); return [y, 0.148 + 0.087 * t ** 0.75, 0.114 + 0.09 * t ** 0.75]; };
    const grow = (r: Row, by: number): Row => [r[0], r[1] + by, r[2] + by];
    cloth(b, [at(1.04), at(0.92), at(0.7), at(long + 0.13)], coat, { sides: 20, pleat: 0.008 });
    cloth(b, [grow(at(long + 0.13), 0.002), grow(at(long + 0.11), 0.002)], dark, { sides: 20, pleat: 0.008 });
    cloth(b, [at(long + 0.11), at(long + 0.09)], coat, { sides: 20, pleat: 0.008 });
    cloth(b, [grow(at(long + 0.09), 0.003), grow(at(long), 0.006)], trim, { sides: 20, pleat: 0.008 });
    // The edge where one side crosses the other, from the neck to the hem.
    strap(b, [[-0.12, 1.0, 0.11], [-0.136, 0.9, 0.122], [-0.146, 0.6, 0.15], [-0.15, long + 0.09, 0.162]], 0.035, trim);
    b.part = JOINT.spine;
    strap(b, [[0.06, 1.45, 0.075], [0.035, 1.38, 0.118], [-0.03, 1.26, 0.136], [-0.1, 1.12, 0.112], [-0.12, 1.03, 0.1]], 0.04, trim);
    cloth(b, [[1.462, 0.078, 0.07, 0.012], [1.505, 0.07, 0.064, 0.012]], trim); // a standing collar
    // The sash, knotted at the right hip, its ends hanging.
    cloth(b, [[0.93, 0.18, 0.142], [0.96, 0.17, 0.134], [1.0, 0.161, 0.126], [1.07, 0.157, 0.123]], sash);
    b.rock(-0.13, 0.99, 0.1, 0.035, 0.032, 0.025, sash, 0.1, 1);
    b.part = SKIRT;
    for (const k of [0, 1]) strap(b, [[-0.13 - k * 0.012, 0.97, 0.112], [-0.14 - k * 0.012, 0.85, 0.13 - k * 0.01], [-0.148 - k * 0.01, 0.72 + k * 0.05, 0.145 - k * 0.012]], 0.04, sash);

    if (mantle) {
      // The mantle: felt over the shoulders, down to the hip, open in front.
      b.part = JOINT.spine;
      const open = { a0: Math.PI * 0.6, a1: Math.PI * 2.4, sides: 16 };
      const top: Row[] = [[1.07, 0.18, 0.142], [1.24, 0.205, 0.15], [1.36, 0.222, 0.142], [1.425, 0.19, 0.118], [1.475, 0.12, 0.095]];
      cloth(b, top.map(([y, rx, rz]): Row => [y, rx * w, rz]), felt, open);
      for (const s of [1, -1]) strap(b, top.map(([y, rx, rz]): Point => [s * rx * w * Math.cos(Math.PI * 0.4), y, rz * Math.sin(Math.PI * 0.4) + 0.004]), 0.024, trim);
      b.part = SKIRT;
      const low: Row[] = [[1.08, 0.18, 0.142], [0.92, 0.226, 0.178], [0.8, 0.24, 0.192]];
      cloth(b, low, felt, { ...open, pleat: 0.006 });
      cloth(b, [grow(low[2], 0.002), [0.77, 0.244, 0.196]], trim, { ...open, pleat: 0.006 });
      for (const s of [1, -1]) strap(b, low.map(([y, rx, rz]): Point => [s * rx * Math.cos(Math.PI * 0.4), y, rz * Math.sin(Math.PI * 0.4) + 0.004]), 0.024, trim);
      // A horn toggle on a cord at the throat.
      b.part = JOINT.spine;
      b.limb([[0, 1.44, 0.098], [0, 1.4, 0.112]], [0.004, 0.004], dark, 4);
      b.rock(0, 1.385, 0.116, 0.032, 0.01, 0.008, '#e6dcc0', 0, 0);
      b.rock(0, 1.36, 0.118, 0.008, 0.022, 0.008, '#e6dcc0', 0, 0);
    }

    // Trousers bloused over the wraps, and the wraps, tied criss-cross.
    for (const [side, s] of SIDES) {
      const x = s * 0.085;
      b.part = JOINT[`shin${side}`];
      b.limb([[x, 0.4, 0], [x, 0.46, 0], [x, 0.53, 0]], [0.068, 0.084, 0.078], loose, 9);
      b.limb([[x, 0.06, 0.004], [x, 0.25, -0.006], [x, 0.43, 0]], [0.05, 0.062, 0.068], wrap, 9);
      // How far round the wrap is at a height, for a ring leaning by t to lie on it.
      const round = (y: number, t: number) => (y < 0.25 ? 0.05 + (y - 0.06) / 0.19 * 0.012 : 0.062 + (y - 0.25) / 0.18 * 0.006) / Math.cos(t) + 0.003;
      for (let i = 0; i < 6; i++) { const y = 0.1 + i * 0.058; ring(b, x, y, -0.002, round(y, 0.22), 0.005, '#c4b694', true, 0.22); }
      for (const y of [0.15, 0.29]) for (const t of [0.45, -0.45]) ring(b, x, y, -0.002, round(y, t), 0.005, LEATHER, true, t);
    }

    hair(b, look, look.woman);
    if (head === 0 && look.woman) {
      // Bare, in two plaits down the front, strung with beads.
      for (const [, s] of SIDES) {
        plait(b, [[s * 0.09, 1.64, -0.04], [s * 0.118, 1.52, 0.03], [s * 0.112, 1.38, 0.1], [s * 0.1, 1.2, 0.13]], 0.026, look.hair, sash);
        for (const y of [1.5, 1.44]) b.rock(s * 0.12, y, 0.05 + (1.5 - y) * 0.6, 0.016, 0.016, 0.016, y === 1.5 ? SILVER : trim, 0, 0);
      }
    } else if (head === 0) {
      // Bare, the hair drawn back into a long tail, bound with rings.
      const end = look.child ? 1.48 : 1.36;
      b.limb([[0, 1.69, -0.12], [0, 1.6, -0.152], [0, (1.6 + end) / 2, -0.15], [0, end, -0.138]], [0.04, 0.032, 0.027, 0.018], look.hair, 8);
      for (const [i, y] of [1.6, 1.5, 1.4].entries()) if (y > end + 0.04) ring(b, 0, y, y > 1.55 ? -0.152 : -0.15, 0.034 - i * 0.003, 0.008, i ? LEATHER : SILVER);
    } else if (head === 1) {
      // A riding hood, up, on a short cape round the shoulders.
      b.part = JOINT.spine;
      cloth(b, [[1.47, 0.1, 0.085], [1.43, 0.2 * w, 0.135], [1.33, 0.245 * w, 0.172], [1.24, 0.255 * w, 0.182]], coat, { sides: 18, pleat: 0.008 });
      b.part = JOINT.head;
      const hood = { a0: Math.PI * 0.86, a1: Math.PI * 2.14, sides: 14, pleat: 0.005 };
      cloth(b, [[1.835, 0.03, 0.03, -0.09], [1.8, 0.1, 0.11, -0.04], [1.7, 0.136, 0.142, -0.025], [1.56, 0.148, 0.146, -0.03], [1.45, 0.16, 0.14, -0.03]], coat, hood);
    } else {
      // A round felt cap lined with fur, turned up deep over the brow, and
      // flaps hanging over the ears to the jaw, edged in the fur.
      const fur = '#8a6a4c', cap = [coat, '#3d3a44', '#5a3a2c'][look.dye];
      b.limb([[0, 1.7, -0.016], [0, 1.79, -0.018], [0, 1.835, -0.02], [0, 1.848, -0.02]], [0.124, 0.118, 0.08, 0.02], cap, 12);
      for (let i = 0; i < 13; i++) {
        const a = Math.PI * (0.1 + i / 12 * 0.8), front = Math.sin(a); // across the brow, deepest in the middle
        b.rock(Math.cos(a) * 0.12, 1.715 + front * 0.02, -0.016 + front * 0.128, 0.03, 0.03 + front * 0.02, 0.026, fur, 0.3, 0);
      }
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (1.2 + i / 6 * 0.6); // and round the nape
        b.rock(Math.cos(a) * 0.12, 1.69, -0.016 + Math.sin(a) * 0.126, 0.026, 0.022, 0.022, fur, 0.3, 0);
      }
      for (const [, s] of SIDES) {
        b.rock(s * 0.117, 1.615, -0.02, 0.018, 0.088, 0.062, fur, 0.3, 1);
        b.rock(s * 0.122, 1.625, -0.02, 0.012, 0.078, 0.054, cap, 0, 1);
        b.limb([[s * 0.122, 1.545, -0.02], [s * 0.115, 1.49, -0.015]], [0.004, 0.004], dark, 4); // a tie, loose
      }
    }
    if (face === 1) {
      // The chin plaited, with a silver ring at the end.
      b.rock(0, 1.54, 0.088, 0.05, 0.035, 0.042, look.hair, 0, 1);
      plait(b, [[0, 1.53, 0.105], [0, 1.47, 0.118], [0, 1.41, 0.112]], 0.019, look.hair, SILVER);
    } else if (face === 2) {
      for (const [, s] of SIDES) b.limb([[s * 0.1, 1.67, 0.012], [s * 0.099, 1.61, 0.035], [s * 0.088, 1.555, 0.062]], [0.02, 0.022, 0.014], look.hair, 6);
    }
  },

  // River people: a knee-length smock, bare shins, a wide straw hat and strings of glass.
  lethmari(b, look) {
    const blue = ['#3f7fa6', '#2f9a94', '#5a6fb0'][look.dye], band = ['#f0e4c4', '#e8825a', '#f2cf5b'][look.dye];
    const glass = GLASS, straw = '#dcbf74';
    body(b, look, blue, { hex: blue, upper: 0.07, cuff: band }, { hex: null, shoe: '#8d6a45' });
    b.part = SKIRT;
    const low = look.woman ? 0.36 : 0.47;
    const at = (y: number): Row => { const t = (1.04 - y) / (1.04 - low); return [y, 0.145 + t * 0.085, 0.112 + t * 0.09]; };
    cloth(b, [at(1.04), at(0.88), at(0.7), at(low + 0.15)], blue, { sides: 18 });
    cloth(b, [at(low + 0.15), at(low + 0.11)], band, { sides: 18 });
    cloth(b, [at(low + 0.11), at(low + 0.06)], blue, { sides: 18 });
    cloth(b, [at(low + 0.06), at(low)], band, { sides: 18 });
    b.part = JOINT.spine;
    // A rope belt, and the glass.
    cloth(b, [[1.0, 0.155, 0.121], [1.03, 0.157, 0.123]], '#cdb98a');
    beads(b, 1.3, glass);
    beads(b, 1.24, [...glass].reverse(), 0.015, 21);
    if (look.woman) beads(b, 1.17, glass.slice(1), 0.017, 23);
    hair(b, look, look.woman);
    if (look.woman) {
      // A bright scarf tied behind, and long drops in the ears.
      b.rock(0, 1.695, -0.018, 0.12, 0.112, 0.124, band, 0.02, 2);
      b.rock(0, 1.62, -0.14, 0.035, 0.03, 0.03, band, 0, 0);
      for (const [, s] of SIDES) {
        b.limb([[s * 0.01, 1.62, -0.14], [s * 0.05, 1.5, -0.16], [s * 0.06, 1.4, -0.15]], [0.016, 0.03, 0.012], band, 5);
        for (const [i, c] of glass.slice(0, 3).entries()) b.rock(s * 0.114, 1.597 - i * 0.026, 0.01, 0.011, 0.013, 0.011, c, 0, 0);
      }
    } else {
      // A low round crown and a wide brim, dipping front and back. A short beard, once grown.
      b.limb([[0, 1.71, -0.01], [0, 1.79, -0.01], [0, 1.825, -0.01]], [0.122, 0.112, 0.07], straw, 14);
      b.loft([0.11, 0.2, 0.29].map((r, i) => Array.from({ length: 25 }, (_, k): Point => {
        const a = k / 24 * Math.PI * 2;
        return [Math.cos(a) * r, 1.722 - i * 0.004 - Math.abs(Math.sin(a)) * i * 0.016, -0.01 + Math.sin(a) * r];
      })), straw, 0.12);
      b.limb([[0, 1.724, -0.01], [0, 1.75, -0.01]], [0.126, 0.122], band, 14, 0, { cap: 0 });
      if (!look.child) b.rock(0, 1.555, 0.07, 0.066, 0.05, 0.055, look.hair, 0.08, 1);
    }
  },

  // Foresters: a leather apron, a short cape with a fur collar, and a cap brimmed with fur.
  brennoi(b, look) {
    const cloak = ['#4c5a34', '#5b4630', '#3f5350'][look.dye], shirt = ['#a08c62', '#8b8f74', '#a5764c'][look.dye], fur = '#7d6047';
    const hose = '#5d5140';
    body(b, look, shirt, { hex: shirt, fore: 0.05, cuff: LEATHER }, { hex: hose, thigh: 0.09, shin: 0.066, shoe: BOOT, boot: 0.22 });
    b.part = SKIRT;
    const low = look.woman ? 0.16 : 0.64;
    const skirt: Row[] = look.woman ? [[1.04, 0.142, 0.11], [0.88, 0.185, 0.155], [0.66, 0.205, 0.178], [0.44, 0.222, 0.196], [low, 0.244, 0.222]] : [[1.04, 0.15, 0.114], [0.88, 0.185, 0.152], [low, 0.206, 0.18]];
    cloth(b, skirt, look.woman ? cloak : shirt, { sides: 18, pleat: 0.005 });
    // The apron: front of the skirt, and a bib.
    const apron = (look.woman ? skirt.slice(0, 4) : [...skirt, [0.5, 0.21, 0.186] as Row]).map(([y, rx, rz]): Row => [y, rx + 0.014, rz + 0.014]);
    cloth(b, apron, LEATHER, { a0: 0.55, a1: Math.PI - 0.55, sides: 8 });
    b.part = JOINT.spine;
    cloth(b, [[1.02, 0.158, 0.124], [1.22, 0.186, 0.146], [1.34, 0.18, 0.13]], LEATHER, { a0: 0.95, a1: Math.PI - 0.95, sides: 6 });
    cloth(b, [[1.0, 0.158, 0.122], [1.04, 0.158, 0.122]], BOOT);
    if (!look.woman) for (const [side, s] of SIDES) {
      // Bands wound round the shins.
      b.part = JOINT[`shin${side}`];
      for (const y of [0.27, 0.33, 0.39]) ring(b, s * 0.085, y, -0.005, 0.068, 0.008, '#8e7a58');
    }
    // The cape hangs behind and over the shoulders, its collar shaggy.
    b.part = JOINT.cape;
    cloth(b, [[1.45, 0.12, 0.095], [1.38, 0.225, 0.135], [1.2, 0.262, 0.165], [1.0, 0.27, 0.19], [0.8, 0.275, 0.21]], cloak, { a0: Math.PI * 0.93, a1: Math.PI * 2.07, sides: 14, pleat: 0.012 });
    b.part = JOINT.spine;
    for (let i = 0; i < 15; i++) {
      const a = Math.PI * (0.72 + i / 14 * 1.56);
      b.rock(Math.cos(a) * 0.135, 1.445, Math.sin(a) * 0.1, 0.044, 0.036, 0.04, fur, 0.25, 0);
    }
    b.rock(0, 1.4, 0.118, 0.022, 0.022, 0.012, WOOD, 0, 0);
    hair(b, look, look.woman);
    b.limb([[0, 1.73, -0.012], [0, 1.8, -0.014], [0, 1.845, -0.016]], [0.122, 0.11, 0.055], cloak, 12);
    for (let i = 0; i < 15; i++) {
      const a = i / 15 * Math.PI * 2;
      b.rock(Math.cos(a) * 0.117, 1.737, -0.012 + Math.sin(a) * 0.122, 0.036, 0.034, 0.034, fur, 0.25, 0);
    }
    if (look.woman) plait(b, [[0.05, 1.6, -0.08], [0.115, 1.5, 0.02], [0.12, 1.36, 0.135], [0.11, 1.12, 0.14]], 0.033, look.hair, WOOD);
    else if (!look.child) {
      b.rock(0, 1.515, 0.085, 0.094, 0.125, 0.065, look.hair, 0.16, 2);
      b.rock(0, 1.59, 0.112, 0.07, 0.024, 0.035, look.hair, 0.15, 1);
    }
  },
};

// ── What marks someone out ────────────────────────────────────────────────────

const MARKS: Record<Role, (b: Builder, look: Look) => void> = {
  // A long red cloak, a gold collar and a tall staff.
  chief(b) {
    b.part = JOINT.cape;
    cloth(b, [[1.46, 0.11, 0.09], [1.39, 0.215, 0.125], [1.15, 0.25, 0.17], [0.7, 0.285, 0.235], [0.2, 0.31, 0.29]], '#7d2420', { a0: Math.PI * 0.95, a1: Math.PI * 2.05, sides: 16, pleat: 0.016 });
    b.part = JOINT.spine;
    for (let i = 0; i < 13; i++) { const a = i / 12 * Math.PI; b.rock(Math.cos(a) * 0.125, 1.44 - Math.sin(a) * 0.06, 0.02 + Math.sin(a) * 0.105, 0.022, 0.024, 0.014, GOLD, 0, 0); }
    b.part = JOINT.foreR;
    b.posed([-0.235, 0.835, 0.04], [0.18, 0, 0], () => {
      b.limb([[0, -0.82, 0], [0, 0.2, 0], [0, 1.02, 0]], [0.016, 0.018, 0.02], WOOD, 6);
      b.add(new THREE.TorusGeometry(0.075, 0.014, 5, 14).translate(0, 1.1, 0), GOLD, 0.05).rock(0, 1.1, 0, 0.03, 0.03, 0.03, GOLD, 0, 0);
    });
  },
  // A plain shawl round the shoulders, open at the front, and a string of bone beads.
  elder(b) {
    b.part = JOINT.spine;
    cloth(b, [[1.47, 0.1, 0.085], [1.42, 0.2, 0.13], [1.3, 0.235, 0.16], [1.16, 0.245, 0.175]], '#6e5c49', { a0: Math.PI * 0.64, a1: Math.PI * 2.36, sides: 18, pleat: 0.01 });
    for (let i = 0; i < 11; i++) { const a = (0.15 + i / 10 * 0.7) * Math.PI; b.rock(Math.cos(a) * 0.12, 1.43 - Math.sin(a) * 0.11, 0.03 + Math.sin(a) * 0.115, 0.017, 0.022, 0.017, '#e6dcc4', 0.1, 0); }
  },
  // A big satchel slung across.
  trader(b) {
    b.part = JOINT.spine;
    strap(b, [[0.13, 1.05, 0.12], [0.06, 1.22, 0.145], [-0.06, 1.38, 0.125], [-0.12, 1.465, 0.01], [-0.06, 1.34, -0.125], [0.1, 1.06, -0.12]], 0.045, LEATHER);
    b.part = JOINT.hips;
    b.box(0.24, 0.72, 0.03, 0.1, 0.24, 0.3, LEATHER, false).box(0.295, 0.8, 0.03, 0.02, 0.17, 0.31, '#7a5636', false).rock(0.31, 0.84, 0.03, 0.012, 0.018, 0.018, GOLD, 0, 0);
  },
  // Fur over the shoulders, and a quiver of arrows.
  hunter(b) {
    b.part = JOINT.spine;
    for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, low = i % 2; b.rock(Math.cos(a) * (0.15 + low * 0.045), 1.435 - low * 0.055, Math.sin(a) * (0.11 + low * 0.03), 0.055, 0.05, 0.05, low ? '#6f5540' : '#826549', 0.25, 0); }
    b.posed([-0.04, 1.2, -0.18], [0.12, 0, 0.45], () => {
      b.limb([[0, -0.26, 0], [0, 0.22, 0]], [0.05, 0.06], LEATHER, 8, 0, { cap: 0 });
      for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.02, z = i % 2 * 0.03 - 0.015; b.limb([[x, 0, z], [x, 0.36, z]], [0.005, 0.005], WOOD, 4); b.box(x, 0.3, z, 0.028, 0.08, 0.006, '#e4d9bd', false); }
    });
  },
  // A lamp, always lit, and a white veil.
  keeper(b) {
    b.part = JOINT.head;
    cloth(b, [[1.795, 0.04, 0.04, -0.03], [1.765, 0.105, 0.105, -0.02], [1.66, 0.13, 0.125, -0.02], [1.5, 0.15, 0.13, -0.03], [1.36, 0.17, 0.14, -0.04]], '#ece6d6', { a0: Math.PI * 0.88, a1: Math.PI * 2.12, sides: 14, pleat: 0.006 });
    b.part = JOINT.foreL;
    b.limb([[0.22, 0.8, 0.05], [0.22, 0.62, 0.06]], [0.005, 0.005], GOLD, 3);
    b.drum(0.22, 0.5, 0.06, 0.04, 0.065, 0.05, GOLD, 8).drum(0.22, 0.6, 0.06, 0.06, 0.015, 0.04, GOLD, 8);
    b.add(new THREE.IcosahedronGeometry(0.035, 0).scale(1, 1.4, 1).translate(0.22, 0.572, 0.06), '#ffca6a', 0, 1);
  },
};

// Where a nation marks someone out in its own way.
const OWN_MARKS: Partial<Record<NationId, Partial<typeof MARKS>>> = {
  hargan: {
    // Old cavalry plate on the shoulders, a dark cloak collared in fur, and a lance.
    chief(b) {
      b.part = JOINT.cape;
      cloth(b, [[1.46, 0.11, 0.09], [1.39, 0.215, 0.13], [1.15, 0.25, 0.175], [0.75, 0.29, 0.24], [0.42, 0.31, 0.28]], '#26334f', { a0: Math.PI * 0.95, a1: Math.PI * 2.05, sides: 16, pleat: 0.014 });
      cloth(b, [[0.47, 0.312, 0.278], [0.4, 0.32, 0.29]], '#e0b04a', { a0: Math.PI * 0.95, a1: Math.PI * 2.05, sides: 16, pleat: 0.014 });
      b.part = JOINT.spine;
      for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; b.rock(Math.cos(a) * 0.125, 1.465, Math.sin(a) * 0.095, 0.045, 0.04, 0.045, i % 2 ? '#4b3a2d' : '#5d4938', 0.25, 0); }
      for (const [side, s] of SIDES) {
        b.part = JOINT[`arm${side}`];
        for (let k = 0; k < 4; k++) b.rock(s * (0.18 + k * 0.013), 1.42 - k * 0.05, 0, 0.088, 0.036, 0.094, k % 2 ? '#a9aeb3' : SILVER, 0, 1);
      }
      b.part = JOINT.foreR;
      b.posed([-0.235, 0.835, 0.04], [0.18, 0, 0], () => {
        b.limb([[0, -0.82, 0], [0, 0.6, 0], [0, 1.75, 0]], [0.018, 0.018, 0.015], WOOD, 6);
        b.limb([[0, 1.72, 0], [0, 1.82, 0], [0, 2.05, 0]], [0.018, 0.04, 0.003], SILVER, 4);
        b.loft(Array.from({ length: 6 }, (_, i): Point[] => { const t = i / 5, sway = Math.sin(t * 5) * 0.04; return [[-t * 0.6, 1.66 - t * 0.12, sway], [-t * 0.6, 1.36 + t * 0.13, sway]]; }), '#8e3b2c', 0.05);
      });
    },
    // Who sounds the old cavalry's horn: it hangs at the hip, under ribbons.
    keeper(b) {
      b.part = JOINT.spine;
      strap(b, [[-0.13, 1.05, 0.12], [-0.06, 1.22, 0.145], [0.06, 1.38, 0.125], [0.12, 1.465, 0.01], [0.06, 1.34, -0.125], [-0.1, 1.06, -0.12]], 0.05, '#e0b04a');
      b.part = JOINT.hips;
      b.limb([[-0.2, 1.0, 0.16], [-0.26, 0.86, 0.12], [-0.28, 0.76, -0.02], [-0.27, 0.8, -0.2]], [0.018, 0.035, 0.055, 0.095], '#d9cba8', 9, 0, { cap: -0.6 });
      for (const [p, r] of [[[-0.23, 0.93, 0.145], 0.03], [[-0.272, 0.79, -0.13], 0.082]] as [Point, number][]) b.rock(...p, r * 1.1, r * 0.9, 0.02, SILVER, 0, 1);
      ['#8e3b2c', '#3c5878', '#e0b04a', '#d8cdb4'].forEach((hex, i) => strap(b, [[0.16 + i * 0.018, 1.0, 0.1 - i * 0.05], [0.22 + i * 0.01, 0.8, 0.12 - i * 0.07], [0.25, 0.56 - (i % 2) * 0.08, 0.13 - i * 0.08]], 0.03, hex));
    },
  },
  lethmari: {
    // The pilot: a deep blue cape, a broad collar of glass, and the pole that finds the bottom.
    chief(b) {
      const hem = { a0: Math.PI * 0.95, a1: Math.PI * 2.05, sides: 16, pleat: 0.012 };
      b.part = JOINT.cape;
      cloth(b, [[1.46, 0.11, 0.09], [1.39, 0.22, 0.13], [1.15, 0.255, 0.175], [0.75, 0.285, 0.235], [0.5, 0.3, 0.265]], '#1f4468', hem);
      cloth(b, [[0.56, 0.302, 0.262], [0.5, 0.306, 0.27]], '#f0e4c4', hem); cloth(b, [[0.5, 0.306, 0.27], [0.45, 0.311, 0.277]], '#d9694a', hem);
      b.part = JOINT.spine;
      GLASS.slice(0, 4).forEach((hex, row) => { for (let i = 0; i < 17; i++) { const a = -0.25 + i / 16 * (Math.PI + 0.5); b.rock(Math.cos(a) * (0.1 + row * 0.024), 1.455 - row * 0.024 - Math.max(0, Math.sin(a)) * row * 0.016, 0.01 + Math.sin(a) * (0.085 + row * 0.017), 0.016, 0.016, 0.014, hex, 0, 0); } });
      b.part = JOINT.foreR;
      b.posed([-0.235, 0.835, 0.04], [0.18, 0, 0], () => {
        for (let i = 0; i < 12; i++) b.limb([[0, -0.82 + i * 0.22, 0], [0, -0.6 + i * 0.22, 0]], [0.019, 0.019], i % 2 ? '#f0e4c4' : '#d9694a', 7, 0, { cap: 0 }); // marked off in feet
        b.rock(0, 1.88, 0, 0.055, 0.055, 0.055, '#39a6a3', 0, 1);
        ring(b, 0, 1.81, 0, 0.032, 0.012, GOLD);
      });
    },
    // Who keeps the beads, one for everyone their village's raft carried: a net sewn with them, and more on a hoop.
    keeper(b) {
      const at = (y: number): [number, number] => { const t = (1.45 - y) / 0.5; return [0.13 + Math.min(t * 3.2, 1) * 0.1 + t * 0.05, 0.095 + Math.min(t * 3.2, 1) * 0.05 + t * 0.06]; };
      b.part = JOINT.spine;
      cloth(b, [1.45, 1.38, 1.28, 1.14, 1.06].map((y): Row => [y, ...at(y)]), '#ded2b4', { sides: 18, pleat: 0.008 });
      for (let row = 0; row < 5; row++) for (let i = 0; i < 16; i++) {
        const a = (i + (row % 2) / 2) / 16 * Math.PI * 2, y = 1.37 - row * 0.072, [rx, rz] = at(y);
        b.rock(Math.cos(a) * (rx + 0.014), y, Math.sin(a) * (rz + 0.014), 0.014, 0.014, 0.014, GLASS[(i + row * 2) % 5], 0, 0);
      }
      b.part = JOINT.foreL;
      ring(b, 0.22, 0.79, 0.06, 0.075, 0.01, WOOD);
      for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; for (let k = 0; k < 9 - i % 3 * 2; k++) b.rock(0.22 + Math.cos(a) * 0.075, 0.765 - k * 0.03, 0.06 + Math.sin(a) * 0.075, 0.012, 0.014, 0.012, GLASS[(i + k) % 5], 0, 0); }
    },
  },
  brennoi: {
    // A cloak sewn from those of both armies, a ring of bronze leaves, and a sword bound into its sheath.
    chief(b) {
      const CREAM = '#d8cdb4', BRONZE = '#b08d45', back = Math.PI * 1.5;
      const rows: Row[] = [[1.46, 0.12, 0.1], [1.39, 0.235, 0.145], [1.15, 0.275, 0.19], [0.7, 0.3, 0.25], [0.2, 0.32, 0.3]];
      b.part = JOINT.cape;
      cloth(b, rows, '#96382c', { a0: back, a1: Math.PI * 2.06, sides: 9, pleat: 0.014 });
      cloth(b, rows, '#3f5a78', { a0: Math.PI * 0.94, a1: back, sides: 9, pleat: 0.014 });
      for (let i = 0; i < 11; i++) { const y = 1.34 - i * 0.107, z = y > 1.15 ? -0.15 - (1.39 - y) * 0.19 : -0.195 - (1.15 - y) * 0.117; b.posed([0, y, z - 0.012], [0, 0, i % 2 ? 0.6 : -0.6], () => b.box(0, -0.008, 0, 0.09, 0.016, 0.012, CREAM, false)); } // the seam
      b.part = JOINT.spine;
      for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; b.rock(Math.cos(a) * 0.155, 1.45, Math.sin(a) * 0.115, 0.058, 0.05, 0.054, i % 2 ? '#6b513b' : '#8a6c50', 0.25, 0); }
      b.part = JOINT.head;
      ring(b, 0, 1.775, -0.012, 0.125, 0.012, BRONZE);
      for (let i = 0; i < 13; i++) { const a = i / 13 * Math.PI * 2; b.posed([Math.cos(a) * 0.128, 1.81, -0.012 + Math.sin(a) * 0.128], [0, -a, -0.25], () => b.rock(0, 0, 0, 0.01, 0.045, 0.024, BRONZE, 0, 0)); }
      b.part = JOINT.hips;
      b.posed([0.21, 0.98, 0.06], [0.35, 0, 0.12], () => {
        b.limb([[0, -0.72, 0], [0, 0, 0]], [0.022, 0.032], LEATHER, 6).box(0, 0, 0, 0.04, 0.03, 0.2, BRONZE, false).limb([[0, 0.02, 0], [0, 0.17, 0]], [0.016, 0.016], BOOT, 6).rock(0, 0.19, 0, 0.026, 0.026, 0.026, BRONZE, 0, 0);
        for (const y of [-0.05, -0.02, 0.05, 0.08]) ring(b, 0, y, 0, 0.038, 0.01, CREAM); // the cord round its hilt
      });
    },
    // Who rings the bells, and carries small ones: round the hem of a pale cape, and on a crook.
    keeper(b) {
      const BRONZE = '#c2a04e', small = (x: number, y: number, z: number, r: number) => b.limb([[x, y - r * 2, z], [x, y - r, z], [x, y, z]], [r, r * 0.65, r * 0.4], BRONZE, 7);
      b.part = JOINT.spine;
      cloth(b, [[1.47, 0.105, 0.085], [1.4, 0.235, 0.15], [1.25, 0.275, 0.185]], '#c9c2ac', { sides: 18, pleat: 0.004 });
      for (let i = 0; i < 12; i++) { const a = Math.PI * (0.06 + i / 11 * 0.88); small(Math.cos(a) * 0.28, 1.255, Math.sin(a) * 0.19, 0.022); }
      b.part = JOINT.cape;
      const hung = { a0: Math.PI * 0.92, a1: Math.PI * 2.08, sides: 15, pleat: 0.012 };
      cloth(b, [[1.42, 0.2, 0.13], [1.25, 0.285, 0.19], [1.0, 0.298, 0.222], [0.74, 0.308, 0.246]], '#c9c2ac', hung);
      for (let i = 0; i < 12; i++) { const a = Math.PI * (0.94 + i / 11 * 1.12); small(Math.cos(a) * 0.312, 0.75, Math.sin(a) * 0.25, 0.026); }
      b.part = JOINT.foreR;
      b.posed([-0.235, 0.835, 0.04], [0.18, 0, 0], () => {
        b.limb([[0, -0.82, 0], [0, 0.4, 0], [0, 1.1, 0]], [0.018, 0.018, 0.018], WOOD, 6);
        b.add(new THREE.TorusGeometry(0.17, 0.018, 5, 12, Math.PI * 1.15).translate(-0.17, 1.1, 0), WOOD, 0.05);
        for (const [x, y, r] of [[-0.1, 1.2, 0.04], [-0.2, 1.21, 0.05], [-0.3, 1.14, 0.035]]) { b.limb([[x, y - 0.06, 0], [x, y + 0.04, 0]], [0.005, 0.005], BOOT, 3); small(x, y - 0.05, 0, r); }
      });
    },
  },
};

// A flintlock standing on its butt, its muzzle up, as held by the barrel at 0.83 m.
export function musket(b: Builder) {
  b.limb([[0, -0.81, 0.02], [0, -0.55, 0.01], [0, -0.42, 0]], [0.04, 0.032, 0.022], WOOD, 6);
  b.limb([[0, -0.45, 0], [0, 0.45, 0]], [0.022, 0.017], WOOD, 6);
  b.limb([[0, -0.4, 0.016], [0, 0.66, 0.016]], [0.013, 0.011], '#6d7074', 6);
  b.box(-0.026, -0.42, 0.01, 0.014, 0.1, 0.035, SILVER, false);
  for (const y of [-0.1, 0.2, 0.42]) ring(b, 0, y, 0.008, 0.022, 0.005, GOLD);
}

// What's in someone's hands. Each is drawn upright, then turned back by how
// far the forearm is raised in the pose that goes with it.
function holding(b: Builder, what: NonNullable<Look['holds']>) {
  b.part = JOINT.foreR;
  const hand: Point = [-0.235, 0.835, 0.04];
  if (what === 'pole') b.posed(hand, [POLING, 0, 0], () => b.limb([[0, -3.3, 0], [0, 0, 0], [0, 1.05, 0]], [0.024, 0.026, 0.02], '#b89a66', 6));
  else if (what === 'musket') b.posed(hand, [0.2, 0, 0], () => musket(b));
  else b.posed(hand, [1.07, 0, 0], () => {
    b.limb([[0, -0.12, -0.2], [0, 0.6, 0.95], [0, 1.5, 2.0]], [0.018, 0.012, 0.005], WOOD, 5);
    b.limb([[0, -1.6, 2.02], [0, 1.5, 2.0]], [0.003, 0.003], '#e8e0cc', 3);
    b.rock(0, -0.75, 2.01, 0.03, 0.045, 0.03, '#d9694a', 0, 0); // its float
  });
}

export function buildPerson(look: Look): THREE.BufferGeometry {
  const b = new Builder(`${look.nation}-${look.woman}-${look.dye}`);
  DRESS[look.nation](b, look);
  if (look.role) (OWN_MARKS[look.nation as NationId]?.[look.role] ?? MARKS[look.role])(b, look);
  if (look.holds) holding(b, look.holds);
  const g = b.build().geometry, part = g.getAttribute('part'), at = g.getAttribute('position'), n = at.count;
  const index = new Uint16Array(n * 4), weight = new Float32Array(n * 4);
  const step = THREE.MathUtils.smoothstep;
  for (let i = 0; i < n; i++) {
    const k = part.getX(i);
    if (k !== SKIRT) { index[i * 4] = k; weight[i * 4] = 1; continue; }
    // Cloth hangs from the hips, then goes with the thighs, then the shins,
    // shared between left and right near the middle.
    const x = at.getX(i), y = at.getY(i), left = step(x, -0.09, 0.09);
    const hips = step(y, HIP - 0.16, HIP + 0.06), shin = 1 - step(y, SHIN - 0.09, SHIN + 0.09);
    const chain = hips > 0 ? [[JOINT.hips, hips, JOINT.hips], [JOINT.thighL, 1 - hips, JOINT.thighR]] : [[JOINT.thighL, 1 - shin, JOINT.thighR], [JOINT.shinL, shin, JOINT.shinR]];
    chain.forEach(([l, w, r], c) => {
      index[i * 4 + c * 2] = l; weight[i * 4 + c * 2] = w * left;
      index[i * 4 + c * 2 + 1] = r; weight[i * 4 + c * 2 + 1] = w * (1 - left);
    });
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  for (const unused of ['part', 'paint']) g.deleteAttribute(unused);
  return g;
}
