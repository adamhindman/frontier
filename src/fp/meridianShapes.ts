// How the people of the Royal Survey Expedition dress, by what they do there:
// the uniform of the Meridian Crown (navy faced with cream and gold), and what
// workers, sailors and explorers wear. In the frame of peopleShapes.ts.

import * as THREE from 'three';
import type { Builder, Point } from './modelBuilder';
import { JOINT, SHIN } from './peopleMotion';
import type { Look, Post } from './peoples';
import { SKIRT, body, cloth, hair, strap, type Row } from './peopleShapes';

export const NAVY = '#27375c', CREAM = '#e8dfc8', GOLD = '#d0a640', CRIMSON = '#8c2433';
const BLACK = '#211d1c', LEATHER = '#5f4129', STRAW = '#cdb273', STEEL = '#b9bec4';
const SIDES = [['L', 1], ['R', -1]] as const;

// Tails to the back of the knee, open in front.
function tails(b: Builder, hex: string, lining: string, wide = 0) {
  b.part = SKIRT;
  const open = { a0: Math.PI * 0.88, a1: Math.PI * 2.12, sides: 14, pleat: 0.006 };
  const rows: Row[] = [[1.05, 0.15 + wide, 0.118 + wide], [0.88, 0.186 + wide, 0.15 + wide], [0.66, 0.2 + wide, 0.172 + wide], [0.5, 0.208 + wide, 0.186 + wide]];
  cloth(b, rows, hex, open);
  cloth(b, [[0.5, 0.21 + wide, 0.188 + wide], [0.47, 0.212 + wide, 0.19 + wide]], lining, open);
}

// Buttons down both edges of a coat's front.
function buttons(b: Builder, front: (y: number) => number, out: number, hex = GOLD) {
  b.part = JOINT.spine;
  for (const s of [1, -1]) for (let y = 1.08; y < 1.38; y += 0.06) b.rock(s * out, y, front(y), 0.01, 0.01, 0.007, hex, 0, 0);
}

const collar = (b: Builder, hex: string) => { b.part = JOINT.spine; cloth(b, [[1.45, 0.078, 0.074, 0.008], [1.515, 0.068, 0.066, 0.01]], hex); };

function brim(b: Builder, r: number, y: number, hex: string, curl = 0) {
  b.loft([0.105, (0.105 + r) / 2, r].map((at, i) => Array.from({ length: 25 }, (_, k): Point => {
    const a = k / 24 * Math.PI * 2;
    return [Math.cos(a) * at, y + Math.abs(Math.cos(a)) * curl * i * i - 0.006 * i, -0.012 + Math.sin(a) * at];
  })), hex, 0.08);
}

