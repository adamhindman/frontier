// Ruins as climbable geometry. Each site is a list of blocks, which are what you
// bump into and stand on, and of looks, the things among them that are more than
// stones. Both are drawn as the City is (ruinPieces.ts) once you're near; from far
// off, plain blocks do. Everything here is in world metres.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Tile } from '../ruins';
import { CityBuilder, DARK, flat, pack, standing } from './cityKit';
import { createModelMaterial } from './environment';
import { randomFrom } from './landmarks';
import { Solids, turn, type Block } from './solids';
import { SEASON } from './modelBuilder';
import { readableSpots } from './readable';
import { neverSnowed, shelter } from './shelter';
import type { SpeciesId } from './trees';
import { FORT_WALL, TOMBS_GATE, TOWN_WALL, VILLA_GATE, WORKS_GATE, ruinKind, siteRandom, townFacing, type RuinKind } from './ruinKinds';
import { effigy, letters } from './cityWonders';
import { jar } from './homeShapes';
import { OLD_PALE } from './masonry';
import * as pieces from './ruinPieces';
import { BRICK, PLASTER, TILE, type Design, type Look, type State, type Stone } from './ruinPieces';

const TREAD_RISE = 0.5, TREAD_DEPTH = 0.6;

interface Site {
  mesh: THREE.Mesh; centre: THREE.Vector3; radius: number; top: number; // mesh: the plain blocks, which rays are tried against either way
  carvings: THREE.Mesh[];          // the inscriptions. userData.stage: which of them each is, in the order of the directions
  artifact: THREE.Object3D | null;
  mounds: Mound[]; earth: THREE.Mesh | null;
  paved: Paved[]; entrance: Layout['entrance'];
  draw: () => Generator<void>;     // makes `detail`
  steps: Generator<void> | null;   // while that's under way
  detail: THREE.Group | null;      // the site as it's drawn near by
  isDrawn: boolean;
  shedding: CityBuilder['shedding'];
}

// carvings: how many inscriptions to hide in the site; artifact: the id of
// one lying there, if any; name: what's cut over its gate.
export interface SiteSpec { id: string; tile: Tile; carvings?: number; artifact?: string | null; kind?: RuinKind; name?: string }
type Ground = (x: number, z: number) => number; // terrain height at a world position
// What drawing a site needs to know of the land at a spot: the ground as it's drawn,
// whether it's desert, where snow never lies, and what trees grow there.
export interface SiteLand { drawn: Ground; warm: (x: number, z: number) => boolean; species: (x: number, z: number) => SpeciesId[] }
interface Paved { x: number; z: number; rot: number; w: number; d: number }

// A place in a layout where a carving (as the code calls the inscriptions, though
// they're painted) could be: its middle, in world metres, and which way it faces (the
// outward normal's angle, as a block's rot: 0 is +z). flat: on top of a stone, facing up.
// A site's stonework, where carvings could go, and the way in.
export interface Layout { blocks: Stone[]; looks: Look[]; paved: Paved[]; mounds?: Mound[]; spots: Spot[]; entrance: { x: number; z: number } }

// A round mound of earth: its middle, radius and height. Not stone, so not
// among the blocks: it's a rise in the ground, for walking on and growing grass.
export interface Mound { x: number; z: number; r: number; h: number }
// What the ground is drawn with, for mounds to match.
// snowless is how far a spot is from holding snow (snowfall.ts).
export interface Earth { material: THREE.Material; color: (x: number, z: number) => THREE.Color; snowless?: (x: number, z: number) => number }

export interface Spot { x: number; z: number; y: number; facing: number; flat?: boolean }

const PANEL = { w: 1.1, h: 0.76 };  // metres
const PANEL_HEIGHT = 1.35;          // metres above the ground at the wall's foot, for a carving on a wall

// Block faces, as spots. The faces along local z (front and back) and, with
// sides, those along local x too.
function faceSpots(b: Block, base: number, sides: boolean, along = 0): Spot[] {
  if (b.y1 - base < PANEL_HEIGHT + PANEL.h / 2 + 0.1) return [];
  const y = base + PANEL_HEIGHT, out: Spot[] = [];
  const add = (lx: number, lz: number, facing: number) => {
    const [ox, oz] = turn(lx, lz, b.rot);
    out.push({ x: b.x + ox, z: b.z + oz, y, facing });
  };
  if (b.w >= PANEL.w + 0.1) for (const s of [-1, 1]) add(along, s * (b.d / 2 + 0.03), b.rot + (s > 0 ? 0 : Math.PI));
  if (sides && b.d >= PANEL.w + 0.1) for (const s of [-1, 1]) add(s * (b.w / 2 + 0.03), along, b.rot + s * Math.PI / 2);
  return out;
}

// What every kind of ruins is built from: the blocks and spots so far, and
// the pieces to add.
function stonework(rand: () => number, ground: Ground, name = '') {
  const blocks: Stone[] = [], spots: Spot[] = [], looks: Look[] = [], paved: Paved[] = [], trees: { x: number; z: number; size: number }[] = [];
  const between = (a: number, b: number) => a + rand() * (b - a);
  const pick = <T>(from: readonly T[]): T => from[Math.floor(rand() * from.length)];

  // Something bumped into but not drawn as stone, h tall.
  const hidden = (x: number, z: number, rot: number, w: number, d: number, h: number, round = false, y = ground(x, z)) => {
    const b: Stone = { x, z, rot, w, d, y0: y - 1, y1: y + h, round, as: 'hidden' };
    blocks.push(b);
    return b;
  };
  const look = (x: number, z: number, rot: number, draw: Look['draw'], more: Partial<Look> = {}) => { looks.push({ x, z, rot, draw, ...more }); };

  function tree(x: number, z: number, size: number) {
    hidden(x, z, 0, 0.8 * size, 0.8 * size, 5, true);
    trees.push({ x, z, size });
    look(x, z, 0, b => b.tree(0, 0, size));
  }
  // Bushes, which you can push through.
  const scrub = (x: number, z: number, size: number) => look(x, z, 0, b => b.scrub(0, 0, size), { clear: 1.4 + size * 1.5 });
  function heap(x: number, z: number, r: number, high = r * 0.45) {
    hidden(x, z, 0, r * 1.1, r * 1.1, high * 0.9, true);
    look(x, z, 0, b => b.heap(0, 0, r, high), { clear: 1.2 + r });
  }
  // A statue H tall on a plinth `foot` high, looking along rot. On a tall plinth there may be a carving.
  function statue(x: number, z: number, rot: number, H: number, foot: number, { state = pick<State>(['whole', 'headless', 'headless', 'shins']), y = ground(x, z), name = randomName() } = {}) {
    const plinth = hidden(x, z, rot, H * 0.38, H * 0.38, foot, false, y);
    hidden(x, z, rot, H * 0.3, H * 0.3, foot + H * (state === 'shins' ? 0.12 : 0.85), true, y);
    const n = spots.length;
    spots.push(...faceSpots(plinth, y, true));
    const cut = spots.length > n ? '' : name; // no room for both
    look(x, z, rot, b => pieces.statue(b, H, state, foot, cut), { y });
  }
  const randomName = () => pick(NAMES);
  // A column lying where it fell, along rot.
  function fallen(x: number, z: number, rot: number, h: number, r = 0.45) {
    const [ox, oz] = turn(0, h / 2, rot);
    hidden(x + ox, z + oz, rot, r * 1.9, h, r * 1.5);
    look(x, z, rot, (b, level) => b.posed([0, 0, 0], [-Math.atan2(level(0, h), h), 0, 0], () => b.fallenColumn(0, 0, 0, h, r)));
  }
  // Paving, its middle at (x, z), w along rot's own x and d along its z.
  function pave(x: number, z: number, rot: number, w: number, d: number, worn = 0.3) {
    paved.push({ x, z, rot, w, d });
    // In pieces, so that those far from each other needn't be drawn together.
    const n = Math.max(1, Math.round(d / 15));
    for (let i = 0; i < n; i++) {
      const [ox, oz] = turn(0, ((i + 0.5) / n - 0.5) * d, rot);
      look(x + ox, z + oz, rot, (b, level) => pieces.paving(b, w, d / n, level, worn), { flat: true });
    }
  }
  const mosaic = (x: number, z: number, rot: number, w: number, d: number, y: number, design: Design, within?: (x: number, z: number) => boolean) =>
    look(x, z, rot, b => pieces.mosaic(b, w, d, design, within), { y: y + 0.02 });
  // Painted plaster on the faces of blocks that look towards (x, z).
  function painted(from: Stone[], x: number, z: number, hex: string) {
    for (const b of from) b.paint = { x, z, hex };
  }
  // What a layout comes to. Carvings keep clear of trees, whose leaves would hide them.
  const finish = (entrance: Layout['entrance'], fits: (s: Spot, i: number) => boolean = () => true, mounds?: Mound[]): Layout => ({
    blocks, looks, paved, mounds, entrance,
    spots: spots.filter((s, i) => fits(s, i) && isOpen(s, blocks) && !trees.some(t => Math.hypot(t.x - s.x, t.z - s.z) < 1.2 + 2.3 * t.size)),
  });

  // A stepped pyramid with one stairway and the remains of a temple on top.
  function pyramid(px: number, pz: number, rot: number, tiers: number, tierHeight: number, topHalf: number, inset: number) {
    const datum = ground(px, pz);
    const put = (x: number, z: number, w: number, d: number, y0: number, y1: number, round = false) => {
      const [wx, wz] = turn(x, z, rot);
      const b: Stone = { x: px + wx, z: pz + wz, rot, w, d, y0: datum + y0, y1: datum + y1, round };
      blocks.push(b);
      return b;
    };
    const baseBlock = blocks.length;
    for (let t = 0; t < tiers; t++) {
      const half = topHalf + (tiers - 1 - t) * inset;
      put(0, 0, half * 2, half * 2, t === 0 ? -8 : t * tierHeight - 0.1, (t + 1) * tierHeight);
    }
    const height = tiers * tierHeight, treads = Math.round(height / TREAD_RISE);
    // Treads continue below the base so the stairs meet sloping ground.
    for (let i = -10; i < treads; i++) {
      put(0, topHalf + (treads - 1 - i + 0.5) * TREAD_DEPTH, 4.5, TREAD_DEPTH, (i + 1) * TREAD_RISE - 6, (i + 1) * TREAD_RISE).as = 'slab';
    }
    const c = topHalf - 1.1;
    for (const [x, z] of [[-c, -c], [c, -c], [-c, 0], [c, 0], [-c, c], [c, c]]) {
      const top = rand() < 0.65 ? 4 : between(0.6, 2.6);
      put(x, z, 0.9, 0.9, height, height + (z === -c ? 4 : top), true); // the back pair holds up the lintel
    }
    put(0, -c, c * 2 + 1.2, 1.1, height + 4, height + 4.7).as = 'slab'; // lintel across the back
    put(0, -c + 1.6, 1.8, 1, height, height + 0.95);        // altar
    // Behind it, whoever the temple was for, and a floor of mosaic before it.
    const [gx, gz] = turn(0, -c + 0.35, rot), [mx, mz] = turn(0, 1.1, rot);
    statue(px + gx, pz + gz, rot, 3, 0.5, { state: rand() < 0.5 ? 'whole' : 'headless', y: datum + height });
    mosaic(px + mx, pz + mz, rot, 4.6, 4.2, datum + height, 'sun');
    for (let t = 0; t < tiers - 1; t++) for (let k = 0; k < 5; k++) { // green has got in on its ledges
      const half = topHalf + (tiers - 1 - t) * inset - 0.9, a = Math.floor(between(0, 3)), u = between(-half, half);
      const [sx, sz] = turn(a === 0 ? u : (a === 1 ? half : -half), a === 0 ? -half : u, rot);
      look(px + sx, pz + sz, rot, b => b.scrub(0, 0, 0.7), { y: datum + (t + 1) * tierHeight, clear: 2.5 });
    }
    // Carvings: on the altar's top, and on the base's sides, either side of the stairs.
    const [ax, az] = turn(0, -c + 1.6, rot);
    spots.push({ x: px + ax, z: pz + az, y: datum + height + 0.96, facing: rot, flat: true });
    const base = blocks[baseBlock];
    for (const along of [-1, 1]) spots.push(...faceSpots(base, datum, true, along * (topHalf + (tiers - 1) * inset) * 0.55));
  }

  function tower(x: number, z: number, height: number, width: number) {
    const base = ground(x, z), rot = between(0, 3);
    for (let i = 0; i < 4; i++) {
      const w = width * (1 - i * 0.13);
      blocks.push({ x, z, rot, w, d: w, y0: base + (i ? height * i / 4 : -5), y1: base + height * (i + 1) / 4, ivy: i < 2 ? 0.8 : 0 });
      // Ledges between its storeys, and slits of windows.
      look(x, z, rot, b => {
        if (i < 3) for (const s of [-1, 1]) b.box(0, -0.3, s * w / 2, w + 0.4, 0.3, 0.4, OLD_PALE, false).box(s * w / 2, -0.3, 0, 0.4, 0.3, w + 0.4, OLD_PALE, false);
        if (i) for (const s of [-1, 1]) b.box(0, -height / 8 - 0.7, s * (w / 2 + 0.02), 0.5, 1.4, 0.06, DARK, false).box(s * (w / 2 + 0.02), -height / 8 - 0.7, 0, 0.06, 1.4, 0.5, DARK, false);
      }, { y: base + height * (i + 1) / 4 });
    }
    const [ox, oz] = turn(width * 0.18, 0, rot); // one broken corner still reaching up
    blocks.push({ x: x + ox, z: z + oz, rot, w: width * 0.24, d: width * 0.5, y0: base + height, y1: base + height * 1.16, rough: true });
    spots.push(...faceSpots(blocks[blocks.length - 5], base, true));
  }

  function column(x: number, z: number) {
    const base = ground(x, z), w = between(0.8, 1.2);
    blocks.push({ x, z, rot: 0, w, d: w, y0: base - 2, y1: base + between(0.8, 6), round: true });
  }

  function wall(x: number, z: number, rot: number) {
    const half = Math.ceil(between(2, 5.5)), [ox, oz] = turn(half, 0, rot);
    run(x - ox, z - oz, x + ox, z + oz, 0.9, 0.4, 3.8, 0);
  }

  function gateway(x: number, z: number, rot: number) {
    const base = ground(x, z), h = between(4, 5.5);
    for (const side of [-1, 1]) {
      const [ox, oz] = turn(side * 2, 0, rot);
      blocks.push({ x: x + ox, z: z + oz, rot, w: 1.2, d: 1.2, y0: base - 3, y1: base + h });
      spots.push(...faceSpots(blocks[blocks.length - 1], base, false));
    }
    blocks.push({ x, z, rot, w: 5.8, d: 1.3, y0: base + h, y1: base + h + 0.9, as: 'slab' });
    // The place's name over it, in their letters.
    const crowned = rand() < 0.6, [dx, dz] = turn(between(-1, 1), -4, rot);
    look(x, z, rot, b => pieces.overGate(b, name, 5.8, 0.9, 1.3, crowned), { y: base + h });
    look(x + dx, z + dz, rot + between(-0.5, 0.5), b => pieces.fallenDoor(b), { clear: 3 });
  }

  // A run of wall from (x0, z0) to (x1, z1), in pieces: each its own height
  // between low and high, not far from the last one's, some fallen to nothing,
  // with rubble at the foot of the broken ones. Gives the pieces left.
  function run(x0: number, z0: number, x1: number, z1: number, thick: number, low: number, high: number, missing = 0.15): Stone[] {
    const length = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(length / 2)), laid: Stone[] = [];
    const rot = Math.atan2(-(z1 - z0), x1 - x0); // local +x along the run, as turn() has it
    let left = rand();
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      left = Math.abs(left + between(-0.45, 0.45));
      if (left > 1) left = 2 - left;
      if (rand() < missing) { rubble(x, z, 2 + rand() * 3, 1.5); left *= 0.5; continue; }
      const base = ground(x, z), h = low + (high - low) * left;
      laid.push({ x, z, rot, w: length / n + 0.02, d: thick, y0: base - 2, y1: base + h, rough: true, ivy: 0.22 });
      spots.push(...faceSpots(laid[laid.length - 1], base, false));
      blocks.push(laid[laid.length - 1]);
      if (h < high * 0.6 && rand() < 0.5) rubble(x, z, 1 + rand() * 3, 1.8);
    }
    return laid;
  }

  // Fallen stones: small, low, at any angle, half sunk in the ground.
  function rubble(x: number, z: number, count: number, spread: number) {
    for (let i = 0; i < count; i++) {
      const a = between(0, Math.PI * 2), r = spread * Math.sqrt(rand());
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, base = ground(px, pz);
      const big = rand() < 0.15;
      blocks.push({
        x: px, z: pz, rot: between(0, Math.PI), w: between(0.3, big ? 1.4 : 0.8), d: between(0.25, big ? 0.9 : 0.6),
        y0: base - 0.3, y1: base + between(0.1, big ? 0.6 : 0.4), as: 'rubble',
      });
    }
  }

  // A column drum fallen and lying upright in the grass.
  function drum(x: number, z: number) {
    const base = ground(x, z), w = between(0.8, 1.1);
    blocks.push({ x, z, rot: 0, w, d: w, y0: base - 0.3, y1: base + between(0.3, 0.7), round: true });
  }

  return { blocks, spots, looks, between, pick, pyramid, tower, column, wall, gateway, run, rubble, drum, hidden, look, tree, scrub, heap, statue, fallen, pave, mosaic, painted, finish, randomName };
}
// Who the statues and tombs are of. They mean nothing to anyone now.
const NAMES = ['Ilvane', 'Marcovar', 'Ennodis', 'Kallisto', 'Basilan', 'Nicaphor', 'Severa', 'Theonis', 'Aurelin', 'Varsane', 'Orimbe', 'Iustane', 'Sethan', 'Monthar', 'Euphrane', 'Doriskos'];

