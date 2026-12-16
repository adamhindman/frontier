// What the land is like along a stage of the directions: the rivers you'll
// cross, the country you'll pass through, whether it climbs. Read from the
// terrain by walking it several times, a little either side of the straight
// line, and kept only where most of those walks agree, so it stays true for
// anyone going roughly the right way. No Three.js or DOM.

import { bearingOf } from '../ruins';
import type { Terrain } from './terrain';

export interface Spot { x: number; y: number }

// Land the directions name. Beaches and water aren't country.
export type Country = 'forest' | 'plains' | 'desert' | 'swamp' | 'hills' | 'mountains' | 'snow';
const THROUGH: Record<Country, string> = {
  forest: 'woods', plains: 'open grassland', desert: 'desert', swamp: 'marsh', hills: 'hills', mountains: 'mountains', snow: 'snowfields',
};
const IN: Record<Country, string> = {
  forest: 'in woods', plains: 'on open grassland', desert: 'in the desert', swamp: 'in marshland', hills: 'in the hills', mountains: 'in the mountains', snow: 'in the snow',
};

export type WaterKind = 'river' | 'stream' | 'lake' | 'sea';
export interface Crossing { kind: WaterKind; at: number } // at: share of the way, 0 to 1

export interface Passing {
  crossings: Crossing[];
  country: { kind: Country; share: number }[]; // in order, each a broad band
  climb: number;                               // metres, end minus start
}

const OFFSETS = [-12, -6, 0, 6, 12]; // degrees either side of the straight line
const AGREE = 4;                      // walks out of five that must agree
const BAND_TILES = 30;                // a stretch of country this long or more counts
const LAND_STEP = 4;                  // tiles between looks at the country
const STREAM_TILES = 4;               // water narrower than this is a stream
const NEAR_ENDS = 4;                  // tiles: water at either end isn't on the way
const CLIMB = 150;                    // metres up or down worth mentioning

const along = (from: Spot, deg: number, dist: number): Spot => {
  const r = deg * Math.PI / 180;
  return { x: from.x + Math.sin(r) * dist, y: from.y - Math.cos(r) * dist };
};

export function countryAt(terrain: Terrain, p: Spot): Country | null {
  const s = terrain.sample(p.x, p.y);
  if (s.wet > 0) return null;
  const biome = terrain.biomeOf(s);
  return biome in THROUGH ? biome as Country : null;
}

function waterKind(terrain: Terrain, p: Spot, width: number): WaterKind {
  const f = terrain.flow(p.x, p.y);
  if (f.x !== 0 || f.y !== 0) return width < STREAM_TILES ? 'stream' : 'river';
  return terrain.sample(p.x, p.y).waterLevel < 1 ? 'sea' : 'lake';
}

// One walk out along a heading.
function walk(terrain: Terrain, from: Spot, heading: number, length: number): Passing {
  const crossings: Crossing[] = [];
  let wetFrom = -1;
  for (let d = 0; d <= length; d++) {
    const p = along(from, heading, d), wet = terrain.sample(p.x, p.y).wet > 0;
    if (wet && wetFrom < 0) wetFrom = d;
    if ((!wet || d === length) && wetFrom >= 0) {
      const width = d - wetFrom, middle = (wetFrom + d) / 2;
      if (wetFrom > NEAR_ENDS && d < length - NEAR_ENDS) {
        crossings.push({ kind: waterKind(terrain, along(from, heading, middle), width), at: middle / length });
      }
      wetFrom = -1;
    }
  }

  // Bands of country, ignoring water and beaches, then only the broad ones.
  const bands: { kind: Country; tiles: number }[] = [];
  for (let d = 0; d <= length; d += LAND_STEP) {
    const kind = countryAt(terrain, along(from, heading, d));
    if (!kind) continue;
    const last = bands[bands.length - 1];
    if (last?.kind === kind) last.tiles += LAND_STEP; else bands.push({ kind, tiles: LAND_STEP });
  }
  const country: Passing['country'] = [];
  for (const b of bands.filter(b => b.tiles >= BAND_TILES)) {
    const last = country[country.length - 1];
    if (last?.kind === b.kind) last.share += b.tiles / length; else country.push({ kind: b.kind, share: b.tiles / length });
  }
  const end = along(from, heading, length);
  return { crossings, country, climb: terrain.sample(end.x, end.y).height - terrain.sample(from.x, from.y).height };
}

