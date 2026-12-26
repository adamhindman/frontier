// The Commodore's tent, where a new game starts, and everything in it. Metres,
// its middle at the origin, its door to -z (the sea, in the camp). What you can
// click is in THINGS, and your gear, each piece drawn by itself so that it goes
// from the table as you take it, in GEAR.

import * as THREE from 'three';
import { Builder, type Model, type Point } from './modelBuilder';
import { drawPackWithBedroll } from './campModel';
import { musket } from './peopleShapes';
import { CREAM, CRIMSON, GOLD, NAVY, between, flag } from './meridianShapes';

const HALF_W = 5, HALF_D = 3.7, EAVE = 2.35, RIDGE = 4.4, RIDGE_HALF = 3.25; // the poles stand clear of the table's ends, so you can walk round it
export const DOOR = { x: 0.7, half: 1.35 };
const TOP = 0.82; // the table's
export const TABLE = { x: 0.05, z: 0.3, w: 3.6, d: 1.05 };
const WOOD = '#6b4429', DARK = '#4a2d1c', CANVAS = '#e6dcc2', LINING = '#7d2636', PAPER = '#e2d2a8', LEATHER = '#6a4527', STEEL = '#aab0b5';

/** Where you stand to be briefed, on the door's side of the table, and where the commodore does, facing you across it. */
export const YOU = { x: 0.4, z: -0.95 };
const HIM = { x: -0.75, z: 1.45 };
export const COMMODORE_AT = { ...HIM, facing: Math.atan2(YOU.x - HIM.x, YOU.z - HIM.z) };
/** Which way he faces till you've come in: up at the King's portrait. */
export const ADMIRING = Math.atan2(0.1 - HIM.x, HALF_D - 0.3 - HIM.z);
/** The way you walk in when a new game starts: up from the beach through the camp, between the sentries and in at the door. */
export const WAY_IN = [{ x: -0.5, z: -45 }, { x: 0.5, z: -31 }, { x: 0.2, z: -18 },{ x: DOOR.x, z: -7.5 }, { x: DOOR.x, z: -HALF_D }, YOU];

export const isInTent = (x: number, z: number, margin = 0) => Math.abs(x) < HALF_W + margin && Math.abs(z) < HALF_D + margin;

export type Box = [x: number, y: number, z: number, w: number, h: number, d: number]; // its middle, and its size
export interface Thing { id: string; label: string; box: Box; lines: string[] }

export const THINGS: Thing[] = [
  { id: 'map', label: 'Look at the map', box: [-1.05, TOP + 0.03, 0.3, 1.2, 0.1, 0.85], lines: ['The coast is drawn with great care, down to the soundings. Inland of the camp there’s nothing at all.'] },
  { id: 'wine', label: 'Look at the wine', box: [-3.6, 1.2, 3.2, 1.7, 0.7, 0.6], lines: ['Two dozen bottles, packed in straw and carried across an ocean.'] },
  { id: 'portrait', label: 'Look at the portrait', box: [0.1, 1.72, 3.5, 1.1, 1.4, 0.3], lines: ['His Majesty, by the grace of God King of Meridia and the Pelagic Dominions.'] },
  { id: 'bed', label: 'Look at the bed', box: [3.7, 0.9, 2.55, 2.2, 1.6, 1.6], lines: ['A feather bed, with four posts. It must have taken six people to carry it up the beach.'] },
  { id: 'globe', label: 'Look at the globe', box: [-4.1, 1.05, 1.3, 0.8, 1.1, 0.8], lines: ['A fine old globe. Where you’re standing, it shows open sea and a whale.'] },
  { id: 'desk', label: 'Look at the desk', box: [-4.25, 0.9, -0.55, 1, 0.8, 1.5], lines: ['Letters home, three drafts of the same one. “My dear Honoria, you will hardly credit it, but…”'] },
  { id: 'chest', label: 'Look at the chests', box: [4.15, 0.55, -0.5, 1.1, 1.1, 2.1], lines: ['Beads, mirrors, knives and bolts of cloth: gifts for the people of the country.', 'The next chest down is full of flags.'] },
  { id: 'sword', label: 'Look at the hat and sword', box: [3.35, 1.1, -2.9, 0.8, 2, 0.7], lines: ['A cocked hat, and a sword with a gold hilt.'] },
  { id: 'books', label: 'Look at the books', box: [-3.45, 0.8, -2.95, 1.6, 1.6, 0.7], lines: ['Histories of the Aurenni, mostly written by people who had read other histories of the Aurenni.'] },
];

/** What there is to say of some of them in the camp at the City, instead. */
export const THINGS_LATER: Record<string, string[]> = {
  map: ['The same chart, with a line in fresh ink running inland from the coast. It’s labeled “The Commodore’s Route”.'],
  wine: ['One dozen bottles, packed in straw. There were two when you left the coast.'],
  bed: ['The feather bed, with all four posts. Somebody carried it the whole way here.'],
  globe: ['The fine old globe. Somebody has stuck a pin in the open sea, just by the whale.'],
  desk: ['Letters home, three drafts of the same one. “My dear Honoria, I have found it…”'],
};

export type GearId = 'journal' | 'compass' | 'spyglass' | 'backpack' | 'ax' | 'rifle' | 'fishing' | 'goods';
export interface Gear { id: GearId; label: string; title: string; lines: string[]; box: Box; keys: string[]; draw(b: Builder, north: number): void } // `north` is which way that is, turned from -z