// Building in a site's own coordinates: from its middle, turned by facing, so
// that local +z is towards the gate.
function squared(cx: number, cz: number, facing: number, ground: Ground, { blocks, spots, run }: ReturnType<typeof stonework>) {
  const at = (x: number, z: number) => { const [wx, wz] = turn(x, z, facing); return [cx + wx, cz + wz] as const; };
  const level = (x: number, z: number) => ground(...at(x, z));
  // The highest ground under a square.
  const highest = (x: number, z: number, half: number) =>
    Math.max(...[-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => level(x + i * half, z + j * half))));
  const put = (x: number, z: number, w: number, d: number, y0: number, y1: number, round = false, spin = 0): Stone => {
    const [wx, wz] = at(x, z), b: Stone = { x: wx, z: wz, rot: facing + spin, w, d, y0, y1, round };
    blocks.push(b);
    return b;
  };
  const side = (x0: number, z0: number, x1: number, z1: number, thick: number, low: number, high: number, missing?: number) =>
    run(...at(x0, z0), ...at(x1, z1), thick, low, high, missing);
  // Spots on the faces of a block that look towards (x, z).
  const spotsTowards = (b: Block, base: number, x: number, z: number) => {
    const [px, pz] = at(x, z);
    spots.push(...faceSpots(b, base, true).filter(s => (px - s.x) * Math.sin(s.facing) + (pz - s.z) * Math.cos(s.facing) > 0.5));
  };
  // A flight down from the edge of a raised floor until it meets the ground:
  // from (x, z), in the direction (dx, dz).
  const steps = (x: number, z: number, dx: number, dz: number, width: number, floor: number) => {
    for (let i = 1; i < 20; i++) {
      const d = (i - 0.5) * TREAD_DEPTH, sx = x + dx * d, sz = z + dz * d, y = floor - i * TREAD_RISE, base = level(sx, sz);
      if (y <= base) break;
      put(sx, sz, dx ? TREAD_DEPTH + 0.02 : width, dx ? width : TREAD_DEPTH + 0.02, base - 2, y).as = 'slab';
    }
  };
  return { at, level, highest, put, side, spotsTowards, steps };
}

function layOut(kind: RuinKind, cx: number, cz: number, rand: () => number, ground: Ground, name: string): Layout {
  return { temple: templeLayout, town: townLayout, fortress: fortressLayout, tombs: tombsLayout, villa: villaLayout, workshops: workshopsLayout }[kind](cx, cz, rand, ground, name);
}

// A stepped pyramid with a paved processional way, and about it a tower,
// chapels with a statue in each, a sacred pool, columns and walls, with trees
// grown up among them.
function templeLayout(cx: number, cz: number, rand: () => number, ground: Ground, name: string): Layout {
  const kit = stonework(rand, ground, name), { between, pick, pyramid, tower, column, wall, gateway, rubble, tree, scrub, heap, statue, fallen, pave, painted, finish, look } = kit;
  const facing = between(0, Math.PI * 2);
  const heart = { tiers: 4 + Math.floor(rand() * 2), h: 2.5, top: 4, inset: 3 };
  pyramid(cx, cz, facing, heart.tiers, heart.h, heart.top, heart.inset);
  const raised = 1; // the altar's carving, the first, is read from the top
  const clear = heart.top + heart.tiers * heart.inset * 1.45 + 5; // keep the rest off the pyramid and its stairs

  // Rolls a spot around the pyramid that isn't straight in front of the stairs,
  // with room for something r across its middle.
  const spread = clear + 16, taken: { x: number; z: number; r: number }[] = [];
  const spot = (min: number, max: number, r: number) => {
    let x = 0, z = 0;
    for (let tries = 0; tries < 60; tries++) {
      const a = between(0, Math.PI * 2), d = between(min, max);
      x = Math.sin(a) * d; z = Math.cos(a) * d;
      if (Math.abs(x) < 6 + r && z > 0) continue;
      if (!taken.some(t => Math.hypot(t.x - x, t.z - z) < t.r + r)) break;
    }
    taken.push({ x, z, r });
    const [wx, wz] = turn(x, z, facing);
    return [cx + wx, cz + wz] as const;
  };
  tower(...spot(clear + 4, spread, 4.5), between(16, 24), between(5, 6.5));

  // Chapels, open towards the pyramid or the way in, with someone in stone at the back of each.
  for (let i = 0; i < 3; i++) {
    const [x, z] = spot(clear + 3, spread - 2, 6), rot = facing + Math.round((Math.atan2(cx - x, cz - z) - facing) / (Math.PI / 2)) * Math.PI / 2;
    const { at, side, level } = squared(x, z, rot, ground, kit), hex = pick(PLASTER), tall = between(3.4, 4.6);
    painted([...side(-3.2, -3, 3.2, -3, 0.8, tall * 0.75, tall, 0), ...side(-3.2, -2.6, -3.2, 3, 0.8, 1.2, tall, 0.1), ...side(3.2, 3, 3.2, -2.6, 0.8, 1.2, tall, 0.1)], x, z, hex);
    statue(...at(0, -1.7), rot, 2.6, 0.9);
    for (const s of [-1, 1]) if (rand() < 0.6) column(...at(s * 1.9, 3.6)); else fallen(...at(s * 1.9, 3.6), rot + between(-0.7, 0.7), between(2.4, 3.6), 0.38);
    pave(...at(0, 0.6), rot, 5.4, 4.6, 0.15);
    look(...at(1.9, -1.9), rot, (b, h) => pieces.jars(b, 3, 0.5, h), { clear: 1.6 });
    if (rand() < 0.5) scrub(...at(-1.9, 1.4), 0.6);
    if (level(0, 3) > level(0, -3) + 2) rubble(...at(0, 5), 3, 1.5);
  }
  // The pool, sunk in a rim you can sit on.
  {
    const [x, z] = spot(clear + 3, spread - 2, 6.5), rot = facing + Math.PI / 2 * Math.floor(rand() * 2), { put, highest, at } = squared(x, z, rot, ground, kit), rim = highest(0, 0, 4) + 0.35;
    for (const s of [-1, 1]) { put(0, s * 2.8, 10.6, 0.7, rim - 4, rim).as = 'slab'; put(s * 4.95, 0, 0.7, 4.9, rim - 4, rim).as = 'slab'; }
    put(0, 0, 9.2, 4.9, rim - 4, rim - 0.16).tint = POOL;
    look(x, z, rot, b => pieces.lilies(b, 4.2, 2.1, 0, 26), { y: rim - 0.15 });
    for (const s of [-1, 1]) statue(...at(s * 6.4, 0), rot + s * Math.PI / 2, 2.4, 0.7);
  }
  for (let i = 0; i < 4; i++) wall(...spot(clear, spread, 4), facing + Math.round(rand() * 3) * Math.PI / 2);
  for (let i = 0; i < 7; i++) column(...spot(clear, spread, 1.5));
  for (let i = 0; i < 3; i++) fallen(...spot(clear, spread, 3), between(0, 6.28), between(3.5, 6), 0.5);
  for (let i = 0; i < 6; i++) tree(...spot(clear, spread + 2, 3.2), between(0.6, 1.15));
  for (let i = 0; i < 4; i++) heap(...spot(clear, spread, 2), between(1, 2));
  for (let i = 0; i < 6; i++) scrub(...spot(clear, spread, 0.8), between(0.6, 1));

  // A processional way up to the stairs, between columns and statues by turns.
  const foot = heart.top + heart.tiers * heart.h / TREAD_RISE * TREAD_DEPTH, { at } = squared(cx, cz, facing, ground, kit);
  for (let i = 0; i < 4; i++) for (const side of [-1, 1]) {
    if (i % 2) statue(...at(side * 5, clear + i * 6), facing - side * Math.PI / 2, 3, 1.4);
    else if (rand() < 0.2) fallen(...at(side * 5, clear + i * 6), facing + side * between(1, 2), 4.5);
    else column(...at(side * 5, clear + i * 6));
  }
  pave(...at(0, (foot + clear + 27) / 2), facing, 6, clear + 27 - foot, 0.35);
  const [gx, gz] = at(0, clear + 25);
  gateway(gx, gz, facing);
  return finish({ x: gx, z: gz }, (s, i) => i < raised || inReach(s, ground));
}


