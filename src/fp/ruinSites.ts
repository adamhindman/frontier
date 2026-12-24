// Ruins as climbable geometry. Each site is a list of blocks that serves as
// both the model and the collision, so what you see is what you can stand on.
// Everything here is in world metres.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Tile } from '../ruins';
import { createModelMaterial } from './environment';
import { randomFrom } from './landmarks';
import { Solids, turn, type Block } from './solids';
import { glyphTexture } from './glyphs';
import { readableSpots } from './readable';
import { FORT_WALL, TOMBS_GATE, TOWN_WALL, VILLA_GATE, WORKS_GATE, ruinKind, siteRandom, townFacing, type RuinKind } from './ruinKinds';

const TREAD_RISE = 0.5, TREAD_DEPTH = 0.6;

interface Site {
  mesh: THREE.Mesh; centre: THREE.Vector3; radius: number; top: number;
  carvings: THREE.Mesh[];          // userData.stage: which stage of directions each gives
  artifact: THREE.Object3D | null;
  mounds: Mound[]; earth: THREE.Mesh | null;
}

// carvings: how many inscriptions to hide in the site; artifact: the id of
// one lying there, if any.
export interface SiteSpec { id: string; tile: Tile; isCapital: boolean; carvings?: number; artifact?: string | null; kind?: RuinKind }
type Ground = (x: number, z: number) => number; // terrain height at a world position

// A place in a layout where a carving could be cut: the middle of the panel,
// in world metres, and which way it faces (the outward normal's angle, as a
// block's rot: 0 is +z). flat: cut into the top of a stone, facing up.
// A site's stonework, where carvings could go, and the way in.
export interface Layout { blocks: Block[]; mounds?: Mound[]; spots: Spot[]; entrance: { x: number; z: number } }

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
function stonework(rand: () => number, ground: Ground) {
  const blocks: Block[] = [], spots: Spot[] = [];
  const between = (a: number, b: number) => a + rand() * (b - a);

  // A stepped pyramid with one stairway and the remains of a temple on top.
  function pyramid(px: number, pz: number, rot: number, tiers: number, tierHeight: number, topHalf: number, inset: number) {
    const datum = ground(px, pz);
    const put = (x: number, z: number, w: number, d: number, y0: number, y1: number, round = false) => {
      const [wx, wz] = turn(x, z, rot);
      blocks.push({ x: px + wx, z: pz + wz, rot, w, d, y0: datum + y0, y1: datum + y1, round });
    };
    const baseBlock = blocks.length;
    for (let t = 0; t < tiers; t++) {
      const half = topHalf + (tiers - 1 - t) * inset;
      put(0, 0, half * 2, half * 2, t === 0 ? -8 : t * tierHeight - 0.1, (t + 1) * tierHeight);
    }
    const height = tiers * tierHeight, treads = Math.round(height / TREAD_RISE);
    // Treads continue below the base so the stairs meet sloping ground.
    for (let i = -10; i < treads; i++) {
      put(0, topHalf + (treads - 1 - i + 0.5) * TREAD_DEPTH, 4.5, TREAD_DEPTH, (i + 1) * TREAD_RISE - 6, (i + 1) * TREAD_RISE);
    }
    const c = topHalf - 1.1;
    for (const [x, z] of [[-c, -c], [c, -c], [-c, 0], [c, 0], [-c, c], [c, c]]) {
      const top = rand() < 0.65 ? 4 : between(0.6, 2.6);
      put(x, z, 0.9, 0.9, height, height + (z === -c ? 4 : top), true); // the back pair holds up the lintel
    }
    if (c > 4) put(0, -c, 0.9, 0.9, height, height + 4, true); // and the capital's long one is held in the middle too
    put(0, -c, c * 2 + 1.2, 1.1, height + 4, height + 4.7); // lintel across the back
    put(0, -c + 1.6, 1.8, 1, height, height + 0.95);        // altar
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
      blocks.push({ x, z, rot, w, d: w, y0: base + (i ? height * i / 4 : -5), y1: base + height * (i + 1) / 4 });
    }
    const [ox, oz] = turn(width * 0.18, 0, rot); // one broken corner still reaching up
    blocks.push({ x: x + ox, z: z + oz, rot, w: width * 0.24, d: width * 0.5, y0: base + height, y1: base + height * 1.16 });
    spots.push(...faceSpots(blocks[blocks.length - 5], base, true));
  }

  function column(x: number, z: number) {
    const base = ground(x, z), w = between(0.8, 1.2);
    blocks.push({ x, z, rot: 0, w, d: w, y0: base - 2, y1: base + between(0.8, 6), round: true });
  }

  function wall(x: number, z: number, rot: number) {
    const length = between(4, 11), pieces = Math.ceil(length / 2);
    for (let i = 0; i < pieces; i++) {
      const [ox, oz] = turn((i + 0.5 - pieces / 2) * 2, 0, rot);
      const base = ground(x + ox, z + oz);
      blocks.push({ x: x + ox, z: z + oz, rot, w: 2.02, d: 0.9, y0: base - 2, y1: base + between(0.4, 3.6) });
      spots.push(...faceSpots(blocks[blocks.length - 1], base, false));
    }
  }

  function gateway(x: number, z: number, rot: number) {
    const base = ground(x, z), h = between(4, 5.5);
    for (const side of [-1, 1]) {
      const [ox, oz] = turn(side * 2, 0, rot);
      blocks.push({ x: x + ox, z: z + oz, rot, w: 1.2, d: 1.2, y0: base - 3, y1: base + h });
      spots.push(...faceSpots(blocks[blocks.length - 1], base, false));
    }
    blocks.push({ x, z, rot, w: 5.8, d: 1.3, y0: base + h, y1: base + h + 0.9 });
  }

  // A run of wall from (x0, z0) to (x1, z1), in pieces: each its own height
  // between low and high, some fallen to nothing, with rubble at the foot of
  // the broken ones.
  function run(x0: number, z0: number, x1: number, z1: number, thick: number, low: number, high: number, missing = 0.15) {
    const length = Math.hypot(x1 - x0, z1 - z0), pieces = Math.max(1, Math.round(length / 2));
    const rot = Math.atan2(-(z1 - z0), x1 - x0); // local +x along the run, as turn() has it
    for (let i = 0; i < pieces; i++) {
      const t = (i + 0.5) / pieces, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      if (rand() < missing) { rubble(x, z, 2 + rand() * 3, 1.5); continue; }
      const base = ground(x, z), h = between(low, high);
      blocks.push({ x, z, rot, w: length / pieces + 0.02, d: thick, y0: base - 2, y1: base + h });
      spots.push(...faceSpots(blocks[blocks.length - 1], base, false));
      if (h < high * 0.6 && rand() < 0.5) rubble(x, z, 1 + rand() * 3, 1.8);
    }
  }

  // Fallen stones: small, low, at any angle, half sunk in the ground.
  function rubble(x: number, z: number, count: number, spread: number) {
    for (let i = 0; i < count; i++) {
      const a = between(0, Math.PI * 2), r = spread * Math.sqrt(rand());
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, base = ground(px, pz);
      const big = rand() < 0.15;
      blocks.push({
        x: px, z: pz, rot: between(0, Math.PI), w: between(0.3, big ? 1.4 : 0.8), d: between(0.25, big ? 0.9 : 0.6),
        y0: base - 0.3, y1: base + between(0.1, big ? 0.6 : 0.4),
      });
    }
  }

  // A column drum fallen and lying upright in the grass.
  function drum(x: number, z: number) {
    const base = ground(x, z), w = between(0.8, 1.1);
    blocks.push({ x, z, rot: 0, w, d: w, y0: base - 0.3, y1: base + between(0.3, 0.7), round: true });
  }

  return { blocks, spots, between, pyramid, tower, column, wall, gateway, run, rubble, drum };
}

