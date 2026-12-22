// Herds: where they live and what they do. Never saved: the same herds stand
// in the same country each time you pass, wherever they ran off to last time.
//
// Each 60-tile cell may hold a herd, chosen by the country at a spot in it:
// deer at forest edges and in open country near it, moose in swamps, bison and
// horses on the plains, sheep in the hills, goats in the mountains. Only cells
// near you are alive. A herd grazes, drifting slowly, each animal wandering
// about its place in the herd and looking up now and then. Come within its
// wary distance and they stop, heads up, and watch you; closer, or lingering
// near, and they bolt together, away from you and round water, and run some
// way before settling again. Keep your distance and they graze again, still
// watchful. How near they let you, how long they watch and how far they run
// differ by kind (HERDS): deer are the quickest to go, bison the slowest.
// Each animal steers round trunks, water and cliffs, and tilts with the ground.
//
// All those distances stretch and shrink with how plainly each of them can see
// or hear you (stealth.ts, and `sight` for what's in the way). Wary, they grow
// suspicious while they can tell you're there, until they bolt; keep still or
// out of sight and they soon go back to grazing.
//
// A shot puts every herd in earshot to flight (startle). An animal that's hit
// (wound) drops dead, or leaves the others as a herd of its own, slowed and
// perhaps bleeding to death. The dead lie where they fell until you've gone,
// and like the rest are whole again when you come back. Harvested, one's gone
// (take), and remains.ts draws what's left.
//
// Rabbits live in warrens instead, on a finer grid and alive only nearer you:
// they feed out from their burrows, up to 20 m by day and 30 m at dusk, the
// turf nearest the burrows kept cropped short (warrenLawns, for grass.ts);
// they sit up to watch you, and close to, each dashes down a burrow
// and stays there until you've gone.

import type { Biome } from '../biomes';
import { randomFrom } from './landmarks';
import type { Presence } from './stealth';
import type { TerrainSample } from './terrain';
import { buildHoofed, coatFor, type Rig } from './animalShapes';
import { TROT, WALK, advance, motionAt, watch, type Motion } from './animalMotion';

export const CELL = 60; // tiles
export const LIVE = 900; // metres within which herds are alive (and drawn)

export interface HerdKind {
  members: string[];    // the first animal's kind, then the rest's: a stag leads hinds
  size: [number, number];
  home: Partial<Record<Biome, number>>; // the chance of a herd in a cell whose spot is this country
  spread: number;       // metres between neighbours
  // Temperament.
  wary: number;         // metres at which they stop and watch you
  flight: number;       // and bolt
  pressed: number;      // how much further off they bolt if you come straight at them, at walking pace
  // (These are for when you're seen as plainly as 1 in stealth.ts; walking upright in the open is 2.)
  patience: number;     // seconds they'll put up with you halfway between wary and flight
  settle: number;       // seconds of you keeping your distance before they graze again, watched
  lookout: number;      // the share of a grazing herd with its head up
  run: number;          // metres they run before settling
  bolt: number;         // metres a second they flee at: always more than you can sprint (about 13 down a gentle slope)
  lag: number;          // seconds the slowest is behind the first to bolt
  climber: boolean;     // at home on steep ground
  health: number;       // how much of WOUNDS' damage kills it
  // A hunter's ways, for wolves: lying up through most of the day and
  // travelling from dusk to dawn, in single file, over a wide range, stopping
  // at night to howl together.
  pack?: { roam: number; range: number; gap: number; howlEvery: number };
  // A burrower's ways, for rabbits: they live in warrens, many to the mile
  // (WARREN_CELL), `holes` burrows to each. Put to flight, each runs for the
  // burrow that takes it furthest from you, and goes down it; after `hide`
  // seconds below, and once you're no nearer than `wary`, they come up one
  // by one, sitting up to look about before they feed again.
  // They feed out to `range` metres from a burrow: the first by day, the
  // second at dusk.
  warren?: { holes: [number, number]; hide: [number, number]; range: [number, number] };
}
export const HERDS: Record<string, HerdKind> = {
  // Deer are the quickest to go, in great bounds. As many graze in open country as in the woods, where they're hard to see.
  deer:  { members: ['stag', 'doe'], size: [3, 8], home: { forest: 0.35, plains: 0.2, hills: 0.2 }, spread: 6,
    wary: 30, flight: 16, pressed: 1.3, patience: 6, settle: 40, lookout: 0.35, run: 220, bolt: 17, lag: 0.2, climber: false, health: 100 },
  // A moose lets you nearer, watches a long while, and makes off.
  moose: { members: ['moose'], size: [1, 1], home: { swamp: 0.35, forest: 0.1 }, spread: 0,
    wary: 20, flight: 8, pressed: 1.3, patience: 15, settle: 12, lookout: 0.15, run: 120, bolt: 14.5, lag: 0, climber: false, health: 240 },
  // Bison hardly mind you: they soon graze again, and lumber off late and not far.
  bison: { members: ['bison'], size: [8, 22], home: { plains: 0.28, hills: 0.08 }, spread: 7,
    wary: 20, flight: 8, pressed: 1.15, patience: 30, settle: 8, lookout: 0.08, run: 120, bolt: 14.5, lag: 1.6, climber: false, health: 300 },
  // Horses are watchful and run far, all together.
  horse: { members: ['horse'], size: [5, 12], home: { plains: 0.16, desert: 0.12, hills: 0.1 }, spread: 6,
    wary: 30, flight: 15, pressed: 1.25, patience: 8, settle: 20, lookout: 0.2, run: 300, bolt: 18, lag: 0.4, climber: false, health: 200 },
  sheep: { members: ['sheep'], size: [4, 10], home: { hills: 0.22, mountains: 0.18 }, spread: 5,
    wary: 27, flight: 13, pressed: 1.2, patience: 10, settle: 15, lookout: 0.2, run: 160, bolt: 14.5, lag: 0.6, climber: true, health: 80 },
  // Goats trust their crags: they bolt late and not far, uphill if they can.
  goat:  { members: ['goat'], size: [3, 7], home: { mountains: 0.28, snow: 0.14 }, spread: 5,
    wary: 25, flight: 11, pressed: 1.2, patience: 10, settle: 12, lookout: 0.3, run: 130, bolt: 14.5, lag: 0.3, climber: true, health: 80 },
  // Wolves keep their distance: they get up and watch you from far off, then
  // run, and soon stop to look back.
  wolf:  { members: ['wolf'], size: [3, 7], home: { forest: 0.03, hills: 0.03, mountains: 0.03, snow: 0.07, plains: 0.015 }, spread: 4,
    wary: 33, flight: 20, pressed: 1, patience: 10, settle: 30, lookout: 0.5, run: 180, bolt: 16, lag: 0.6, climber: false, health: 80,
    pack: { roam: TROT * 0.85, range: 500, gap: 3.2, howlEvery: 150 } },
  // Rabbits sit tight until you're close, then dash for their burrows.
  rabbit: { members: ['rabbit'], size: [2, 6], home: { plains: 0.3, hills: 0.3, forest: 0.12, desert: 0.12, beach: 0.08 }, spread: 3,
    wary: 15, flight: 7, pressed: 1.4, patience: 8, settle: 20, lookout: 0.3, run: 0, bolt: 15, lag: 0.5, climber: false, health: 15,
    warren: { holes: [2, 5], hide: [20, 60], range: [20, 30] } },
};