// A walled town: houses along a grid of paved streets, some with a roof over part
// of them still and paint on their walls, a forum with a colonnade, statue,
// fountain and well, a long hall behind it, and stones everywhere. Rows of
// lots, square to the way in, each a house or a gap; local +z is towards the
// gate.
function townLayout(cx: number, cz: number, rand: () => number, ground: Ground, name: string): Layout {
  const kit = stonework(rand, ground, name), { spots, between, pick, column, gateway, rubble, drum, hidden, look, tree, scrub, heap, statue, fallen, pave, mosaic, painted, finish } = kit;
  const facing = townFacing(rand), { at, level, highest, put, side } = squared(cx, cz, facing, ground, kit);

  type Door = 'n' | 's' | 'e' | 'w';
  // What was left behind in a house, off to one side of its middle.
  const furnish = (x: number, z: number, w: number, d: number) => {
    const corner = (s: number, e: number) => at(x + s * (w / 2 - 1.1), z + e * (d / 2 - 1.1));
    if (rand() < 0.6) look(...corner(-1, pick([-1, 1])), facing, (b, h) => pieces.jars(b, 3, 0.45, h), { clear: 1.5 });
    if (rand() < 0.4) { const [tx, tz] = corner(1, pick([-1, 1])), rot = facing + Math.PI / 2; hidden(tx, tz, rot, 1.9, 0.95, 0.8); look(tx, tz, rot, b => pieces.table(b), { clear: 1.4 }); }
  };
  // A house: four walls, a door on the street side, maybe a room divided off.
  // How much is left of it varies house to house.
  function house(x: number, z: number, w: number, d: number, door: Door) {
    const kept = rand(), low = 0.2, high = 0.7 + kept * 3, missing = 0.35 - kept * 0.25, t = 0.6;
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, mid = at(x, z), hex = pick(PLASTER);
    if (kept > 0.62) { standingHouse(x, z, w, d, door, hex); return; }
    // Each wall, with a gap for the door in the middle of its own side.
    const wallWithDoor = (ax: number, az: number, bx: number, bz: number, hasDoor: boolean): Stone[] => {
      if (!hasDoor) return side(ax, az, bx, bz, t, low, high, missing);
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
      return [...side(ax, az, mx - ux * 0.7, mz - uz * 0.7, t, low, high, missing), ...side(mx + ux * 0.7, mz + uz * 0.7, bx, bz, t, low, high, missing)];
    };
    painted([...wallWithDoor(x0, z1, x1, z1, door === 's'), ...wallWithDoor(x0, z0, x1, z0, door === 'n'), ...wallWithDoor(x0, z0, x0, z1, door === 'w'), ...wallWithDoor(x1, z0, x1, z1, door === 'e')], ...mid, hex);
    if (w > 6.5 && rand() < 0.6) { const px = x + between(-1, 1); wallWithDoor(px, z0, px, z1, true); }
    rubble(...mid, Math.round(3 + (1 - kept) * 8), Math.min(w, d) / 2);
    look(...mid, facing, b => b.tiles(0, 0, w * 0.7, d * 0.7, 16));
    if (rand() < 0.35) tree(...at(x + between(-0.6, 0.6), z + between(-0.6, 0.6)), between(0.5, 0.75)); else if (rand() < 0.5) furnish(x, z, w, d);
    if (rand() < 0.6) scrub(...at(x + between(-1.5, 1.5), z + between(-1.5, 1.5)), between(0.5, 0.8));
  }
  // One whose walls still stand to the eaves but at the corner where it fell in,
  // and hold up what's left of the roof. Its ridge runs along z.
  function standingHouse(x: number, z: number, w: number, d: number, door: Door, hex: string) {
    const EAVES = 2.9, T = 0.55, floor = highest(x, z, Math.min(w, d) / 2 - 0.4), eaves = floor + EAVES, rise = w * 0.24;
    const cornerX = pick([-1, 1]) * w / 2, cornerZ = pick([-1, 1]) * d / 2, hole = Math.min(w, d) * between(0.5, 0.75), walls: Stone[] = [];
    const down = (lx: number, lz: number) => Math.hypot(lx - cornerX, lz - cornerZ);
    ([['s', 0, d / 2 - T / 2, w, 0], ['n', 0, -d / 2 + T / 2, w, 0], ['w', -w / 2 + T / 2, 0, d - 2 * T, 1], ['e', w / 2 - T / 2, 0, d - 2 * T, 1]] as const).forEach(([which, ox, oz, long, turned]) => {
      const n = 4, wide = (long - 1.4) / n; // two pieces either side of a doorway's width
      for (let i = 0; i <= n; i++) {
        const isMiddle = i === 2, u = isMiddle ? 0 : (i < 2 ? -1 : 1) * (0.7 + wide * (i === 0 || i === 4 ? 1.5 : 0.5)), lx = ox + (turned ? 0 : u), lz = oz + (turned ? u : 0);
        const base = level(x + lx, z + lz), far = down(lx, lz), top = far < hole ? base + 0.4 + Math.max(0, far / hole - 0.25) * 2.4 : eaves, isWhole = top === eaves;
        const lay = (y0: number, y1: number) => { const s = put(x + lx, z + lz, turned ? T : isMiddle ? 1.42 : wide + 0.02, turned ? (isMiddle ? 1.42 : wide + 0.02) : T, y0, y1); s.rough = !isWhole; walls.push(s); return s; };
        if (!isMiddle) { const s = lay(base - 2, top); spots.push(...faceSpots(s, base, true)); continue; }
        if (which === door) { if (isWhole) lay(floor + 2.2, top); continue; }
        lay(base - 2, Math.min(top, floor + 1.1)); // a window, or the wall under one
        if (isWhole) lay(floor + 2.2, top);
      }
    });
    painted(walls, ...at(x, z), hex);
    look(...at(x, z), facing, b => {
      pieces.gabled(b, w + 0.5, d + 0.5, rise, (px, pz) => down(px, pz) > hole + 0.5);
      for (const s of [-1, 1]) if (Math.sign(cornerZ) !== s) b.posed([0, 0, s * (d / 2 - T / 2)], [0, 0, 0], () => pieces.gableEnd(b, w, rise));
    }, { y: eaves });
    look(...at(x + cornerX * 0.45, z + cornerZ * 0.45), facing, b => b.tiles(0, 0, 2.6, 2.6, 20));
    heap(...at(x + cornerX * 0.72, z + cornerZ * 0.72), 1.1, 0.5);
    if (rand() < 0.4) mosaic(...at(x, z), facing, w - 2.4, d - 2.4, floor + 0.02, pick<Design>(['star', 'sun', 'sea']));
    else furnish(x, z, w, d);
  }

  // Lots: a grid of blocks of houses with streets between, 2 lots to a block.
  const LOT = 8, BLOCK = 2 * LOT, STREET = 4, STEP = BLOCK + STREET, N = 2; // blocks each side of the main street
  const forum = { x0: -STEP / 2 - LOT, x1: STEP / 2 + LOT, z0: -STEP - LOT, z1: -STREET / 2 };
  for (let bi = -N; bi < N; bi++) for (let bj = -N; bj < N; bj++) {
    // Blocks centred either side of the main street (x = 0) and the cross street (z = 0).
    const bx = (bi + 0.5) * STEP, bz = (bj + 0.5) * STEP;
    const edge = Math.max(Math.abs(bi + 0.5), Math.abs(bj + 0.5)) > 1;
    if (edge && rand() < 0.2) { // gone back to grass
      rubble(...at(bx, bz), 6, BLOCK / 2);
      for (let i = 0; i < 3; i++) tree(...at(bx + between(-6, 6), bz + between(-6, 6)), between(0.7, 1.1));
      continue;
    }
    for (const lx of [-1, 1]) for (const lz of [-1, 1]) {
      const x = bx + lx * LOT / 2, z = bz + lz * LOT / 2;
      if (x > forum.x0 && x < forum.x1 && z > forum.z0 - LOT && z < forum.z1 + 1) continue; // the forum and hall
      if (rand() < 0.2) { heap(...at(x, z), between(1.2, 2)); scrub(...at(x + between(-3, 3), z + between(-3, 3)), 0.9); continue; }
      const w = between(5, LOT - 1), d = between(5, LOT - 1);
      // Doors face the nearer street.
      const toX = Math.abs(x - Math.round(x / STEP) * STEP), toZ = Math.abs(z - Math.round(z / STEP) * STEP);
      const door = toX < toZ ? (x > Math.round(x / STEP) * STEP ? 'w' : 'e') : (z > Math.round(z / STEP) * STEP ? 'n' : 's');
      house(x + lx * (LOT - w) / 2 * rand(), z + lz * (LOT - d) / 2 * rand(), w, d, door);
    }
  }

  // The streets, worn and gapped: the main one in from the gate, and the one across it.
  pave(...at(0, (TOWN_WALL + 1 + forum.z1) / 2), facing, STREET - 0.4, TOWN_WALL + 1 - forum.z1, 0.3);
  for (const s of [-1, 1]) pave(...at(s * 20, 0), facing + Math.PI / 2, STREET - 0.6, 34, 0.5);
  // A shop or two, their counters on the street.
  for (const s of [-1, 1]) for (const z of [8, 17, 27]) {
    if (rand() < 0.45) continue;
    const [x, sz] = at(s * 2.6, z + between(-1, 1)), rot = facing + Math.PI / 2, long = between(2, 2.8);
    hidden(x, sz, rot, long, 0.9, 1);
    look(x, sz, rot, b => pieces.counter(b, long), { clear: 1.3 });
  }

  // The forum: an open square, paved, colonnaded on three sides, with a statue on
  // a tall plinth, a fountain and a well.
  const fz = (forum.z0 + forum.z1) / 2;
  pave(...at(0, fz), facing, forum.x1 - forum.x0 - 5, forum.z1 - forum.z0 - 4, 0.35);
  // A row of columns, `from` and on by (dx, dz), those still whole all of a height and bearing a lintel.
  const colonnade = (x: number, z: number, dx: number, dz: number, n: number, share: number) => {
    const ys = Array.from({ length: n }, (_, i) => level(x + dx * i, z + dz * i)), top = Math.max(...ys) + 4.6, whole = ys.map(() => rand() < share);
    ys.forEach((y, i) => {
      const px = x + dx * i, pz = z + dz * i;
      if (whole[i]) put(px, pz, 0.95, 0.95, y - 2, top, true);
      else if (rand() < 0.4) put(px, pz, 0.95, 0.95, y - 2, y + between(0.8, 3), true);
      else if (rand() < 0.4) fallen(...at(px, pz), facing + Math.atan2(dx, dz) + Math.PI / 2 + between(-0.6, 0.6), between(2.5, 4), 0.45);
      else drum(...at(px + between(-1.5, 1.5), pz + between(-1, 1)));
      if (whole[i] && whole[i + 1]) put(px + dx / 2, pz + dz / 2, Math.abs(dx) + 1, Math.abs(dz) + 1, top, top + 0.6).as = 'slab';
    });
  };
  const across = Math.floor((forum.x1 - forum.x0 - 3) / 3.2);
  colonnade(forum.x0 + 1.5, forum.z0 + 1.5, 3.2, 0, across + 1, 0.6);
  for (const sx of [forum.x0 + 1.5, forum.x1 - 1.5]) colonnade(sx, forum.z0 + 4.7, 0, 3.2, Math.floor((forum.z1 - forum.z0 - 5.7) / 3.2) + 1, 0.55);
  {
    const s = pick([-1, 1]);
    statue(...at(s * between(0, 2), fz), facing, 3.8, 2.3, { state: rand() < 0.5 ? 'whole' : 'headless' });
    const [wx, wz] = at(s * between(6, 9), fz + between(-2, 2)), [bx, bz] = at(-s * between(7, 9), fz + between(-2, 2)), rim = ground(bx, bz);
    hidden(wx, wz, 0, 1.9, 1.9, 0.8, true).as = undefined;
    hidden(bx, bz, 0, 5, 5, 0.64, true);
    hidden(bx, bz, 0, 1.1, 1.1, 1.9, true);
    look(bx, bz, facing, b => pieces.basin(b, 2.5), { y: rim });
    for (const e of [-1, 1]) { const [sx, sz] = at(e * 5, forum.z1 - 1.6); hidden(sx, sz, facing, 2.2, 0.65, 0.58); look(sx, sz, facing, b => pieces.bench(b), { clear: 1 }); }
    tree(...at(-s * 12, fz + between(-4, 4)), between(0.8, 1.1));
  }
  // The hall behind it: long, its walls the tallest left in the town, and two
  // rows of columns inside.
  const hall = { x0: forum.x0 + 2, x1: forum.x1 - 2, z0: forum.z0 - 13, z1: forum.z0 - 1 };
  painted([
    ...side(hall.x0, hall.z0, hall.x1, hall.z0, 1, 1.5, 6, 0.1), ...side(hall.x0, hall.z0, hall.x0, hall.z1, 1, 1, 5, 0.2), ...side(hall.x1, hall.z0, hall.x1, hall.z1, 1, 1, 5, 0.2),
    ...side(hall.x0, hall.z1, -2, hall.z1, 1, 0.5, 4, 0.3), ...side(2, hall.z1, hall.x1, hall.z1, 1, 0.5, 4, 0.3),
  ], ...at(0, (hall.z0 + hall.z1) / 2), PLASTER[0]);
  for (const z of [hall.z0 + 4, hall.z1 - 4]) for (let x = hall.x0 + 4; x < hall.x1 - 2; x += 4) {
    if (rand() < 0.65) column(...at(x, z)); else if (rand() < 0.5) fallen(...at(x, z), facing + between(1.2, 1.9), between(2.5, 4), 0.45); else drum(...at(x + between(-1, 1), z + between(-1, 1)));
  }
  // Where whoever sat in judgement sat, someone of stone does still.
  {
    const s = pick([-1, 1]), x = s * (hall.x1 - 2.8), z = (hall.z0 + hall.z1) / 2;
    statue(...at(x, z), facing - s * Math.PI / 2, 3.4, 1.1);
    const floor = highest(-s * 1, z, 2.4);
    if (floor - level(-s, z) < 0.3) mosaic(...at(-s, z), facing, 6.4, 4, floor + 0.03, 'sea'); else pave(...at(-s, z), facing, 8, 4, 0.2);
    tree(...at(-s * (hall.x1 - 4), z + between(-1, 1)), between(0.8, 1.1));
  }

  // The town wall, mostly fallen, and its gate on the main street.
  const R = TOWN_WALL;
  side(-R, -R, R, -R, 1.4, 0.4, 4, 0.45);
  side(-R, -R, -R, R, 1.4, 0.4, 4, 0.45);
  side(R, -R, R, R, 1.4, 0.4, 4, 0.45);
  side(-R, R, -3.2, R, 1.4, 0.4, 4, 0.45);
  side(3.2, R, R, R, 1.4, 0.4, 4, 0.45);
  const [gx, gz] = at(0, R);
  gateway(gx, gz, facing);

  // Stones strewn about, thinning out beyond the walls.
  for (let i = 0; i < 40; i++) {
    const a = between(0, Math.PI * 2), r = R * Math.sqrt(between(0.1, 1.6));
    rubble(cx + Math.cos(a) * r, cz + Math.sin(a) * r, 1 + Math.floor(rand() * 3), 2);
  }
  // Trees along the inside of the wall, and ruts of green.
  for (let i = 0; i < 9; i++) {
    const s = pick([-1, 1]), u = between(-R + 4, R - 4), v = s * (R - between(1.8, 2.6));
    if (Math.abs(u) > 5) tree(...(i % 2 ? at(u, v) : at(v, u)), between(0.6, 0.95));
    scrub(...at(between(-R, R), between(-R, R)), between(0.5, 0.9));
  }
  return finish({ x: gx, z: gz }, s => inReach(s, ground));
}