// Building in a site's own coordinates: from its middle, turned by facing, so
// that local +z is towards the gate.
function squared(cx: number, cz: number, facing: number, ground: Ground, { blocks, spots, run }: ReturnType<typeof stonework>) {
  const at = (x: number, z: number) => { const [wx, wz] = turn(x, z, facing); return [cx + wx, cz + wz] as const; };
  const level = (x: number, z: number) => ground(...at(x, z));
  // The highest ground under a square.
  const highest = (x: number, z: number, half: number) =>
    Math.max(...[-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => level(x + i * half, z + j * half))));
  const put = (x: number, z: number, w: number, d: number, y0: number, y1: number, round = false, spin = 0): Block => {
    const [wx, wz] = at(x, z), b: Block = { x: wx, z: wz, rot: facing + spin, w, d, y0, y1, round };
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
  return { at, level, highest, put, side, spotsTowards };
}

function layOut(kind: RuinKind, cx: number, cz: number, isCapital: boolean, rand: () => number, ground: Ground): Layout {
  if (isCapital || kind === 'temple') return templeLayout(cx, cz, isCapital, rand, ground);
  return { town: townLayout, fortress: fortressLayout, tombs: tombsLayout, villa: villaLayout, workshops: workshopsLayout }[kind](cx, cz, rand, ground);
}

// A stepped pyramid with a processional way, a tower, columns and walls
// about it. The capital is one of these, grown huge.
function templeLayout(cx: number, cz: number, isCapital: boolean, rand: () => number, ground: Ground): Layout {
  const { blocks, spots, between, pyramid, tower, column, wall, gateway } = stonework(rand, ground);
  const facing = between(0, Math.PI * 2);
  const scale = isCapital ? 4.5 : 1;
  const heart = isCapital ? { tiers: 8, h: 3, top: 6, inset: 3.6 } : { tiers: 4 + Math.floor(rand() * 2), h: 2.5, top: 4, inset: 3 };
  pyramid(cx, cz, facing, heart.tiers, heart.h, heart.top, heart.inset);
  const clear = heart.top + heart.tiers * heart.inset * 1.45 + 5; // keep the rest off the pyramid and its stairs

  // Rolls a spot around the pyramid that isn't straight in front of the stairs.
  const spot = (min: number, max: number) => {
    for (;;) {
      const a = between(0, Math.PI * 2), r = between(min, max);
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (Math.abs(x) < 5 && z > 0) continue;
      const [wx, wz] = turn(x, z, facing);
      return [cx + wx, cz + wz] as const;
    }
  };
  const spread = clear + 16 * scale;
  for (let i = 0; i < (isCapital ? 5 : 1); i++) tower(...spot(clear + 4, spread), between(16, 24) * (isCapital ? 1.3 : 1), between(5, 6.5));
  if (isCapital) {
    for (let i = 0; i < 5; i++) {
      const a = facing + (i + 1) * Math.PI / 3, r = clear + 34;
      pyramid(cx + Math.sin(a) * r, cz + Math.cos(a) * r, a + Math.PI, 3 + Math.floor(rand() * 2), 2.5, 3.5, 2.6);
    }
  }
  for (let i = 0; i < 12 * scale; i++) column(...spot(clear, spread));
  for (let i = 0; i < 9 * scale; i++) wall(...spot(clear, spread), facing + Math.round(rand() * 3) * Math.PI / 2);
  // A processional way up to the stairs.
  for (let i = 0; i < (isCapital ? 12 : 4); i++) for (const side of [-1, 1]) {
    const [x, z] = turn(side * 5, clear + i * 6, facing);
    column(cx + x, cz + z);
  }
  const [gx, gz] = turn(0, clear + (isCapital ? 75 : 25), facing);
  gateway(cx + gx, cz + gz, facing);
  return { blocks, spots: spots.filter(s => isOpen(s, blocks)), entrance: { x: cx + gx, z: cz + gz } };
}