// Where a ball strikes an animal (animalHits.ts), and what it does there: the
// damage at once, then what it loses each second from bleeding, until it
// drops. One lamed goes on at about half its pace. Through the lungs, most
// run a little way first.
export type Zone = 'head' | 'heart' | 'neck' | 'lungs' | 'body' | 'leg';
export const WOUNDS: Record<Zone, { damage: number; bleed: number; lames?: boolean }> = {
  head:  { damage: Infinity, bleed: 0 },
  heart: { damage: Infinity, bleed: 0 },
  neck:  { damage: 120, bleed: 5 },
  lungs: { damage: 75, bleed: 6 },
  body:  { damage: 45, bleed: 1.2 },
  leg:   { damage: 25, bleed: 0, lames: true },
};

// How far from its burrows a warren feeds at this hour: its day's range,
// widening through the evening to its dusk range from 7 to 9 p.m., and
// narrowing again by 10.
export function rangeAt(warren: NonNullable<HerdKind['warren']>, hour: number): number {
  const ramp = (a: number, b: number) => Math.min(1, Math.max(0, (hour - a) / (b - a)));
  const dusk = ramp(17, 19) * (1 - ramp(21, 22));
  return warren.range[0] + (warren.range[1] - warren.range[0]) * dusk;
}

export const WARREN_CELL = 12; // tiles
const WARREN_LIVE = 160;       // metres within which warrens are alive

// When a pack is on the move: from dusk to dawn, and for a while now and then
// through the day (`offset`, hours, is each pack's own).
export const packAwake = (hour: number, offset: number) => hour >= 19 || hour < 6.5 || (hour + offset) % 6 < 1.5;
export const isNight = (hour: number) => hour >= 20 || hour < 5.5;
export const HOWL = 9; // seconds a pack's howl lasts

export interface HerdTerrain {
  sample(x: number, y: number): TerrainSample;
  biomeOf(s: TerrainSample): Biome;
}

// Where a cell's herd lives, if it has one: its kind, home (tiles) and members.
// A warren's burrows too, metres from its middle.
export interface HerdPlan {
  id: string; kind: string; x: number; y: number;
  members: { kind: string; dx: number; dy: number; coat: number; shade: number }[];
  holes?: { dx: number; dy: number }[];
}

export function herdIn(terrain: HerdTerrain, seed: string, cx: number, cy: number): HerdPlan | null {
  return planIn(terrain, `herd:${seed}:${cx},${cy}`, `${cx},${cy}`, cx, cy, CELL, false);
}
// A warren, in the finer grid of WARREN_CELL.
export function warrenIn(terrain: HerdTerrain, seed: string, cx: number, cy: number): HerdPlan | null {
  return planIn(terrain, `warren:${seed}:${cx},${cy}`, `w${cx},${cy}`, cx, cy, WARREN_CELL, true);
}

// How freely grass grows at (x, y) tiles: rabbits keep it cropped short about
// their warrens, so they're seen there, and grass grows back further off.
// m is metres to a tile. Remembers warrens it has looked up, but not too many.
export function warrenLawns(terrain: HerdTerrain, seed: string, m: () => number): (x: number, y: number) => number {
  // Each warren's middle (tiles) and how far its lawn reaches (metres).
  const lawns = new Map<string, { x: number; y: number; lawn: number } | null>();
  const warren = (cx: number, cy: number) => {
    const key = `${cx},${cy}`;
    let found = lawns.get(key);
    if (found === undefined) {
      if (lawns.size > 4000) lawns.clear();
      const plan = warrenIn(terrain, seed, cx, cy);
      found = plan?.holes ? { x: plan.x, y: plan.y, lawn: Math.max(...plan.holes.map(h => Math.hypot(h.dx, h.dy))) + 5 } : null;
      lawns.set(key, found);
    }
    return found;
  };
  return (x, y) => {
    const cx = Math.floor(x / WARREN_CELL), cy = Math.floor(y / WARREN_CELL), metres = m();
    let growth = 1;
    for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
      const plan = warren(i, j);
      if (!plan) continue;
      const { lawn } = plan, d = Math.hypot(x - plan.x, y - plan.y) * metres;
      if (d < lawn) growth = Math.min(growth, 0.3 + 0.7 * Math.max(0, (d - lawn * 0.6) / (lawn * 0.4)));
    }
    return growth;
  };
}