export const GEAR: Gear[] = [
  {
    id: 'journal', label: 'Take the journal', title: 'Your journal', box: [0.02, TOP + 0.05, 0.18, 0.36, 0.16, 0.42], keys: ['KeyQ', 'KeyM', 'KeyT'],
    lines: ['Press Q to open it. The traveler’s directions to the first ruins are copied inside, and it keeps what you learn on the way.', 'M opens your map, which fills in as you go.'],
    draw(b) {
      b.posed([0.02, TOP, 0.18], [0, Math.PI + 0.2, 0], () => {
        b.box(0, 0, 0, 0.24, 0.012, 0.32, LEATHER, false).box(0.004, 0.012, 0, 0.225, 0.035, 0.305, PAPER, false).box(0, 0.047, 0, 0.24, 0.012, 0.32, LEATHER, false);
        b.box(-0.118, 0, 0, 0.014, 0.058, 0.32, DARK, false).box(0.06, 0.059, 0, 0.022, 0.004, 0.322, CRIMSON, false).rock(0.06, 0.064, 0, 0.018, 0.006, 0.018, GOLD, 0, 1);
      });
    },
  },
  {
    id: 'spyglass', label: 'Take the spyglass', title: 'Your spyglass', box: [0.47, TOP + 0.05, 0.18, 0.34, 0.16, 0.5], keys: ['KeyV'],
    lines: ['Press V to look through it, and V again to put it down. Scroll to look closer. Click to mark a spot with a pin.', 'From high ground it shows you ruins, landmarks and villages far off, and they count towards your renown.'],
    draw(b) {
      b.posed([0.47, TOP + 0.036, 0.18], [-Math.PI / 2, 0, 0.35], () => {
        b.limb([[0, -0.24, 0], [0, 0, 0]], [0.036, 0.036], LEATHER, 12).limb([[0, 0, 0], [0, 0.13, 0]], [0.028, 0.028], GOLD, 12).limb([[0, 0.13, 0], [0, 0.23, 0]], [0.021, 0.021], GOLD, 12);
        for (const [y, r] of [[-0.24, 0.041], [0, 0.04], [0.13, 0.032], [0.225, 0.027]]) b.limb([[0, y - 0.012, 0], [0, y + 0.012, 0]], [r, r], '#e0bd62', 12);
      });
    },
  },
  {
    id: 'ax', label: 'Take the ax', title: 'Your ax', box: [0.93, TOP + 0.05, 0.18, 0.36, 0.16, 0.7], keys: ['KeyC', 'KeyB'],
    lines: ['Press C to make camp. With trees nearby you’ll cut wood for a fire. Click your bedroll to sleep.', 'Press B near trees to build a canoe, for rivers and lakes too deep to wade, or a rack for smoking meat.'],
    draw(b) {
      b.posed([0.93, TOP + 0.02, 0.18], [Math.PI / 2, 0, -0.25], () => {
        b.limb([[0, -0.32, 0], [0.012, -0.05, 0], [0, 0.32, 0]], [0.02, 0.016, 0.018], '#a57c4d', 7);
        const head = (x: number, half: number, thick: number): Point[] => [[x, 0.255 - half, -thick], [x, 0.255 + half, -thick], [x, 0.255 + half, thick], [x, 0.255 - half, thick], [x, 0.255 - half, -thick]];
        b.loft([head(-0.045, 0.028, 0.02), head(0.03, 0.03, 0.018), head(0.09, 0.05, 0.01), head(0.15, 0.078, 0.001)], STEEL, 0.05);
        b.box(-0.045, 0.227, 0, 0.004, 0.056, 0.04, '#80868b', false);
      });
    },
  },
  {
    id: 'compass', label: 'Take the compass', title: 'Your compass', box: [1.34, TOP + 0.08, 0.2, 0.26, 0.2, 0.32], keys: ['KeyN'],
    lines: ['Press N to take it out, and N again to put it away. The red end of the needle points north, and the mark at the top is the way you’re facing.'],
    draw(b, north) {
      b.posed([1.34, TOP, 0.18], [0, 0.15, 0], () => {
        b.drum(0, 0, 0, 0.074, 0.08, 0.026, GOLD, 24).drum(0, 0.026, 0, 0.08, 0.076, 0.005, '#e0bd62', 24).drum(0, 0.031, 0, 0.069, 0.069, 0.001, CREAM, 24);
        b.posed([0, 0.032, 0], [0, north - 0.15, 0], () => {
          for (let i = 0; i < 8; i++) b.posed([0, 0, 0], [0, i * Math.PI / 4, 0], () => b.box(0, 0, -0.059, i % 2 ? 0.002 : 0.004, 0.001, i % 2 ? 0.009 : 0.014, DARK, false));
          for (const [s, hex] of [[-1, '#b3261e'], [1, '#33302f']] as const) b.loft([[[-0.008, 0.005, 0], [0, 0.005, s * 0.052]], [[0, 0.008, 0], [0, 0.005, s * 0.052]], [[0.008, 0.005, 0], [0, 0.005, s * 0.052]]], hex, 0.03);
          b.drum(0, 0, 0, 0.005, 0.004, 0.011, GOLD, 8);
        });
        // Its lid, open on a hinge at the far side, and the ring it hangs by.
        b.posed([0, 0.03, 0.08], [-1.25, 0, 0], () => b.drum(0, -0.006, 0.08, 0.08, 0.08, 0.008, GOLD, 24).drum(0, 0.002, 0.08, 0.07, 0.07, 0.001, '#e0bd62', 24));
        b.box(0, 0.02, 0.08, 0.035, 0.014, 0.014, '#e0bd62', false).add(new THREE.TorusGeometry(0.017, 0.003, 5, 14).rotateX(Math.PI / 2).translate(0, 0.012, -0.093), GOLD, 0.05);
      });
    },
  },
  {
    id: 'backpack', label: 'Take the backpack', title: 'Your pack', box: [1.3, 0.48, -0.54, 0.64, 0.86, 0.5], keys: ['KeyI', 'KeyE', 'KeyG'],
    lines: ['Press I to see what you’re carrying. There’s a bedroll, and enough cooked meat for a day or two.', 'Press E to eat. After that, you’ll have to hunt. Meat goes bad: raw, it keeps two days, cooked, four, and smoked, a month.'],
    draw(b) { b.posed([1.3, 0.055, -0.56], [0, Math.PI + 0.3, 0], () => drawPackWithBedroll(b)); }, // on the rug, on your side of the table
  },
  {
    id: 'rifle', label: 'Take the rifle', title: 'Your flintlock rifle', box: [1.9, 0.78, 0, 0.5, 1.5, 0.3], keys: ['Digit1'],
    lines: ['Press 1 to take it out or put it away. Right-click to aim, then click to fire. It’s slow to load, so make it count.', 'Click what you’ve killed to harvest it for meat and pelts. X crouches, for creeping up on things.'],
    draw(b) { b.posed([1.863, 0.85, 0], [0, 0, 0.28], () => musket(b)); }, // its butt on the rug, leaning on the edge of the table's end
  },
];