// A walled town: houses along a grid of streets, a forum with a colonnade,
// statue and well, a long hall behind it, and stones everywhere. Rows of
// lots, square to the way in, each a house or a gap; local +z is towards the
// gate.
function townLayout(cx: number, cz: number, rand: () => number, ground: Ground): Layout {
  const { blocks, spots, between, column, gateway, run, rubble, drum } = stonework(rand, ground);
  const facing = townFacing(rand);
  const at =(x: number, z: number) => { const [wx, wz] = turn(x, z, facing); return [cx + wx, cz + wz] as const; };
  // A wall in local coordinates.
  const side = (x0: number, z0: number, x1: number, z1: number, thick: number, low: number, high: number, missing?: number) =>
    run(...at(x0, z0), ...at(x1, z1), thick, low, high, missing);

  // A house: four walls, a door on the street side, maybe a room divided off.
  // How much is left of it varies house to house.
  function house(x: number, z: number, w: number, d: number, door: 'n' | 's' | 'e' | 'w') {
    const kept = rand(), low = 0.2, high = 0.7 + kept * 3, missing = 0.35 - kept * 0.25, t = 0.6;
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
    // Each wall, with a gap for the door in the middle of its own side.
    const wallWithDoor = (ax: number, az: number, bx: number, bz: number, hasDoor: boolean) => {
      if (!hasDoor) { side(ax, az, bx, bz, t, low, high, missing); return; }
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
      side(ax, az, mx - ux * 0.7, mz - uz * 0.7, t, low, high, missing);
      side(mx + ux * 0.7, mz + uz * 0.7, bx, bz, t, low, high, missing);
    };
    wallWithDoor(x0, z1, x1, z1, door === 's');
    wallWithDoor(x0, z0, x1, z0, door === 'n');
    wallWithDoor(x0, z0, x0, z1, door === 'w');
    wallWithDoor(x1, z0, x1, z1, door === 'e');
    if (w > 6.5 && rand() < 0.6) { const px = x + between(-1, 1); wallWithDoor(px, z0, px, z1, true); }
    rubble(...at(x, z), Math.round(3 + (1 - kept) * 8), Math.min(w, d) / 2);
  }

  // Lots: a grid of blocks of houses with streets between, 2 lots to a block.
  const LOT = 8, BLOCK = 2 * LOT, STREET = 4, STEP = BLOCK + STREET, N = 2; // blocks each side of the main street
  const forum = { x0: -STEP / 2 - LOT, x1: STEP / 2 + LOT, z0: -STEP - LOT, z1: -STREET / 2 };
  for (let bi = -N; bi < N; bi++) for (let bj = -N; bj < N; bj++) {
    // Blocks centred either side of the main street (x = 0) and the cross street (z = 0).
    const bx = (bi + 0.5) * STEP, bz = (bj + 0.5) * STEP;
    const edge = Math.max(Math.abs(bi + 0.5), Math.abs(bj + 0.5)) > 1;
    if (edge && rand() < 0.2) { rubble(...at(bx, bz), 6, BLOCK / 2); continue; } // gone back to grass
    for (const lx of [-1, 1]) for (const lz of [-1, 1]) {
      const x = bx + lx * LOT / 2, z = bz + lz * LOT / 2;
      if (x > forum.x0 && x < forum.x1 && z > forum.z0 - LOT && z < forum.z1 + 1) continue; // the forum and hall
      if (rand() < 0.2) { rubble(...at(x, z), 4, 3); continue; }
      const w = between(5, LOT - 1), d = between(5, LOT - 1);
      // Doors face the nearer street.
      const toX = Math.abs(x - Math.round(x / STEP) * STEP), toZ = Math.abs(z - Math.round(z / STEP) * STEP);
      const door = toX < toZ ? (x > Math.round(x / STEP) * STEP ? 'w' : 'e') : (z > Math.round(z / STEP) * STEP ? 'n' : 's');
      house(x + lx * (LOT - w) / 2 * rand(), z + lz * (LOT - d) / 2 * rand(), w, d, door);
    }
  }

  // The forum: an open square, colonnaded on three sides, with a statue's
  // plinth and a well.
  const fz = (forum.z0 + forum.z1) / 2;
  for (let x = forum.x0 + 1.5; x <= forum.x1 - 1.5; x += 3.2) {
    if (rand() < 0.7) column(...at(x, forum.z0 + 1.5)); else drum(...at(x + between(-1.5, 1.5), forum.z0 + between(1, 4)));
  }
  for (const sx of [forum.x0 + 1.5, forum.x1 - 1.5]) for (let z = forum.z0 + 4.7; z < forum.z1 - 1; z += 3.2) {
    if (rand() < 0.6) column(...at(sx, z)); else drum(...at(sx + between(-2, 2), z));
  }
  {
    const [px, pz] = at(between(-3, 3), fz), base = ground(px, pz);
    blocks.push({ x: px, z: pz, rot: facing, w: 1.5, d: 1.5, y0: base - 1, y1: base + between(2.2, 2.6) });
    spots.push(...faceSpots(blocks[blocks.length - 1], base, true));
    const [wx, wz] = at(between(5, 9) * (rand() < 0.5 ? -1 : 1), fz + between(-2, 2));
    blocks.push({ x: wx, z: wz, rot: 0, w: 1.9, d: 1.9, y0: ground(wx, wz) - 1, y1: ground(wx, wz) + 0.8, round: true });
  }
  // The hall behind it: long, its walls the tallest left in the town, and two
  // rows of columns inside.
  const hall = { x0: forum.x0 + 2, x1: forum.x1 - 2, z0: forum.z0 - 13, z1: forum.z0 - 1 };
  side(hall.x0, hall.z0, hall.x1, hall.z0, 1, 1.5, 6, 0.1);
  side(hall.x0, hall.z0, hall.x0, hall.z1, 1, 1, 5, 0.2);
  side(hall.x1, hall.z0, hall.x1, hall.z1, 1, 1, 5, 0.2);
  side(hall.x0, hall.z1, -2, hall.z1, 1, 0.5, 4, 0.3);
  side(2, hall.z1, hall.x1, hall.z1, 1, 0.5, 4, 0.3);
  for (const z of [hall.z0 + 4, hall.z1 - 4]) for (let x = hall.x0 + 4; x < hall.x1 - 2; x += 4) {
    if (rand() < 0.65) column(...at(x, z)); else drum(...at(x + between(-1, 1), z + between(-1, 1)));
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
  return { blocks, spots: spots.filter(s => isOpen(s, blocks)), entrance: { x: gx, z: gz } };
}

// A fortress: a thick curtain wall you can walk along the top of, a tower at
// each corner (one of them down), a gatehouse, a breach in the back wall, and
// inside a tall keep, barracks along both sides, a shrine and a well. Stairs
// go up to the wall on either side of the yard, so the breach cuts off no
// part of it. Local +z is towards the gate.
function fortressLayout(cx: number, cz: number, rand: () => number, ground: Ground): Layout {
  const kit = stonework(rand, ground), { blocks, spots, between, column, rubble } = kit;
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
        put(px, pz, third, third, base - 5, base + between(0.8, 4.5));
      }
      for (let i = 0; i < 5; i++) rubble(...at(x + between(-8, 8), z + between(-8, 8)), 9, 3);
      continue;
    }
    const top = cornerTop(sx, sz), left = between(3, 9), n = 5, w = TOWER / n;
    spotsTowards(put(x, z, TOWER, TOWER, level(x, z) - 6, top), level(x - sx * TOWER / 2, z - sz * TOWER / 2), 0, 0);
    const high = between(0, Math.PI * 2); // the side that's kept most
    for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) {
      const along = (i - 2) * w, out = TOWER / 2 - 0.5;
      const [ox, oz] = [[along, out], [along, -out], [out, along], [-out, along]][k];
      const isDoor = i === 2 && (k < 2 ? Math.sign(oz) === -sz : Math.sign(ox) === -sx);
      if (isDoor) continue;
      const h = left * (0.65 + 0.35 * Math.cos(Math.atan2(ox, oz) - high)) * between(0.8, 1.1);
      spotsTowards(put(x + ox, z + oz, k < 2 ? w + 0.02 : 1, k < 2 ? 1 : w + 0.02, top - 0.1, top + h), top, x, z);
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
      spotsTowards(put(x, z, across ? w : THICK, across ? THICK : w, base - 4, top), base, 0, 0);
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
      put(x, z, 1.8, TREAD_DEPTH + 0.02, base - 2, y);
    }
  }

  // The gatehouse: two towers with the way in between them, and the room over it.
  const gateBase = highest(0, W, 4), gateTop = gateBase + WALK + 3;
  for (const s of [-1, 1]) {
    const x = s * 5.4, base = level(x, W);
    spotsTowards(put(x, W, 6, 7, base - 5, gateTop + between(-1, 1)), level(s * 2.4, W), 0, W);
    for (let i = 0; i < 3; i++) put(x + (i - 1) * 2.2, W + 3, 1.2, 0.8, gateTop - 2, gateTop + between(1, 2.6));
  }
  put(0, W, 5, 4.5, gateBase + 4.4, gateBase + WALK + between(0, 2));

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
      if (isDoor) continue;
      spotsTowards(b, base, 0, kz);
      if (k === 0) spotsTowards(b, base, x, W);
      if (z < -2) spotsTowards(b, floor, 0, kz);
    }
    const IN = HALF - T;
    put(0, kz - IN + 1.5, IN * 2, 3, floor - 0.5, floor);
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
      put(x, z, turned > 0 ? TREAD_DEPTH + 0.02 : 1.8, turned >= 0 ? 1.6 : TREAD_DEPTH + 0.02, base - 2, y);
    }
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
      if (rand() < 0.6) rubble(...at((inner + outer) / 2, mid), 5, 2.5);
    }
    side(inner, z0 + 5 * ROOM, outer, z0 + 5 * ROOM, 0.6, 0.2, kept, 0.3);
  }

  // A shrine by the gate, to one side of the way in, and a well to the other.
  const hand = rand() < 0.5 ? -1 : 1, sz = 18;
  const altar = put(hand * 8.5, sz, 1.6, 1.1, level(hand * 8.5, sz) - 1, level(hand * 8.5, sz) + 1);
  spots.push({ x: altar.x, z: altar.z, y: altar.y1 + 0.01, facing, flat: true });
  for (const dx of [-2.2, 2.2]) column(...at(hand * 8.5 + dx, sz + 0.5));
  put(-hand * 7, 9, 2, 2, level(-hand * 7, 9) - 1, level(-hand * 7, 9) + 0.8, true);

  // Stones strewn about, inside and out.
  for (let i = 0; i < 34; i++) {
    const a = between(0, Math.PI * 2), r = W * Math.sqrt(between(0.1, 3));
    rubble(cx + Math.cos(a) * r, cz + Math.sin(a) * r, 1 + Math.floor(rand() * 3), 2);
  }
  const [gx, gz] = at(0, W + 4);
  return { blocks, spots: spots.filter(s => isOpen(s, blocks) && hasRoom(s, blocks)), entrance: { x: gx, z: gz } };
}