function planIn(terrain: HerdTerrain, key: string, id: string, cx: number, cy: number, cell: number, warrens: boolean): HerdPlan | null {
  const rand = randomFrom(key);
  const x = (cx + rand()) * cell, y = (cy + rand()) * cell, s = terrain.sample(x, y);
  if (s.wet > -0.3) return null;
  const biome = terrain.biomeOf(s), roll = rand();
  let at = 0;
  for (const [kind, herd] of Object.entries(HERDS)) {
    if (!!herd.warren !== warrens) continue;
    if (roll >= (at += herd.home[biome] ?? 0)) continue;
    const [least, most] = herd.size, n = least + Math.floor(rand() * (most - least + 1));
    const reach = herd.spread * Math.sqrt(n) * 0.6;
    const members = Array.from({ length: n }, (_, i) => {
      const a = rand() * Math.PI * 2, d = i === 0 ? 0 : reach * Math.sqrt(rand());
      return { kind: herd.members[Math.min(i, herd.members.length - 1)], dx: Math.cos(a) * d, dy: Math.sin(a) * d, coat: rand(), shade: rand() };
    });
    if (!herd.warren) return { id, kind, x, y, members };
    const [few, many] = herd.warren.holes, holes = Array.from({ length: few + Math.floor(rand() * (many - few + 1)) }, (_, i) => {
      const a = rand() * Math.PI * 2, d = i === 0 ? 0 : 1.5 + reach * 1.2 * Math.sqrt(rand());
      return { dx: Math.cos(a) * d, dy: Math.sin(a) * d };
    });
    return { id, kind, x, y, members, holes };
  }
  return null;
}

// What a herd is doing now.
type Mode = 'calm' | 'wary' | 'flee';

export interface Animal {
  kind: string;
  rig: Rig;
  coat: ReturnType<typeof coatFor>;
  x: number; z: number; y: number; // metres
  heading: number;                 // radians, 0 facing +z (south), + turning towards +x
  m: Motion;
  slot: [number, number];          // its place in the herd, metres from the middle
  until: number;                   // seconds before it next changes its mind
  looking: number;                 // where it's glancing while grazing, + to its left
  leg: number;                     // its natural pace: walking or trotting speed = gait * leg
  lag: number;                     // seconds it takes to bolt after the first
  rank: number;                    // its place in the herd's order: 0 leads a pack's file
  body: number;                    // metres from its middle that it keeps off tree trunks
  pitch: number; roll: number;     // tilted with the ground: nose up, left side up (radians)
  // A burrower's: seconds it's been underground, or -1 if it's above; the
  // burrow it's running for; and how long it'll stay down.
  under: number; hole: number; hide: number;
  health: number;                  // it dies at 0
  bleed: number;                   // and loses this much of it a second
  lame: boolean;
  fall: number;                    // seconds since it dropped dead
  side: number;                    // which way it falls: 1 onto its right, -1 onto its left
  harvested: number;               // the share of the work of harvesting it done (harvest.ts)
  sees: number;                    // how much of you it can see past what's in the way, 0 to 1
  glance: number;                  // seconds until that's looked into again
}

export interface Herd {
  plan: HerdPlan;
  kind: HerdKind;
  x: number; z: number;            // the middle, metres
  homeX: number; homeZ: number;
  drift: number;                   // which way it's drifting, radians
  mode: Mode;
  since: number;                   // seconds in this mode
  away: [number, number];          // which way it's running, a unit vector
  ran: number;                     // metres run
  near: number;                    // how far you are from the nearest of them, metres
  closing: number;                 // how fast you're coming nearer, metres a second (smoothed)
  still: number;                   // seconds since you last came nearer
  suffer: number;                  // metres within which they no longer graze: `wary`, or nearer once they've settled with you about
  suspicion: number;               // 0 to 1, when they bolt: grows while they're wary and can tell you're there, and fades while they graze
  lost: number;                    // seconds since they could last tell you were there
  animals: Animal[];               // the living
  fallen: Animal[];                // the dead, where they lie
  // A pack's: when it's on the move through the day (hours, its own), and its howling.
  offset: number;
  howling: number;                 // seconds of the howl so far, or -1 if not howling
  nextHowl: number;                // seconds until it next howls, if it's night and they're at ease
  holes: [number, number, number][]; // a warren's burrows: where each is, metres
}

// Trunks to keep off, if the herds are told of them: whether something `body`
// metres round at (x, z) metres would touch one.
export type Blocked = (x: number, z: number, body: number) => boolean;

const rigs = new Map<string, Rig>();
const rigOf = (kind: string) => { let r = rigs.get(kind); if (!r) rigs.set(kind, r = buildHoofed(kind).rig); return r; };

const PLAIN: Presence = { seen: 1, heard: 1 }; // noticed at just the distances in HERDS
const HEAD_DOWN = 0.75; // how far off a grazing or resting animal sees you, as a share of one that's looking up
const LEAST = 0.25;     // the share of `flight` within which they always bolt, however well you're hidden
const NOTICED = 0.35;   // how suspicious they are as they look up
const SHAKEN = 0.6;    // how suspicious they still are after bolting

const STRAY = '#'; // in the key of a wounded animal gone off by itself, after its herd's

// Herds come to life in one grid, warrens in a finer one, nearer you.
const LAYERS = [
  { cell: CELL, live: LIVE, plan: herdIn, prefix: '' },
  { cell: WARREN_CELL, live: WARREN_LIVE, plan: warrenIn, prefix: 'w' },
];

export class Herds {
  readonly live = new Map<string, Herd>();
  blocked: Blocked = () => false;
  // The height of the ground as drawn at (x, z) metres, scaled, if the herds
  // are told of it, so that small animals stand on it rather than in or over it.
  surface: ((x: number, z: number) => number) | null = null;
  // The ground as drawn at (x, y) tiles, and how wet, if the herds are told of
  // it (terrain.ts drawnGround): quicker than the terrain's own samples.
  drawn: ((x: number, y: number) => { height: number; wet: number }) | null = null;
  // How much of you shows from an eye at (x, y, z) metres, 0 to 1, if the
  // herds are told of what's in the way.
  sight: (x: number, y: number, z: number) => number = () => 1;
  private hour = 12;
  private you: Presence = PLAIN;
  private empty = new Set<string>(); // cells near you with nothing in them
  private strays = 0; // wounded animals gone off by themselves, so far

  constructor(private terrain: HerdTerrain, private seed: string) {}