// A fortress: a thick curtain wall you can walk along the top of, a tower at
// each corner (one of them down), a gatehouse, a breach in the back wall, and
// inside a tall keep, barracks along both sides, a shrine and a well. Stairs
// go up to the wall on either side of the yard, so the breach cuts off no
// part of it. Local +z is towards the gate.
function fortressLayout(cx: number, cz: number, rand: () => number, ground: Ground, name: string): Layout {
  const kit = stonework(rand, ground, name), { blocks, spots, between, pick, column, rubble, hidden, look, tree, scrub, heap, statue, fallen, pave, painted, finish } = kit;
  const facing = townFacing(rand);
  const { at, level, highest, put, side, spotsTowards } = squared(cx, cz, facing, ground, kit);

  const W = FORT_WALL, THICK = 3, WALK = 6.5, TOWER = 9, PIECE = 2;
  const breachSide = rand() < 0.5 ? -1 : 1, breach = breachSide * between(5, 13);

  // Corner towers: solid as high as the wall, with a roofless room on top that
  // the wall-walk passes through.
  const cornerTop = (sx: number, sz: number) => highest(sx * W, sz * W, TOWER / 2) + WALK;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * W, z = sz * W, third = TOWER / 3;
    if (sz < 0 && sx === breachSide) { // fallen: a stump in a heap of its own stones
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const px = x + i * third, pz = z + j * third, base = level(px, pz);
        put(px, pz, third, third, base - 5, base + between(0.8, 4.5)).rough = true;
      }
      for (const e of [-1, 1]) heap(...at(x - sx * between(6, 7), z + e * between(1, 5)), 1.6, 0.9);
      for (let i = 0; i < 5; i++) rubble(...at(x + between(-8, 8), z + between(-8, 8)), 9, 3);
      continue;
    }
    const top = cornerTop(sx, sz), left = between(3, 9), n = 5, w = TOWER / n;
    const foot = put(x, z, TOWER, TOWER, level(x, z) - 6, top);
    foot.ivy = 0.7;
    spotsTowards(foot, level(x - sx * TOWER / 2, z - sz * TOWER / 2), 0, 0);
    look(...at(x, z), facing, b => { for (const e of [-1, 1]) b.box(0, -0.4, e * TOWER / 2, TOWER + 0.4, 0.35, 0.4, OLD_PALE, false).box(e * TOWER / 2, -0.4, 0, 0.4, 0.35, TOWER + 0.4, OLD_PALE, false); }, { y: top });
    const high = between(0, Math.PI * 2); // the side that's kept most
    for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) {
      const along = (i - 2) * w, out = TOWER / 2 - 0.5;
      const [ox, oz] = [[along, out], [along, -out], [out, along], [-out, along]][k];
      const isDoor = i === 2 && (k < 2 ? Math.sign(oz) === -sz : Math.sign(ox) === -sx);
      if (isDoor) continue;
      const h = left * (0.65 + 0.35 * Math.cos(Math.atan2(ox, oz) - high)) * between(0.8, 1.1);
      const b = put(x + ox, z + oz, k < 2 ? w + 0.02 : 1, k < 2 ? 1 : w + 0.02, top - 0.1, top + h);
      b.rough = true;
      spotsTowards(b, top, x, z);
    }
  }

  // The curtain wall between two corners. Its top climbs evenly from one tower
  // to the other, over any hump between them, never by more than a step.
  function curtain(ax: number, az: number, bx: number, bz: number): (along: number) => number {
    const length = 2 * W - TOWER, n = Math.ceil(length / PIECE), across = az === bz; // runs along x
    const from = cornerTop(ax, az), to = cornerTop(bx, bz);
    const place = (i: number) => -length / 2 + (i + 0.5) * length / n;
    const spot = (s: number) => across ? [s, az * W] as const : [ax * W, s] as const;
    const tops = Array.from({ length: n }, (_, i) =>
      Math.max(from + (to - from) * (i + 0.5) / n, level(...spot(place(i))) + 4));
    for (let i = 1; i < n; i++) tops[i] = Math.max(tops[i], tops[i - 1] - 0.5);
    for (let i = n - 2; i >= 0; i--) tops[i] = Math.max(tops[i], tops[i + 1] - 0.5);
    for (let i = 0; i < n; i++) {
      const s = place(i), [x, z] = spot(s), base = level(x, z), w = length / n + 0.02;
      if (across && az > 0 && Math.abs(s) < 8) continue; // the gatehouse
      let top = tops[i];
      if (across && az < 0) {
        const off = Math.abs(s - breach);
        if (off < 3.5) { rubble(...at(x, z), 7, 3.5); continue; }
        if (off < 7.5) top = base + (off - 3) * between(0.7, 1.4);
      }
      const b = put(x, z, across ? w : THICK, across ? THICK : w, base - 4, top);
      b.ivy = 0.3;
      b.rough = top !== tops[i];
      spotsTowards(b, base, 0, 0);
      // What's left of the battlements, along the outer edge.
      if (top === tops[i] && rand() < 0.6) {
        const out = THICK / 2 - 0.3;
        put(across ? x : x + ax * out, across ? z + az * out : z, across ? 1.2 : 0.6, across ? 0.6 : 1.2, top - 0.1, top + between(0.4, 1.3));
      }
    }
    return s => tops[Math.max(0, Math.min(n - 1, Math.floor((s + length / 2) / length * n)))];
  }
  curtain(-1, 1, 1, 1);
  curtain(-1, -1, 1, -1);
  for (const sx of [-1, 1]) {
    const topAt = curtain(sx, -1, sx, 1);
    // Stairs up to it, along its inner face, down towards the gate.
    const x = sx * (W - THICK / 2 - 0.9), z0 = between(-6, 6), top = topAt(z0), LANDING = 1.6;
    put(x, z0 - (TREAD_DEPTH + LANDING) / 2, 1.8, LANDING + 0.02, level(x, z0 - LANDING / 2) - 2, top); // room to turn onto the wall
    for (let i = 0; i < 30; i++) {
      const z = z0 + i * TREAD_DEPTH, y = top - i * TREAD_RISE, base = level(x, z);
      if (y <= base) break;
      put(x, z, 1.8, TREAD_DEPTH + 0.02, base - 2, y).as = 'slab';
    }
  }
  for (let i = 0; i < 2; i++) tree(...at(breach + between(-6, 6), -W + (i ? 5 : -4.5)), between(0.8, 1.2));

  // The gatehouse: two towers with the way in between them, and the room over it.
  const gateBase = highest(0, W, 4), gateTop = gateBase + WALK + 3;
  for (const s of [-1, 1]) {
    const x = s * 5.4, base = level(x, W);
    const b = put(x, W, 6, 7, base - 5, gateTop + between(-1, 1));
    b.ivy = 0.4;
    spotsTowards(b, level(s * 2.4, W), 0, W);
    for (let i = 0; i < 3; i++) put(x + (i - 1) * 2.2, W + 3, 1.2, 0.8, gateTop - 2, gateTop + between(1, 2.6));
    look(...at(x, W + 3.6), facing, d => pieces.emblem(d, 1.25), { y: gateBase + 6.6 });
    statue(...at(s * 5.4, W + 5.6), facing, 3.6, 1.3);
  }
  const arch = put(0, W, 5, 4.5, gateBase + 4.4, gateBase + WALK + between(0, 2));
  look(arch.x, arch.z, facing, b => pieces.overGate(b, name, 4.8, 1.2, 4.5, false), { y: gateBase + 4.7 });
  look(...at(between(-1, 1), W - 7), facing + between(-0.5, 0.5), b => pieces.fallenDoor(b), { clear: 3 });
  pave(...at(0, 11), facing, 4.6, 46, 0.3);

  // The keep: four high walls round a room, highest at one corner, with stairs
  // up to what's left of the upper floor, which looks out over the back wall.
  {
    const kz = -14, HALF = 6.5, T = 1.5, n = 7, w = 2 * HALF / n;
    const datum = highest(0, kz, HALF), floor = datum + 5.5, tall = [rand() < 0.5 ? -1 : 1, rand() < 0.5 ? -1 : 1];
    for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) {
      const along = (i - 3) * w, out = HALF - T / 2;
      const [x, z] = [[along, out], [along, -out], [out, along], [-out, along]][k];
      const nearTall = 1 - Math.hypot(x - tall[0] * HALF, z - tall[1] * HALF) / (HALF * 2.9);
      let top = datum + 7.5 + 11 * nearTall * between(0.85, 1.1);
      if (k === 1 && Math.abs(i - 3) < 2) top = floor + between(0.5, 1); // the view out
      const base = level(x, kz + z), bw = k < 2 ? w + 0.02 : T, bd = k < 2 ? T : w + 0.02;
      const isDoor = k === 0 && i === 3;
      const b = put(x, kz + z, bw, bd, isDoor ? datum + 3 : base - 4, top);
      b.rough = true;
      if (isDoor) continue;
      painted([b], ...at(0, kz), PLASTER[0]);
      b.ivy = 0.3;
      spotsTowards(b, base, 0, kz);
      if (k === 0) spotsTowards(b, base, x, W);
      if (z < -2) spotsTowards(b, floor, 0, kz);
    }
    const IN = HALF - T;
    put(0, kz - IN + 1.5, IN * 2, 3, floor - 0.5, floor).as = 'slab';
    kit.mosaic(...at(0, kz - IN + 1.5), facing, IN * 2 - 0.6, 2.6, floor, 'star');
    look(...at(0, kz + HALF + 0.05), facing, b => pieces.emblem(b, 0.8), { y: datum + 4.5 });
    for (const x of [-1.6, 1.6]) put(x, kz - IN + 2.5, 0.9, 0.9, level(x, kz - IN + 2.5) - 2, floor - 0.4, true);
    // The stairs go down the side where the ground is higher, then, if they
    // must, turn along the front wall as far as the door.
    const sx = level(-IN, kz + 2) > level(IN, kz + 2) ? -1 : 1, FLIGHT = 9;
    let y = floor - TREAD_RISE;
    for (let i = 0; i < FLIGHT + 5; i++, y -= TREAD_RISE) {
      const turned = i - FLIGHT; // 0 is the square where they turn
      const x = sx * (turned > 0 ? IN - 1.8 - (turned - 0.5) * TREAD_DEPTH : IN - 0.9);
      const z = kz + (turned >= 0 ? IN - 0.8 : -IN + 3 + (i + 0.5) * TREAD_DEPTH), base = level(x, z);
      if (y <= base) break;
      put(x, z, turned > 0 ? TREAD_DEPTH + 0.02 : 1.8, turned >= 0 ? 1.6 : TREAD_DEPTH + 0.02, base - 2, y).as = 'slab';
    }
    // The table where they ate, or planned.
    { const [tx, tz] = at(-sx * 2.6, kz + 0.6), rot = facing + Math.PI / 2; hidden(tx, tz, rot, 1.9, 0.95, 0.8); look(tx, tz, rot, b => pieces.table(b), { clear: 1.4 }); }
    look(...at(-sx * 3.9, kz + 3), facing, (b, h) => pieces.jars(b, 4, 0.6, h), { clear: 1.8 });
    rubble(...at(-sx * 2, kz + 1), 7, 2);
    rubble(...at(-tall[0] * 8, kz - tall[1] * 8), 12, 3.5);
  }

  // Barracks: a row of rooms down either side of the yard, doors to the middle.
  for (const sx of [-1, 1]) {
    const inner = sx * 14, outer = sx * 20.5, ROOM = 7, z0 = -17.5, kept = between(0.8, 3);
    for (let i = 0; i < 5; i++) {
      const a = z0 + i * ROOM, b = a + ROOM, mid = (a + b) / 2;
      side(outer, a, outer, b, 0.7, 0.3, kept + 0.6, 0.2);
      side(inner, a, inner, mid - 0.8, 0.7, 0.2, kept, 0.25);
      side(inner, mid + 0.8, inner, b, 0.7, 0.2, kept, 0.25);
      side(inner, a, outer, a, 0.6, 0.2, kept, 0.3);
      // A stone bunk along the back, and whatever has come down or grown up since.
      const [bx, bz] = at(outer - sx * 0.95, mid), what = rand();
      hidden(bx, bz, facing, 0.9, 4, 0.5).as = 'slab';
      look(...at((inner + outer) / 2, mid), facing, b => b.tiles(0, 0, 5, 5, 18));
      if (what < 0.35) tree(...at((inner + outer) / 2, mid + between(-1, 1)), between(0.5, 0.75));
      else if (what < 0.7) look(...at((inner + outer) / 2 - sx * 1.6, mid + 2.2), facing, (b, h) => pieces.jars(b, 3, 0.5, h), { clear: 1.6 });
      if (rand() < 0.6) rubble(...at((inner + outer) / 2, mid), 5, 2.5);
    }
    side(inner, z0 + 5 * ROOM, outer, z0 + 5 * ROOM, 0.6, 0.2, kept, 0.3);
  }

  // The yard: whoever they served, and the engines that kept the walls.
  statue(...at(pick([-1, 1]) * 4.6, -2), facing, 3.8, 2.2, { state: rand() < 0.5 ? 'whole' : 'headless' });
  for (const [x, z] of [[-9.5, 3], [10, -4]]) {
    const [bx, bz] = at(x, z), rot = facing + between(-0.6, 0.6);
    hidden(bx, bz, rot, 1.8, 3, 1.4);
    look(bx, bz, rot, b => pieces.ballista(b), { clear: 2 });
  }
  fallen(...at(8, 9), facing + between(0.8, 1.8), 3.5);
  for (let i = 0; i < 7; i++) scrub(...at(between(-12, 12), between(-6, 24)), between(0.5, 0.9));
  tree(...at(pick([-1, 1]) * 11, 22), 1.05);
  for (let i = 0; i < 4; i++) { const a = between(0, Math.PI * 2); tree(...at(Math.sin(a) * 45, Math.cos(a) * 45 * (Math.cos(a) > 0.8 ? -1 : 1)), between(0.7, 1.1)); }

  // A shrine by the gate, to one side of the way in, and a well to the other.
  const hand = rand() < 0.5 ? -1 : 1, sz = 18;
  const altar = put(hand * 8.5, sz, 1.6, 1.1, level(hand * 8.5, sz) - 1, level(hand * 8.5, sz) + 1);
  spots.push({ x: altar.x, z: altar.z, y: altar.y1 + 0.01, facing, flat: true });
  for (const dx of [-2.2, 2.2]) column(...at(hand * 8.5 + dx, sz + 0.5));
  statue(...at(hand * 8.5, sz - 1.7), facing, 2.4, 0.8);
  pave(...at(hand * 8.5, sz + 1), facing, 4.6, 4, 0.1);
  put(-hand * 7, 9, 2, 2, level(-hand * 7, 9) - 1, level(-hand * 7, 9) + 0.8, true);

  // Stones strewn about, inside and out.
  for (let i = 0; i < 34; i++) {
    const a = between(0, Math.PI * 2), r = W * Math.sqrt(between(0.1, 3));
    rubble(cx + Math.cos(a) * r, cz + Math.sin(a) * r, 1 + Math.floor(rand() * 3), 2);
  }
  const [gx, gz] = at(0, W + 4);
  return finish({ x: gx, z: gz }, s => hasRoom(s, blocks));
}