// A burial ground: small tombs of several sorts down both sides of a lane, a
// great round tomb at the head of it that you can go inside, a tall tower tomb,
// rows of grave markers, and burial mounds of earth with sealed doors. Local +z
// is towards the gate at the lane's end.
function tombsLayout(cx: number, cz: number, rand: () => number, ground: Ground): Layout {
  const kit = stonework(rand, ground), { blocks, spots, between, rubble, gateway } = kit;
  const facing = townFacing(rand);
  const { at, level, highest, put, side, spotsTowards } = squared(cx, cz, facing, ground, kit);
  const topped = (b: Block, top: Block['top']) => { b.top = top; return b; };
  const mounds: Mound[] = [];
  const taken: { x: number; z: number; r: number }[] = []; // ground already used, off the lane

  // The great tomb: a platform with steps up the front, and on it a thick round
  // wall, broken down at the back, about a chamber with a robbed coffin. The
  // stones overhead close in towards a hole in the middle.
  {
    const kz = -14, HALF = 9.5, R = 7, T = 1.6, n = 16, floor = highest(0, kz, HALF) + 0.9;
    put(0, kz, HALF * 2, HALF * 2, level(0, kz) - 6, floor);
    for (let i = 1; i < 20; i++) {
      const z = kz + HALF + (i - 0.5) * TREAD_DEPTH, y = floor - i * TREAD_RISE, base = level(0, z);
      if (y <= base) break;
      put(0, z, 5, TREAD_DEPTH + 0.02, base - 2, y);
    }
    const chord = (r: number) => 2 * r * Math.tan(Math.PI / n) + 0.04, broken = Math.PI + between(-1.2, 1.2);
    for (let i = 0; i < n; i++) {
      const a = i * 2 * Math.PI / n;
      const ring = (r: number, d: number, y0: number, y1: number) =>
        put(Math.sin(a) * (r - d / 2), kz + Math.cos(a) * (r - d / 2), chord(r), d, floor + y0, floor + y1, false, a);
      const lost = Math.max(0, Math.cos(a - broken) - 0.3) * between(4, 7), high = 6.2 - lost;
      const b = ring(R, T, i === 0 ? 2.8 : -0.1, high);
      if (i !== 0) { spotsTowards(b, floor, 0, kz); spots.push(...faceSpots(b, floor, false)); }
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
    if (!whole) { rubble(...at(x, z), 7, 3); return; }
    put(x - s * (H - T / 2), z, T, 1.5, floor + 2.3, floor + 2.9);
    topped(put(x, z, H * 2 + 0.5, H * 2 + 0.6, floor + 2.9, floor + 4.3), 'ridge');
  };
  // A tall shaft on steps, with a pointed cap.
  const pillar: Small = (x, z) => {
    const base = highest(x, z, 1.5), h = between(4, 6);
    put(x, z, 3, 3, base - 3, base + 0.5);
    put(x, z, 2.4, 2.4, base - 3, base + 1);
    const shaft = put(x, z, 1.6, 1.6, base - 3, base + h);
    spots.push(...faceSpots(shaft, base + 0.4, true));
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
  };
  // A stone coffin raised on a step, its lid like a roof.
  const coffin: Small = (x, z) => {
    const base = highest(x, z, 1.6);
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
  return { blocks, mounds, spots: spots.filter((s, i) => (i < raised || inReach(s, ground, mounds)) && isOpen(s, blocks)), entrance: { x: gx, z: gz } };
}

// Whether a carving can be read standing on the ground. On the low side of
// something built level on a slope, it would be over your head.
const inReach = (s: Spot, ground: Ground, mounds: Mound[] = []) => [0.8, 1.2].every(d => {
  const x = s.x + Math.sin(s.facing) * d, z = s.z + Math.cos(s.facing) * d;
  return s.y - ground(x, z) - Math.max(0, ...mounds.map(m => moundHeight(m, x, z))) < 1.95;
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

const TILE = '#94634c', BRICK = '#86644f', POOL = '#46564d';

// A country house. Rooms stand round a colonnaded court with a pool; at the
// back is a raised dining hall, rounded at its far end, with a mosaic floor,
// and at each corner a square pavilion, some with their tiled roofs on. To one
// side is a walled garden, with a pavilion to climb to, and to the other a
// bathhouse and a store of great jars. Local +z is towards the gate.
function villaLayout(cx: number, cz: number, rand: () => number, ground: Ground): Layout {
  const kit = stonework(rand, ground), { blocks, spots, between, rubble, gateway } = kit;
  const facing = townFacing(rand);
  const { at, level, highest, put, side, spotsTowards } = squared(cx, cz, facing, ground, kit);
  const colored = (b: Block, tint: string, top?: Block['top']) => { b.tint = tint; if (top) b.top = top; return b; };
  // A straight wall with doorways at the given distances along it.
  const wall = (x0: number, z0: number, x1: number, z1: number, doors: number[], low: number, high: number, missing = 0.15, thick = 0.6) => {
    const length = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / length, uz = (z1 - z0) / length, DOOR = 0.8;
    let from = 0;
    for (const door of [...doors, length + DOOR]) {
      const to = door - DOOR;
      if (to - from > 0.3) side(x0 + ux * from, z0 + uz * from, x0 + ux * to, z0 + uz * to, thick, low, high, missing);
      from = door + DOOR;
    }
  };
  // Roof tiles come down in a heap.
  const tiles = (x: number, z: number, count: number, spread: number) => {
    const n = blocks.length;
    rubble(...at(x, z), count, spread);
    for (const b of blocks.slice(n)) if (rand() < 0.8) b.tint = TILE;
  };
  // Steps down from the edge of a raised floor until they meet the ground: n
  // is how far out from (x, z), in the direction (dx, dz).
  const steps = (x: number, z: number, dx: number, dz: number, width: number, floor: number) => {
    for (let i = 1; i < 20; i++) {
      const d = (i - 0.5) * TREAD_DEPTH, sx = x + dx * d, sz = z + dz * d, y = floor - i * TREAD_RISE, base = level(sx, sz);
      if (y <= base) break;
      put(sx, sz, dx ? TREAD_DEPTH + 0.02 : width, dx ? width : TREAD_DEPTH + 0.02, base - 2, y);
    }
  };

  const H = -16, OUT = 16, IN = 10, COLONNADE = 7, kept = between(1.8, 3.6); // the house's middle, and half its size, its court's, and the colonnade's

  // The dining hall first: its carvings are read from its own raised floor.
  {
    const back = H - OUT, front = H - IN, R = 5, n = 7;
    const floor = Math.max(highest(0, (back + front) / 2, R), highest(0, back - 2, 3)) + 0.3, deep = level(0, back) - 5;
    put(0, (back + front) / 2, R * 2, front - back, deep, floor);
    put(0, back, R * 2, R * 2, deep, floor, true);
    steps(0, front, 0, 1, 6, floor);
    const broken = between(0, Math.PI), wallOf = (b: Block) => spotsTowards(b, floor, 0, back + 1.5);
    for (let k = 0; k < n; k++) {
      const a = Math.PI / 2 + (k + 0.5) * Math.PI / n, r = R - 0.35;
      wallOf(put(Math.sin(a) * r, back + Math.cos(a) * r, 2 * R * Math.tan(Math.PI / n / 2) + 0.04, 0.7, deep, floor + 5.8 - 3.5 * Math.abs(Math.sin((a - broken) / 2)) * between(0.6, 1), false, a));
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) wallOf(put(s * (R - 0.35), back + 1 + i * 2, 0.7, 2.02, deep, floor + between(2.2, 5.5)));
      put(s * 2.4, front - 0.6, 0.8, 0.8, floor - 0.1, floor + 4, true);
    }
    if (rand() < 0.6) put(0, front - 0.6, 6, 0.9, floor + 4, floor + 4.6);
    // The mosaic: rings about a star, inside a dark border, with pieces gone.
    const S = 0.46, middle = back + 0.6, EDGE = 9;
    for (let x = -EDGE; x <= EDGE; x++) for (let z = -12; z <= 12; z++) {
      const px = x * S, pz = middle + z * S;
      if (Math.abs(px) > 4.3 || pz > front - 1.2 || (pz < back && Math.hypot(px, pz - back) > 4)) continue;
      if (rand() < 0.14) continue;
      const r = Math.hypot(x, z), star = Math.abs(x) === Math.abs(z) || x === 0 || z === 0;
      const PALE = '#b5ab94', RED = '#84574a', DARK = '#565b5c', GOLD = '#a68a55';
      const tint = Math.abs(x) === EDGE ? DARK : r < 1.2 ? GOLD : r < 4.5 ? (star ? RED : PALE)
        : r < 5.6 ? DARK : r < 7.4 ? (Math.round(Math.atan2(x, z) * 16 / Math.PI) % 2 ? RED : PALE) : r < 8.4 ? GOLD : (x + z) % 2 ? PALE : DARK;
      colored(put(px, pz, S - 0.02, S - 0.02, floor - 0.1, floor + 0.02), tint);
    }
  }
  const raised = spots.length;

  // Corner pavilions: square rooms, entered from the rooms beside them.
  const surely = Math.floor(rand() * 4);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], corner) => {
    const x = sx * 13, z = H + sz * 13, HALF = 3, T = 0.6, floor = highest(x, z, HALF), whole = corner === surely || rand() < 0.35;
    for (let k = 0; k < 4; k++) for (const i of [-1, 0, 1]) {
      const along = i * 1.9, out = HALF - T / 2, w = i ? 2.22 : 1.62;
      const [ox, oz] = [[along, out], [along, -out], [out, along], [-out, along]][k];
      const isDoor = i === 0 && k < 2 && Math.sign(oz) === -sz;
      if (isDoor && !whole) continue;
      const top = floor + (whole ? 4.4 : between(0.5, 3.6));
      const b = put(x + ox, z + oz, k < 2 ? w : T, k < 2 ? T : w, isDoor ? floor + 2.4 : level(x + ox, z + oz) - 3, top);
      if (!isDoor) spots.push(...faceSpots(b, level(x + ox, z + oz), true));
    }
    if (whole) colored(put(x, z, 7.2, 7.2, floor + 4.4, floor + 6.8), TILE, 'point');
    else tiles(x, z, 9, 3);
  });

  // The ranges of rooms between them. Doors give onto the court, and passages
  // lead out at the front and to either side.
  for (const s of [-1, 1]) {
    wall(s * 1.6, H + OUT, s * IN, H + OUT, [], 0.8, kept + 0.8);            // the front, either side of the way in
    wall(s * 1.6, H + IN, s * IN, H + IN, [4.2], 0.3, kept);
    wall(s * 1.6, H + IN, s * 1.6, H + OUT, [], 0.5, kept + 0.5);
    wall(s * 5, H - OUT, s * IN, H - OUT, [], 0.6, kept + 0.6);              // the back, either side of the hall
    wall(s * 5, H - IN, s * IN, H - IN, [2.5], 0.3, kept);
    wall(s * OUT, H - IN, s * OUT, H + IN, [IN], 0.6, kept + 0.6);           // the sides, three rooms each
    wall(s * IN, H - IN, s * IN, H + IN, [3.3, IN, 16.7], 0.3, kept);
    for (const dz of [-3.4, 3.4]) wall(s * IN, H + dz, s * OUT, H + dz, [], 0.2, kept, 0.3);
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
      put(x, H + z, 1, 1, base - 1, base + 0.2);
      put(x, H + z, 0.65, 0.65, base - 1, standing[i] ? top : base + between(0.4, 2.4), true);
      if (standing[i] && standing[next]) put((x + nx) / 2, H + (z + nz) / 2, Math.abs(nx - x) + 0.7, Math.abs(nz - z) + 0.7, top, top + 0.45);
    });
    const rim = highest(0, H, 3) + 0.4;
    for (const s of [-1, 1]) {
      put(0, H + s * 2.3, 6.4, 0.5, rim - 3, rim);
      put(s * 2.95, H, 0.5, 4.2, rim - 3, rim);
    }
    colored(put(0, H, 5.5, 4.2, rim - 3, rim - 0.12), POOL);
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
      if (whole) put(x, H, 0.35, 3.8, top, top + 0.25);
    }
    const px = g * 34.5, HALF = 3.2, floor = highest(px, H, HALF) + 2, whole = rand() < 0.7;
    const terrace = put(px, H, HALF * 2, HALF * 2, level(px, H) - 4, floor);
    spots.push(...faceSpots(terrace, level(px, H), true));
    steps(px - g * HALF, H, -g, 0, 2.6, floor);
    for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
      if ((x === 0 && z === 0) || (x === -g && z === 0)) continue; // the middle, and the head of the steps
      put(px + x * 2.7, H + z * 2.7, 0.6, 0.6, floor - 0.1, floor + (whole ? 2.8 : between(0.5, 2.8)), true);
    }
    if (whole) {
      put(px, H, 6.4, 6.4, floor + 2.8, floor + 3.1);
      colored(put(px, H, 6.9, 6.9, floor + 3.1, floor + 5), TILE, 'point');
    } else tiles(px, H, 8, 4);
    for (const s of [-1, 1]) for (const [x, w] of [[22, 7], [32, 8]]) {
      const bz = H + s * 8, bx = g * x;
      for (const e of [-1, 1]) {
        side(bx - w / 2, bz + e * 2, bx + w / 2, bz + e * 2, 0.3, 0.15, 0.35, 0.2);
        side(bx + e * w / 2, bz - 2, bx + e * w / 2, bz + 2, 0.3, 0.15, 0.35, 0.2);
      }
      if (rand() < 0.3) { rubble(...at(bx, bz), 4, 1.5); continue; }
      // A statue, or its feet and as much else as is left.
      const base = level(bx, bz), tall = between(0.3, 1.5);
      const plinth = put(bx, bz, 1.3, 1.3, base - 1, base + 1.9);
      spots.push(...faceSpots(plinth, base, true));
      put(bx, bz, 0.5, 0.5, base + 1.9, base + 1.9 + tall, true);
      if (tall > 1.1) put(bx, bz, 0.8, 0.4, base + 2.6, base + 3.1);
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
      spots.push(...faceSpots(b, base, false));
    }
    put(x, z, 4.2, 4.2, high - 3, high + 0.45, true);
    colored(put(x, z, 3.5, 3.5, high - 3, high + 0.5, true), POOL);
    const z0 = H + 1, z1 = H + 10, HALF = 5;
    wall(x - HALF, z0, x + HALF, z0, [HALF], 0.4, 2.6);
    wall(x - HALF, z1, x + HALF, z1, [HALF], 0.4, 2.6);
    for (const s of [-1, 1]) wall(x + s * HALF, z0, x + s * HALF, z1, [], 0.4, 2.6);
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
      const bx = x + i * 1.8, bz = (z0 + z1) / 2 + j * 2.4, base = level(bx, bz);
      if (rand() < 0.25) { const n = blocks.length; rubble(...at(bx, bz), 3, 0.7); for (const b of blocks.slice(n)) b.tint = TILE; continue; }
      colored(put(bx, bz, 1.2, 1.2, base - 1, base + 0.75, true), TILE);
      colored(put(bx, bz, 0.8, 0.8, base + 0.75, base + 0.95, true), BRICK);
    }
  }

  // The drive, between low posts, and the gate.
  const [gx, gz] = at(0, VILLA_GATE);
  gateway(gx, gz, facing);
  for (const s of [-1, 1]) {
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
  return { blocks, spots: spots.filter((s, i) => (i < raised || inReach(s, ground)) && isOpen(s, blocks) && hasRoom(s, blocks)), entrance: { x: gx, z: gz } };
}