/** What's on the table for you in the camp at the City, once you've reported (each is in ITEMS, inventory.ts). */
export const GIFTS: (Gear & { id: 'fishing' | 'goods' })[] = [
  {
    id: 'fishing', label: 'Take the fishing line and hooks', title: 'Fishing line and hooks', box: [0.62, TOP + 0.05, 0.1, 0.44, 0.16, 0.4], keys: [],
    lines: ['By a lake or a slow river, click the water near you to cast. When the cork goes right under, click again to land the fish on the bank, and then click the fish to pick it up. A click before anything bites pulls the line in, as walking off does.', 'They bite best at dawn and dusk, and where you see them rising. A raw fish won’t keep more than a day.'],
    draw(b) {
      b.posed([0.55, TOP, 0.1], [0, 0.3, 0], () => {
        b.box(0, 0, 0, 0.09, 0.022, 0.26, WOOD, false);
        for (const s of [1, -1]) b.box(s * 0.032, 0, 0.145, 0.026, 0.022, 0.04, WOOD, false).box(s * 0.032, 0, -0.145, 0.026, 0.022, 0.04, WOOD, false);
        for (let i = 0; i < 11; i++) b.box(0, 0, -0.085 + i * 0.017, 0.102, 0.03, 0.013, i % 2 ? '#d9cfae' : '#c6b98f', false);
      });
      b.drum(0.75, TOP, 0.08, 0.034, 0.03, 0.055, '#b98a58', 10);
      for (let i = 0; i < 6; i++) b.posed([0.75, TOP + 0.05, 0.08], [0, i * 1.05, 0], () => b.limb([[0.018, 0, 0], [0.022, 0.03, 0], [0.036, 0.036, 0], [0.042, 0.024, 0]], [0.0022, 0.0022, 0.0022, 0.001], STEEL, 4));
    },
  },
  {
    id: 'goods', label: 'Take the trade goods', title: 'Trade goods', box: [1.28, TOP + 0.09, 0.15, 0.6, 0.24, 0.5], keys: [],
    lines: ['Beads, mirrors and cloth, for the people of the country. There won’t be any more.', 'Face a chief or a homestead’s elder and press G to give them a piece. Traders will take them too, for whatever else you’re short of.'],
    draw(b) {
      [CRIMSON, '#2d4c70', '#c98a2e'].forEach((hex, i) => b.box(1.38, TOP + i * 0.05, 0.16, 0.3 - i * 0.02, 0.048, 0.24, hex, false)); // folded cloth
      b.limb([[1.14, TOP + 0.008, 0.18], [1.12, TOP + 0.008, 0.1]], [0.009, 0.011], GOLD, 6); // a hand mirror, face up
      b.drum(1.14, TOP, 0.24, 0.058, 0.058, 0.01, GOLD, 16).drum(1.14, TOP + 0.01, 0.24, 0.048, 0.048, 0.002, '#cfdcdf', 16);
      for (let k = 0; k < 3; k++) for (let i = 0; i < 14; i++) { // strings of beads
        const a = i / 14 * Math.PI * 2, r = 0.045 + k * 0.018;
        b.rock(1.1 + Math.cos(a) * r, TOP + 0.009, -0.03 + Math.sin(a) * r, 0.0085, 0.0085, 0.0085, ['#e2553f', '#f1c84c', '#39a6a3'][k], 0, 0);
      }
    },
  },
];

/** Where the medal lies, on his side of the table, till he pins it on you. */
export const MEDAL_AT = { x: -0.25, y: TOP + 0.006, z: 0.7 };
/** The medal, hanging from its bar, about the middle of its ribbon and facing +z. */
export function buildMedal(): Model {
  const b = new Builder('medal');
  b.box(0, -0.02, 0, 0.036, 0.055, 0.003, CRIMSON, false).box(0, -0.02, 0.001, 0.01, 0.055, 0.003, CREAM, false).box(0, 0.033, 0, 0.044, 0.007, 0.006, GOLD, false);
  b.posed([0, -0.04, 0], [Math.PI / 2, 0, 0], () => b.drum(0, -0.002, 0, 0.022, 0.022, 0.005, GOLD, 16).drum(0, 0.003, 0, 0.014, 0.014, 0.0015, NAVY, 12));
  for (let i = 0; i < 8; i++) b.posed([0, -0.04, 0], [0, 0, i * Math.PI / 4], () => b.box(0, 0.018, 0, 0.007, 0.013, 0.003, '#e0bd62', false));
  return b.build();
}

export function buildGear(gear: Gear, north = 0): Model {
  const b = new Builder(`gear-${gear.id}`);
  gear.draw(b, north);
  return b.build();
}

// ── The tent ──────────────────────────────────────────────────────────────────

function rug(b: Builder, x: number, z: number, w: number, d: number, turned: number, y: number, [edge, field, mark]: [string, string, string]) {
  b.posed([x, y, z], [0, turned, 0], () => {
    b.box(0, 0, 0, w, 0.012, d, edge, false).box(0, 0.012, 0, w - 0.22, 0.004, d - 0.22, mark, false).box(0, 0.016, 0, w - 0.3, 0.004, d - 0.3, field, false);
    const lozenge = (cx: number, cz: number, r: number, hex: string, up: number) => b.posed([cx, up, cz], [0, Math.PI / 4, 0], () => b.box(0, 0, 0, r, 0.004, r, hex, false));
    const n = Math.max(1, Math.floor((w - 0.5) / 0.75));
    for (let i = 0; i < n; i++) { const cx = (i - (n - 1) / 2) * 0.75; lozenge(cx, 0, 0.42, mark, 0.02); lozenge(cx, 0, 0.27, edge, 0.024); lozenge(cx, 0, 0.12, CREAM, 0.028); }
    for (let i = 0; i < Math.round(w / 0.16); i++) for (const s of [1, -1]) lozenge(-w / 2 + 0.08 + i * 0.16, s * (d / 2 - 0.055), 0.05, CREAM, 0.012);
    for (const s of [1, -1]) for (let i = 0; i < Math.round(d / 0.07); i++) b.box(s * (w / 2 + 0.035), 0, -d / 2 + 0.035 + i * 0.07, 0.07, 0.006, 0.022, CREAM, false);
  });
}

// Hanging cloth in folds, from (x0, z0) to (x1, z1).
function drape(b: Builder, [x0, z0]: [number, number], [x1, z1]: [number, number], y0: number, y1: number, hex: string, { deep = 0.05, waist = 1 } = {}) {
  const long = Math.hypot(x1 - x0, z1 - z0), n = Math.max(4, Math.round(long / 0.09)), nx = -(z1 - z0) / long, nz = (x1 - x0) / long;
  const rows = waist < 1 ? [1, 0.72, 0.42, 0.34, 0] : [1, 0]; // tied back at the waist
  b.loft(rows.map(t => Array.from({ length: n + 1 }, (_, i): Point => {
    const pull = waist === 1 ? 1 : t > 0.4 && t < 0.5 ? waist : t === 1 ? 1 : (1 + waist) / 2, u = i / n * pull, fold = (i % 2 ? 1 : -1) * deep;
    return [x0 + (x1 - x0) * u + nx * fold, y0 + (y1 - y0) * t, z0 + (z1 - z0) * u + nz * fold];
  })), hex, 0.06);
}