// A burial ground: small tombs of several sorts down both sides of a lane, a
// great round tomb at the head of it that you can go inside, a tall tower tomb,
// rows of grave markers, and burial mounds of earth with sealed doors. Local +z
// is towards the gate at the lane's end.
function tombsLayout(cx: number, cz: number, rand: () => number, ground: Ground, name: string): Layout {
  const kit = stonework(rand, ground, name), { blocks, spots, between, pick, rubble, gateway, look, tree, scrub, statue, pave, painted, finish, randomName } = kit;
  const facing = townFacing(rand);
  const { at, level, highest, put, side, spotsTowards, steps } = squared(cx, cz, facing, ground, kit);
  // The name of whoever lies there, on a face `out` from (x, z), looking the way it does (rot, from the site's own).
  const named = (x: number, z: number, rot: number, out: number, y: number, high = 0.2) => {
    const who = randomName();
    look(...at(x, z), facing + rot, b => b.box(0, -high, out, high * who.length * 0.78 + 0.2, high * 2, 0.1, OLD_PALE, false).posed([0, 0, out + 0.05], [0, 0, 0], () => letters(b, who, high)), { y });
  };
  // Offerings left at the foot of a tomb.
  const offerings = (x: number, z: number) => look(...at(x, z), facing, (b, h) => pieces.jars(b, 3, 0.4, h), { clear: 1.5 });
  const topped = (b: Block, top: Block['top']) => { b.top = top; return b; };
  const mounds: Mound[] = [];
  const taken: { x: number; z: number; r: number }[] = []; // ground already used, off the lane

  // The great tomb: a platform with steps up the front, and on it a thick round
  // wall, broken down at the back, about a chamber with a robbed coffin. The
  // stones overhead close in towards a hole in the middle.
  {
    const kz = -14, HALF = 9.5, R = 7, T = 1.6, n = 16, floor = highest(0, kz, HALF) + 0.9;
    put(0, kz, HALF * 2, HALF * 2, level(0, kz) - 6, floor);
    steps(0, kz + HALF, 0, 1, 5, floor);
    for (const s of [-1, 1]) statue(...at(s * 4.2, kz + HALF - 1.3), facing, 3.2, 1.1, { y: floor });
    kit.mosaic(...at(0, kz), facing, 9.6, 9.6, floor, 'sun', (x, z) => Math.hypot(x, z) < 4.7 && !(Math.abs(x) < 0.7 && Math.abs(z) < 1.35));
    look(...at(0, kz), facing, b => {
      // Urns in niches round the wall, and the emblem over the way in.
      for (let i = 0; i < 9; i++) { const a = (i + 1.5) * 2 * Math.PI / 11 + 0.28; if (b.random() < 0.7) b.posed([Math.sin(a) * (R - T - 0.35), 0, Math.cos(a) * (R - T - 0.35)], [0, a, 0], () => { b.box(0, 0, 0, 0.5, 0.35, 0.45, OLD_PALE, false); jar(b, 0, 0.35, 0, 0.75, pieces.CLAY); }); }
      b.posed([0, 4.4, R + 0.1], [0, 0, 0], () => pieces.emblem(b, 1));
    }, { y: floor });
    const chord = (r: number) => 2 * r * Math.tan(Math.PI / n) + 0.04, broken = Math.PI + between(-1.2, 1.2);
    for (let i = 0; i < n; i++) {
      const a = i * 2 * Math.PI / n;
      const ring = (r: number, d: number, y0: number, y1: number) =>
        put(Math.sin(a) * (r - d / 2), kz + Math.cos(a) * (r - d / 2), chord(r), d, floor + y0, floor + y1, false, a);
      const lost = Math.max(0, Math.cos(a - broken) - 0.3) * between(4, 7), high = 6.2 - lost;
      const b = ring(R, T, i === 0 ? 2.8 : -0.1, high);
      if (i !== 0) { spotsTowards(b, floor, 0, kz); spots.push(...faceSpots(b, floor, false)); painted([b], ...at(0, kz), PLASTER[2]); }
      b.rough = lost > 0;
      if (lost > 0) { if (lost > 2) rubble(...at(Math.sin(a) * (R + 2), kz + Math.cos(a) * (R + 2)), 4, 2); continue; }
      ring(R + 0.25, 0.6, 5.5, 6);                           // a cornice
      if (rand() < 0.85) ring(R - T + 0.2, 1.9, 5.2, 5.9);   // the stones overhead, in two courses
      if (rand() < 0.65) ring(R - T - 1.4, 1.6, 5.8, 6.5);
    }
    put(0, kz, 1.3, 2.6, floor - 0.1, floor + 0.95);
    const [sx, sz] = at(0, kz);
    spots.push({ x: sx, z: sz, y: floor + 0.96, facing, flat: true });
    topped(put(2, kz + 0.4, 2.6, 1.3, floor - 0.02, floor + 0.5, false, Math.PI / 2 + 0.3), 'ridge'); // its lid, thrown off
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      put(x * (HALF - 0.8), kz + z * (HALF - 0.8), 0.9, 0.9, floor - 0.1, floor + (rand() < 0.5 ? 5 : between(0.6, 3)), true);
    }
    taken.push({ x: 0, z: kz, r: 14 });
  }
  const raised = spots.length; // those so far are read from the platform, the rest from the ground

  // A tower tomb: storeys stacked up, a little narrower each time.
  {
    const x = (rand() < 0.5 ? -1 : 1) * between(19, 22), z = between(-16, -8), base = highest(x, z, 2.5), storeys = 4, h = between(3.4, 4);
    put(x, z, 6, 6, base - 5, base + 0.5);
    for (let i = 0; i < storeys; i++) {
      const w = 4.8 - i * 0.4, b = put(x, z, w, w, base + i * h, base + (i + 1) * h);
      put(x, z, w + 0.5, w + 0.5, base + (i + 1) * h - 0.35, base + (i + 1) * h);
      if (i === 0) spots.push(...faceSpots(b, base + 0.45, true));
      // False windows up it.
      if (i) look(...at(x, z), facing, d => { for (let k = 0; k < 4; k++) d.posed([0, 0, 0], [0, k * Math.PI / 2, 0], () => { for (const e of [-0.8, 0.8]) d.box(e, 0.9, w / 2 + 0.03, 0.7, 1.5, 0.08, DARK, false).box(e, 2.4, w / 2 + 0.05, 0.95, 0.2, 0.14, OLD_PALE, false); }); }, { y: base + i * h });
    }
    topped(put(x, z, 3.8, 3.8, base + storeys * h, base + storeys * h + 2.6), 'point');
    taken.push({ x, z, r: 5 });
  }

  // The small tombs along the lane, each looking onto it. s is which side.
  type Small = (x: number, z: number, s: number) => void;
  // Like a little house, with a door onto the lane and a bench inside for the dead.
  const house: Small = (x, z, s) => {
    const H = 2.3, T = 0.5, base = level(x, z) - 3, floor = highest(x, z, H), whole = rand() < 0.6;
    const top = () => floor + (whole ? 2.9 : between(0.5, 2.9));
    spotsTowards(put(x + s * (H - T / 2), z, T, H * 2, base, top()), floor, x, z);
    for (const e of [-1, 1]) {
      const wall = put(x, z + e * (H - T / 2), H * 2, T, base, top());
      spots.push(...faceSpots(wall, floor, false));
      put(x - s * (H - T / 2), z + e * 1.525, T, 1.55, base, top());
    }
    put(x + s * 1.3, z, 0.9, 2, base, floor + 0.45);
    offerings(x - s * (H + 0.7), z + 1.7);
    if (!whole) { rubble(...at(x, z), 7, 3); if (rand() < 0.5) scrub(...at(x, z), 0.7); return; }
    put(x - s * (H - T / 2), z, T, 1.5, floor + 2.3, floor + 2.9);
    topped(put(x, z, H * 2 + 0.5, H * 2 + 0.6, floor + 2.9, floor + 4.3), 'ridge').tint = TILE;
    look(...at(x, z), facing + Math.PI / 2, b => { for (const e of [-1, 1]) b.posed([0, 0, e * (H - 0.25)], [0, 0, 0], () => pieces.gableEnd(b, H * 2, 1.25)); }, { y: floor + 2.9 });
    named(x, z, -s * Math.PI / 2, H + 0.02, floor + 2.6);
  };
  // A tall shaft on steps, with a pointed cap.
  const pillar: Small = (x, z, s) => {
    const base = highest(x, z, 1.5), h = between(4, 6);
    put(x, z, 3, 3, base - 3, base + 0.5);
    put(x, z, 2.4, 2.4, base - 3, base + 1);
    const shaft = put(x, z, 1.6, 1.6, base - 3, base + h);
    spots.push(...faceSpots(shaft, base + 0.4, true));
    named(x, z, -s * Math.PI / 2, 0.82, base + h - 0.7, 0.17);
    if (rand() < 0.3) { rubble(...at(x, z), 6, 3); return; } // its cap has come down
    put(x, z, 2, 2, base + h, base + h + 0.3);
    topped(put(x, z, 1.8, 1.8, base + h + 0.3, base + h + 2), 'point');
  };
  // Round, on a square foot, with a false door.
  const drum: Small = (x, z, s) => {
    const base = highest(x, z, 2.3);
    put(x, z, 4.6, 4.6, base - 3, base + 0.5);
    put(x, z, 4, 4, base, base + 3, true);
    spotsTowards(put(x - s * 1.95, z, 0.6, 1.7, base, base + 2.5), base + 0.45, x - s * 6, z);
    put(x, z, 4.4, 4.4, base + 3, base + 3.35, true);
    if (rand() < 0.7) topped(put(x, z, 4.1, 4.1, base + 3.35, base + 4.8, true), 'point');
    offerings(x - s * 2.7, z - 1.2);
  };
  // A stone coffin raised on a step, its lid like a roof.
  const coffin: Small = (x, z, s) => {
    const base = highest(x, z, 1.6);
    named(x, z, -s * Math.PI / 2, 0.68, base + 1.05);
    statue(...at(x + s * 2.7, z), facing - s * Math.PI / 2, 2.3, 0.6); // someone standing over it
    put(x, z, 2.6, 3.8, base - 3, base + 0.5);
    put(x, z, 1.3, 2.6, base, base + 1.5);
    topped(put(x, z, 2.8, 1.5, base + 1.5, base + 2, false, Math.PI / 2), 'ridge');
  };
  // Only the foot of the walls left.
  const fallen: Small = (x, z) => {
    const H = 2.2;
    for (const e of [-1, 1]) {
      side(x - H, z + e * H, x + H, z + e * H, 0.6, 0.2, 1.4, 0.3);
      side(x + e * H, z - H, x + e * H, z + H, 0.6, 0.2, 1.4, 0.4);
    }
    rubble(...at(x, z), 9, 3);
  };
  // At least two you can go into, and one of each of the rest.
  const sorts: Small[] = [house, house, pillar, drum, coffin, fallen, rand() < 0.5 ? house : pillar, rand() < 0.5 ? drum : coffin];
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const [sort] = sorts.splice(Math.floor(rand() * sorts.length), 1);
    sort(s * between(7, 7.8), 6.5 + i * 7, s);
  }

  // The lane, paved, with trees between the tombs.
  pave(...at(0, 16.5), facing, 4.4, 41, 0.35);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) if (rand() < 0.75) tree(...at(s * between(11.6, 12.6), 10 + i * 7), between(0.6, 0.95));

  // The gate, with a little of the wall either side of it.
  const [gx, gz] = at(0, TOMBS_GATE);
  gateway(gx, gz, facing);
  side(-15, TOMBS_GATE, -3.2, TOMBS_GATE, 0.9, 0.3, 1.8, 0.4);
  side(3.2, TOMBS_GATE, 15, TOMBS_GATE, 0.9, 0.3, 1.8, 0.4);

  // Free ground off the lane for something r across its middle, or null.
  const room = (r: number) => {
    for (let i = 0; i < 40; i++) {
      const a = between(0, Math.PI * 2), d = between(14, 40 - r * 0.5), x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (Math.abs(x) < 11 + r && z > -2) continue;
      if (taken.some(t => Math.hypot(t.x - x, t.z - z) < t.r + r + 1)) continue;
      taken.push({ x, z, r });
      return { x, z };
    }
    return null;
  };
  // Mounds of earth, each with a stone front and a sealed door, looking in
  // towards the lane.
  for (let i = 0; i < 6; i++) {
    const r = between(5, 7.5), spot = room(r);
    if (!spot) continue;
    const [wx, wz] = at(spot.x, spot.z), mound = { x: wx, z: wz, r, h: r * between(0.3, 0.38) };
    mounds.push(mound);
    const a = Math.atan2(-spot.x, 8 - spot.z), out = r * 0.7; // the way it looks
    const place = (across: number, d: number, w: number, deep: number, y0: number, y1: number) =>
      put(spot.x + Math.sin(a) * d + Math.cos(a) * across, spot.z + Math.cos(a) * d - Math.sin(a) * across, w, deep, y0, y1, false, a);
    const [fx, fz] = at(spot.x + Math.sin(a) * (out + 0.5), spot.z + Math.cos(a) * (out + 0.5)), base = ground(fx, fz) + moundHeight(mound, fx, fz);
    spotsTowards(place(0, out - 1, 1.6, 2, base - 2, base + 2.1), base, spot.x + Math.sin(a) * 30, spot.z + Math.cos(a) * 30);
    for (const s of [-1, 1]) place(s * 1.1, out - 0.9, 0.6, 2.5, base - 2, base + 2.1);
    place(0, out - 0.9, 3.1, 2.6, base + 2.1, base + 2.6);
  }
  // Grave markers in rough rows, leaning about, some fallen.
  for (let i = 0; i < 4; i++) {
    const spot = room(4);
    if (!spot) continue;
    for (let j = -1; j <= 1; j++) for (let k = -2; k <= 2; k++) {
      if (rand() < 0.25) continue;
      const x = spot.x + k * 1.6 + between(-0.2, 0.2), z = spot.z + j * 2.3 + between(-0.25, 0.25), base = level(x, z), spin = between(-0.25, 0.25);
      if (rand() < 0.2) put(x, z, 0.6, 1.1, base - 0.3, base + 0.15, false, spin);
      else put(x, z, between(0.5, 0.75), 0.2, base - 0.5, base + between(0.5, 1.2), false, spin);
    }
  }
  for (let i = 0; i < 20; i++) {
    const a = between(0, Math.PI * 2), r = TOMBS_GATE * Math.sqrt(between(0.1, 1.6));
    rubble(cx + Math.cos(a) * r, cz + Math.sin(a) * r, 1 + Math.floor(rand() * 2), 2);
  }
  // Those who mourn them, and what's grown up on ground nothing else has taken.
  for (let i = 0; i < 7; i++) {
    const spot = room(i < 3 ? 1.6 : 2.6);
    if (!spot) continue;
    if (i < 3) statue(...at(spot.x, spot.z), facing + Math.atan2(-spot.x, 8 - spot.z), 2.8, pick([0.8, 2]));
    else tree(...at(spot.x, spot.z), between(0.7, 1.1));
  }
  return finish({ x: gx, z: gz }, (s, i) => i < raised || inReach(s, ground, mounds), mounds);
}

// Whether a carving can be read standing on the ground. On the low side of
// something built level on a slope, it would be over your head, and on the high
// side half buried.
const inReach = (s: Spot, ground: Ground, mounds: Mound[] = []) => [0.8, 1.2].every(d => {
  const x = s.x + Math.sin(s.facing) * d, z = s.z + Math.cos(s.facing) * d;
  const up = s.y - ground(x, z) - Math.max(0, ...mounds.map(m => moundHeight(m, x, z)));
  return up < 1.95 && up > (s.flat ? 0 : 0.6);
});

// Whether there's room for someone to stand before a carving.
const hasRoom = (s: Spot, blocks: Block[]) => s.flat || [0.8, 1.2].every(d => {
  const x = s.x + Math.sin(s.facing) * d, z = s.z + Math.cos(s.facing) * d;
  return !blocks.some(b => {
    if (b.y1 < s.y - PANEL_HEIGHT + 0.45 || b.y0 > s.y + 0.4) return false;
    const [lx, lz] = turn(x - b.x, z - b.z, -b.rot);
    return Math.abs(lx) <= b.w / 2 + 0.35 && Math.abs(lz) <= b.d / 2 + 0.35;
  });
});

const POOL = '#46564d';