const SOOT = '#24201d', SLAG = ['#37322f', '#423a35', '#2e2c2e', '#4d3f36'], SHERDS = [TILE, '#a3755a', '#7f5341', '#8d7a63'];
const DYES = [POOL, '#6d4a2f', '#5c3540']; // what's settled in the vats

// Workshops: a yard with two long sheds down one side and a row of domed
// kilns down the other, one at least broken open. At the back is a furnace
// with a tall brick chimney. Round about are heaps of black slag and broken
// pots, a fallen chimney, and dye vats fed by an aqueduct. Local +z is towards
// the gate.
function workshopsLayout(cx: number, cz: number, rand: () => number, ground: Ground): Layout {
  const kit = stonework(rand, ground), { blocks, spots, between, rubble, gateway } = kit;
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
        spots.push(...faceSpots(b, level(x + k * dx, z), false));
      }
      if (stands) put(x, z, 3, 0.7, floor + 3.1, floor + 5.7);
    }
  };
  // In one, stone benches and grindstones; in the other, what was made, in rows.
  shed(s * 15, -23, (bx, bz, floor) => {
    const base = level(bx, bz);
    if (rand() < 0.45) put(bx, bz, 1, 2.4, base - 0.5, Math.min(floor, base + 0.3) + 0.6);
    else if (rand() < 0.5) put(bx, bz, 1.2, 1.2, base - 0.5, base + 0.4, true);
  });
  shed(s * 28, -21, (bx, bz) => {
    for (const dz of [-1.5, -0.5, 0.5, 1.5]) {
      const base = level(bx, bz + dz);
      if (rand() < 0.45) colored(put(bx, bz + dz, 0.75, 0.75, base - 0.5, base + between(0.5, 1), true), pick(SHERDS));
    }
  });

  // The kilns: brick domes, black at the mouth. Broken ones are a ring of
  // wall round a floor of ash, open at the mouth.
  const broken = Math.floor(rand() * 4);
  [-21, -12, -3, 6].forEach((z, i) => {
    const x = o * 14, R = 3, base = highest(x, z, R), low = level(x, z) - 3, mouth = x - o * R;
    if (i === broken || rand() < 0.3) {
      const n = 12, high = between(0, Math.PI * 2);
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
    const a = between(0, Math.PI * 2), px = o * 22 + Math.cos(a) * 4.6, pz = 14 + Math.sin(a) * 4.6, g = level(px, pz);
    colored(put(px, pz, 0.6, 0.6, g - 0.3, g + between(0.4, 0.8), true), pick(SHERDS));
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
      put(mid, z, GAP + 1.4, 1.7, top, top + 0.45);
      for (const k of [-1, 1]) put(mid, z + k * 0.7, GAP + 1.4, 0.3, top + 0.4, top + 0.95);
    });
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
  return { blocks, spots: spots.filter(p => inReach(p, ground) && isOpen(p, blocks) && hasRoom(p, blocks)), entrance: { x: gx, z: gz } };
}