// What most people going from one spot towards another would pass.
export function passing(terrain: Terrain, from: Spot, to: Spot): Passing {
  const length = Math.hypot(to.x - from.x, to.y - from.y), heading = bearingOf(to.x - from.x, to.y - from.y);
  const walks = OFFSETS.map(off => walk(terrain, from, heading + off, length));
  const middle = walks[OFFSETS.indexOf(0)];
  const river = (k: WaterKind) => k === 'river' || k === 'stream';
  const crossings = middle.crossings.filter(c => walks.filter(w =>
    w.crossings.some(o => river(o.kind) === river(c.kind) && Math.abs(o.at - c.at) < 0.2)).length >= AGREE);
  // Bands most walks agree on; dropping one can leave its neighbours alike, so merge those.
  const country: Passing['country'] = [];
  for (const c of middle.country.filter(c => walks.filter(w => w.country.some(o => o.kind === c.kind)).length >= AGREE)) {
    const last = country[country.length - 1];
    if (last?.kind === c.kind) last.share += c.share; else country.push({ ...c });
  }
  return { crossings, country, climb: middle.climb };
}

const WHEN = (at: number) => at < 0.33 ? 'early on' : at < 0.67 ? 'about halfway' : 'towards the end';
const NUMBER = ['', 'a', 'two', 'three', 'four'];

// A sentence or two about the way, at most `most` of them, or none.
export function remarks({ crossings, country, climb }: Passing, most = 2): string[] {
  const said: string[] = [];
  const flowing = crossings.filter(c => c.kind === 'river' || c.kind === 'stream');
  if (flowing.length === 1) said.push(`You’ll cross a ${flowing[0].kind} ${WHEN(flowing[0].at)}.`);
  else if (flowing.length > 1) {
    const rivers = flowing.filter(c => c.kind === 'river').length, streams = flowing.length - rivers;
    const named = [rivers && `${NUMBER[Math.min(4, rivers)]} river${rivers > 1 ? 's' : ''}`, streams && `${NUMBER[Math.min(4, streams)]} stream${streams > 1 ? 's' : ''}`].filter(Boolean);
    said.push(`You’ll cross ${named.join(' and ')} on the way.`);
  }
  const still = crossings.find(c => c.kind === 'lake' || c.kind === 'sea');
  if (still) said.push(still.kind === 'lake' ? `There’s a lake in the way ${WHEN(still.at)}.` : `There’s open water to cross ${WHEN(still.at)}.`);

  if (country.length > 1) said.push(`The way leads through ${country.slice(0, 3).map(c => THROUGH[c.kind]).join(', then ')}.`);
  else if (country.length === 1 && country[0].share >= 0.6) said.push(`It’s ${THROUGH[country[0].kind]} most of the way.`);

  if (Math.abs(climb) >= CLIMB) said.push(climb > 0 ? 'The land climbs much of the way.' : 'The land falls away much of the way.');
  return said.slice(0, most);
}

// Where the goal stands, by most of the ground around it, or null if mixed.
export function setting(terrain: Terrain, at: Spot): string | null {
  const looks = [at, ...Array.from({ length: 8 }, (_, i) => along(at, i * 45, 6))].map(p => countryAt(terrain, p));
  const counts = new Map<Country, number>();
  for (const c of looks) if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
  const [best] = [...counts].sort((a, b) => b[1] - a[1]);
  return best && best[1] >= 6 ? IN[best[0]] : null;
}