// A country house. Rooms stand round a colonnaded court with a pool; at the
// back is a raised dining hall, rounded at its far end, with a mosaic floor,
// and at each corner a square pavilion, some with their tiled roofs on. To one
// side is a walled garden, with a pavilion to climb to, and to the other a
// bathhouse and a store of great jars. Local +z is towards the gate.
function villaLayout(cx: number, cz: number, rand: () => number, ground: Ground, name: string): Layout {
  const kit = stonework(rand, ground, name), { blocks, spots, between, pick, rubble, gateway, hidden, look, tree, scrub, statue, pave, mosaic, painted, finish } = kit;
  const facing = townFacing(rand);
  const { at, level, highest, put, side, spotsTowards, steps } = squared(cx, cz, facing, ground, kit);
  const colored = (b: Block, tint: string, top?: Block['top']) => { b.tint = tint; if (top) b.top = top; return b; };
  // A straight wall with doorways at the given distances along it.
  const wall = (x0: number, z0: number, x1: number, z1: number, doors: number[], low: number, high: number, missing = 0.15, thick = 0.6): Stone[] => {
    const length = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / length, uz = (z1 - z0) / length, DOOR = 0.8, laid: Stone[] = [];
    let from = 0;
    for (const door of [...doors, length + DOOR]) {
      const to = door - DOOR;
      if (to - from > 0.3) laid.push(...side(x0 + ux * from, z0 + uz * from, x0 + ux * to, z0 + uz * to, thick, low, high, missing));
      from = door + DOOR;
    }
    return laid;
  };
  // Roof tiles come down in a heap.
  const tiles = (x: number, z: number, count: number, spread: number) => {
    const n = blocks.length;
    rubble(...at(x, z), count, spread);
    for (const b of blocks.slice(n)) if (rand() < 0.8) b.tint = TILE;
    look(...at(x, z), facing, b => b.tiles(0, 0, spread * 1.8, spread * 1.8, count * 3));
  };

  const H = -16, OUT = 16, IN = 10, COLONNADE = 7, kept = between(1.8, 3.6); // the house's middle, and half its size, its court's, and the colonnade's

  // The dining hall first: its carvings are read from its own raised floor.
  {
    const back = H - OUT, front = H - IN, R = 5, n = 7;
    const floor = Math.max(highest(0, (back + front) / 2, R), highest(0, back - 2, 3)) + 0.3, deep = level(0, back) - 5;
    put(0, (back + front) / 2, R * 2, front - back, deep, floor);
    put(0, back, R * 2, R * 2, deep, floor, true);
    steps(0, front, 0, 1, 6, floor);
    const broken = between(0, Math.PI), wallOf = (b: Stone) => { b.rough = true; b.ivy = 0.4; painted([b], ...at(0, back + 1.5), PLASTER[0]); spotsTowards(b, floor, 0, back + 1.5); };
    for (let k = 0; k < n; k++) {
      const a = Math.PI / 2 + (k + 0.5) * Math.PI / n, r = R - 0.35;
      wallOf(put(Math.sin(a) * r, back + Math.cos(a) * r, 2 * R * Math.tan(Math.PI / n / 2) + 0.04, 0.7, deep, floor + 5.8 - 3.5 * Math.abs(Math.sin((a - broken) / 2)) * between(0.6, 1), false, a));
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) wallOf(put(s * (R - 0.35), back + 1 + i * 2, 0.7, 2.02, deep, floor + between(2.2, 5.5)));
      put(s * 2.4, front - 0.6, 0.8, 0.8, floor - 0.1, floor + 4, true);
    }
    if (rand() < 0.6) put(0, front - 0.6, 6, 0.9, floor + 4, floor + 4.6).as = 'slab';
    // Its mosaic: rings about a star, following the rounded end.
    const middle = back + 0.6;
    mosaic(...at(0, middle), facing, 8.6, 9.2, floor, 'star', (x, z) => middle + z < front - 1.2 && (middle + z > back || Math.hypot(x, middle + z - back) < 4));
  }
  const raised = spots.length;

  // Corner pavilions: square rooms, entered from the rooms beside them.
  const surely = Math.floor(rand() * 4);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], corner) => {
    const x = sx * 13, z = H + sz * 13, HALF = 3, T = 0.6, floor = highest(x, z, HALF), whole = corner === surely || rand() < 0.35, hex = PLASTER[corner];
    if (whole && floor - level(x, z) < 0.35) mosaic(...at(x, z), facing, 4.4, 4.4, floor + 0.02, pick<Design>(['sun', 'sea']));
    else if (rand() < 0.5) look(...at(x + sx * 1.6, z + sz * 1.6), facing, (b, h) => pieces.jars(b, 3, 0.5, h), { clear: 1.6 });
    if (!whole && rand() < 0.5) scrub(...at(x, z), 0.7);
    for (let k = 0; k < 4; k++) for (const i of [-1, 0, 1]) {
      const along = i * 1.9, out = HALF - T / 2, w = i ? 2.22 : 1.62;
      const [ox, oz] = [[along, out], [along, -out], [out, along], [-out, along]][k];
      const isDoor = i === 0 && k < 2 && Math.sign(oz) === -sz;
      if (isDoor && !whole) continue;
      const top = floor + (whole ? 4.4 : between(0.5, 3.6));
      const b = put(x + ox, z + oz, k < 2 ? w : T, k < 2 ? T : w, isDoor ? floor + 2.4 : level(x + ox, z + oz) - 3, top);
      b.rough = !whole;
      painted([b], ...at(x, z), hex);
      if (!isDoor) spots.push(...faceSpots(b, level(x + ox, z + oz), true));
    }
    if (whole) colored(put(x, z, 7.2, 7.2, floor + 4.4, floor + 6.8), TILE, 'point');
    else tiles(x, z, 9, 3);
  });

  // The ranges of rooms between them. Doors give onto the court, and passages
  // lead out at the front and to either side.
  for (const s of [-1, 1]) {
    const front = at(s * 6, H + 13), back = at(s * 7.5, H - 13), rooms = at(s * 13, H), ends = pick(PLASTER), sides = pick(PLASTER);
    painted([
      ...wall(s * 1.6, H + OUT, s * IN, H + OUT, [], 0.8, kept + 0.8),       // the front, either side of the way in
      ...wall(s * 1.6, H + IN, s * IN, H + IN, [4.2], 0.3, kept),
      ...wall(s * 1.6, H + IN, s * 1.6, H + OUT, [], 0.5, kept + 0.5),
    ], ...front, ends);
    painted([
      ...wall(s * 5, H - OUT, s * IN, H - OUT, [], 0.6, kept + 0.6),         // the back, either side of the hall
      ...wall(s * 5, H - IN, s * IN, H - IN, [2.5], 0.3, kept),
    ], ...back, ends);
    painted([
      ...wall(s * OUT, H - IN, s * OUT, H + IN, [IN], 0.6, kept + 0.6),      // the sides, three rooms each
      ...wall(s * IN, H - IN, s * IN, H + IN, [3.3, IN, 16.7], 0.3, kept),
    ], ...rooms, sides);
    for (const dz of [-3.4, 3.4]) wall(s * IN, H + dz, s * OUT, H + dz, [], 0.2, kept, 0.3);
    look(...at(s * 14.6, H - 1.8), facing, (b, h) => pieces.jars(b, 4, 0.6, h), { clear: 1.8 });
    pave(...at(s * 13, H), facing, 5, 6, 0.2);
    for (const dz of [-6.5, 6.5]) if (rand() < 0.7) tiles(s * 13, H + dz, 7, 2.2);
    if (rand() < 0.7) tiles(s * 6, H + 13, 7, 2.2);
  }

  // The court: a walk all round it under a colonnade, and a pool, gone green.
  {
    const top = highest(0, H, COLONNADE) + 3.2, gap = 2.8, ring: [number, number][] = [];
    for (let i = 0; i < 5; i++) ring.push([-COLONNADE + i * gap, -COLONNADE]);
    for (let i = 0; i < 5; i++) ring.push([COLONNADE, -COLONNADE + i * gap]);
    for (let i = 0; i < 5; i++) ring.push([COLONNADE - i * gap, COLONNADE]);
    for (let i = 0; i < 5; i++) ring.push([-COLONNADE, COLONNADE - i * gap]);
    const standing = ring.map(() => rand() < 0.7);
    ring.forEach(([x, z], i) => {
      const base = level(x, H + z), next = (i + 1) % ring.length, [nx, nz] = ring[next];
      put(x, H + z, 1, 1, base - 1, base + 0.2).as = 'slab';
      put(x, H + z, 0.65, 0.65, base - 1, standing[i] ? top : base + between(0.4, 2.4), true);
      if (standing[i] && standing[next]) put((x + nx) / 2, H + (z + nz) / 2, Math.abs(nx - x) + 0.7, Math.abs(nz - z) + 0.7, top, top + 0.45).as = 'slab';
    });
    for (const s of [-1, 1]) { pave(...at(s * 8.4, H), facing, 1.9, 19, 0.2); pave(...at(0, H + s * 8.4), facing + Math.PI / 2, 1.9, 14, 0.2); }
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (rand() < 0.6) scrub(...at(x * 5, H + z * 4.6), 0.8);
    const rim = highest(0, H, 3) + 0.4;
    for (const s of [-1, 1]) {
      put(0, H + s * 2.3, 6.4, 0.5, rim - 3, rim).as = 'slab';
      put(s * 2.95, H, 0.5, 4.2, rim - 3, rim).as = 'slab';
    }
    colored(put(0, H, 5.5, 4.2, rim - 3, rim - 0.12), POOL);
    look(...at(0, H), facing, b => pieces.lilies(b, 2.4, 1.8, 0, 14, 0.7), { y: rim - 0.11 });
    statue(...at(0, H), facing, 2, 0.7, { y: rim - 0.12 }); // standing in the water
  }

  // The garden: walled, with a gate at the front, a pergola leading from the
  // house to a pavilion raised on a terrace, beds edged with stone, and statues.
  const g = rand() < 0.5 ? -1 : 1;
  {
    const near = g * (OUT + 0.6), far = g * 39, z0 = H - 13, z1 = H + 13;
    wall(near, z0, far, z0, [], 0.8, 2.3, 0.2, 0.7);
    wall(near, z1, far, z1, [11], 0.8, 2.3, 0.2, 0.7);
    wall(far, z0, far, z1, [], 0.8, 2.3, 0.2, 0.7);
    for (let i = 0; i < 4; i++) {
      const x = g * (19 + i * 2.8), top = highest(x, H, 1.6) + 2.6, whole = rand() < 0.75;
      for (const s of [-1, 1]) put(x, H + s * 1.5, 0.45, 0.45, level(x, H + s * 1.5) - 1, whole ? top : top - between(0.6, 2));
      if (whole) put(x, H, 0.35, 3.8, top, top + 0.25).as = 'slab';
      if (whole) look(...at(x, H), facing, b => { for (let k = 0; k < 6; k++) b.creeper(b.random(-0.2, 0.2), 0.2, b.random(-1.9, 1.9), b.random(0.6, 1.5)); }, { y: top });
    }
    for (const [x, z] of [[18.5, -10.5], [27, 10.5], [37, -10.5], [37, 10]]) tree(...at(g * x, H + z), between(0.55, 0.8)); // the orchard, gone wild
    pave(...at(g * 24, H), facing + Math.PI / 2, 2, 14, 0.3);
    const px = g * 34.5, HALF = 3.2, floor = highest(px, H, HALF) + 2, whole = rand() < 0.7;
    const terrace = put(px, H, HALF * 2, HALF * 2, level(px, H) - 4, floor);
    spots.push(...faceSpots(terrace, level(px, H), true));
    steps(px - g * HALF, H, -g, 0, 2.6, floor);
    for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
      if ((x === 0 && z === 0) || (x === -g && z === 0)) continue; // the middle, and the head of the steps
      put(px + x * 2.7, H + z * 2.7, 0.6, 0.6, floor - 0.1, floor + (whole ? 2.8 : between(0.5, 2.8)), true);
    }
    if (whole) {
      put(px, H, 6.4, 6.4, floor + 2.8, floor + 3.1).as = 'slab';
      colored(put(px, H, 6.9, 6.9, floor + 3.1, floor + 5), TILE, 'point');
    } else tiles(px, H, 8, 4);
    for (const s of [-1, 1]) for (const [x, w] of [[22, 7], [32, 8]]) {
      const bz = H + s * 8, bx = g * x;
      for (const e of [-1, 1]) {
        side(bx - w / 2, bz + e * 2, bx + w / 2, bz + e * 2, 0.3, 0.15, 0.35, 0.2);
        side(bx + e * w / 2, bz - 2, bx + e * w / 2, bz + 2, 0.3, 0.15, 0.35, 0.2);
      }
      for (const e of [-1, 1]) scrub(...at(bx + e * w * 0.32, bz + between(-0.8, 0.8)), between(0.5, 0.8));
      if (rand() < 0.3) { rubble(...at(bx, bz), 4, 1.5); continue; }
      statue(...at(bx, bz), facing + (s > 0 ? Math.PI : 0), 3.4, 1.95);
    }
  }

  // The bathhouse: a round hot room with a bath in it, and beside it a room
  // whose floor stood on rows of little brick pillars, for the heat to go under.
  const o = -g;
  {
    const x = o * 27, z = H - 6, R = 4.2, n = 12, broken = between(0, Math.PI * 2), high = highest(x, z, R);
    for (let i = 1; i < n; i++) {
      const a = i * 2 * Math.PI / n, sx = x + Math.sin(a) * R, sz = z + Math.cos(a) * R, base = level(sx, sz);
      const b = put(sx, sz, 2 * (R + 0.35) * Math.tan(Math.PI / n) + 0.04, 0.7, base - 3, high + 3 + 1.6 * Math.cos(a - broken) * between(0.8, 1.2), false, a);
      b.rough = true;
      b.ivy = 0.35;
      painted([b], ...at(x, z), PLASTER[2]);
      spots.push(...faceSpots(b, base, false));
    }
    put(x, z, 4.2, 4.2, high - 3, high + 0.45, true);
    colored(put(x, z, 3.5, 3.5, high - 3, high + 0.5, true), POOL);
    look(...at(x, z), facing, b => pieces.lilies(b, 1.5, 1.5, 0, 9), { y: high + 0.51 });
    const z0 = H + 1, z1 = H + 10, HALF = 5;
    painted([...wall(x - HALF, z0, x + HALF, z0, [HALF], 0.4, 2.6), ...wall(x - HALF, z1, x + HALF, z1, [HALF], 0.4, 2.6), ...[-1, 1].flatMap(s => wall(x + s * HALF, z0, x + s * HALF, z1, [], 0.4, 2.6))], ...at(x, (z0 + z1) / 2), PLASTER[1]);
    for (let i = -3; i <= 3; i++) for (let j = 0; j < 6; j++) {
      const bx = x + i * 1.2, bz = z0 + 1.4 + j * 1.2, base = level(bx, bz), floored = i * o > 0 && rand() < 0.75;
      if (i === 0 || (!floored && rand() < 0.2)) continue; // a way left down the middle
      colored(put(bx, bz, 0.4, 0.4, base - 0.5, base + (floored ? 0.45 : between(0.2, 0.5))), BRICK);
      if (floored) colored(put(bx, bz, 1.18, 1.18, base + 0.42, base + 0.56), '#b3a78c');
    }
  }
  // The store, with its rows of jars set in the ground.
  {
    const x = o * 23, z0 = 3, z1 = 12, HALF = 7;
    wall(x - HALF, z0, x + HALF, z0, [], 0.3, 2.4);
    wall(x - HALF, z1, x + HALF, z1, [], 0.3, 2.4);
    wall(x - HALF, z0, x - HALF, z1, o > 0 ? [4.5] : [], 0.3, 2.4);
    wall(x + HALF, z0, x + HALF, z1, o > 0 ? [] : [4.5], 0.3, 2.4);
    for (let i = -3; i <= 3; i++) for (const j of [-1, 1]) {
      const bx = x + i * 1.6, bz = (z0 + z1) / 2 + j * 2.2, base = level(bx, bz); // with room to walk round them
      if (rand() < 0.25) { const n = blocks.length; rubble(...at(bx, bz), 3, 0.7); for (const b of blocks.slice(n)) b.tint = TILE; continue; }
      const [jx, jz] = at(bx, bz);
      hidden(jx, jz, 0, 1.15, 1.15, 1, true);
      look(jx, jz, 0, b => jar(b, 0, -0.45, 0, 1.7 * b.random(0.9, 1.1), pieces.CLAY));
    }
  }

  // The drive, between low posts, and the gate.
  const [gx, gz] = at(0, VILLA_GATE);
  gateway(gx, gz, facing);
  pave(...at(0, 17), facing, 4.2, 36, 0.4);
  for (const s of [-1, 1]) {
    for (const z of [9.5, 19.5, 28]) if (rand() < 0.8) tree(...at(s * 7.6, z), between(0.75, 1));
    if (rand() < 0.6) { const [bx, bz] = at(s * 4.6, 14.5), rot = facing + Math.PI / 2; hidden(bx, bz, rot, 2.2, 0.65, 0.58); look(bx, bz, rot, b => pieces.bench(b), { clear: 1 }); }
    side(s * 3.2, VILLA_GATE, s * 17, VILLA_GATE, 0.8, 0.4, 1.7, 0.3);
    for (let z = 7; z < VILLA_GATE - 3; z += 5) {
      if (rand() < 0.25) { rubble(...at(s * 4, z), 3, 1); continue; }
      const base = level(s * 4, z);
      put(s * 4, z, 0.7, 0.7, base - 1, base + 1.1);
      put(s * 4, z, 0.85, 0.85, base + 1.1, base + 1.6).top = 'point';
    }
  }
  for (let i = 0; i < 22; i++) {
    const a = between(0, Math.PI * 2), r = 34 * Math.sqrt(between(0.1, 1.6));
    rubble(cx + Math.cos(a) * r, cz + Math.sin(a) * r, 1 + Math.floor(rand() * 2), 2);
  }
  return finish({ x: gx, z: gz }, (s, i) => (i < raised || inReach(s, ground)) && hasRoom(s, blocks));
}

const SOOT = '#24201d', SLAG = ['#37322f', '#423a35', '#2e2c2e', '#4d3f36'], SHERDS = [TILE, '#a3755a', '#7f5341', '#8d7a63'];
const DYES = [POOL, '#6d4a2f', '#5c3540']; // what's settled in the vats