const WEARS: Record<Post, (b: Builder, look: Look) => void> = {
  // Stout, in his best: gold epaulettes and braid, a crimson sash over the
  // shoulder and another round what used to be a waist, and the moustache.
  commodore(b, look) {
    const front = (y: number) => 0.13 + 0.085 * Math.exp(-(((y - 1.12) / 0.14) ** 2));
    body(b, look, NAVY, { hex: NAVY, upper: 0.068, fore: 0.058, cuff: CREAM }, { hex: CREAM, thigh: 0.098, shin: 0.064, shoe: BLACK, boot: 0.42 });
    tails(b, NAVY, GOLD, 0.045);
    // His breeches and waistcoat, round and full.
    b.part = JOINT.hips;
    cloth(b, [[0.8, 0.13, 0.11], [0.87, 0.185, 0.155], [0.98, 0.2, 0.18, 0.02], [1.04, 0.2, 0.185, 0.026]], CREAM);
    b.part = JOINT.spine;
    const rows: Row[] = [[0.97, 0.198, 0.178, 0.026], [1.04, 0.212, 0.194, 0.034], [1.12, 0.216, 0.192, 0.034], [1.22, 0.21, 0.168, 0.02], [1.33, 0.202, 0.132, 0.006], [1.42, 0.158, 0.098], [1.465, 0.098, 0.076]];
    cloth(b, rows, NAVY, { sides: 20 });
    const facing = rows.map(([y, rx, rz, z = 0]): Row => [y, rx + 0.005, rz + 0.005, z]);
    cloth(b, facing, CREAM, { a0: Math.PI * 0.34, a1: Math.PI * 0.66, sides: 6 });
    for (const s of [1, -1]) for (let i = 0; i < 6; i++) {
      const y = 1.06 + i * 0.058, z = 0.036 + front(y) - 0.012;
      b.rock(s * 0.075, y, z, 0.013, 0.013, 0.008, GOLD, 0, 1);
      strap(b, [[s * 0.075, y, z], [s * 0.115, y, z - 0.018], [s * 0.15, y, z - 0.05]], 0.012, GOLD);
    }
    // The sash of his order, and its star.
    strap(b, [[-0.17, 1.02, 0.15], [-0.08, 1.14, 0.225], [0.03, 1.28, 0.175], [0.11, 1.4, 0.115], [0.13, 1.46, 0.01], [0.1, 1.38, -0.115], [-0.02, 1.2, -0.17], [-0.16, 1.03, -0.13]], 0.07, CRIMSON);
    cloth(b, [[0.96, 0.21, 0.19, 0.027], [1.035, 0.22, 0.202, 0.034]], CRIMSON, { sides: 20 });
    b.rock(0.2, 0.98, 0.07, 0.035, 0.04, 0.03, CRIMSON, 0.1, 1);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; b.limb([[0.1, 1.27, 0.155], [0.1 + Math.cos(a) * 0.034, 1.27 + Math.sin(a) * 0.034, 0.152]], [0.009, 0.002], i % 2 ? GOLD : STEEL, 4); }
    b.rock(0.1, 1.27, 0.162, 0.013, 0.013, 0.008, CRIMSON, 0, 1);
    collar(b, CREAM);
    cloth(b, [[1.5, 0.074, 0.072, 0.01], [1.518, 0.071, 0.069, 0.01]], GOLD);
    for (const [side, s] of SIDES) {
      b.part = JOINT[`arm${side}`];
      b.rock(s * 0.195, 1.435, 0, 0.082, 0.022, 0.075, GOLD, 0, 1);
      for (let i = 0; i < 11; i++) { const a = (i / 10 - 0.5) * Math.PI * 1.1; b.limb([[s * (0.2 + Math.cos(a) * 0.072), 1.43, Math.sin(a) * 0.072], [s * (0.206 + Math.cos(a) * 0.08), 1.37, Math.sin(a) * 0.08]], [0.012, 0.009], GOLD, 4); }
    }
    // Grey hair, thin on top, side whiskers, and full cheeks.
    b.part = JOINT.head;
    b.rock(0, 1.665, -0.045, 0.108, 0.105, 0.098, look.hair, 0.04, 2);
    b.rock(0, 1.6, -0.055, 0.09, 0.07, 0.06, look.hair, 0.04, 1);
    b.rock(0, 1.545, 0.045, 0.066, 0.045, 0.066, look.skin, 0, 1); // a second chin
    for (const [, s] of SIDES) {
      b.rock(s * 0.055, 1.615, 0.082, 0.038, 0.034, 0.03, look.skin, 0, 1);
      b.limb([[s * 0.102, 1.68, 0.02], [s * 0.1, 1.62, 0.04], [s * 0.088, 1.565, 0.066]], [0.02, 0.028, 0.02], look.hair, 7);
      // Out along the lip, down, and up into a curl.
      b.limb([[s * 0.002, 1.612, 0.142], [s * 0.034, 1.604, 0.146], [s * 0.07, 1.592, 0.137], [s * 0.11, 1.598, 0.124], [s * 0.146, 1.626, 0.116], [s * 0.156, 1.662, 0.114], [s * 0.138, 1.682, 0.117], [s * 0.119, 1.67, 0.12], [s * 0.124, 1.652, 0.121]],
        [0.016, 0.027, 0.026, 0.02, 0.014, 0.011, 0.009, 0.007, 0.004], '#7d5236', 8);
      b.rock(s * 0.039, 1.69, 0.118, 0.028, 0.01, 0.014, look.hair, 0.1, 1); // brows to match
    }
  },

  // The Crown's: crossed belts and a tall black shako.
  soldier(b, look) {
    body(b, look, NAVY, { hex: NAVY, fore: 0.052, cuff: CREAM }, { hex: CREAM, thigh: 0.084, shoe: BLACK, boot: 0.3 });
    tails(b, NAVY, CREAM);
    b.part = JOINT.spine;
    cloth(b, [[1.06, 0.145, 0.112], [1.24, 0.182, 0.128], [1.36, 0.19, 0.116]], CREAM, { a0: Math.PI * 0.38, a1: Math.PI * 0.62, sides: 4 });
    buttons(b, y => 0.112 + (y - 1.06) * 0.08, 0.06);
    for (const s of [1, -1]) strap(b, [[-s * 0.13, 1.02, 0.112], [-s * 0.03, 1.2, 0.145], [s * 0.07, 1.37, 0.13], [s * 0.12, 1.46, 0.01], [s * 0.06, 1.34, -0.13], [-s * 0.12, 1.03, -0.12]], 0.035, CREAM);
    b.rock(0, 1.22, 0.152, 0.02, 0.026, 0.006, GOLD, 0, 1);
    cloth(b, [[0.98, 0.156, 0.12], [1.02, 0.155, 0.12]], BLACK);
    b.part = JOINT.hips;
    b.box(-0.13, 0.82, -0.14, 0.17, 0.13, 0.06, BLACK, false); // a cartridge box
    collar(b, CRIMSON);
    for (const [side, s] of SIDES) { b.part = JOINT[`arm${side}`]; b.rock(s * 0.19, 1.43, 0, 0.066, 0.018, 0.055, CRIMSON, 0, 1); }
    hair(b, look, false);
    b.limb([[0, 1.705, -0.012], [0, 1.9, -0.016]], [0.12, 0.132], BLACK, 14, 0, { cap: 0 });
    b.limb([[0, 1.72, -0.012], [0, 1.745, -0.012]], [0.123, 0.124], CREAM, 14, 0, { cap: 0 });
    b.loft([[0.95, 0.118], [0.95, 0.175]].map(([, r]) => Array.from({ length: 9 }, (_, k): Point => { const a = Math.PI * (0.15 + k / 8 * 0.7); return [Math.cos(a) * r, 1.712 - (r - 0.118) * 0.35, -0.012 + Math.sin(a) * r]; })), BLACK, 0.04); // its peak
    b.rock(0, 1.82, 0.118, 0.032, 0.04, 0.01, GOLD, 0, 1);
    b.limb([[0, 1.88, 0.105], [0, 1.95, 0.108], [0, 2.02, 0.1]], [0.016, 0.026, 0.008], CRIMSON, 6);
    if (!look.woman && look.style > 0.5) for (const s of [1, -1]) b.limb([[0, 1.608, 0.135], [s * 0.035, 1.6, 0.128], [s * 0.062, 1.592, 0.112]], [0.01, 0.012, 0.004], look.hair, 6);
  },

  // Shirtsleeves, a waistcoat, an apron with pockets, and a soft cap or a headscarf.
  worker(b, look) {
    const shirt = ['#d6cbb0', '#b9b29a', '#c8b48c'][look.dye], vest = ['#6a5138', '#4f5a4c', '#7a4a38'][look.dye], cap = ['#7c6d55', '#56606a', '#8a4b3a'][look.dye];
    body(b, look, shirt, { hex: shirt, upper: 0.066 }, { hex: '#6e6656', thigh: 0.09, shin: 0.064, shoe: LEATHER, boot: 0.16 });
    b.part = JOINT.spine;
    const w = look.woman ? 0.94 : 1;
    cloth(b, [[1.0, 0.153 * w, 0.118], [1.24, 0.186 * w, 0.138], [1.36, 0.18 * w, 0.118], [1.42, 0.13, 0.09]], vest, { a0: Math.PI * 0.6, a1: Math.PI * 2.4, sides: 14 });
    b.part = SKIRT;
    if (look.woman) cloth(b, [[1.04, 0.145, 0.112], [0.8, 0.19, 0.16], [0.45, 0.225, 0.2], [0.17, 0.25, 0.228]], '#6e6656', { sides: 20, pleat: 0.01 });
    const g = look.woman ? 0.02 : 0;
    cloth(b, [[1.03, 0.158, 0.126], [0.85, 0.186 + g, 0.158 + g], [0.6, 0.205 + g, 0.18 + g]], '#a5906a', { a0: 0.6, a1: Math.PI - 0.6, sides: 8 });
    hair(b, look, look.woman);
    if (look.woman) { b.rock(0, 1.695, -0.02, 0.12, 0.112, 0.122, cap, 0.02, 2); b.rock(0, 1.61, -0.135, 0.04, 0.03, 0.03, cap, 0, 0); }
    else {
      b.limb([[0, 1.71, -0.015], [0.01, 1.77, -0.02], [0.02, 1.8, -0.025]], [0.118, 0.135, 0.08], cap, 12);
      if (look.style > 0.4) b.rock(0, 1.555, 0.07, 0.068, 0.055, 0.058, look.hair, 0.08, 1);
    }
  },

  // A long tan coat full of pockets, a wide felt hat, tall boots and a satchel.
  explorer(b, look) {
    const coat = ['#8a7350', '#6b7355', '#8c6248'][look.dye], scarf = [CRIMSON, '#c08a3a', '#3f6f7a'][look.dye], felt = ['#5b4733', '#7a6a4c', '#443c36'][look.dye];
    body(b, look, coat, { hex: coat, fore: 0.054, cuff: LEATHER }, { hex: '#b8a67e', thigh: 0.084, shoe: LEATHER, boot: SHIN - 0.03 });
    tails(b, coat, LEATHER, 0.006);
    b.part = JOINT.spine;
    cloth(b, [[1.0, 0.156, 0.12], [1.045, 0.156, 0.121]], LEATHER);
    b.rock(0, 1.022, 0.124, 0.022, 0.018, 0.006, GOLD, 0, 0);
    buttons(b, y => 0.112 + (y - 1.06) * 0.08, 0.02, '#4d3826');
    cloth(b, [[1.43, 0.1, 0.085, 0.01], [1.48, 0.095, 0.09, 0.012], [1.52, 0.066, 0.066, 0.01]], scarf);
    strap(b, [[0.15, 1.02, 0.11], [0.05, 1.22, 0.145], [-0.06, 1.38, 0.125], [-0.12, 1.465, 0.01], [-0.06, 1.34, -0.125], [0.12, 1.03, -0.12]], 0.035, LEATHER);
    b.part = JOINT.hips;
    b.box(0.225, 0.76, 0.0, 0.08, 0.2, 0.25, LEATHER, false).box(0.27, 0.84, 0, 0.012, 0.13, 0.26, '#7a5636', false);
    hair(b, look, look.woman);
    b.part = JOINT.head;
    b.limb([[0, 1.715, -0.012], [0, 1.8, -0.014], [0, 1.83, -0.014]], [0.12, 0.108, 0.085], felt, 14);
    b.limb([[0, 1.722, -0.012], [0, 1.748, -0.012]], [0.123, 0.121], scarf, 14, 0, { cap: 0 });
    brim(b, 0.215, 1.722, felt, 0.012);
    if (!look.woman && look.style < 0.5) b.rock(0, 1.555, 0.075, 0.06, 0.045, 0.05, look.hair, 0.08, 1);
  },

  // A short blue jacket, wide canvas trousers, a striped shirt and a straw hat.
  sailor(b, look) {
    body(b, look, CREAM, { hex: NAVY, fore: 0.052 }, { hex: '#d8d0bc', thigh: 0.094, shin: 0.078, shoe: BLACK });
    b.part = JOINT.spine;
    for (let y = 1.08; y < 1.4; y += 0.05) cloth(b, [[y, 0.148 + (y - 1.06) * 0.19, 0.112 + (y - 1.06) * 0.08], [y + 0.02, 0.15 + (y - 1.04) * 0.19, 0.114 + (y - 1.04) * 0.07]], '#46628f', { a0: Math.PI * 0.25, a1: Math.PI * 0.75, sides: 6 });
    cloth(b, [[1.02, 0.158, 0.124], [1.24, 0.19, 0.138], [1.36, 0.195, 0.12], [1.43, 0.15, 0.095]], NAVY, { a0: Math.PI * 0.66, a1: Math.PI * 2.34, sides: 14 });
    strap(b, [[0.09, 1.42, 0.075], [0.03, 1.32, 0.135], [0, 1.24, 0.142]], 0.03, CRIMSON); strap(b, [[-0.09, 1.42, 0.075], [-0.03, 1.32, 0.135], [0, 1.24, 0.142]], 0.03, CRIMSON);
    hair(b, look, look.woman);
    b.part = JOINT.head;
    b.limb([[0, 1.715, -0.012], [0, 1.79, -0.012]], [0.118, 0.112], STRAW, 14, 0, { cap: 0.1 });
    b.limb([[0, 1.72, -0.012], [0, 1.745, -0.012]], [0.121, 0.12], NAVY, 14, 0, { cap: 0 });
    brim(b, 0.185, 1.718, STRAW);
  },
};

