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

import type { Biome } from '../biomes';
import { randomFrom } from './landmarks';
import type { TerrainSample } from './terrain';
import { buildHoofed, coatFor, type Rig } from './animalShapes';
import { GALLOP, TROT, WALK, advance, motionAt, watch, type Motion } from './animalMotion';

export const CELL = 60; // tiles
const LIVE = 450;       // metres within which herds are alive

export interface HerdKind {
  members: string[];    // the first animal's kind, then the rest's: a stag leads hinds
  size: [number, number];
  home: Partial<Record<Biome, number>>; // the chance of a herd in a cell whose spot is this country
  spread: number;       // metres between neighbours
  // Temperament.
  wary: number;         // metres at which they stop and watch you
  flight: number;       // and bolt
  pressed: number;      // how much further off they bolt if you come straight at them, at walking pace
  patience: number;     // seconds they'll put up with you halfway between wary and flight
  settle: number;       // seconds of you keeping your distance before they graze again, watched
  lookout: number;      // the share of a grazing herd with its head up
  run: number;          // metres they run before settling
  pace: number;         // how they run, in gaits (animalMotion's GALLOP, TROT)
  lag: number;          // seconds the slowest is behind the first to bolt
  climber: boolean;     // at home on steep ground
  // A hunter's ways, for wolves: lying up through most of the day and
  // travelling from dusk to dawn, in single file, over a wide range, stopping
  // at night to howl together.
  pack?: { roam: number; range: number; gap: number; howlEvery: number };
}
export const HERDS: Record<string, HerdKind> = {
  // Deer are the quickest to go, and go far, in great bounds.
  deer:  { members: ['stag', 'doe'], size: [3, 8], home: { forest: 0.22, plains: 0.1, hills: 0.08 }, spread: 6,
    wary: 45, flight: 24, pressed: 1.3, patience: 6, settle: 40, lookout: 0.35, run: 320, pace: GALLOP, lag: 0.2, climber: false },
  // A moose lets you nearer, watches a long while, and trots off.
  moose: { members: ['moose'], size: [1, 1], home: { swamp: 0.35, forest: 0.06 }, spread: 0,
    wary: 30, flight: 12, pressed: 1.3, patience: 15, settle: 12, lookout: 0.15, run: 120, pace: TROT * 1.3, lag: 0, climber: false },
  // Bison hardly mind you: they soon graze again, and lumber off late and not far.
  bison: { members: ['bison'], size: [8, 22], home: { plains: 0.28, hills: 0.05 }, spread: 7,
    wary: 30, flight: 12, pressed: 1.15, patience: 30, settle: 8, lookout: 0.08, run: 120, pace: GALLOP * 0.75, lag: 1.6, climber: false },
  // Horses are watchful and run far, all together.
  horse: { members: ['horse'], size: [5, 12], home: { plains: 0.16, desert: 0.12, hills: 0.08 }, spread: 6,
    wary: 45, flight: 22, pressed: 1.25, patience: 8, settle: 20, lookout: 0.2, run: 300, pace: GALLOP, lag: 0.4, climber: false },
  sheep: { members: ['sheep'], size: [4, 10], home: { hills: 0.14, mountains: 0.18 }, spread: 5,
    wary: 40, flight: 20, pressed: 1.2, patience: 10, settle: 15, lookout: 0.2, run: 160, pace: GALLOP, lag: 0.6, climber: true },
  // Goats trust their crags: they bolt late and not far, uphill if they can.
  goat:  { members: ['goat'], size: [3, 7], home: { mountains: 0.28, snow: 0.14 }, spread: 5,
    wary: 38, flight: 16, pressed: 1.2, patience: 10, settle: 12, lookout: 0.3, run: 130, pace: GALLOP, lag: 0.3, climber: true },
  // Wolves keep their distance: they get up and watch you from far off, then
  // lope away, and soon stop to look back.
  wolf:  { members: ['wolf'], size: [3, 7], home: { forest: 0.03, hills: 0.03, mountains: 0.03, snow: 0.07, plains: 0.015 }, spread: 4,
    wary: 50, flight: 30, pressed: 1, patience: 10, settle: 30, lookout: 0.5, run: 180, pace: TROT * 1.3, lag: 0.6, climber: false,
    pack: { roam: TROT * 0.85, range: 500, gap: 3.2, howlEvery: 150 } },
};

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
export interface HerdPlan { id: string; kind: string; x: number; y: number; members: { kind: string; dx: number; dy: number; coat: number; shade: number }[] }