// Workshops: a yard with two long sheds down one side and a row of domed
// kilns down the other, one at least broken open. At the back is a furnace
// with a tall brick chimney. Round about are heaps of black slag and broken
// pots, a fallen chimney, and dye vats fed by an aqueduct. Local +z is towards
// the gate.
function workshopsLayout(cx: number, cz: number, rand: () => number, ground: Ground, name: string): Layout {
  const kit = stonework(rand, ground, name), { blocks, spots, between, rubble, gateway, hidden, look, tree, scrub, statue, pave, finish } = kit;
  const facing = townFacing(rand);
  const { at, level, highest, put, side } = squared(cx, cz, facing, ground, kit);
  const colored = (b: Block, tint: string, top?: Block['top']) => { b.tint = tint; if (top) b.top = top; return b; };
  const pick = (from: string[]) => from[Math.floor(rand() * from.length)];
  const s = rand() < 0.5 ? -1 : 1, o = -s; // the sheds' side and the kilns'

  // A heap of loose stuff you can scramble up, each piece as tall as the heap is there.
  const heap = (x: number, z: number, r: number, h: number, size: number, tints: string[]) => {
    for (let i = 0; i < r * r * 2 / size; i++) {
      const a = between(0, Math.PI * 2), d = r * Math.sqrt(rand()), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, base = level(px, pz);
      const b = put(px, pz, size * between(0.7, 1.5), size * between(0.6, 1.2), base - 0.4, base + 0.1 + h * (1 - (d / r) ** 2) + between(0, 0.2), false, between(0, Math.PI));
      b.as = 'rubble';
      colored(b, pick(tints));
    }
  };

  // The sheds: five bays each, gabled at the ends, open to the yard in the
  // middle. Two rows of posts held the roof, which is still on a bay or two.
  const shed = (x: number, z0: number, contents: (bx: number, bz: number, floor: number) => void) => {
    const HALF = 5, BAY = 5.2, BAYS = 5, EAVES = 3.6, kept = between(0.8, 2.6);
    const whole = Math.floor(rand() * BAYS), roofed = Array.from({ length: BAYS }, (_, i) => i === whole || rand() < 0.2);
    const floors = roofed.map((_, i) => highest(x, z0 + (i + 0.5) * BAY, HALF * 0.8));
    roofed.forEach((has, i) => {
      const z = z0 + (i + 0.5) * BAY, floor = floors[i];
      for (const k of [-1, 1]) {
        if (i === 2 && k === -s) continue; // the way in from the yard
        if (has) {
          const b = put(x + k * HALF, z, 0.7, BAY + 0.02, level(x + k * HALF, z) - 2.5, floor + EAVES);
          spots.push(...faceSpots(b, level(x + k * HALF, z), true));
        } else side(x + k * HALF, z - BAY / 2, x + k * HALF, z + BAY / 2, 0.7, 0.4, kept + 0.8, 0.15);
      }
      if (has) colored(put(x, z, BAY + 0.3, HALF * 2 + 1.6, floor + EAVES, floor + EAVES + 2.4, false, Math.PI / 2), TILE, 'ridge');
      else if (rand() < 0.6) { const n = blocks.length; rubble(...at(x + between(-2, 2), z), 7, 2.5); for (const b of blocks.slice(n)) if (rand() < 0.8) b.tint = TILE; }
      for (const k of [-1, 1]) contents(x + k * 3.5, z, floor);
    });
    for (let i = 1; i < BAYS; i++) for (const k of [-1, 1]) {
      const px = x + k * 1.9, pz = z0 + i * BAY, under = roofed[i - 1] || roofed[i], floor = roofed[i] ? floors[i] : floors[i - 1];
      put(px, pz, 0.55, 0.55, level(px, pz) - 1, under ? floor + EAVES + 0.02 : level(px, pz) + between(0.4, 3.4));
    }
    // The gable ends, with a wide doorway.
    for (const end of [0, BAYS]) {
      const z = z0 + end * BAY, floor = floors[end ? BAYS - 1 : 0], stands = roofed[end ? BAYS - 1 : 0] || rand() < 0.5;
      for (const k of [-1, 1]) for (const [dx, high] of [[4.1, 4], [2.3, 4.9]]) {
        const b = put(x + k * dx, z, 1.82, 0.7, level(x + k * dx, z) - 2.5, stands ? floor + high : level(x + k * dx, z) + between(0.5, 3));
        b.rough = true;
        b.ivy = 0.4;
        spots.push(...faceSpots(b, level(x + k * dx, z), false));
      }
      if (stands) put(x, z, 3, 0.7, floor + 3.1, floor + 5.7);
    }
  };
  // In one, stone benches and grindstones; in the other, what was made, in rows.
  shed(s * 15, -23, (bx, bz, floor) => {
    const base = level(bx, bz), top = Math.min(floor, base + 0.3) + 0.6;
    if (rand() < 0.45) {
      put(bx, bz, 1, 2.4, base - 0.5, top);
      // What was being carved there: a head, or a statue's feet.
      look(...at(bx, bz), facing, b => { if (b.random() < 0.6) b.rock(0, 0.3, 0.4, 0.3, 0.36, 0.32, OLD_PALE, 0.05, 2); else b.set(0, 0, 0.3, b.random(0, 6), () => effigy(b, 1.7, b.random() < 0.5 ? 'headless' : 'shins')); }, { y: top, clear: 1.2 });
    } else if (rand() < 0.5) put(bx, bz, 1.2, 1.2, base - 0.5, base + 0.4, true);
  });
  shed(s * 28, -21, (bx, bz) => {
    for (const dz of [-1.5, -0.5, 0.5, 1.5]) {
      if (rand() >= 0.45) continue;
      const [jx, jz] = at(bx, bz + dz), tall = between(0.8, 1.35), hex = pick(SHERDS);
      hidden(jx, jz, 0, 0.6, 0.6, tall * 0.8, true);
      look(jx, jz, 0, b => jar(b, 0, 0, 0, tall, hex), { clear: 1 });
    }
  });

  // The kilns: brick domes, black at the mouth. Broken ones are a ring of
  // wall round a floor of ash, open at the mouth.
  const broken = Math.floor(rand() * 4);
  [-21, -12, -3, 6].forEach((z, i) => {
    const x = o * 14, R = 3, base = highest(x, z, R), low = level(x, z) - 3, mouth = x - o * R;
    if (i === broken || rand() < 0.3) {
      const n = 10, high = between(0, Math.PI * 2);
      for (let k = 0; k < n; k++) {
        const a = -o * Math.PI / 2 + k * 2 * Math.PI / n; // k = 0 is the mouth
        if (k === 0) continue;
        const px = x + Math.sin(a) * R, pz = z + Math.cos(a) * R;
        colored(put(px, pz, 2 * (R + 0.3) * Math.tan(Math.PI / n) + 0.04, 0.6, low, base + 1.6 + 1.2 * Math.cos(a - high) * between(0.7, 1.2), false, a), BRICK);
      }
      // No more than a step up from outside the mouth, even facing downhill.
      colored(put(x, z, R * 1.7, R * 1.7, low, Math.min(level(x, z) + 0.1, level(mouth - o * 0.5, z) + 0.45), true), SOOT);
      const from = blocks.length;
      rubble(...at(x + o * 1, z), 5, 1.2);
      for (const b of blocks.slice(from)) b.tint = BRICK;
      return;
    }
    const COURSES = 11; // upright to shoulder height, then a dome with a vent on top
    for (let k = 0; k < COURSES; k++) {
      const t = k / COURSES, w = 6.2 * Math.sqrt(1 - t * t);
      colored(put(x, z, w, w, k ? base + 1.2 + 3 * t - 0.1 : low, base + 1.2 + 3 * (k + 1) / COURSES, true), BRICK);
    }
    colored(put(x, z, 1.1, 1.1, base + 4, base + 4.7, true), BRICK);
    colored(put(mouth, z, 0.5, 1.2, low, base + 1.4), SOOT);
    for (const k of [-1, 1]) put(mouth - o * 0.15, z + k * 0.85, 0.8, 0.5, low, base + 1.45);
    put(mouth - o * 0.15, z, 0.8, 2.3, base + 1.4, base + 1.85);
  });

  // The furnace and its chimney, the sign of the place from far off.
  {
    const z = -22, HALF = 3.6, floor = highest(0, z, HALF), top = floor + 3.6, tall = between(13, 17), n = 6;
    const b = put(0, z, HALF * 2, HALF * 2, level(0, z) - 5, top);
    const before = level(0, z + HALF);
    for (const along of [-2.3, 2.3]) for (const p of faceSpots(b, before, true, along)) {
      const y = ground(p.x + Math.sin(p.facing) * 0.5, p.z + Math.cos(p.facing) * 0.5) + PANEL_HEIGHT; // each by the ground before it
      if (y < top - 0.5) spots.push({ ...p, y });
    }
    colored(put(0, z + HALF, 1.7, 0.3, before - 1, before + 1.9), SOOT);
    for (const k of [-1, 1]) put(k * 1.1, z + HALF + 0.1, 0.5, 0.6, before - 1, before + 1.95);
    put(0, z + HALF + 0.1, 2.9, 0.6, before + 1.9, before + 2.5);
    for (let i = 0; i < n; i++) {
      const w = 3.4 - i * 0.24;
      colored(put(0, z, w, w, top + (i ? tall * i / n : -0.1), top + tall * (i + 1) / n), BRICK);
    }
    colored(put(0.55, z - 0.4, 0.9, 1.2, top + tall, top + tall + 1.5), BRICK); // the broken rim
  }

  // Another chimney, lying where it fell: its stump, and lengths of it in a line.
  {
    const x = o * 25, z = -24, along = between(-0.3, 0.3), base = level(x, z);
    const stump = colored(put(x, z, 3.2, 3.2, base - 3, base + between(2, 3)), BRICK);
    spots.push(...faceSpots(stump, base, true));
    for (let i = 0; i < 5; i++) {
      const d = 3.6 + i * 2.5, px = x + o * Math.sin(along) * d, pz = z + Math.cos(along) * d, g = level(px, pz), w = 2.5 - i * 0.22;
      if (i && rand() < 0.2) { const from = blocks.length; rubble(...at(px, pz), 5, 1.3); for (const b of blocks.slice(from)) b.tint = BRICK; continue; }
      colored(put(px, pz, w, 2, g - 0.8, g + w * 0.6, false, o * along + between(-0.12, 0.12)), BRICK);
    }
  }

  heap(o * 27, 0, 6, 2.8, 1, SLAG);
  heap(o * 36, -12, 5, 2.2, 1, SLAG);
  heap(o * 22, 14, 4, 1.3, 0.55, SHERDS);
  for (let i = 0; i < 7; i++) { // pots that came out whole
    const a = between(0, Math.PI * 2), [px, pz] = at(o * 22 + Math.cos(a) * 4.6, 14 + Math.sin(a) * 4.6), tall = between(0.6, 1), hex = pick(SHERDS);
    hidden(px, pz, 0, 0.5, 0.5, tall * 0.8, true);
    look(px, pz, 0, b => jar(b, 0, 0, 0, tall, hex), { clear: 1 });
  }

  // The vats, and the aqueduct that filled them, coming in from the side.
  [9.5, 14, 18.5].forEach((z, i) => {
    const x = s * 14.5, W = 8, D = 3.8, rim = highest(x, z, 2) + 0.5, low = level(x, z) - 3;
    for (const k of [-1, 1]) {
      put(x, z + k * D / 2, W + 0.5, 0.5, low, rim);
      put(x + k * W / 2, z, 0.5, D, low, rim);
    }
    colored(put(x, z, W - 0.4, D - 0.4, low, rim - 0.15), DYES[i]);
  });
  {
    const z = 14, GAP = 4.2, xs = [0, 1, 2, 3, 4].map(i => s * (20.5 + i * GAP)), top = Math.max(...xs.map(x => level(x, z))) + 4.6;
    const standing = xs.map((_, i) => i === 1 || i === 2 || rand() < 0.65);
    xs.forEach((x, i) => {
      const base = level(x, z), b = put(x, z, 1.4, 1.7, base - 2, standing[i] ? top : base + between(0.6, 2.8));
      spots.push(...faceSpots(b, base, true));
      if (!standing[i] || !standing[i + 1]) { if (i < 4) rubble(...at(x + s * GAP / 2, z), 6, 1.8); return; }
      const mid = x + s * GAP / 2;
      put(mid, z, GAP + 1.4, 1.7, top, top + 0.45).as = 'slab';
      for (const k of [-1, 1]) put(mid, z + k * 0.7, GAP + 1.4, 0.3, top + 0.4, top + 0.95).as = 'slab';
      look(...at(mid, z), facing, b => { for (let k = 0; k < 4; k++) b.creeper(b.random(-1.5, 1.5), 0.1, (k % 2 ? 1 : -1) * 0.95, b.random(0.8, 2.4)); }, { y: top });
    });
  }

  // The yard: a statue under the crane that never raised it, a great toothed wheel
  // nobody came back for, and whoever watched over the work.
  {
    const [x, z] = at(o * 4.5, 9), rot = facing + o * 0.35;
    for (const k of [-1, 1]) { const [lx, lz] = turn(k * 1.9, 0, rot); hidden(x + lx, z + lz, rot, 0.35, 0.35, 5, true); }
    const [bx, bz] = turn(-0.4, 1.6, rot);
    hidden(x + bx, z + bz, rot, 1.7, 3.8, 1);
    look(x, z, rot, b => pieces.crane(b), { clear: 2 });
    const [wx, wz] = at(o * 6.8, -16.5);
    hidden(wx, wz, facing, 2.6, 1.8, 2.2);
    look(wx, wz, facing, b => pieces.lostGear(b, 1.5), { clear: 2.4 });
    statue(...at(s * 5, 22), facing - s * Math.PI / 2, 3.2, 2);
    pave(...at(0, 6), facing, 5, 50, 0.4);
    for (const [tx, tz] of [[s * 21.5, 21], [o * 9, 24], [s * 21.5, -14], [o * 33, 8], [s * 36, 4]]) if (rand() < 0.85) tree(...at(tx, tz), between(0.65, 1));
    for (let i = 0; i < 8; i++) scrub(...at(between(-20, 20), between(-20, 28)), between(0.5, 0.9));
  }

  // The yard wall and the gate.
  const [gx, gz] = at(0, WORKS_GATE);
  gateway(gx, gz, facing);
  for (const k of [-1, 1]) side(k * 3.2, WORKS_GATE, k * 24, WORKS_GATE, 0.9, 0.4, 2.6, 0.3);
  for (let i = 0; i < 24; i++) {
    const a = between(0, Math.PI * 2), r = 34 * Math.sqrt(between(0.1, 1.5)), from = blocks.length;
    rubble(cx + Math.cos(a) * r, cz + Math.sin(a) * r, 1 + Math.floor(rand() * 2), 2);
    if (rand() < 0.4) for (const b of blocks.slice(from)) b.tint = rand() < 0.5 ? BRICK : pick(SLAG);
  }
  return finish({ x: gx, z: gz }, p => inReach(p, ground) && hasRoom(p, blocks));
}

// How high a mound stands over the ground at a spot.
export function moundHeight(m: Mound, x: number, z: number): number {
  const t2 = ((x - m.x) ** 2 + (z - m.z) ** 2) / (m.r * m.r);
  return t2 < 1 ? m.h * (1 - t2) ** 1.5 : 0;
}