  clear() { this.live.clear(); this.empty.clear(); }

  // Packs of wolves whose homes are within `radius` metres of (px, pz), alive
  // or not, for their howls to be heard from far off: where each is, metres.
  packsNear(px: number, pz: number, m: number, radius: number): { id: string; x: number; z: number }[] {
    const span = Math.ceil(radius / m / CELL), pcx = Math.floor(px / m / CELL), pcy = Math.floor(pz / m / CELL), found = [];
    for (let cy = pcy - span; cy <= pcy + span; cy++) for (let cx = pcx - span; cx <= pcx + span; cx++) {
      const plan = herdIn(this.terrain, this.seed, cx, cy);
      if (!plan || !HERDS[plan.kind].pack) continue;
      const herd = this.live.get(plan.id), x = herd?.x ?? plan.x * m, z = herd?.z ?? plan.y * m;
      if (Math.hypot(x - px, z - pz) <= radius) found.push({ id: plan.id, x, z });
    }
    return found;
  }

  // Brings herds near (px, pz) to life, drops far ones, and moves them on by
  // dt seconds. Positions are metres; m metres to a tile, vs the vertical
  // scale; `hour` the time of day, which wolves go by; `you`, how plainly you
  // can be seen and heard (stealth.ts).
  update(dt: number, px: number, pz: number, m: number, vs: number, hour = 12, you = PLAIN) {
    this.hour = hour;
    this.you = you;
    const near = new Set<string>();
    for (const { cell, live, plan: planOf, prefix } of LAYERS) {
      const span = Math.ceil(live / m / cell), pcx = Math.floor(px / m / cell), pcy = Math.floor(pz / m / cell);
      for (let cy = pcy - span; cy <= pcy + span; cy++) for (let cx = pcx - span; cx <= pcx + span; cx++) {
        const mx = Math.max(cx * cell * m - px, 0, px - (cx + 1) * cell * m), mz = Math.max(cy * cell * m - pz, 0, pz - (cy + 1) * cell * m);
        if (Math.hypot(mx, mz) > live) continue;
        const key = `${prefix}${cx},${cy}`; // the id of a plan there
        near.add(key);
        if (this.empty.has(key) || this.live.has(key)) continue;
        const plan = planOf(this.terrain, this.seed, cx, cy);
        if (plan) this.live.set(key, this.wake(plan, m, vs));
        else this.empty.add(key);
      }
    }
    for (const [key, herd] of this.live) {
      // Not while it's still about, however far from home it has run.
      const far = Math.hypot(herd.x - px, herd.z - pz) > (herd.kind.warren ? WARREN_LIVE : LIVE);
      if (far && !near.has(key)) this.live.delete(key);
    }
    for (const key of this.empty) if (!near.has(key)) this.empty.delete(key);
    if (dt > 0) for (const herd of this.live.values()) this.step(herd, dt, px, pz, m, vs);
  }

  // A shot, heard from (x, z) metres: every herd within `radius` bolts from it.
  startle(x: number, z: number, radius: number) {
    for (const herd of this.live.values()) if (herd.animals.some(a => a.under < 0 && Math.hypot(a.x - x, a.z - z) < radius)) this.bolt(herd, x, z);
  }

  private bolt(herd: Herd, x: number, z: number) {
    if (!herd.animals.length) return;
    herd.away = norm([herd.x - x, herd.z - z]);
    herd.ran = 0;
    herd.howling = -1;
    herd.suffer = herd.kind.wary;
    herd.suspicion = SHAKEN;
    if (herd.mode === 'flee') return;
    herd.mode = 'flee';
    herd.since = 0;
    if (herd.kind.warren) for (const a of herd.animals) if (a.under < 0) this.chooseHole(herd, a, x, z);
  }

  // Wounds an animal with a ball travelling along (dx, dz), fired from (x, z).
  // It drops, or goes off by itself, as hurt animals do, while the rest bolt.
  wound(herd: Herd, a: Animal, zone: Zone, dx: number, dz: number, x: number, z: number) {
    const { damage, bleed, lames } = WOUNDS[zone];
    a.health -= damage;
    a.bleed += bleed;
    a.lame ||= !!lames;
    a.side = dx * Math.cos(a.heading) - dz * Math.sin(a.heading) > 0 ? -1 : 1; // over, the way the ball was going
    if (a.health <= 0) this.drop(herd, a);
    else if (herd.animals.length > 1 && !herd.kind.warren) {
      herd.animals = herd.animals.filter(o => o !== a);
      Object.assign(a, { slot: [0, 0], lag: 0, rank: 0 });
      const alone: Herd = { ...herd, x: a.x, z: a.z, homeX: a.x, homeZ: a.z, mode: 'calm', near: Infinity, closing: 0, animals: [a], fallen: [], nextHowl: Infinity, holes: [] };
      this.live.set(`${herd.plan.id}${STRAY}${this.strays++}`, alone);
      this.bolt(alone, x, z);
    }
    this.bolt(herd, x, z);
  }

  private drop(herd: Herd, a: Animal) {
    herd.animals = herd.animals.filter(o => o !== a);
    herd.fallen.push(a);
    a.health = a.bleed = a.fall = 0;
    if (!herd.animals.length) { herd.mode = 'calm'; herd.howling = -1; }
  }

  // Takes away one of the dead, harvested. False if it isn't there any more.
  take(a: Animal): boolean {
    for (const herd of this.live.values()) if (herd.fallen.includes(a)) {
      herd.fallen = herd.fallen.filter(o => o !== a);
      return true;
    }
    return false;
  }