// How high a mound stands over the ground at a spot.
export function moundHeight(m: Mound, x: number, z: number): number {
  const t2 = ((x - m.x) ** 2 + (z - m.z) ** 2) / (m.r * m.r);
  return t2 < 1 ? m.h * (1 - t2) ** 1.5 : 0;
}

// Mounds as one mesh, following the ground beneath and coloured like it.
function earthMesh(mounds: Mound[], ground: Ground, { material, color, snowless }: Earth): THREE.Mesh {
  const RINGS = 9, AROUND = 28;
  const parts = mounds.map(m => {
    const pos: number[] = [], col: number[] = [], bare: number[] = [], index: number[] = [];
    for (let i = 0; i <= RINGS; i++) for (let k = 0; k <= AROUND; k++) {
      const a = k / AROUND * Math.PI * 2, r = m.r * i / RINGS, x = m.x + Math.sin(a) * r, z = m.z + Math.cos(a) * r, c = color(x, z);
      pos.push(x, ground(x, z) + moundHeight(m, x, z) - (i === RINGS ? 0.3 : 0), z);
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
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, material);
  parts.forEach(g => g.dispose());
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
  const stone = new THREE.Color('#86837d'), moss = new THREE.Color('#6d7350'), c = new THREE.Color();
  const parts = blocks.map(b => {
    const h = b.y1 - b.y0;
    const geo = b.round
      ? new THREE.CylinderGeometry(b.top === 'point' ? 0 : b.w * 0.46, b.w * 0.54, h, b.w > 2 ? 18 : 9).toNonIndexed()
      : new THREE.BoxGeometry(b.w, h, b.d).toNonIndexed();
    if (b.top && !b.round) {
      const p = geo.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, b.top === 'point' ? 0 : p.getX(i), p.getY(i), 0);
    }
    geo.rotateY(b.rot).translate(b.x, b.y0 + h / 2, b.z);
    const shade = 0.9 + rand() * 0.14, mossy = rand() * 0.45, n = geo.getAttribute('position').count;
    if (b.tint) c.set(b.tint).lerp(moss, mossy * 0.4).multiplyScalar(shade);
    else c.copy(stone).lerp(moss, mossy).multiplyScalar(shade);
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  });
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, material);
  parts.forEach(g => g.dispose());
  return mesh;
}