// Mounds as one mesh, following the ground beneath and coloured like it.
function earthMesh(mounds: Mound[], ground: Ground, { material, color, snowless }: Earth): THREE.Mesh {
  const RINGS = 9, AROUND = 28, [home] = mounds;
  const parts = mounds.map(m => {
    const pos: number[] = [], col: number[] = [], bare: number[] = [], index: number[] = [];
    for (let i = 0; i <= RINGS; i++) for (let k = 0; k <= AROUND; k++) {
      const a = k / AROUND * Math.PI * 2, r = m.r * i / RINGS, x = m.x + Math.sin(a) * r, z = m.z + Math.cos(a) * r, c = color(x, z);
      pos.push(x - home.x, ground(x, z) + moundHeight(m, x, z) - (i === RINGS ? 0.3 : 0), z - home.z);
      col.push(c.r, c.g, c.b);
      bare.push(snowless?.(x, z) ?? 0);
      if (i < RINGS && k < AROUND) {
        const v = i * (AROUND + 1) + k, w = v + AROUND + 1;
        index.push(v, w, v + 1, v + 1, w, w + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('snowless', new THREE.Float32BufferAttribute(bare, 1));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return geo;
  });
  const mesh = setDown(new THREE.Mesh(mergeGeometries(parts)!, material), home);
  parts.forEach(g => g.dispose());
  return mesh;
}

// Puts a mesh in the world whose shape is measured from `home`, one of its own
// parts, as far from the world's middle it would shake if measured from there.
// Rays may be tried against it before it's first drawn.
function setDown(mesh: THREE.Mesh, home: { x: number; z: number }): THREE.Mesh {
  mesh.position.set(home.x, 0, home.z);
  mesh.updateMatrixWorld();
  return mesh;
}

// Whether a spot can be seen and read: nothing in front of the panel, and
// room to stand before it.
function isOpen(s: Spot, blocks: Block[]): boolean {
  const inside = (x: number, z: number, y: number) => blocks.some(b => {
    if (y < b.y0 || y > b.y1) return false;
    const [lx, lz] = turn(x - b.x, z - b.z, -b.rot);
    return Math.abs(lx) <= b.w / 2 && Math.abs(lz) <= b.d / 2;
  });
  if (s.flat) return !inside(s.x, s.z, s.y + 0.3);
  const nx = Math.sin(s.facing), nz = Math.cos(s.facing);
  for (const d of [0.1, 0.5, 0.9]) for (const dy of [-0.3, 0, 0.3]) if (inside(s.x + nx * d, s.z + nz * d, s.y + dy)) return false;
  return true;
}

// Which spots get the carvings and the artifact: the first near the way in,
// so it's found easily, the rest spread out over the site, the last ones
// farthest from the others.
export function chooseSpots(spots: Spot[], count: number, entrance: { x: number; z: number }, rand: () => number): Spot[] {
  const left = [...spots], chosen: Spot[] = [];
  const near = (s: Spot) => Math.hypot(s.x - entrance.x, s.z - entrance.z);
  while (chosen.length < count && left.length) {
    let best = 0, bestScore = -Infinity;
    left.forEach((s, i) => {
      const score = chosen.length
        ? Math.min(...chosen.map(c => Math.hypot(s.x - c.x, s.z - c.z))) * (0.6 + 0.4 * rand())
        : -near(s) * (0.7 + 0.3 * rand()) - (s.flat ? 100 : 0); // the altar is never the easy one
      if (score > bestScore) { bestScore = score; best = i; }
    });
    chosen.push(left.splice(best, 1)[0]);
  }
  return chosen;
}

export function meshOf(blocks: Block[], rand: () => number, material: THREE.Material): THREE.Mesh {
  const stone = new THREE.Color('#86837d'), moss = new THREE.Color('#6d7350'), c = new THREE.Color(), [home] = blocks;
  const parts = blocks.map(b => {
    const h = b.y1 - b.y0;
    const geo = b.round
      ? new THREE.CylinderGeometry(b.top === 'point' ? 0 : b.w * 0.46, b.w * 0.54, h, b.w > 2 ? 18 : 9).toNonIndexed()
      : new THREE.BoxGeometry(b.w, h, b.d).toNonIndexed();
    if (b.top && !b.round) {
      const p = geo.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, b.top === 'point' ? 0 : p.getX(i), p.getY(i), 0);
    }
    geo.rotateY(b.rot).translate(b.x - home.x, b.y0 + h / 2, b.z - home.z);
    const shade = 0.9 + rand() * 0.14, mossy = rand() * 0.45, n = geo.getAttribute('position').count;
    if (b.tint) c.set(b.tint).lerp(moss, mossy * 0.4).multiplyScalar(shade);
    else c.copy(stone).lerp(moss, mossy).multiplyScalar(shade);
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  });
  const mesh = setDown(new THREE.Mesh(mergeGeometries(parts)!, material), home);
  parts.forEach(g => g.dispose());
  return mesh;
}

const NEAR = 700, FAR = 950; // metres from a site's middle within which it's drawn in full, and beyond which that's let go of
const BUILD_MS = 4;          // a frame's time for drawing it
const CELL = 24;             // metres: how much of a site goes in a mesh

export class RuinSites {
  readonly group = new THREE.Group();
  private sites = new Map<string, Site>();
  private material = createModelMaterial(2.2); // or big shaded walls go nearly black

  constructor(private seed: string, private solids: Solids, private earth?: Earth, private land?: SiteLand) {}

  // Draws the sites near (px, pz) in full, for up to budgetMs, each shown once it's
  // whole, and lets go of those left far behind.
  update(px: number, pz: number, budgetMs = BUILD_MS) {
    const deadline = performance.now() + budgetMs;
    for (const s of this.sites.values()) {
      const away = Math.hypot(px - s.centre.x, pz - s.centre.z);
      if (away > FAR && (s.detail || s.steps)) { this.undraw(s); continue; }
      if (away > NEAR || s.isDrawn) continue;
      const steps = s.steps ??= s.draw();
      while (!s.isDrawn && performance.now() < deadline) if (steps.next().done) {
        s.isDrawn = true;
        s.steps = null;
        s.mesh.visible = false; // rays still meet it
        this.group.add(s.detail!);
      }
    }
  }

  private undraw(s: Site) {
    if (s.detail) { this.group.remove(s.detail); for (const m of s.detail.children) (m as THREE.Mesh).geometry.dispose(); }
    s.detail = s.steps = null;
    s.isDrawn = false;
    s.shedding = [];
    s.mesh.visible = true;
  }

  // Draws a site, a mesh to each square of it, into its `detail`. chosen: where the
  // inscriptions are, `count` of them, and then the artifact.
  private *drawing(id: string, { blocks, looks }: Layout, chosen: Spot[], count: number, centre: THREE.Vector3, ground: Ground): Generator<void> {
    const site = this.sites.get(id)!, detail = site.detail = new THREE.Group(), { x: cx, y: cy, z: cz } = centre;
    const drawn = this.land?.drawn ?? ground, warm = this.land?.warm(cx, cz) ?? false, species = this.land?.species(cx, cz) ?? ['oak', 'birch'] as SpeciesId[];
    detail.position.copy(centre);
    const cells = new Map<string, { laid: pieces.Laid[]; looks: Look[] }>(), cellAt = (x: number, z: number, more = '') => {
      const key = `${Math.floor((x - cx) / CELL)},${Math.floor((z - cz) / CELL)}${more}`;
      let c = cells.get(key);
      if (!c) cells.set(key, c = { laid: [], looks: [] });
      return c;
    };
    for (const l of pieces.arranged(blocks)) cellAt(l.s.x, l.s.z).laid.push(l);
    for (const l of looks) if (!l.clear || !chosen.some(c => Math.hypot(c.x - l.x, c.z - l.z) < l.clear!)) cellAt(l.x, l.z, l.flat ? ' flat' : '').looks.push(l);
    yield;
    let n = 0;
    for (const [key, cell] of cells) {
      const b = new CityBuilder(`${this.seed}:${id}:look ${key}`, species);
      b.soil = Infinity; // every tree here stands on the ground
      for (const laid of cell.laid) {
        const { s } = laid;
        if (s.as === 'hidden') continue;
        // Only as far down as the lowest ground about it, or it would be mostly buried stones.
        const foot = Math.min(...[[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, k]) => { const [ox, oz] = turn(i * s.w / 2, k * s.d / 2, s.rot); return ground(s.x + ox, s.z + oz); })) - 0.35;
        const isClear = (side: number) => {
          const [ox, oz] = turn(0, side * s.d / 2, s.rot);
          return !chosen.some(c => Math.hypot(c.x - s.x - ox, c.z - s.z - oz) < s.w / 2 + 1.4);
        };
        // One that's written on is whole, or the paint would hang in the air over its broken
        // top or an end set back for the next to fill, and if it's written on top, clear of
        // snow, which is as white as the paint.
        const written = chosen.slice(0, count).filter(c => isBehind(c, s));
        const stone: pieces.Laid = written.length ? { s: { ...s, rough: false }, bond: [-Infinity, laid.bond[1]] } : laid;
        const draw = () => { b.posed([s.x - cx, 0, s.z - cz], [0, s.rot, 0], () => pieces.drawStone(b, stone, foot - cy, cy, isClear, [s.x - cx, s.z - cz])); };
        if (written.some(c => c.flat)) b.during(SEASON.swept, draw); else draw();
        if (++n % 12 === 0) yield;
      }
      for (const l of cell.looks) {
        const y = l.y ?? drawn(l.x, l.z);
        b.set(l.x - cx, y - cy, l.z - cz, l.rot, () => l.draw(b, (x, z) => { const [ox, oz] = turn(x, z, l.rot); return drawn(l.x + ox, l.z + oz) - y; }));
        yield;
      }
      if (b.isEmpty) continue;
      const model = b.build();
      yield;
      if (warm) neverSnowed(model.geometry); else shelter(model);
      yield;
      pack(model);
      if (!warm) for (const t of b.shedding) site.shedding.push({ ...t, x: t.x + cx, z: t.z + cz });
      detail.add(new THREE.Mesh(model.geometry, key.endsWith('flat') ? flat : standing));
      yield;
    }
  }

  // The trees in them that shed their leaves, within `radius` metres of a spot, for what lies under them.
  sheddingNear(x: number, z: number, radius: number) {
    return [...this.sites.values()].flatMap(s => Math.hypot(x - s.centre.x, z - s.centre.z) < s.radius + radius ? s.shedding.filter(t => Math.hypot(t.x - x, t.z - z) < radius) : []);
  }

  // Whether a spot is on paving.
  paves(x: number, z: number): boolean {
    for (const s of this.sites.values()) if (Math.hypot(x - s.centre.x, z - s.centre.z) < s.radius && s.paved.some(p => {
      const [lx, lz] = turn(x - p.x, z - p.z, -p.rot);
      return Math.abs(lx) < p.w / 2 && Math.abs(lz) < p.d / 2;
    })) return true;
    return false;
  }

  // Builds any sites that don't exist yet.
  sync(specs: SiteSpec[], metresPerTile: number, ground: Ground) {
    for (const { id, tile, carvings = 0, artifact = null, kind = ruinKind(this.seed, id), name = '' } of specs) {
      if (this.sites.has(id)) continue;
      const rand = siteRandom(this.seed, id);
      const x = tile.tileX * metresPerTile, z = tile.tileY * metresPerTile;
      const layout = layOut(kind, x, z, rand, ground, name), { blocks, mounds = [], spots, entrance, paved } = layout;
      const mesh = meshOf(blocks, rand, this.material);
      this.group.add(mesh);
      const earth = this.earth && mounds.length ? earthMesh(mounds, ground, this.earth) : null;
      if (earth) this.group.add(earth);
      this.solids.add(id, x, z, blocks);
      // Carvings first, then the artifact at the foot of the spot after them.
      // Only where someone who walks in can stand and read: hilly ground can bury
      // a wall's foot or leave it out of reach.
      const soilAt = (px: number, pz: number) => ground(px, pz) + Math.max(0, ...mounds.map(m => moundHeight(m, px, pz)));
      const wanted = carvings + (artifact ? 1 : 0), readable = wanted ? readableSpots(spots, blocks, soilAt, x, z) : [];
      if (readable.length < wanted) console.warn(`${id}: only ${readable.length} places to read ${wanted} carvings`);
      const roll = randomFrom(`${this.seed}:${id}:carvings`), chosen = chooseSpots(readable, wanted, entrance, roll);
      if (chosen.length < wanted) chosen.push(...chooseSpots(spots.filter(s => !readable.includes(s)), wanted - chosen.length, entrance, roll));
      const panels = chosen.slice(0, carvings).map((spot, stage) => {
        const panel = carvingMesh(spot, `${this.seed}:${id}:${stage}`);
        panel.userData = { ruinsId: id, stage };
        this.group.add(panel);
        return panel;
      });
      let lying: THREE.Object3D | null = null;
      const place = chosen[carvings];
      if (artifact && place) {
        const nx = place.flat ? 0 : Math.sin(place.facing), nz = place.flat ? 0 : Math.cos(place.facing);
        const ax = place.x + nx * 0.9, az = place.z + nz * 0.9;
        lying = artifactModel(artifact);
        // On the ground, or whatever floor there is at the foot of the wall.
        const floor = this.solids.floorAt(ax, az, place.y - PANEL_HEIGHT), soil = ground(ax, az) + Math.max(0, ...mounds.map(m => moundHeight(m, ax, az)));
        lying.position.set(ax, place.flat ? place.y : Math.max(soil, floor ?? -Infinity), az);
        lying.rotation.y = place.facing;
        lying.userData = { ruinsId: id, artifact };
        this.group.add(lying);
      }
      const centre = new THREE.Vector3(x, ground(x, z), z);
      this.sites.set(id, {
        mesh, centre, paved, entrance, detail: null, steps: null, isDrawn: false, shedding: [],
        draw: () => this.drawing(id, layout, chosen, carvings, centre, ground),
        radius: Math.max(...blocks.map(b => Math.hypot(b.x - x, b.z - z) + Math.max(b.w, b.d))),
        top: Math.max(...blocks.map(b => b.y1)),
        carvings: panels, artifact: lying, mounds, earth,
      });
    }
  }

  clear() {
    for (const [id, s] of this.sites) {
      this.undraw(s);
      this.group.remove(s.mesh, ...s.carvings);
      for (const c of s.carvings) for (const paint of c.children) (paint as THREE.Mesh).geometry.dispose();
      if (s.artifact) this.group.remove(s.artifact);
      s.mesh.geometry.dispose();
      if (s.earth) { this.group.remove(s.earth); s.earth.geometry.dispose(); }
      this.solids.remove(id);
    }
    this.sites.clear();
  }

  // The carving or artifact a ray meets first, if any, and how far along.
  pick(ray: THREE.Raycaster): { ruinsId: string; stage?: number; artifact?: string; distance: number } | null {
    const targets = [...this.sites.values()].flatMap(s => [...s.carvings, ...(s.artifact ? [s.artifact] : [])]);
    const hit = ray.intersectObjects([...targets, ...this.outlines], true)[0];
    if (!hit) return null;
    // Up to the thing hit: a carving, or the artifact group, not stonework.
    let o: THREE.Object3D | null = hit.object;
    while (o && !o.userData.ruinsId) o = o.parent;
    return o ? { ...o.userData as { ruinsId: string; stage?: number; artifact?: string }, distance: hit.distance } : null;
  }

  // Every site as plain blocks, for trying rays against: far fewer than its stones as drawn.
  get outlines(): THREE.Mesh[] { return [...this.sites.values()].flatMap(s => s.earth ? [s.mesh, s.earth] : [s.mesh]); }

  // The site whose stones a ray meets first, if any.
  siteUnder(ray: THREE.Raycaster): string | null {
    const meshes = [...this.sites].map(([id, s]) => ({ id, mesh: s.mesh }));
    const hit = ray.intersectObjects(meshes.map(s => s.mesh), true)[0];
    return meshes.find(s => s.mesh === hit?.object)?.id ?? null;
  }

  // Takes the artifact away, once picked up.
  removeArtifact(id: string) {
    const s = this.sites.get(id);
    if (s?.artifact) { this.group.remove(s.artifact); s.artifact = null; }
  }

  // Where each carving is, for tests and the gallery.
  carvingsOf(id: string): THREE.Mesh[] { return this.sites.get(id)?.carvings ?? []; }
  entranceOf(id: string): { x: number; z: number } | null { return this.sites.get(id)?.entrance ?? null; }
  artifactOf(id: string): THREE.Object3D | null { return this.sites.get(id)?.artifact ?? null; }

  // The top of a site, for labels and sight lines.
  peak(id: string): THREE.Vector3 | null {
    const s = this.sites.get(id);
    return s ? new THREE.Vector3(s.centre.x, s.top, s.centre.z) : null;
  }

  // How far the ground is raised here by a burial mound, in metres.
  raised(x: number, z: number): number {
    let most = 0;
    for (const s of this.sites.values()) for (const m of s.mounds) most = Math.max(most, moundHeight(m, x, z));
    return most;
  }

  covers(x: number, z: number, margin = 0): boolean {
    for (const s of this.sites.values()) if (Math.hypot(x - s.centre.x, z - s.centre.z) < s.radius + margin) return true;
    return false;
  }
}

// An inscription at a spot: an unseen panel, so that a click anywhere on the writing
// finds it, and in it the paint. Upright, facing out from the wall; or turned to lie
// face up, its top towards the wall behind.
const panelGeometry = new THREE.PlaneGeometry(PANEL.w, PANEL.h), unseen = new THREE.MeshBasicMaterial({ visible: false });
function carvingMesh(spot: Spot, text: string): THREE.Mesh {
  const panel = new THREE.Mesh(panelGeometry, unseen), b = new CityBuilder(text);
  pieces.inscription(b, text, PANEL.w, PANEL.h);
  const model = b.build();
  neverSnowed(model.geometry);
  pack(model);
  const paint = new THREE.Mesh(model.geometry, standing);
  paint.raycast = () => {};
  panel.add(paint);
  panel.position.set(spot.x, spot.y, spot.z);
  panel.rotation.order = 'YXZ';
  panel.rotation.set(spot.flat ? -Math.PI / 2 : 0, spot.facing, 0);
  return panel;
}
// Whether a block is the one an inscription is on.
function isBehind(spot: Spot, b: Block): boolean {
  const deep = spot.flat ? 0 : 0.15, [x, z] = turn(spot.x - Math.sin(spot.facing) * deep - b.x, spot.z - Math.cos(spot.facing) * deep - b.z, -b.rot), y = spot.y - (spot.flat ? 0.1 : 0);
  return Math.abs(x) <= b.w / 2 && Math.abs(z) <= b.d / 2 && y > b.y0 && y < b.y1;
}

// An artifact left lying on a low stone, to be picked up.
function artifactModel(id: string): THREE.Group {
  const g = new THREE.Group();
  const lambert = (color: string, emissive = '#000000') => new THREE.MeshLambertMaterial({ color, emissive });
  const stone = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.55), lambert('#7f7c77'));
  stone.position.y = 0.25;
  g.add(stone);
  const on = new THREE.Group();
  on.position.y = 0.5;
  g.add(on);
  if (id === 'night_boots') {
    const leather = lambert('#4b3526');
    for (const side of [-1, 1]) {
      const boot = new THREE.Group();
      boot.position.set(side * 0.1, 0, 0);
      boot.rotation.y = side * 0.15;
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.28), lambert('#2d211a'));
      sole.position.set(0, 0.02, 0.03);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.26), leather);
      foot.position.set(0, 0.08, 0.03);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.24, 8), leather);
      shaft.position.set(0, 0.22, -0.06);
      boot.add(sole, foot, shaft);
      on.add(boot);
    }
  } else {
    const brass = lambert('#a7843f');
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.04, 10), brass);
    base.position.y = 0.02;
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 10), lambert('#f3d58a', '#5a4410'));
    glass.position.y = 0.12;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.07, 10), brass);
    cap.position.y = 0.235;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 6, 14), brass);
    ring.position.y = 0.3;
    on.add(base, glass, cap, ring);
    for (let i = 0; i < 4; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 4), brass);
      post.position.set(Math.cos(i * Math.PI / 2) * 0.075, 0.12, Math.sin(i * Math.PI / 2) * 0.075);
      on.add(post);
    }
  }
  return g;
}