  // Falling: its legs give, it topples onto its side, sliding on a little if it was running.
  private topple(a: Animal, dt: number, m: number, vs: number) {
    const takes = 0.3 + 0.45 * Math.sqrt(a.rig.shoulder); // seconds: longer for a bigger animal
    if (a.fall > takes + 1.5) return;
    a.fall += dt;
    a.m.speed *= Math.exp(-dt * 3.5);
    const fx = Math.sin(a.heading), fz = Math.cos(a.heading), nx = a.x + fx * a.m.speed * dt, nz = a.z + fz * a.m.speed * dt;
    if (!this.blocked(nx, nz, a.body)) { a.x = nx; a.z = nz; }
    a.m.limp = Math.min(1, a.fall / takes);
    const over = a.m.limp ** 2, high = a.rig.leg;
    const along = this.grade(a.x, a.z, fx, fz, m, vs), across = Math.atan(this.grade(a.x, a.z, fz, -fx, m, vs));
    a.pitch = -Math.atan(along);
    a.roll = a.side * over * Math.PI / 2 + across * (0.4 + 0.6 * over);
    // It turns about its feet, so once it's down its middle is off to that side.
    const off = high * Math.sin(a.roll), lies = this.standAt(a.x - off * fz, a.z + off * fx, m, vs) + a.rig.width * 0.42 - high * Math.cos(a.roll);
    const stood = this.standAt(a.x, a.z, m, vs);
    a.y = stood + (lies - stood) * over;
  }

  // (Which may be the same object each time: read it before asking again.)
  private ground(x: number, z: number, m: number): { height: number; wet: number } {
    return this.drawn ? this.drawn(x / m, z / m) : this.terrain.sample(x / m, z / m);
  }
  // Where something stands at (x, z): on the ground as drawn, if known.
  private standAt(x: number, z: number, m: number, vs: number) { return this.surface?.(x, z) ?? this.ground(x, z, m).height * vs; }

  // Somewhere an animal can stand: dry, and for all but goats and sheep not too steep.
  private footing(x: number, z: number, m: number, climber: boolean): boolean {
    const s = this.ground(x, z, m);
    if (s.wet > -0.15) return false;
    if (climber) return true;
    const h = s.height, east = this.ground(x + 4, z, m).height, south = this.ground(x, z + 4, m).height;
    return Math.hypot(east - h, south - h) / 4 < 0.6;
  }

  // How steeply the ground rises going (fx, fz) from (x, z): metres up per metre.
  private grade(x: number, z: number, fx: number, fz: number, m: number, vs: number) {
    return (this.ground(x + fx * 1.5, z + fz * 1.5, m).height - this.ground(x - fx * 1.5, z - fz * 1.5, m).height) * vs / 3;
  }

  private wake(plan: HerdPlan, m: number, vs: number): Herd {
    const rand = randomFrom(`herd-life:${this.seed}:${plan.id}`);
    const x = plan.x * m, z = plan.y * m;
    const kind = HERDS[plan.kind];
    const animals = plan.members.map((a, i): Animal => {
      const rig = rigOf(a.kind);
      let ax = x + a.dx, az = z + a.dy;
      // Rabbits are found already out feeding, anywhere they range at this hour.
      if (kind.warren && plan.holes?.length) {
        const hole = plan.holes[Math.floor(rand() * plan.holes.length)], t = rand() * Math.PI * 2;
        const out = rangeAt(kind.warren, this.hour) * Math.sqrt(rand()), fx = x + hole.dx + Math.cos(t) * out, fz = z + hole.dy + Math.sin(t) * out;
        if (this.footing(fx, fz, m, false)) { ax = fx; az = fz; }
      }
      const motion = motionAt(rand());
      motion.graze = 1;
      motion.time = rand() * 100;
      return {
        kind: a.kind, rig, coat: coatFor(a.kind, a.coat, a.shade), x: ax, z: az, y: this.standAt(ax, az, m, vs),
        heading: rand() * Math.PI * 2, m: motion, slot: [ax - x, az - z], until: rand() * 20, looking: 0,
        leg: Math.sqrt(9.8 * rig.leg), lag: i === 0 ? 0 : rand() * kind.lag, rank: i, body: Math.max(0.35, rig.shoulder * 0.3), pitch: 0, roll: 0,
        under: -1, hole: 0, hide: 0, health: kind.health, bleed: 0, lame: false, fall: 0, side: 1, harvested: 0, sees: 1, glance: i % 6 * 0.07, // (staggered, without drawing on rand, which would move them all)
      };
    });
    const holes = (plan.holes ?? []).map(({ dx, dy }): [number, number, number] => [x + dx, this.standAt(x + dx, z + dy, m, vs), z + dy]);
    // A pack found lying up wakes lying down.
    const offset = rand() * 6;
    if (kind.pack && !packAwake(this.hour, offset)) for (const a of animals) a.m.rest = 1, a.m.graze = 0;
    else if (kind.pack) for (const a of animals) a.m.graze = 0;
    return {
      plan, kind, x, z, homeX: x, homeZ: z, drift: rand() * Math.PI * 2, mode: 'calm', since: 0, away: [1, 0], ran: 0,
      near: Infinity, closing: 0, still: 0, suffer: kind.wary, suspicion: 0, lost: 0, animals, fallen: [],
      offset, howling: -1, nextHowl: rand() * (kind.pack?.howlEvery ?? 0), holes,
    };
  }

  // How near you seem to whichever of them notices you most: its distance in
  // metres, over how plainly (`reach`) it sees or hears you.
  private sense(herd: Herd, above: Animal[], dt: number, px: number, pz: number): { felt: number; reach: number } {
    let felt = Infinity, reach = 0;
    for (const a of above) {
      const d = Math.hypot(a.x - px, a.z - pz);
      if (d < herd.kind.wary * 4 && (a.glance -= dt) < 0) {
        a.sees = this.sight(a.x, a.y + Math.max(0.5, a.rig.shoulder * 1.2), a.z);
        a.glance = 0.25 + Math.random() * 0.2;
      }
      const down = a.m.graze > 0.5 || a.m.rest > 0.5;
      const plain = Math.max(0.01, this.you.heard, this.you.seen * a.sees * (down ? HEAD_DOWN : 1));
      if (d / plain < felt) { felt = d / plain; reach = plain; }
    }
    return { felt, reach };
  }