export function dressMeridian(b: Builder, look: Look) { WEARS[look.post ?? 'worker'](b, look); }

/** The commodore, who's always the same. */
export const COMMODORE: Look = { nation: 'meridian', post: 'commodore', woman: false, skin: '#dfa786', hair: '#99897a', dye: 0, style: 0, height: 1.0, breadth: 1.12 };

/** The flag of the Meridian Crown: a gold crown and sun over the sea, on navy. Its pole's side at x = 0, in the xy plane. */
export function flag(b: Builder, w: number, h: number) {
  const wave = (u: number) => Math.sin(u * 7) * 0.05 * w * u;
  const sheet = (x0: number, x1: number, y0: number, y1: number, hex: string, out: number) => {
    const n = Math.max(1, Math.round((x1 - x0) / w * 14));
    for (const s of [1, -1]) b.loft(Array.from({ length: n + 1 }, (_, i): Point[] => { const u = x0 + (x1 - x0) * i / n; return [[u, y0, wave(u / w) + s * out], [u, y1, wave(u / w) + s * out]]; }), hex, 0.04);
  };
  sheet(0, w, 0, h, NAVY, 0);
  for (const [y, t] of [[0.1, 0.07], [0.24, 0.07]]) sheet(0, w, h * y, h * (y + t), CREAM, 0.008);
  // The sun, half risen, and the crown over it.
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI, r = h * 0.2, x = w / 2 + Math.cos(a + Math.PI / 16) * r; sheet(Math.min(x, w / 2), Math.max(x, w / 2 + 0.01), h * 0.36, h * 0.36 + Math.sin(a + Math.PI / 16) * r, GOLD, 0.008); }
  for (const k of [-1, 0, 1]) sheet(w / 2 + k * h * 0.12 - h * 0.035, w / 2 + k * h * 0.12 + h * 0.035, h * 0.68, h * (k ? 0.82 : 0.88), GOLD, 0.008);
  sheet(w / 2 - h * 0.17, w / 2 + h * 0.17, h * 0.64, h * 0.7, GOLD, 0.008);
}

/** A colour partway between two. */
export const between = (a: string, c: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(c), t).getHexString()}`;