export function herdIn(terrain: HerdTerrain, seed: string, cx: number, cy: number): HerdPlan | null {
  const rand = randomFrom(`herd:${seed}:${cx},${cy}`);
  const x = (cx + rand()) * CELL, y = (cy + rand()) * CELL, s = terrain.sample(x, y);
  if (s.wet > -0.3) return null;
  const biome = terrain.biomeOf(s), roll = rand();
  let at = 0;
  for (const [kind, herd] of Object.entries(HERDS)) {
    if (roll >= (at += herd.home[biome] ?? 0)) continue;
    const [least, most] = herd.size, n = least + Math.floor(rand() * (most - least + 1));
    const reach = herd.spread * Math.sqrt(n) * 0.6;
    const members = Array.from({ length: n }, (_, i) => {
      const a = rand() * Math.PI * 2, d = i === 0 ? 0 : reach * Math.sqrt(rand());
      return { kind: herd.members[Math.min(i, herd.members.length - 1)], dx: Math.cos(a) * d, dy: Math.sin(a) * d, coat: rand(), shade: rand() };
    });
    return { id: `${cx},${cy}`, kind, x, y, members };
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
  leg: number;                     // its natural pace: speed = pace * leg
  lag: number;                     // seconds it takes to bolt after the first
  rank: number;                    // its place in the herd's order: 0 leads a pack's file
  body: number;                    // metres from its middle that it keeps off tree trunks
  pitch: number; roll: number;     // tilted with the ground: nose up, left side up (radians)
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
  animals: Animal[];
  // A pack's: when it's on the move through the day (hours, its own), and its howling.
  offset: number;
  howling: number;                 // seconds of the howl so far, or -1 if not howling
  nextHowl: number;                // seconds until it next howls, if it's night and they're at ease
}

// Trunks to keep off, if the herds are told of them: whether something `body`
// metres round at (x, z) metres would touch one.
export type Blocked = (x: number, z: number, body: number) => boolean;

const rigs = new Map<string, Rig>();
const rigOf = (kind: string) => { let r = rigs.get(kind); if (!r) rigs.set(kind, r = buildHoofed(kind).rig); return r; };

export class Herds {
  readonly live = new Map<string, Herd>();
  blocked: Blocked = () => false;
  private hour = 12;

  constructor(private terrain: HerdTerrain, private seed: string) {}

  clear() { this.live.clear(); }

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
  // scale; `hour` the time of day, which wolves go by.
  update(dt: number, px: number, pz: number, m: number, vs: number, hour = 12) {
    this.hour = hour;
    const span = Math.ceil(LIVE / m / CELL), pcx = Math.floor(px / m / CELL), pcy = Math.floor(pz / m / CELL);
    const near = new Set<string>();
    for (let cy = pcy - span; cy <= pcy + span; cy++) for (let cx = pcx - span; cx <= pcx + span; cx++) {
      const mx = Math.max(cx * CELL * m - px, 0, px - (cx + 1) * CELL * m), mz = Math.max(cy * CELL * m - pz, 0, pz - (cy + 1) * CELL * m);
      if (Math.hypot(mx, mz) > LIVE) continue;
      const key = `${cx},${cy}`;
      near.add(key);
      if (!this.live.has(key)) {
        const plan = herdIn(this.terrain, this.seed, cx, cy);
        if (plan) this.live.set(key, this.wake(plan, m, vs));
      }
    }
    for (const key of this.live.keys()) if (!near.has(key)) this.live.delete(key);
    if (dt > 0) for (const herd of this.live.values()) this.step(herd, dt, px, pz, m, vs);
  }

  private ground(x: number, z: number, m: number) { return this.terrain.sample(x / m, z / m); }

  // Somewhere an animal can stand: dry, and for all but goats and sheep not too steep.
  private footing(x: number, z: number, m: number, climber: boolean): boolean {
    const s = this.ground(x, z, m);
    if (s.wet > -0.15) return false;
    if (climber) return true;
    const t = this.ground(x + 4, z, m), u = this.ground(x, z + 4, m);
    return Math.hypot(t.height - s.height, u.height - s.height) / 4 < 0.6;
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
      const rig = rigOf(a.kind), ax = x + a.dx, az = z + a.dy;
      const motion = motionAt(rand());
      motion.graze = 1;
      motion.time = rand() * 100;
      return {
        kind: a.kind, rig, coat: coatFor(a.kind, a.coat, a.shade), x: ax, z: az, y: this.ground(ax, az, m).height * vs,
        heading: rand() * Math.PI * 2, m: motion, slot: [a.dx, a.dy], until: rand() * 20, looking: 0,
        leg: Math.sqrt(9.8 * rig.leg), lag: i === 0 ? 0 : rand() * kind.lag, rank: i, body: Math.max(0.35, rig.shoulder * 0.3), pitch: 0, roll: 0,
      };
    });
    // A pack found lying up wakes lying down.
    const offset = rand() * 6;
    if (kind.pack && !packAwake(this.hour, offset)) for (const a of animals) a.m.rest = 1, a.m.graze = 0;
    else if (kind.pack) for (const a of animals) a.m.graze = 0;
    return {
      plan, kind, x, z, homeX: x, homeZ: z, drift: rand() * Math.PI * 2, mode: 'calm', since: 0, away: [1, 0], ran: 0,
      near: Infinity, closing: 0, still: 0, suffer: kind.wary, animals,
      offset, howling: -1, nextHowl: rand() * (kind.pack?.howlEvery ?? 0),
    };
  }

  private step(herd: Herd, dt: number, px: number, pz: number, m: number, vs: number) {
    const k = herd.kind, climber = k.climber;
    const near = Math.min(...herd.animals.map(a => Math.hypot(a.x - px, a.z - pz)));
    // How you're moving: coming nearer, or keeping your distance.
    if (herd.near < Infinity) herd.closing += ((herd.near - near) / dt - herd.closing) * (1 - Math.exp(-dt * 2));
    herd.near = near;
    herd.still = herd.closing > 0.25 ? 0 : herd.still + dt;
    herd.since += dt;
    const become = (mode: Mode) => { herd.mode = mode; herd.since = 0; };

    // What the herd as a whole does. Coming straight at them puts them to flight
    // from further off; keeping your distance lets them settle, watchfully.
    const flight = k.flight * (1 + (k.pressed - 1) * Math.min(1.6, Math.max(0, herd.closing / 1.4)));
    if (herd.mode === 'calm') {
      if (near < Math.min(herd.suffer, k.wary)) become('wary');
      if (near > k.wary * 1.3) herd.suffer = k.wary; // you've gone: they forget you
    } else if (herd.mode === 'wary') {
      if (near < flight || (herd.since > k.patience && near < (k.wary + k.flight) / 2)) { become('flee'); herd.ran = 0; }
      else if (herd.still > k.settle && herd.since > k.settle && near > flight * 1.2) { herd.suffer = near * 0.85; become('calm'); }
      else if (near > k.wary * 1.25 && herd.since > 5) become('calm');
    } else if (herd.ran > k.run && near > k.wary * 1.4) { herd.suffer = k.wary; become('calm'); }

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
    // A pack lies up, or travels far and briskly.
    let speed = 0, dir: [number, number] = [Math.sin(herd.drift), Math.cos(herd.drift)];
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
      speed = Math.min(...herd.animals.map(a => a.leg)) * k.pace * 0.85 * (herd.ran > k.run ? 0.5 : 1);
      herd.ran += speed * dt;
    }
    if (speed > 0) {
      // Round water and cliffs: the nearest clear way within a half-turn.
      const look = Math.max(12, speed * 3);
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

  private stepAnimal(herd: Herd, a: Animal, dt: number, px: number, pz: number, m: number, vs: number, herdSpeed: number, climber: boolean) {
    const k = herd.kind, ease = (rate: number) => 1 - Math.exp(-dt * rate);
    // The slow to react keep watching a moment after the rest have gone.
    const mode: Mode = herd.mode === 'flee' && herd.since < a.lag ? 'wary' : herd.mode;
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
        }
        // Some always keep watch: more of a deer herd than of bison.
        a.looking = Math.random() < k.lookout ? (Math.random() - 0.5) * 1.7 : 0; // within what the neck turns, so it doesn't shuffle round
        a.until = 6 + Math.random() * 20;
      }
      const off = Math.hypot(tx - a.x, tz - a.z);
      want = off > Math.max(2, k.spread * 0.5) ? WALK * a.leg : 0;
      graze = a.looking === 0 && want === 0 ? 1 : 0;
      lookAt = a.looking;
    } else if (mode === 'wary') {
      alert = 1;
    } else {
      // Keep up with the herd, catching up on its place in it, aiming a little ahead.
      tx += herd.away[0] * 10; tz += herd.away[1] * 10;
      const behind = (tx - a.x) * herd.away[0] + (tz - a.z) * herd.away[1] - 10;
      want = Math.max(0, herdSpeed + Math.max(-2, Math.min(3, behind * 0.4)));
    }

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
      const turn = wrap(goal - a.heading), most = (mode === 'flee' ? 3 : 1.6) * dt;
      a.heading = wrap(a.heading + Math.max(-most, Math.min(most, turn)));
      want *= Math.max(0.2, Math.cos(Math.min(Math.PI / 2, Math.abs(turn))));
      const up = this.grade(a.x, a.z, Math.sin(a.heading), Math.cos(a.heading), m, vs);
      if (up > 0) want *= Math.max(0.35, 1 - up * (climber ? 0.5 : 1.5));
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
    a.y = this.ground(a.x, a.z, m).height * vs;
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

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const norm = ([x, z]: [number, number]): [number, number] => { const d = Math.hypot(x, z) || 1; return [x / d, z / d]; };