function bottle(b: Builder, x: number, y: number, z: number, hex: string) {
  b.limb([[x, y, z], [x, y + 0.17, z], [x, y + 0.21, z], [x, y + 0.29, z]], [0.036, 0.036, 0.016, 0.014], hex, 8);
  b.limb([[x, y + 0.27, z], [x, y + 0.3, z]], [0.017, 0.017], CRIMSON, 6).box(x, y + 0.06, z + 0.034, 0.045, 0.06, 0.006, PAPER, false);
}
const glass = (b: Builder, x: number, y: number, z: number, wine = true) => b.limb([[x, y, z], [x, y + 0.008, z], [x, y + 0.012, z], [x, y + 0.08, z], [x, y + 0.1, z], [x, y + 0.15, z]], [0.028, 0.028, 0.005, 0.005, 0.026, 0.03], wine ? '#6b1f2c' : '#c9d6d6', 8, 0, { cap: 0 });

function candles(b: Builder, x: number, y: number, z: number, arms: number) {
  b.drum(x, y, z, 0.07, 0.05, 0.025, GOLD, 10).limb([[x, y, z], [x, y + 0.26, z]], [0.014, 0.012], GOLD, 6);
  for (let i = 0; i < arms; i++) {
    const off = (i - (arms - 1) / 2) * 0.12, up = y + 0.26 + (off ? 0 : 0.05);
    if (off) b.limb([[x, y + 0.18, z], [x + off, y + 0.18, z], [x + off, up, z]], [0.009, 0.009, 0.012], GOLD, 5);
    b.limb([[x + off, up, z], [x + off, up + 0.1, z]], [0.012, 0.012], '#f3ecd8', 6);
    b.add(new THREE.IcosahedronGeometry(0.011, 0).scale(1, 2, 1).translate(x + off, up + 0.125, z), '#ffca6a', 0, 1);
  }
  b.light([x, y + 0.42, z], 0.5, '#ffb55e');
}

function chest(b: Builder, x: number, z: number, y: number, w: number, d: number, h: number, hex: string) {
  b.box(x, y, z, w, h * 0.7, d, hex, false);
  b.loft([-d / 2, d / 2].map(oz => Array.from({ length: 9 }, (_, i): Point => { const a = i / 8 * Math.PI; return [x + Math.cos(a) * w / 2, y + h * 0.7 + Math.sin(a) * h * 0.3, z + oz]; })), hex, 0.1);
  for (const oz of [-d * 0.36, 0, d * 0.36]) b.box(x, y, z + oz, w + 0.02, h * 0.71, 0.05, GOLD, false);
  b.box(x - w / 2 - 0.012, y + h * 0.5, z, 0.02, 0.12, 0.1, '#e0bd62', false);
}