export class RuinSites {
  readonly group = new THREE.Group();
  private sites = new Map<string, Site>();
  private material = createModelMaterial(2.2); // or big shaded walls go nearly black

  constructor(private seed: string, private solids: Solids, private earth?: Earth) {}

  // Builds any sites that don't exist yet.
  sync(specs: SiteSpec[], metresPerTile: number, ground: Ground) {
    for (const { id, tile, isCapital, carvings = 0, artifact = null, kind = ruinKind(this.seed, id) } of specs) {
      if (this.sites.has(id)) continue;
      const rand = siteRandom(this.seed, id);
      const x = tile.tileX * metresPerTile, z = tile.tileY * metresPerTile;
      const { blocks, mounds = [], spots, entrance } = layOut(kind, x, z, isCapital, rand, ground);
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
      this.sites.set(id, {
        mesh, centre: new THREE.Vector3(x, ground(x, z), z),
        radius: Math.max(...blocks.map(b => Math.hypot(b.x - x, b.z - z) + Math.max(b.w, b.d))),
        top: Math.max(...blocks.map(b => b.y1)),
        carvings: panels, artifact: lying, mounds, earth,
      });
    }
  }

  clear() {
    for (const [id, s] of this.sites) {
      this.group.remove(s.mesh, ...s.carvings);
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
    const blockers = [...this.sites.values()].flatMap(s => s.earth ? [s.mesh, s.earth] : [s.mesh]);
    const hit = ray.intersectObjects([...targets, ...blockers], true)[0];
    if (!hit) return null;
    // Up to the thing hit: a carving, or the artifact group, not stonework.
    let o: THREE.Object3D | null = hit.object;
    while (o && !o.userData.ruinsId) o = o.parent;
    return o ? { ...o.userData as { ruinsId: string; stage?: number; artifact?: string }, distance: hit.distance } : null;
  }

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

// A carved panel at a spot: glyphs on dressed stone, set just proud of the face.
const carvingGeometry = new THREE.PlaneGeometry(PANEL.w, PANEL.h);
function carvingMesh(spot: Spot, text: string): THREE.Mesh {
  const texture = glyphTexture(text);
  const material = new THREE.MeshLambertMaterial({ map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const panel = new THREE.Mesh(carvingGeometry, material);
  panel.position.set(spot.x, spot.y, spot.z);
  // Upright, facing out from the wall; or turned to lie face up, its top towards the wall behind.
  panel.rotation.order = 'YXZ';
  panel.rotation.set(spot.flat ? -Math.PI / 2 : 0, spot.facing, 0);
  return panel;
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