  private step(herd: Herd, dt: number, px: number, pz: number, m: number, vs: number) {
    const k = herd.kind, climber = k.climber, warren = k.warren;
    for (const a of herd.fallen) this.topple(a, dt, m, vs);
    for (const a of herd.animals) if (a.bleed && (a.health -= a.bleed * dt) <= 0) this.drop(herd, a);
    if (!herd.animals.length) return;
    // (Those underground don't see you; if all are, how near you are to the warren.)
    const above = herd.animals.filter(a => a.under < 0);
    const near = above.length ? Math.min(...above.map(a => Math.hypot(a.x - px, a.z - pz))) : Math.hypot(herd.x - px, herd.z - pz);
    // How you're moving: coming nearer, or keeping your distance.
    if (herd.near < Infinity) herd.closing += ((herd.near - near) / dt - herd.closing) * (1 - Math.exp(-dt * 2));
    herd.near = near;
    herd.still = herd.closing > 0.25 ? 0 : herd.still + dt;
    herd.since += dt;
    const become = (mode: Mode) => { herd.mode = mode; herd.since = 0; };

    // What the herd as a whole does. Coming straight at them puts them to flight
    // from further off; keeping your distance lets them settle, watchfully.
    // Run at them and they go sooner still, to have got up speed before you arrive.
    // All of it goes by how near you seem, so the stealthier you are, the nearer you get.
    const { felt, reach } = this.sense(herd, above, dt, px, pz);
    const pressed = k.flight * (1 + (k.pressed - 1) * Math.min(1.6, Math.max(0, herd.closing / 1.4))) + 2 * Math.max(0, herd.closing - 6);
    const flight = Math.max(k.flight * LEAST, pressed * reach ** 0.75);
    herd.lost = felt > k.wary * 1.25 ? herd.lost + dt : 0;
    if (herd.mode === 'calm') {
      herd.suspicion = Math.max(0, herd.suspicion - dt / (k.settle * 1.5));
      if (above.length && (felt < Math.min(herd.suffer, k.wary) || near < k.flight * LEAST)) {
        become('wary');
        herd.suspicion = Math.max(NOTICED, herd.suspicion);
      }
      if (felt > k.wary * 1.3) herd.suffer = k.wary; // you've gone: they forget you
    } else if (herd.mode === 'wary') {
      // Hardly growing at the edge of what they notice, fast close to.
      const sure = Math.min(2, Math.max(0, (k.wary - felt) / ((k.wary - k.flight) / 2)));
      herd.suspicion += sure ** 3 * dt / k.patience;
      if (above.length && (near < flight || herd.suspicion >= 1)) {
        become('flee');
        herd.ran = 0;
        herd.suspicion = SHAKEN;
        if (warren) for (const a of above) this.chooseHole(herd, a, px, pz);
      }
      else if (herd.still > k.settle && herd.since > k.settle && near > flight * 1.2) { herd.suffer = felt * 0.85; become('calm'); }
      // Nothing there after all: the jumpier the kind, the longer it takes to be sure.
      else if (herd.lost > 3 + k.settle * 0.12 && herd.since > 5) become('calm');
    } else if (warren) {
      // Gone to ground: they stay down while you're about.
      if (!above.length && near > k.wary) { herd.suffer = k.wary; become('calm'); }
    } else if (herd.ran > k.run && near > k.wary * 1.4) { herd.suffer = k.wary; become(felt < k.wary ? 'wary' : 'calm'); } // looking back, if you still show
    // Down below, they wait a while, and longer if you're near, then come up
    // one at a time; one put to flight while up runs for a burrow too.
    if (warren) for (const a of herd.animals) {
      if (a.under >= 0) {
        // Each waits its own while, counted from when you've gone, so they come up one by one.
        const [hx, , hz] = herd.holes[a.hole], clear = Math.hypot(hx - px, hz - pz) > k.wary * 1.2;
        if (clear) a.under += dt;
        if (a.under > a.hide && herd.mode === 'calm' && clear) this.emerge(herd, a);
      } else if (herd.mode === 'flee' && herd.since > 20) this.goUnder(herd, a); // couldn't get there: as good as hidden
    }

    // A pack at ease at night howls now and then, all stopping for it.
    const pack = k.pack, awake = !pack || packAwake(this.hour, herd.offset);
    if (pack) {
      if (herd.howling >= 0) { herd.howling += dt; if (herd.howling > HOWL || herd.mode !== 'calm') herd.howling = -1; }
      else if (herd.mode === 'calm' && isNight(this.hour) && (herd.nextHowl -= dt) < 0) {
        herd.howling = 0;
        herd.nextHowl = pack.howlEvery * (0.5 + Math.random());
      }
    }

    // Its middle: drifting while calm, staying put while wary, running when fleeing.
    // A pack lies up, or travels far and briskly. A warren stays where it is;
    // each rabbit runs for its own burrow.
    let speed = 0, dir: [number, number] = [Math.sin(herd.drift), Math.cos(herd.drift)];
    if (warren) {
      const dash = herd.mode === 'flee' ? k.bolt : 0;
      for (const a of herd.animals) this.stepAnimal(herd, a, dt, px, pz, m, vs, dash, climber);
      return;
    }
    if (herd.mode === 'calm' && awake && herd.howling < 0) {
      // Wandering, and back towards home if it has strayed far.
      herd.drift += Math.sin(herd.since * 0.05 + herd.x * 0.01) * (pack ? 0.25 : 0.1) * dt;
      const hx = herd.homeX - herd.x, hz = herd.homeZ - herd.z, strayed = Math.hypot(hx, hz);
      if (strayed > (pack?.range ?? 150)) herd.drift = Math.atan2(hx, hz);
      dir = [Math.sin(herd.drift), Math.cos(herd.drift)];
      speed = pack ? Math.min(...herd.animals.map(a => a.leg)) * pack.roam : 0.12;
    } else if (herd.mode === 'flee') {
      const fx = herd.x - px, fz = herd.z - pz, d = Math.hypot(fx, fz) || 1;
      if (near < k.wary * 1.2) { // still close: away from you
        const ease = 1 - Math.exp(-dt * 2);
        herd.away = norm([herd.away[0] + (fx / d - herd.away[0]) * ease, herd.away[1] + (fz / d - herd.away[1]) * ease]);
      }
      dir = herd.away;
      if (climber) { // up into the crags, if they can
        const ux = this.grade(herd.x, herd.z, 1, 0, m, vs), uz = this.grade(herd.x, herd.z, 0, 1, m, vs);
        if (Math.hypot(ux, uz) > 0.1) dir = norm([dir[0] + ux / Math.hypot(ux, uz) * 0.6, dir[1] + uz / Math.hypot(ux, uz) * 0.6]);
      }
      // Once they've run their distance they ease off, unless you're still close behind.
      speed = Math.min(...herd.animals.map(a => vigour(a, k))) * k.bolt * (herd.ran > k.run && near > k.wary ? 0.5 : 1);
      herd.ran += speed * dt;
    }
    if (speed > 0) {
      // Round water and cliffs: the nearest clear way within a half-turn.
      const look = Math.max(12, speed * 1.2);
      let clear: [number, number] | null = null;
      for (const turn of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6]) {
        const c = Math.cos(turn), s = Math.sin(turn), d: [number, number] = [dir[0] * c + dir[1] * s, -dir[0] * s + dir[1] * c];
        if (this.footing(herd.x + d[0] * look, herd.z + d[1] * look, m, climber)) { clear = d; break; }
      }
      if (clear) {
        if (herd.mode === 'flee') herd.away = clear; else herd.drift = Math.atan2(clear[0], clear[1]);
        herd.x += clear[0] * speed * dt;
        herd.z += clear[1] * speed * dt;
      } else if (herd.mode === 'calm') herd.drift += Math.PI * 0.5; // hemmed in: try elsewhere
    }

