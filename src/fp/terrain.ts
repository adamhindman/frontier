// Pure terrain functions: turns the noise fields into a continuous heightfield
// plus a water surface. No Three.js or DOM here so it can be unit-tested and
// shared with game logic.
//
// All horizontal inputs are in tile space (Y down/south). Heights are in
// metres with sea level at 0.

import { type NoiseFunction2D } from 'simplex-noise';
import { createNoiseGenerators, sampleElevation, sampleMoisture, sampleRiver, sampleLake } from '../noise';
import { getBiome, type Biome } from '../biomes';

export const SEA_ELEV = 0.38;
export const METRES_PER_TILE = 6; // default; adjustable in the tuning panel

export interface TerrainSample {
  height: number;      // ground height, metres
  waterLevel: number;  // local water surface height, metres
  wet: number;         // > 0 inside a river, lake or sea; negative on land
  elev: number;
  moist: number;
  lake: number;        // > 0 in a lake and just round its shore, clear of any river through it; negative elsewhere
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export function smoothstep(a: number, b: number, v: number): number {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

export const MESH_CELL = 0.5; // tiles, the finest ground mesh's cells (terrainMesh.ts)

// Height of the ground as drawn close by: flat triangles between the mesh's
// corners, so nothing laid on it floats or sinks. Remembers the corners it's
// been asked about, so make a new one for each stretch of ground; or, for
// things that wander the whole way, one that doesn't remember.
export function drawnHeight(terrain: { sample(x: number, y: number): TerrainSample }, remember = true): (x: number, y: number) => number {
  const corners = new Map<string, number>(), C = MESH_CELL;
  const corner = (i: number, j: number) => {
    if (!remember) return terrain.sample(i * C, j * C).height;
    const key = `${i},${j}`;
    let h = corners.get(key);
    if (h === undefined) corners.set(key, h = terrain.sample(i * C, j * C).height);
    return h;
  };
  return (x, y) => {
    const i = Math.floor(x / C), j = Math.floor(y / C), u = x / C - i, v = y / C - j;
    const b = corner(i + 1, j), c = corner(i, j + 1);
    if (u + v < 1) { const a = corner(i, j); return a + (b - a) * u + (c - a) * v; }
    const d = corner(i + 1, j + 1);
    return d + (c - d) * (1 - u) + (b - d) * (1 - v);
  };
}

// The ground as drawn, as drawnHeight, and how wet, for what asks about it
// over and over wherever it goes, such as the animals: each sample takes
// microseconds, and made the garbage of most of the game. Remembers up to
// `most` corners, then forgets them all. Gives the same object each time,
// changed by the next call.
export function drawnGround(terrain: { sample(x: number, y: number): TerrainSample }, most: number): (x: number, y: number) => { height: number; wet: number } {
  const corners = new Map<number, TerrainSample>(), C = MESH_CELL, out = { height: 0, wet: 0 };
  const corner = (i: number, j: number) => {
    const key = i * 4194304 + j; // 2^22: distinct for 3,000 km either way
    let s = corners.get(key);
    if (s === undefined) {
      if (corners.size >= most) corners.clear();
      corners.set(key, s = terrain.sample(i * C, j * C));
    }
    return s;
  };
  return (x, y) => {
    const i = Math.floor(x / C), j = Math.floor(y / C), u = x / C - i, v = y / C - j;
    const b = corner(i + 1, j), c = corner(i, j + 1);
    if (u + v < 1) {
      const a = corner(i, j);
      out.height = a.height + (b.height - a.height) * u + (c.height - a.height) * v;
      out.wet = a.wet + (b.wet - a.wet) * u + (c.wet - a.wet) * v;
    } else {
      const d = corner(i + 1, j + 1);
      out.height = d.height + (c.height - d.height) * (1 - u) + (b.height - d.height) * (1 - v);
      out.wet = d.wet + (c.wet - d.wet) * (1 - u) + (b.wet - d.wet) * (1 - v);
    }
    return out;
  };
}

// Elevation [0,1] → metres. Gentle lowlands, then steepening into mountains;
// a linear mapping makes either the plains lumpy or the mountains flat.
export function elevationToHeight(elev: number): number {
  if (elev < SEA_ELEV) return -(SEA_ELEV - elev) * 150;
  const x = (elev - SEA_ELEV) / (1 - SEA_ELEV);
  return 40 * x + 620 * Math.pow(x, 2.6);
}

// Rivers carve the land rather than lying on it. Along each river line the
// land is lowered towards a valley floor that follows only the continental
// swell of the land, at a fraction of its rise, so water runs nearly level
// for kilometres. Away from the line the valley sides climb back to the
// untouched land; in high ground the valley is a pass or gorge, and above
// RIVER_ENDS the river gives out and its valley closes into the hills.
export const riverTuning = {
  floorRise: 0.35,   // share of the continental swell the valley floor keeps
  valleyWidth: 1,    // gentleness of valley sides: 2 climbs half as steeply
};
const FLOOR_MIN = 0.42; // the lowest valley floor: lowland plains. Lower turns wide valleys to beach.
const RIVER_ENDS = 0.7;     // original elevation where rivers give out
const RIPPLE_METRES = 150;  // metres per unit of the finest elevation octave: about ±6 m
const LAKE_SHORE = 0.3;     // how far past its water a lake's shore counts as the lake's, in `wet`
const SIDE_SLOPE = 0.3;    // a valley side's average rise, metres per metre; 1.5 times that at its steepest (about 24°)

// How far rivers get at an original elevation, 1 to 0 where they give out.
const reachAt = (elev: number) => smoothstep(RIVER_ENDS + 0.03, RIVER_ENDS - 0.05, elev);

// The inverse of elevationToHeight, for land.
function heightToElevation(h: number): number {
  if (h <= 0) return SEA_ELEV + h / 150;
  let x = Math.min(1, h / 660);
  for (let i = 0; i < 6; i++) {
    const f = 40 * x + 620 * Math.pow(x, 2.6) - h, df = 40 + 1612 * Math.pow(x, 1.6);
    x = Math.max(0, x - f / df);
  }
  return SEA_ELEV + x * (1 - SEA_ELEV);
}

const continental = (wx: number, wy: number, noise: NoiseFunction2D) => (noise(wx / 900, wy / 900) * 0.55 + 1) / 2;

// The valley floor, by the continental swell there.
const floorOf = (swell: number) => Math.max(FLOOR_MIN, SEA_ELEV + (swell - SEA_ELEV) * riverTuning.floorRise);

export function createTerrain(seed: string) {
  const { elevation, moisture, river } = createNoiseGenerators(seed);

  function sample(wx: number, wy: number): TerrainSample {
    // The finer octaves of the elevation noise (see sampleElevation). In high
    // country a little elevation is a lot of height, so they would make cliffs
    // of every ripple: the land's shape comes from the broad octaves, and the
    // ripples are added back as a few metres.
    // Each octave is looked up once and the sums done here just as sampleElevation
    // and valleyFloor do them, to the last bit: most of loading is spent in here.
    const swell = elevation(wx / 900, wy / 900) * 0.55, region = elevation(wx / 300, wy / 300) * 0.25;
    const local = elevation(wx / 80, wy / 80), fine = elevation(wx / 25, wy / 25);
    const ripples = fine * 0.04;
    const hills = local * 0.06;
    const land  = (swell + region + local * 0.12 + fine * 0.08 + 1) / 2 - ripples;
    const broad = land - hills; // only the continental and regional octaves
    const moist = sampleMoisture(wx, wy, moisture);
    const riverVal = sampleRiver(wx, wy, river);
    const lakeVal  = sampleLake(wx, wy, river);

    // The valley: strongest on the river line, fading with distance from it and
    // where the river gives out in high ground.
    const floor = floorOf((swell + 1) / 2);
    // Follows the broad lie of the land: following its hills too would
    // steepen every hillside where a valley closes.
    const reach = reachAt(broad);
    let elev = land, carve = 0;
    if (reach > 0 && land > floor) {
      // The valley floor is flat across the channel, and its sides climb no
      // steeper than SIDE_SLOPE, so a deep valley is a wide one. The sides
      // follow the river noise, whose rate of change over distance varies a
      // lot (the warp folds it), so their width in noise units is scaled by
      // that rate, measured over a few tiles. Where two river lines fold close
      // together the ridge between them is lowered rather than left a wall.
      const e = 3;
      const rate = Math.max(1e-3, Math.hypot(
        sampleRiver(wx + e, wy, river) - sampleRiver(wx - e, wy, river),
        sampleRiver(wx, wy + e, river) - sampleRiver(wx, wy - e, river)) / (2 * e));
      const landH = elevationToHeight(land), depth = landH - elevationToHeight(floor);
      const span = depth / (SIDE_SLOPE * METRES_PER_TILE / riverTuning.valleyWidth) * rate;
      const side = 1 - smoothstep(0.07, 0.07 + span, riverVal);
      carve = side * reach;
      const carved = landH - depth * carve;
      if (carved < landH) elev = heightToElevation(carved);
    }
    // The ripples go back in: in full in the lowlands, where they're a metre
    // or two, no more than RIPPLE_METRES of height higher up, and smoothed
    // away on valley floors.
    const x = clamp01((elev - SEA_ELEV) / (1 - SEA_ELEV));
    const metresPerUnit = (40 + 1612 * Math.pow(x, 1.6)) / (1 - SEA_ELEV);
    elev += ripples * Math.min(1, RIPPLE_METRES / metresPerUnit) * (1 - carve);

    // Water: river channels, and lakes in flat basins near the valley-floor level.
    const channel  = (0.07 - riverVal) / 0.07; // > 0 inside a river's course
    const riverWet = Math.min(channel, (reach - 0.85) / 0.1); // only where the valley is cut nearly to its floor
    const lakeWet  = Math.min((lakeVal - 0.78) / 0.04, (0.52 - elev) / 0.03, (elev - 0.42) / 0.02,
      (floor + 0.025 - elev) / 0.015);
    const inland   = Math.max(riverWet, lakeWet);

    // Inland water sits on the valley floor and eases down to 0 at the coast.
    // Along a river the land is the valley floor, which is smooth, so the
    // easing is too.
    const coast = smoothstep(SEA_ELEV, 0.46, elev);
    const waterLevel = Math.max(0, elevationToHeight(floor)) * coast;

    let height = elevationToHeight(elev);
    // Sharp ridgelines in the mountains, where the base noise alone is too round.
    const craggy = smoothstep(0.60, 0.80, elev);
    if (craggy > 0) {
      const ridge = (size: number) => 0.5 - Math.abs(elevation(wx / size + 47, wy / size + 13));
      height += craggy * (ridge(40) * 45 + ridge(15) * 16 + ridge(5) * 4);
    }
    // Ease the banks down to just above the water…
    const wet = Math.max(inland, (SEA_ELEV - elev) / 0.05);
    // Driven by distance from the channel, not by where water starts, which
    // changes abruptly where a river gives out in high ground.
    const banks = Math.max(smoothstep(-2.5, 0, channel) * reach, smoothstep(-2.5, 0, lakeWet));
    if (banks > 0) {
      const bank = waterLevel + 1.2 * coast * smoothstep(0, -0.4, wet);
      height += (bank - height) * banks;
    }
    // …then cut the bed below it, wherever there is water.
    if (wet > 0) height = Math.min(height, waterLevel) - 4 * smoothstep(0, 0.7, wet);

    // Sub-tile roughness, for close-up ground only; fades out at the waterline.
    const dry = smoothstep(0, -0.5, wet);
    height += dry * (elevation(wx / 5 + 91, wy / 5 + 17) * 0.35 + elevation(wx / 1.7, wy / 1.7) * 0.08);

    // Where high ground stops a river's current (see flow()) it's a lake too.
    const still = Math.min(riverWet + LAKE_SHORE, (0.5 - reachAt(land + ripples)) / 0.1, (elev - 0.4) / 0.01);
    return { height, waterLevel, wet, elev, moist, lake: Math.max(still, Math.min(lakeWet + LAKE_SHORE, -riverWet)) };
  }

  // Whether a spot is certainly dry, for combing country for water at a third of
  // the cost of a sample. Where it's false there may be water or not: ask sample().
  // Off every river's course and lake's basin, only the sea is left, and what's
  // above it stays so: valleys are cut no lower than FLOOR_MIN, which is further
  // above the sea than the ripples (0.04 at most) reach down.
  function surelyDry(wx: number, wy: number): boolean {
    return sampleLake(wx, wy, river) < 0.78 && sampleRiver(wx, wy, river) > 0.07
      && sampleElevation(wx, wy, elevation) > SEA_ELEV + 0.01;
  }

  function biomeOf(s: TerrainSample): Biome {
    if (s.elev < 0.28) return 'deep_water';
    if (s.wet > 0) return 'shallow_water';
    return getBiome(s.elev, s.moist);
  }

  // Which way a river carries a boat at (x, y): along the river line, towards
  // lower country (by the swell of the land, so that rivers on a level valley
  // floor still flow). `x, y` is a unit direction in tile space, scaled by how
  // far into the channel this is (0 at the banks and away from rivers, 1 mid-
  // stream); `fall` is how many metres the water drops per tile that way.
  // Lakes and the sea have no current.
  function flow(x: number, y: number): { x: number; y: number; fall: number } {
    const still = { x: 0, y: 0, fall: 0 };
    const land = sampleElevation(x, y, elevation);
    const reach = reachAt(land);
    const channel = (0.07 - sampleRiver(x, y, river)) / 0.07;
    const strength = smoothstep(0, 0.5, Math.min(channel, (reach - 0.5) / 0.1));
    if (strength <= 0) return still;
    // The river line runs across the river noise's gradient. Either side of
    // the line the gradient flips, so average its square (the structure
    // tensor) over a few points, which doesn't care about the sign.
    const h = 0.75;
    let a = 0, b = 0, c = 0;
    for (const [ox, oy] of [[h, 0], [-h, 0], [0, h], [0, -h]]) {
      const px = x + ox, py = y + oy;
      const gx = sampleRiver(px + 0.25, py, river) - sampleRiver(px - 0.25, py, river);
      const gy = sampleRiver(px, py + 0.25, river) - sampleRiver(px, py - 0.25, river);
      a += gx * gx; b += gx * gy; c += gy * gy;
    }
    if (a + c === 0) return still;
    const across = 0.5 * Math.atan2(2 * b, a - c);
    let tx = -Math.sin(across), ty = Math.cos(across); // along the river
    const span = 4; // tiles: both fields are smooth, so look a little way off
    if (continental(x + tx * span, y + ty * span, elevation) > continental(x - tx * span, y - ty * span, elevation)) {
      tx = -tx; ty = -ty;
    }
    const level = (d: number) => sample(x + tx * d, y + ty * d).waterLevel;
    const fall = Math.max(0, level(-span) - level(span)) / (2 * span);
    return { x: tx * strength, y: ty * strength, fall };
  }

  return { sample, surelyDry, biomeOf, flow };
}

export type Terrain = ReturnType<typeof createTerrain>;

// Nearest dry ground next to water, spiralling out from a fixed tile near the origin.
export function findStart(terrain: Terrain): { x: number; y: number } {
  for (let r = 0; r < 3000; r += 4) {
    for (let a = 0; a < 24; a++) {
      const x = 24 + Math.cos(a * Math.PI / 12) * r, y = 12 + Math.sin(a * Math.PI / 12) * r;
      const { wet, elev } = terrain.sample(x, y);
      if (wet > -0.6 && wet < -0.2 && elev > 0.42 && elev < 0.5) return { x, y };
    }
  }
  return { x: 24, y: 12 };
}
