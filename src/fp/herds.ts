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
// way before settling again.

import type { Biome } from '../biomes';
import { randomFrom } from './landmarks';
import type { TerrainSample } from './terrain';
import { buildHoofed, coatFor, type Rig } from './animalShapes';
import { GALLOP, WALK, advance, motionAt, watch, type Motion } from './animalMotion';

export const CELL = 60; // tiles
const LIVE = 450;       // metres within which herds are alive

export interface HerdKind {
  members: string[];    // the first animal's kind, then the rest's: a stag leads hinds
  size: [number, number];
  home: Partial<Record<Biome, number>>; // the chance of a herd in a cell whose spot is this country
  spread: number;       // metres between neighbours
  wary: number;         // metres at which they stop and watch you
  flight: number;       // and bolt
  run: number;          // metres they run before settling
}
export const HERDS: Record<string, HerdKind> = {
  deer:  { members: ['stag', 'doe'], size: [3, 8], home: { forest: 0.22, plains: 0.1, hills: 0.08 }, spread: 6, wary: 85, flight: 45, run: 260 },
  moose: { members: ['moose'], size: [1, 1], home: { swamp: 0.35, forest: 0.06 }, spread: 0, wary: 55, flight: 25, run: 140 },
  bison: { members: ['bison'], size: [8, 22], home: { plains: 0.28, hills: 0.05 }, spread: 7, wary: 60, flight: 28, run: 200 },
  horse: { members: ['horse'], size: [5, 12], home: { plains: 0.16, desert: 0.12, hills: 0.08 }, spread: 6, wary: 75, flight: 40, run: 280 },
  sheep: { members: ['sheep'], size: [4, 10], home: { hills: 0.14, mountains: 0.18 }, spread: 5, wary: 70, flight: 38, run: 150 },
  goat:  { members: ['goat'], size: [3, 7], home: { mountains: 0.28, snow: 0.14 }, spread: 5, wary: 70, flight: 32, run: 120 },
};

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
  animals: Animal[];
}

const rigs = new Map<string, Rig>();
const rigOf = (kind: string) => { let r = rigs.get(kind); if (!r) rigs.set(kind, r = buildHoofed(kind).rig); return r; };

export class Herds {
  readonly live = new Map<string, Herd>();

  constructor(private terrain: HerdTerrain, private seed: string) {}

  clear() { this.live.clear(); }