    for (const a of herd.animals) this.stepAnimal(herd, a, dt, px, pz, m, vs, speed, climber);
  }

  // The burrow that's nearest without taking it towards you.
  private chooseHole(herd: Herd, a: Animal, px: number, pz: number) {
    const you = Math.hypot(a.x - px, a.z - pz);
    let best = Infinity;
    herd.holes.forEach(([x, , z], i) => {
      const cost = Math.hypot(x - a.x, z - a.z) + 1.5 * Math.max(0, you - Math.hypot(x - px, z - pz));
      if (cost < best) { best = cost; a.hole = i; }
    });
  }

  private goUnder(herd: Herd, a: Animal) {
    const [x, y, z] = herd.holes[a.hole], [least, most] = herd.kind.warren!.hide;
    Object.assign(a, { under: 0, x, y, z, hide: least + Math.random() * (most - least) });
    a.m.speed = 0;
  }

  // Up out of its burrow, sitting up to look about a while before it feeds.
  private emerge(herd: Herd, a: Animal) {
    const [x, y, z] = herd.holes[a.hole];
    Object.assign(a, { under: -1, x, y, z, heading: Math.random() * Math.PI * 2, looking: 0.01, until: 4 + Math.random() * 6 });
    a.slot = [x - herd.x, z - herd.z];
    a.m.alert = 1;
    a.m.graze = 0;
  }

  private stepAnimal(herd: Herd, a: Animal, dt: number, px: number, pz: number, m: number, vs: number, herdSpeed: number, climber: boolean) {
    if (a.under >= 0) return;
    const k = herd.kind, ease = (rate: number) => 1 - Math.exp(-dt * rate);
    // The slow to react keep watching a moment after the rest have gone, unless you're nearly on them.
    const mode: Mode = herd.mode === 'flee' && herd.since < a.lag && Math.hypot(a.x - px, a.z - pz) > k.flight * 1.5 ? 'wary' : herd.mode;
    a.until -= dt;
    let tx = herd.x + a.slot[0], tz = herd.z + a.slot[1];
    let want = 0, graze = 0, alert = 0, lookAt = a.looking, rest = 0, howl = 0;

    if (mode === 'calm' && k.pack && herdSpeed > 0) {
      // Travelling in single file behind the leader, each keeping its place.
      const fx = Math.sin(herd.drift), fz = Math.cos(herd.drift), back = a.rank * k.pack.gap - 6;
      tx = herd.x - fx * back; tz = herd.z - fz * back;
      const behind = (tx - a.x) * fx + (tz - a.z) * fz - 6;
      want = Math.max(0, herdSpeed + Math.max(-2, Math.min(3, behind * 0.5)));
      lookAt = 0;
    } else if (mode === 'calm' && k.pack) {
      // Lying up about its place, heads lifting now and then; or standing to
      // howl, each joining in a little after the last and leaving off in turn.
      if (a.until < 0) {
        a.looking = Math.random() < k.lookout ? (Math.random() - 0.5) * 1.7 : 0;
        a.until = 6 + Math.random() * 20;
      }
      want = Math.hypot(tx - a.x, tz - a.z) > 3 ? WALK * a.leg : 0;
      if (herd.howling >= 0) howl = herd.howling > a.rank * 0.5 + a.lag && herd.howling < HOWL - 1 - a.rank * 0.3 ? 1 : 0;
      else rest = want === 0 ? 1 : 0;
      lookAt = howl ? 0 : a.looking;
    } else if (mode === 'calm') {
      // Now and then it moves to a new place in the herd, or lifts its head to look about.
      if (a.until < 0) {
        const r = Math.random();
        if (r < 0.35 && k.spread > 0) {
          const reach = k.spread * Math.sqrt(herd.animals.length) * 0.6, t = Math.random() * Math.PI * 2, d = reach * Math.sqrt(Math.random());
          a.slot = [Math.cos(t) * d, Math.sin(t) * d];
          // Rabbits feed out from the burrows, as far as the hour lets them,
          // spread evenly over the ground they range (but not into water).
          const hole = herd.holes[Math.floor(Math.random() * herd.holes.length)];
          if (hole && k.warren) {
            const out = rangeAt(k.warren, this.hour) * Math.sqrt(Math.random());
            const x = hole[0] + Math.cos(t) * out, z = hole[2] + Math.sin(t) * out;
            a.slot = this.footing(x, z, m, false) ? [x - herd.x, z - herd.z] : [hole[0] - herd.x, hole[2] - herd.z];
          }
        }
        // Some always keep watch: more of a deer herd than of bison.
        a.looking = Math.random() < k.lookout ? (Math.random() - 0.5) * 1.7 : 0; // within what the neck turns, so it doesn't shuffle round
        a.until = 6 + Math.random() * 20;
      }
      const off = Math.hypot(tx - a.x, tz - a.z);
      want = off > Math.max(2, k.spread * 0.5) ? WALK * a.leg : 0;
      if (k.warren && off > 6) want = TROT * a.leg; // a rabbit going some way hops along briskly
      graze = a.looking === 0 && want === 0 ? 1 : 0;
      lookAt = a.looking;
      if (k.warren && a.looking !== 0) alert = 1; // a rabbit sits up to look about
    } else if (mode === 'wary') {
      alert = 1;
    } else if (k.warren) {
      // Straight for its burrow, and down it.
      [tx, , tz] = herd.holes[a.hole];
      if (Math.hypot(tx - a.x, tz - a.z) < Math.max(0.5, a.m.speed * dt)) { this.goUnder(herd, a); return; }
      want = herdSpeed;
    } else {
      // Keep up with the herd, catching up on its place in it, aiming a little ahead.
      tx += herd.away[0] * 10; tz += herd.away[1] * 10;
      const behind = (tx - a.x) * herd.away[0] + (tz - a.z) * herd.away[1] - 10;
      want = Math.max(0, herdSpeed + Math.max(-2, Math.min(3, behind * 0.4)));
    }

    if (a.bleed || a.lame) want = Math.min(want, k.bolt * vigour(a, k));

    // Turn towards where it's going, round any trunk, water or drop in the way;
    // then go, slower while still turning, and slower uphill.
    const dx = tx - a.x, dz = tz - a.z, moving = want > 0.1 && Math.hypot(dx, dz) > 0.5;
    if (moving) {
      const ahead = Math.max(1.5, a.m.speed * 0.7);
      const clear = (h: number) => {
        const x = a.x + Math.sin(h) * ahead, z = a.z + Math.cos(h) * ahead;
        return !this.blocked(x, z, a.body) && !this.blocked(a.x + Math.sin(h) * 0.7, a.z + Math.cos(h) * 0.7, a.body * 0.8)
          && this.footing(x, z, m, climber);
      };
      let goal = Math.atan2(dx, dz);
      // Which side to try first: the way it's already turning.
      const side = wrap(goal - a.heading) >= 0 ? 1 : -1;
      for (const swerve of [0, 0.4, 0.8, 1.2, 1.7, 2.3]) {
        const h = [goal + side * swerve, goal - side * swerve].find(clear);
        if (h !== undefined) { goal = h; break; }
      }
      const turn = wrap(goal - a.heading), most = (mode === 'flee' ? 6 : 1.6) * dt;
      a.heading = wrap(a.heading + Math.max(-most, Math.min(most, turn)));
      want *= Math.max(0.2, Math.cos(Math.min(Math.PI / 2, Math.abs(turn))));
      const up = this.grade(a.x, a.z, Math.sin(a.heading), Math.cos(a.heading), m, vs);
      // (Fleeing, a slope slows them no more than it does you.)
      if (up > 0) want *= Math.max(0.35, 1 - up * (climber ? 0.5 : mode === 'flee' ? 0.9 : 1.5));
    } else want = 0;
    a.m.speed += (want - a.m.speed) * ease(mode === 'flee' ? 3 : 2);
    const fx = Math.sin(a.heading), fz = Math.cos(a.heading);
    // Into a trunk: it slips round it, or failing that stops (though one that
    // woke up on a trunk may step off). Bolting, water and drops don't stop it
    // (it's steering round them); grazing, they do.
    const stuck = this.blocked(a.x, a.z, a.body * 0.7), step = a.m.speed * dt;
    let moved = false;
    for (const slip of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
      const h = a.heading + slip, nx = a.x + Math.sin(h) * step * Math.cos(slip), nz = a.z + Math.cos(h) * step * Math.cos(slip);
      if (!stuck && this.blocked(nx, nz, a.body * 0.7)) continue;
      if (mode !== 'flee' && !this.footing(nx, nz, m, climber)) break;
      a.x = nx; a.z = nz; moved = true;
      if (slip) a.heading = wrap(a.heading + slip * Math.min(1, dt * 4));
      break;
    }
    if (!moved) a.m.speed *= 0.5;
    a.y = this.standAt(a.x, a.z, m, vs);
    // Its body follows the lie of the ground, nose up a rise, a little across a slope.
    const along = this.grade(a.x, a.z, fx, fz, m, vs), across = this.grade(a.x, a.z, fz, -fx, m, vs);
    a.pitch += (-Math.atan(along) * 0.85 - a.pitch) * ease(6);
    a.roll += (Math.atan(across) * 0.4 - a.roll) * ease(6);

    // Where it looks: at you if wary, about if grazing, ahead if running.
    if (mode === 'wary') {
      const ox = px - a.x, oz = pz - a.z;
      lookAt = wrap(Math.atan2(ox * Math.cos(a.heading) - oz * Math.sin(a.heading), ox * Math.sin(a.heading) + oz * Math.cos(a.heading)));
    }
    if (a.m.speed > 0.3) lookAt = 0;
    watch(a.m, lookAt, dt);
    if (mode === 'wary') a.heading = wrap(a.heading + a.m.turn * dt); // turning on the spot to face you
    a.m.graze += (graze - a.m.graze) * ease(1.5);
    a.m.alert += (alert - a.m.alert) * ease(4);
    a.m.rest += (rest - a.m.rest) * ease(rest ? 0.8 : 3); // slow to lie down, quick to get up
    a.m.howl += (howl - a.m.howl) * ease(2.5);
    advance(a.m, a.rig, dt);
  }
}

// The share of its pace a wounded animal can still manage.
const vigour = (a: Animal, k: HerdKind) => (0.5 + 0.5 * a.health / k.health) * (a.lame ? 0.55 : 1);

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const norm = ([x, z]: [number, number]): [number, number] => { const d = Math.hypot(x, z) || 1; return [x / d, z / d]; };