/** `isLater` in the camp at the City, when the way there has been inked on the map. */
export function buildTent(isLater = false): Model {
  const b = new Builder('commodores-tent');
  const W = HALF_W, D = HALF_D, stripe = (i: number) => i % 2 ? between(NAVY, CANVAS, 0.12) : CANVAS;

  // Walls: striped canvas outside, crimson hangings within, open at the door.
  const wall = ([x0, z0]: [number, number], [x1, z1]: [number, number]) => {
    const long = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(long / 0.6)), nx = (z1 - z0) / long, nz = -(x1 - x0) / long; // out of the tent
    for (let i = 0; i < n; i++) {
      const at = (t: number, y: number): Point => [x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t];
      b.loft([[at(i / n, 0), at(i / n, EAVE)], [at((i + 1) / n, 0), at((i + 1) / n, EAVE)]], stripe(i), 0.04);
    }
    const inside = (x: number, z: number): [number, number] => [x - nx * 0.16, z - nz * 0.16];
    drape(b, inside(x0, z0), inside(x1, z1), 0.03, EAVE - 0.05, LINING, { deep: 0.035 });
    drape(b, inside(x0 - nx * 0.05, z0 - nz * 0.05), inside(x1 - nx * 0.05, z1 - nz * 0.05), EAVE - 0.42, EAVE - 0.02, GOLD, { deep: 0.03 });
    // Thick enough that your eye never comes so near as to see through the hangings.
    b.solid.push({ x: (x0 + x1) / 2 - nx * 0.15, z: (z0 + z1) / 2 - nz * 0.15, w: Math.abs(x1 - x0) + 0.3 + Math.abs(nx) * 0.3, d: Math.abs(z1 - z0) + 0.3 + Math.abs(nz) * 0.3, y0: -1, y1: EAVE });
  };
  const left = DOOR.x - DOOR.half, right = DOOR.x + DOOR.half;
  wall([W, D], [-W, D]); wall([-W, D], [-W, -D]); wall([-W, -D], [left, -D]); wall([right, -D], [W, -D]); wall([W, -D], [W, D]);
  // The door's curtains, tied back, and a gilt pole either side holding up an awning.
  drape(b, [left - 0.12, -D + 0.12], [left + 0.55, -D + 0.12], 0.03, EAVE, CRIMSON, { waist: 0.35 });
  drape(b, [right + 0.12, -D + 0.12], [right - 0.55, -D + 0.12], 0.03, EAVE, CRIMSON, { waist: 0.35 });
  for (let i = 0; i < 5; i++) {
    const x0 = left - 0.15 + i / 5 * (DOOR.half * 2 + 0.3), x1 = x0 + (DOOR.half * 2 + 0.3) / 5;
    b.loft([[[x0, EAVE + 0.02, -D], [x0, EAVE + 0.2, -D - 2.2]], [[x1, EAVE + 0.02, -D], [x1, EAVE + 0.2, -D - 2.2]]], stripe(i), 0.04);
    b.loft([[[x0, EAVE + 0.2, -D - 2.2], [x0, EAVE, -D - 2.21]], [[(x0 + x1) / 2, EAVE + 0.2, -D - 2.2], [(x0 + x1) / 2, EAVE - 0.08, -D - 2.21]], [[x1, EAVE + 0.2, -D - 2.2], [x1, EAVE, -D - 2.21]]], stripe(i + 1), 0.04);
  }
  for (const x of [left - 0.1, right + 0.1]) {
    b.limb([[x, 0, -D - 2.15], [x, EAVE + 0.35, -D - 2.15]], [0.035, 0.03], GOLD, 8).rock(x, EAVE + 0.4, -D - 2.15, 0.06, 0.06, 0.06, GOLD, 0, 1);
    b.solid.push({ x, z: -D - 2.15, w: 0.12, d: 0.12, y0: -1, y1: 2.4 });
  }

  // The roof: slopes to a ridge, hipped at the ends, with a scalloped edge.
  // Its lining lets the daylight through, a little.
  const O = 0.3, n = 18, LIT = 0.3, lined = (i: number) => i % 2 ? '#d2a45e' : '#e2cf9f', under = 0.07;
  for (const s of [1, -1]) {
    for (let i = 0; i < 12; i++) {
      const at = (t: number): Point[] => [[(t * 2 - 1) * W, EAVE - under, s * D], [(t * 2 - 1) * (W + RIDGE_HALF) / 2, (EAVE + RIDGE) / 2 - 0.14 - under, s * D / 2], [(t * 2 - 1) * RIDGE_HALF, RIDGE - under, 0]];
      b.loft([at(i / 12), at((i + 1) / 12)], lined(i), 0.04, LIT);
    }
    for (let i = 0; i < 8; i++) {
      const at = (t: number): Point[] => [[s * W, EAVE - under, (t * 2 - 1) * D], [s * (W + RIDGE_HALF) / 2, (EAVE + RIDGE) / 2 - 0.14 - under, (t * 2 - 1) * D / 2], [s * RIDGE_HALF, RIDGE - under, 0]];
      b.loft([at(i / 8), at((i + 1) / 8)], lined(i), 0.04, LIT);
    }
    for (let i = 0; i < n; i++) {
      const at = (t: number): Point[] => [[(t * 2 - 1) * (W + O), EAVE - 0.05, s * (D + O)], [(t * 2 - 1) * (W + RIDGE_HALF) / 2, (EAVE + RIDGE) / 2 - 0.14, s * D / 2], [(t * 2 - 1) * RIDGE_HALF, RIDGE, 0]];
      b.loft([at(i / n), at((i + 1) / n)], stripe(i), 0.04);
    }
    for (let i = 0; i < 12; i++) {
      const at = (t: number): Point[] => [[s * (W + O), EAVE - 0.05, (t * 2 - 1) * (D + O)], [s * (W + RIDGE_HALF) / 2, (EAVE + RIDGE) / 2 - 0.14, (t * 2 - 1) * D / 2], [s * RIDGE_HALF, RIDGE, 0]];
      b.loft([at(i / 12), at((i + 1) / 12)], stripe(i), 0.04);
    }
  }
  const scallop = (p: (t: number) => [number, number], count: number) => {
    for (let i = 0; i < count; i++) {
      const pts = Array.from({ length: 7 }, (_, k) => { const t = (i + k / 6) / count, [x, z] = p(t); return [x, z, Math.sin(k / 6 * Math.PI)] as const; });
      b.loft([pts.map(([x, z]): Point => [x, EAVE - 0.03, z]), pts.map(([x, z, down]): Point => [x, EAVE - 0.16 - down * 0.14, z])], i % 2 ? CRIMSON : NAVY, 0.05);
      b.loft([pts.map(([x, z, down]): Point => [x, EAVE - 0.16 - down * 0.14, z]), pts.map(([x, z, down]): Point => [x, EAVE - 0.19 - down * 0.14, z])], GOLD, 0.05);
    }
  };
  for (const s of [1, -1]) { scallop(t => [(t * 2 - 1) * (W + O), s * (D + O)], 24); scallop(t => [s * (W + O), (t * 2 - 1) * (D + O)], 17); }
  for (const s of [1, -1]) {
    const x = s * RIDGE_HALF;
    b.limb([[x, 0, 0], [x, RIDGE + 0.5, 0]], [0.065, 0.05], DARK, 10);
    for (const y of [0.05, 1.15, 2.3]) b.drum(x, y, 0, 0.09, 0.08, 0.06, GOLD, 12);
    b.rock(x, RIDGE + 0.6, 0, 0.12, 0.12, 0.12, GOLD, 0, 1);
    b.solid.push({ x, z: 0, w: 0.16, d: 0.16, y0: -1, y1: 4 });
    b.posed([x, RIDGE + 0.05, 0], [0, 0, 0], () => b.loft([[[0, 1.1, 0], [0, 0.72, 0]], [[0.4, 1.02, 0.07], [0.4, 0.78, 0.07]], [[0.9, 0.9, -0.05], [0.9, 0.88, -0.05]]], CRIMSON, 0.05).limb([[0, 0.4, 0], [0, 1.15, 0]], [0.02, 0.015], GOLD, 5));
    // Guy ropes.
    for (const z of [1, -1]) for (const [px, pz] of [[s * (W + O), z * 1.6], [s * 3, z * (D + O)]]) {
      const end: Point = Math.abs(px) > W ? [px + s * 1.5, 0, pz] : [px, 0, pz + z * 1.5];
      if (Math.abs(px) < W && z < 0 && s > 0) end[0] += 1; // clear of the way in
      b.limb([[px, EAVE - 0.05, pz], end], [0.012, 0.012], '#cbbd98', 4).limb([[end[0], 0.16, end[2]], [end[0], -0.1, end[2]]], [0.03, 0.02], WOOD, 5);
    }
  }
  b.limb([[-RIDGE_HALF, RIDGE - 0.05, 0], [RIDGE_HALF, RIDGE - 0.05, 0]], [0.05, 0.05], DARK, 8);
  // A lamp hanging over the table.
  b.limb([[0.1, RIDGE - 0.05, 0.1], [0.1, 2.75, 0.1]], [0.008, 0.008], GOLD, 4).drum(0.1, 2.72, 0.1, 0.13, 0.03, 0.1, GOLD, 10).drum(0.1, 2.42, 0.1, 0.09, 0.11, 0.05, GOLD, 10);
  b.drum(0.1, 2.47, 0.1, 0.08, 0.09, 0.25, '#ffd58a', 8, 0.9).light([0.1, 2.6, 0.1], 1.1, '#ffb55e');

  // The floor: boards, and rugs over them, one on another.
  for (let i = 0; i < 20; i++) b.box(-W + 0.25 + i * 0.5, 0, 0, 0.49, 0.03, D * 2 - 0.1, between(WOOD, DARK, (i * 7 % 5) / 6), false);
  rug(b, 0.1, 0.5, 5.6, 3.6, 0, 0.032, ['#24345a', '#8f3a34', '#c79a4a']);
  rug(b, 0.75, -2.65, 2.3, 1.5, 0.05, 0.034, ['#24504f', '#a5432f', '#d8b76a']);
  rug(b, -3.3, 1.5, 2.6, 1.7, 0.2, 0.066, ['#33302f', '#b0813a', '#7d2636']);
  rug(b, 3.6, 1.0, 2.3, 1.3, -0.12, 0.066, ['#4c2a45', '#c7b48a', '#3a5f73']);

  // The long table: a cloth over trestles.
  {
    const { x, z, w, d } = TABLE;
    b.box(x, TOP - 0.05, z, w, 0.05, d, WOOD, false).box(x, TOP - 0.012, z, w - 0.5, 0.013, d + 0.02, NAVY, false);
    for (const s of [1, -1]) {
      drape(b, [x - w / 2 + 0.25, z + s * (d / 2 + 0.014)], [x + w / 2 - 0.25, z + s * (d / 2 + 0.014)], TOP - 0.34, TOP - 0.004, NAVY, { deep: 0.007 });
      b.box(x, TOP - 0.36, z + s * (d / 2 + 0.014), w - 0.5, 0.035, 0.03, GOLD, false);
      for (const o of [1, -1]) { b.limb([[x + s * (w / 2 - 0.3), 0.03, z + o * 0.42], [x + s * (w / 2 - 0.3), TOP - 0.05, z + o * 0.3]], [0.045, 0.05], DARK, 8); }
      b.box(x + s * (w / 2 - 0.3), 0.25, z, 0.05, 0.07, 0.75, DARK, false);
    }
    b.solid.push({ x, z, w, d, y0: 0, y1: 1.3 });
  }
  // The map, held flat at its corners: sea, a careful coast, and an empty country.
  {
    const x = -1.05, y = TOP + 0.004, z = 0.3;
    b.box(x, y, z, 1.05, 0.006, 0.74, PAPER, false);
    for (const s of [1, -1]) b.posed([x + s * 0.55, y + 0.026, z], [Math.PI / 2, 0, 0], () => b.limb([[0, -0.38, 0], [0, 0.38, 0]], [0.026, 0.026], '#d2bf90', 10));
    const coast = (t: number) => z - 0.12 + Math.sin(t * 9) * 0.035 + Math.sin(t * 23) * 0.016;
    const along = Array.from({ length: 40 }, (_, i) => i / 39), at = (t: number) => x - 0.48 + t * 0.96;
    b.loft([along.map((t): Point => [at(t), y + 0.008, z - 0.34]), along.map((t): Point => [at(t), y + 0.008, coast(t)])], '#86a5a6', 0.04);
    b.loft([along.map((t): Point => [at(t), y + 0.0095, coast(t) - 0.004]), along.map((t): Point => [at(t), y + 0.0095, coast(t) + 0.006])], '#4a3524', 0.02);
    for (const [ox, oz] of [[0.02, -0.03], [-0.3, 0.02], [0.27, -0.01]]) b.box(x + ox, y + 0.007, z + oz, 0.09, 0.003, 0.004, '#4a3524', false); // a few names
    b.box(x + 0.02, y + 0.007, z - 0.07, 0.018, 0.004, 0.018, CRIMSON, false); // the camp
    if (isLater) {
      for (let i = 0; i < 11; i++) b.posed([x + 0.02 + Math.sin(i * 0.7) * 0.03, y + 0.007, z - 0.045 + i * 0.026], [0, Math.cos(i * 0.7) * 0.6, 0], () => b.box(0, 0, 0, 0.005, 0.004, 0.017, CRIMSON, false));
      b.box(x + 0.045, y + 0.007, z + 0.245, 0.022, 0.005, 0.022, GOLD, false);
    }
    for (let i = 0; i < 4; i++) b.posed([x + 0.36, y + 0.008, z + 0.24], [0, i * Math.PI / 4, 0], () => b.box(0, 0, 0, i % 2 ? 0.07 : 0.13, 0.002, 0.004, CRIMSON, false)); // the points of the compass
    b.box(x - 0.42, y, z + 0.3, 0.07, 0.05, 0.07, '#33302f', false).drum(x - 0.42, y + 0.05, z + 0.3, 0.02, 0.02, 0.025, GOLD, 8); // an inkwell
    b.limb([[x - 0.42, y + 0.06, z + 0.3], [x - 0.47, y + 0.2, z + 0.27], [x - 0.55, y + 0.33, z + 0.25]], [0.004, 0.018, 0.003], CREAM, 4); // its quill
    b.rock(x + 0.42, y + 0.025, z - 0.3, 0.045, 0.028, 0.04, '#8b8a84', 0.2, 1);
  }
  candles(b, -0.32, TOP, -0.05, 3);
  glass(b, -0.4, TOP, 0.6);

  // The King, over a flag.
  b.posed([0.1, 1.05, D - 0.3], [0, 0, 0], () => {
    b.box(0, 0, 0, 1.0, 1.32, 0.05, GOLD, false).box(0, 0.08, -0.03, 0.84, 1.16, 0.03, '#3b3a34', false);
    b.loft([[0.36, 0.1], [0.36, 0.42], [0.34, 0.52], [0.26, 0.58], [0.07, 0.62]].map(([w, y]): Point[] => [[-w, y, -0.047], [0, y, -0.055], [w, y, -0.047]]), CRIMSON, 0.05).rock(0, 0.87, -0.047, 0.112, 0.12, 0.011, '#8d8378', 0, 2).rock(0, 0.65, -0.052, 0.065, 0.075, 0.014, CREAM, 0, 1);
    b.rock(0, 0.82, -0.055, 0.088, 0.115, 0.014, '#d9ae8c', 0, 2);
    for (const k of [-2, -1, 0, 1, 2]) b.box(k * 0.045, 0.98, -0.062, 0.022, 0.07 + (2 - Math.abs(k)) * 0.02, 0.01, GOLD, false);
    b.box(0, 0.965, -0.062, 0.22, 0.03, 0.012, GOLD, false);
    for (const s of [1, -1]) b.box(s * 0.035, 0.835, -0.069, 0.02, 0.008, 0.006, '#241a16', false);
    for (const s of [1, -1]) b.rock(s * 0.09, 0.79, -0.06, 0.022, 0.07, 0.012, '#8d8378', 0, 1).rock(s * 0.03, 0.775, -0.07, 0.035, 0.013, 0.008, '#8d8378', 0, 1).box(s * 0.29, 0.52, -0.056, 0.13, 0.035, 0.02, GOLD, false); // whiskers and epaulets
    for (let i = 0; i < 11; i++) b.rock((i - 5) * 0.045, 0.32 + ((i - 5) / 5) ** 2 * 0.2, -0.06, 0.017, 0.017, 0.008, GOLD, 0, 0); // a chain of office
  });
  for (const s of [1, -1]) b.posed([0.1 + s * 1.15 - 0.45, 1.0, D - 0.26], [0, 0, 0], () => flag(b, 0.9, 0.6));

  // The bed: four posts, a canopy, a deep mattress, and more pillows than anyone needs.
  {
    const x = 3.78, z = 2.62, w = 1.95, d = 1.5;
    b.box(x, 0.03, z, w, 0.3, d, DARK, false).box(x, 0.33, z, w - 0.08, 0.24, d - 0.06, '#efe8d6', false);
    b.box(x - 0.34, 0.36, z, 1.36, 0.24, d - 0.02, '#2d4c70', false).rock(x - 0.36, 0.59, z, 0.62, 0.1, 0.66, '#2d4c70', 0.05, 2).box(x + 0.4, 0.58, z, 0.14, 0.085, d - 0.04, GOLD, false);
    for (const [ox, oz, r] of [[0.8, 0.35, 0.3], [0.8, -0.35, 0.3], [0.62, 0.2, 0.2], [0.62, -0.2, 0.2]]) b.rock(x + ox, 0.68 + (r < 0.25 ? 0.05 : 0), z + oz, r * 0.55, r * 0.42, r, r < 0.25 ? CRIMSON : '#f4eee0', 0.06, 2);
    for (const sx of [1, -1]) for (const sz of [1, -1]) {
      b.limb([[x + sx * w / 2, 0.03, z + sz * d / 2], [x + sx * w / 2, 2.05, z + sz * d / 2]], [0.045, 0.035], DARK, 8).rock(x + sx * w / 2, 2.1, z + sz * d / 2, 0.05, 0.05, 0.05, GOLD, 0, 1);
      if (sx < 0) drape(b, [x - w / 2, z + sz * d / 2], [x - w / 2 + 0.4, z + sz * d / 2], 0.1, 2.0, '#35557a', { waist: 0.4, deep: 0.03 });
    }
    b.box(x, 1.98, z, w, 0.03, d, '#35557a', false);
    for (const s of [1, -1]) drape(b, [x - w / 2, z + s * (d / 2 + 0.01)], [x + w / 2, z + s * (d / 2 + 0.01)], 1.76, 2.02, '#35557a', { deep: 0.015 });
    drape(b, [x - w / 2 - 0.01, z - d / 2], [x - w / 2 - 0.01, z + d / 2], 1.76, 2.02, '#35557a', { deep: 0.015 });
    b.solid.push({ x, z, w, d, y0: 0, y1: 1.5 });
  }

  // The sideboard, and the wine.
  {
    const x = -3.6, z = 3.15;
    b.box(x, 0.03, z, 1.7, 0.82, 0.5, WOOD, false).box(x, 0.85, z, 1.8, 0.04, 0.56, DARK, false);
    for (const s of [-1, 0, 1]) b.box(x + s * 0.55, 0.15, z - 0.255, 0.48, 0.58, 0.02, DARK, false).rock(x + s * 0.55 + 0.16, 0.45, z - 0.275, 0.018, 0.018, 0.018, GOLD, 0, 1);
    ['#2f4a33', '#3b2f24', '#2f4a33', '#51303a', '#2f4a33', '#3b2f24', '#2f4a33'].forEach((hex, i) => bottle(b, x - 0.72 + i * 0.115 + (i % 2) * 0.01, 0.89, z + (i % 2 ? 0.08 : -0.05), hex));
    b.limb([[x + 0.25, 0.89, z], [x + 0.25, 0.97, z], [x + 0.25, 1.03, z], [x + 0.25, 1.14, z]], [0.08, 0.085, 0.03, 0.035], '#8a2f3c', 10).rock(x + 0.25, 1.17, z, 0.03, 0.035, 0.03, '#d6e2e2', 0, 0); // a decanter
    for (const [ox, oz] of [[0.42, -0.1], [0.52, 0.02], [0.42, 0.1]]) glass(b, x + ox, 0.89, z + oz, false);
    b.drum(x + 0.7, 0.89, z, 0.07, 0.13, 0.07, GOLD, 12); for (let i = 0; i < 6; i++) b.rock(x + 0.7 + Math.cos(i) * 0.06, 0.98 + (i % 2) * 0.03, z + Math.sin(i) * 0.06, 0.045, 0.045, 0.045, ['#b5432f', '#c98a2e', '#7f9a3c'][i % 3], 0, 1);
    b.solid.push({ x, z, w: 1.8, d: 0.6, y0: 0, y1: 1.4 });
  }
  // An armchair by it.
  b.posed([-2.55, 0.05, 1.95], [0, 2.3, 0], () => {
    for (const sx of [1, -1]) for (const sz of [1, -1]) b.limb([[sx * 0.3, 0, sz * 0.27], [sx * 0.28, 0.25, sz * 0.25]], [0.025, 0.035], DARK, 6);
    b.box(0, 0.22, 0, 0.7, 0.14, 0.66, DARK, false).rock(0, 0.42, 0.03, 0.3, 0.1, 0.3, '#7a3b2e', 0.03, 2).rock(0, 0.75, -0.27, 0.34, 0.42, 0.1, '#7a3b2e', 0.03, 2);
    for (const s of [1, -1]) b.rock(s * 0.35, 0.5, 0, 0.08, 0.14, 0.3, '#7a3b2e', 0.03, 2);
  });
  b.solid.push({ x: -2.55, z: 1.95, w: 0.7, d: 0.7, y0: 0, y1: 1.2 });

  // The globe, on its stand.
  b.posed([-4.1, 0.05, 1.3], [0, 0, 0], () => {
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; b.limb([[Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], [Math.cos(a) * 0.05, 0.3, Math.sin(a) * 0.05], [0, 0.6, 0]], [0.03, 0.025, 0.03], DARK, 6); }
    b.add(new THREE.TorusGeometry(0.39, 0.02, 6, 28).rotateX(Math.PI / 2).translate(0, 0.98, 0), DARK, 0.05).add(new THREE.TorusGeometry(0.37, 0.012, 6, 28).rotateZ(0.4).translate(0, 0.98, 0), GOLD, 0.05);
    b.rock(0, 0.98, 0, 0.33, 0.33, 0.33, '#5f8a92', 0, 3);
    for (const [lat, lon, r] of [[0.5, 0.3, 0.13], [0.2, 1.0, 0.1], [-0.4, 0.6, 0.12], [0.6, 2.2, 0.15], [-0.1, 3.4, 0.14], [0.3, 4.6, 0.12]]) b.rock(Math.cos(lat) * Math.cos(lon) * 0.27, 0.98 + Math.sin(lat) * 0.27, Math.cos(lat) * Math.sin(lon) * 0.27, r * 0.75, r * 0.75, r * 0.75, '#c2a566', 0.1, 1);
  });
  b.solid.push({ x: -4.1, z: 1.3, w: 0.7, d: 0.7, y0: 0, y1: 1.4 });

  // The desk, and the letters.
  b.box(-4.25, 0.74, -0.55, 0.75, 0.05, 1.4, WOOD, false).box(-4.45, 0.79, -0.55, 0.3, 0.3, 1.4, WOOD, false);
  for (const s of [1, -1]) { b.box(-4.25, 0.03, -0.55 + s * 0.52, 0.65, 0.71, 0.32, WOOD, false); for (let i = 0; i < 3; i++) b.box(-3.92, 0.1 + i * 0.22, -0.55 + s * 0.52, 0.02, 0.18, 0.27, DARK, false).rock(-3.9, 0.19 + i * 0.22, -0.55 + s * 0.52, 0.014, 0.014, 0.014, GOLD, 0, 0); }
  for (let i = 0; i < 5; i++) b.box(-4.29, 0.82, -1.15 + i * 0.3, 0.02, 0.24, 0.25, DARK, false);
  for (const [ox, oz, r] of [[0, 0.1, 0.1], [0.08, -0.15, -0.3], [-0.04, 0.35, 0.5]]) b.posed([-4.08 + ox, 0.792, -0.55 + oz], [0, r, 0], () => { b.box(0, 0, 0, 0.17, 0.003, 0.23, PAPER, false); for (let k = 0; k < 3; k++) b.box(0, 0.003, -0.08 + k * 0.025, 0.12 - k * 0.02, 0.001, 0.005, '#4a3524', false); });
  candles(b, -4.42, 1.09, -0.1, 1);
  b.solid.push({ x: -4.25, z: -0.55, w: 0.85, d: 1.45, y0: 0, y1: 1.4 });

  // Books, on shelves that fold up into a trunk.
  {
    const x = -3.45, z = -3.05, hexes = ['#7d2636', '#2d4c70', '#5b6b3a', '#8a6238', '#3b3a44', '#a07a3a'];
    b.box(x, 0.03, z - 0.17, 1.5, 1.5, 0.03, DARK, false);
    for (const s of [1, -1]) b.box(x + s * 0.74, 0.03, z, 0.04, 1.5, 0.36, WOOD, false);
    for (let k = 0; k < 4; k++) b.box(x, 0.05 + k * 0.48, z, 1.48, 0.035, 0.36, WOOD, false);
    for (let k = 0; k < 3; k++) for (let at = -0.68; at < 0.62;) {
      const thick = b.random(0.03, 0.07), h = b.random(0.26, 0.38);
      b.box(x + at + thick / 2, 0.085 + k * 0.48, z + 0.02, thick - 0.004, h, 0.24, hexes[Math.floor(b.random(0, hexes.length))], false);
      b.box(x + at + thick / 2, 0.085 + k * 0.48 + h * 0.75, z + 0.142, thick - 0.004, 0.02, 0.004, GOLD, false);
      at += thick + (b.random() < 0.08 ? 0.12 : 0);
    }
    b.solid.push({ x, z, w: 1.55, d: 0.45, y0: 0, y1: 1.6 });
  }

  // Chests, one on another.
  chest(b, 4.2, -1.0, 0.03, 0.8, 1.1, 0.62, '#5d3a24'); chest(b, 4.2, 0.12, 0.03, 0.75, 0.9, 0.56, '#38507a'); chest(b, 4.22, -1.05, 0.66, 0.6, 0.8, 0.42, '#7a2f35');
  b.solid.push({ x: 4.2, z: -0.5, w: 0.9, d: 2.2, y0: 0, y1: 1.3 });

  // A stand, with his hat and sword.
  b.posed([3.35, 0.03, -2.9], [0, 0, 0], () => {
    b.drum(0, 0, 0, 0.26, 0.2, 0.05, DARK, 12).limb([[0, 0, 0], [0, 1.65, 0]], [0.035, 0.025], DARK, 8);
    b.rock(0, 1.78, 0, 0.1, 0.13, 0.11, WOOD, 0, 1).rock(0, 1.88, 0, 0.13, 0.09, 0.12, '#211d1c', 0, 2);
    for (const s of [1, -1]) b.loft([-1, -0.5, 0, 0.5, 1].map((t): Point[] => [[t * 0.3, 1.83 + Math.abs(t) * 0.02, s * 0.1 * (1 - Math.abs(t))], [t * 0.31, 1.95 + (1 - Math.abs(t)) * 0.14, s * 0.13 * (1 - Math.abs(t))]]), '#211d1c', 0.05); // its brim, turned up fore and aft
    b.rock(0.09, 2.0, 0.135, 0.035, 0.035, 0.012, GOLD, 0, 1).limb([[0.09, 2.02, 0.12], [0.12, 2.16, 0.1], [0.05, 2.24, 0.06]], [0.02, 0.035, 0.01], CREAM, 6);
    b.posed([0.12, 1.25, 0.08], [0, 0, 0.14], () => {
      b.limb([[0, -0.95, 0], [0, 0, 0]], [0.014, 0.024], '#211d1c', 6).limb([[0, -0.95, 0], [0, -0.85, 0]], [0.018, 0.018], GOLD, 6).limb([[0, 0.02, 0], [0, 0.16, 0]], [0.016, 0.016], GOLD, 6);
      b.box(0, 0, 0, 0.16, 0.025, 0.05, GOLD, false).add(new THREE.TorusGeometry(0.075, 0.009, 5, 12, Math.PI).rotateZ(-Math.PI / 2).translate(0, 0.085, 0), GOLD, 0.05);
      b.loft([[[0, 0, 0.02], [-0.12, 0.42, 0]], [[0.05, 0, 0.02], [-0.1, 0.46, 0]]], CRIMSON, 0.05);
    });
  });
  b.solid.push({ x: 3.35, z: -2.9, w: 0.5, d: 0.5, y0: 0, y1: 1.8 });
  return b.build();
}