  // Brings herds near (px, pz) to life, drops far ones, and moves them on by
  // dt seconds. Positions are metres; m metres to a tile, vs the vertical scale.
  update(dt: number, px: number, pz: number, m: number, vs: number) {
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

  private wake(plan: HerdPlan, m: number, vs: number): Herd {
    const rand = randomFrom(`herd-life:${this.seed}:${plan.id}`);
    const x = plan.x * m, z = plan.y * m;
    const animals = plan.members.map((a): Animal => {
      const rig = rigOf(a.kind), ax = x + a.dx, az = z + a.dy;
      const motion = motionAt(rand());
      motion.graze = 1;
      motion.time = rand() * 100;
      return {
        kind: a.kind, rig, coat: coatFor(a.kind, a.coat, a.shade), x: ax, z: az, y: this.ground(ax, az, m).height * vs,
        heading: rand() * Math.PI * 2, m: motion, slot: [a.dx, a.dy], until: rand() * 20, looking: 0,
        leg: Math.sqrt(9.8 * rig.leg),
      };
    });
    return { plan, kind: HERDS[plan.kind], x, z, homeX: x, homeZ: z, drift: rand() * Math.PI * 2, mode: 'calm', since: 0, away: [1, 0], ran: 0, animals };
  }

  private step(herd: Herd, dt: number, px: number, pz: number, m: number, vs: number) {
    const k = herd.kind, climber = herd.plan.kind === 'goat' || herd.plan.kind === 'sheep';
    const near = Math.min(...herd.animals.map(a => Math.hypot(a.x - px, a.z - pz)));
    herd.since += dt;
    const become = (mode: Mode) => { herd.mode = mode; herd.since = 0; };

    // What the herd as a whole does.
    if (herd.mode === 'calm') {
      if (near < k.wary) become('wary');
    } else if (herd.mode === 'wary') {
      if (near < k.flight || (herd.since > 6 && near < (k.wary + k.flight) / 2)) { become('flee'); herd.ran = 0; }
      else if (near > k.wary * 1.25 && herd.since > 5) become('calm');
    } else if (herd.ran > k.run && near > k.wary * 1.4) become('calm');

    // Its middle: drifting while calm, staying put while wary, running when fleeing.
    let speed = 0, dir: [number, number] = [Math.sin(herd.drift), Math.cos(herd.drift)];
    if (herd.mode === 'calm') {
      // Wandering, and back towards home if it has strayed far.
      herd.drift += Math.sin(herd.since * 0.05 + herd.x * 0.01) * 0.1 * dt;
      const hx = herd.homeX - herd.x, hz = herd.homeZ - herd.z, strayed = Math.hypot(hx, hz);
      if (strayed > 150) herd.drift = Math.atan2(hx, hz);
      speed = 0.12;
    } else if (herd.mode === 'flee') {
      const fx = herd.x - px, fz = herd.z - pz, d = Math.hypot(fx, fz) || 1;
      if (near < k.wary * 1.2) { // still close: away from you
        const ease = 1 - Math.exp(-dt * 2);
        herd.away = norm([herd.away[0] + (fx / d - herd.away[0]) * ease, herd.away[1] + (fz / d - herd.away[1]) * ease]);
      }
      dir = herd.away;
      speed = Math.min(...herd.animals.map(a => a.leg)) * GALLOP * 0.85 * (herd.ran > k.run ? 0.5 : 1);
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
    const k = herd.kind, mode = herd.mode, ease = (rate: number) => 1 - Math.exp(-dt * rate);
    a.until -= dt;
    let tx = herd.x + a.slot[0], tz = herd.z + a.slot[1];
    let want = 0, graze = 0, alert = 0, lookAt = a.looking;

    if (mode === 'calm') {
      // Now and then it moves to a new place in the herd, or lifts its head to look about.
      if (a.until < 0) {
        const r = Math.random();
        if (r < 0.35 && k.spread > 0) {
          const reach = k.spread * Math.sqrt(herd.animals.length) * 0.6, t = Math.random() * Math.PI * 2, d = reach * Math.sqrt(Math.random());
          a.slot = [Math.cos(t) * d, Math.sin(t) * d];
        }
        a.looking = r > 0.75 ? (Math.random() - 0.5) * 1.7 : 0; // within what the neck turns, so it doesn't shuffle round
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

    // Turn towards where it's going, then go, slower while still turning.
    const dx = tx - a.x, dz = tz - a.z, moving = want > 0.1 && Math.hypot(dx, dz) > 0.5;
    if (moving) {
      const turn = wrap(Math.atan2(dx, dz) - a.heading), most = (mode === 'flee' ? 3 : 1.6) * dt;
      a.heading = wrap(a.heading + Math.max(-most, Math.min(most, turn)));
      want *= Math.max(0.2, Math.cos(Math.min(Math.PI / 2, Math.abs(turn))));
    } else want = 0;
    a.m.speed += (want - a.m.speed) * ease(mode === 'flee' ? 3 : 2);
    const fx = Math.sin(a.heading), fz = Math.cos(a.heading);
    const nx = a.x + fx * a.m.speed * dt, nz = a.z + fz * a.m.speed * dt;
    if (mode === 'flee' || this.footing(nx, nz, m, climber)) { a.x = nx; a.z = nz; }
    else a.m.speed = 0;
    a.y = this.ground(a.x, a.z, m).height * vs;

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
    advance(a.m, a.rig, dt);
  }
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const norm = ([x, z]: [number, number]): [number, number] => { const d = Math.hypot(x, z) || 1; return [x / d, z / d]; };
