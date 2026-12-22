// Birds: where flocks live and what they do. Never saved; the same flocks sit
// in the same places each time you pass.
//
// Ducks and geese rest on still fresh water, paddling about, the ducks now and
// then up-ending to feed. Crows walk and peck in open country. Sparrows keep
// hidden in the grass. Come near and the ducks, geese and crows move off from
// you, watching; nearer, or lingering, and they take off, all of them, and fly
// as a flock (boids: each keeps clear of its neighbours, flies with them and
// stays among them), geese in a V, sparrows bounding; they settle again some
// way off on water or ground like what they left, or if there's none, leave.

import type { Biome } from '../biomes';
import { randomFrom } from './landmarks';
import type { TerrainSample } from './terrain';
import type { BirdModel } from './birdShapes';

export interface BirdTerrain {
  sample(x: number, y: number): TerrainSample;
  biomeOf(s: TerrainSample): Biome;
  flow(x: number, y: number): { x: number; y: number; fall: number };
}

export type BirdCall = 'quack' | 'honk' | 'caw' | 'flurry' | 'whirr';

export interface BirdKind {
  models: BirdModel[];        // drawn with these in turn: ducks are drakes and hens
  on: 'water' | 'ground';
  home: Partial<Record<Biome | 'water', number>>; // the chance of a flock in a cell whose spot is this
  cell: number;               // tiles
  live: number;               // metres within which flocks are alive
  size: [number, number];
  spread: number;             // metres between neighbours at rest
  wary: number;               // metres at which they move off from you (0: they don't, they just go)
  flight: number;             // and take off
  patience: number;           // seconds they'll let you linger nearer than halfway between
  cruise: number;             // flying speed, metres a second
  beats: number;              // wingbeats a second
  bounding: boolean;          // bursts of beats with the wings folded between
  formation: boolean;         // in a V behind the leader
  hidden: boolean;            // out of sight in the grass until they fly
  height: number;             // how high they fly, metres above the ground
  settle: [number, number];   // how far from you they come down again, metres
  span: number;               // wingspan, metres
  winters: boolean;           // here in winter too
  rest?: BirdCall;            // heard now and then from a resting flock
  every: number;              // seconds between those, on average
  alarm?: BirdCall;           // as they take off
  aloft?: BirdCall;           // now and then in the air
}

export const BIRDS: Record<string, BirdKind> = {
  duck: {
    models: ['drake', 'hen'], on: 'water', home: { water: 0.5 }, cell: 30, live: 400, size: [2, 7], spread: 2.5,
    wary: 24, flight: 11, patience: 10, cruise: 13, beats: 7, bounding: false, formation: false, hidden: false,
    height: 18, settle: [70, 170], span: 0.9, winters: true, rest: 'quack', every: 25, alarm: 'quack',
  },
  goose: {
    models: ['goose'], on: 'water', home: { water: 0.22 }, cell: 45, live: 500, size: [4, 12], spread: 4,
    wary: 24, flight: 11, patience: 20, cruise: 15, beats: 3.3, bounding: false, formation: true, hidden: false,
    height: 30, settle: [70, 160], span: 1.6, winters: false, rest: 'honk', every: 18, alarm: 'honk', aloft: 'honk',
  },
  crow: {
    models: ['crow'], on: 'ground', home: { plains: 0.3, hills: 0.25, beach: 0.2, forest: 0.12, swamp: 0.1, desert: 0.05 },
    cell: 40, live: 350, size: [2, 6], spread: 4, wary: 14, flight: 7, patience: 15, cruise: 10, beats: 4,
    bounding: false, formation: false, hidden: false, height: 12, settle: [35, 90], span: 0.95, winters: true,
    rest: 'caw', every: 30, alarm: 'caw',
  },
  sparrow: {
    models: ['sparrow'], on: 'ground', home: { plains: 0.35, swamp: 0.3, hills: 0.2, forest: 0.12 }, cell: 14, live: 120,
    size: [6, 16], spread: 1.2, wary: 0, flight: 7, patience: 0, cruise: 9, beats: 15, bounding: true, formation: false,
    hidden: true, height: 3, settle: [25, 60], span: 0.23, winters: true, every: Infinity, alarm: 'flurry',
  },
};

// Still fresh water a bird can sit on: not the sea, not shallows, not running fast.
function onWater(t: BirdTerrain, s: TerrainSample, x: number, y: number) {
  return s.wet >= 0.4 && s.elev >= 0.33 && s.waterLevel - s.height >= 0.4 && t.flow(x, y).fall < 0.012;
}
const dry = (s: TerrainSample) => s.wet < -0.2;

// Where a cell's flock lives, if it has one (tiles).
export interface FlockPlan { id: string; kind: string; x: number; y: number; members: { model: BirdModel; dx: number; dy: number }[] }

export function flockIn(t: BirdTerrain, seed: string, kind: string, cx: number, cy: number, winter = false): FlockPlan | null {
  const k = BIRDS[kind];
  if (winter && !k.winters) return null;
  const rand = randomFrom(`flock:${kind}:${seed}:${cx},${cy}`);
  const chance = rand();
  // Water birds look about the cell for water; land birds take the spot they're given.
  for (let tries = 0; tries < (k.on === 'water' ? 6 : 1); tries++) {
    const x = (cx + rand()) * k.cell, y = (cy + rand()) * k.cell, s = t.sample(x, y);
    const fits = k.on === 'water' ? onWater(t, s, x, y) : dry(s);
    if (!fits) continue;
    if (chance >= (k.home[k.on === 'water' ? 'water' : t.biomeOf(s)] ?? 0)) return null;
    const [least, most] = k.size, n = least + Math.floor(rand() * (most - least + 1));
    const reach = k.spread * Math.sqrt(n) * 0.6;
    const members = Array.from({ length: n }, (_, i) => {
      const a = rand() * Math.PI * 2, d = reach * Math.sqrt(rand());
      return { model: k.models[i % k.models.length], dx: Math.cos(a) * d, dy: Math.sin(a) * d };
    });
    return { id: `${kind}:${cx},${cy}`, kind, x, y, members };
  }
  return null;
}

export interface Bird {
  model: BirdModel;
  x: number; y: number; z: number;     // metres
  vx: number; vy: number; vz: number;  // metres a second
  heading: number;                     // radians, 0 facing +z, + turning towards +x
  pitch: number;                       // nose down, radians (an up-ended duck is about 1.6)
  roll: number;                        // left side up, radians
  beat: number;                        // where it is in its wingbeat, radians
  flap: number;                        // the wings' angle up from level, radians
  fold: number;                        // 0 spread, 1 folded
  slot: [number, number];              // its place in the flock, metres from the middle
  until: number;                       // seconds to its next whim
  act: 'still' | 'feed';
  aloft: boolean;
  down: boolean;                       // come down again where the flock was making for
  lag: number;                         // seconds after the first that it takes off
  shown: boolean;
}

type Mode = 'rest' | 'wary' | 'flying' | 'gone';

export interface Flock {
  plan: FlockPlan;
  kind: BirdKind;
  mode: Mode;
  x: number; z: number;                // the middle, metres
  since: number;                       // seconds in this mode
  target: [number, number] | null;     // where it means to come down; null if it's leaving
  away: [number, number];              // which way it's leaving
  nextCall: number;
  birds: Bird[];
}

export class Flocks {
  readonly live = new Map<string, Flock>();
  // What's heard: a call, from (x, z) metres.
  onCall: (what: BirdCall, x: number, z: number, flock: Flock) => void = () => {};

  constructor(private terrain: BirdTerrain, private seed: string) {}

  private empty = new Set<string>(); // cells near you with no flock, so as not to look again every frame
  private winter = false;

  clear() { this.live.clear(); this.empty.clear(); }

  // Brings flocks near (px, pz) to life, drops far ones and moves them on by dt
  // seconds. Positions are metres; m metres to a tile, vs the vertical scale.
  update(dt: number, px: number, pz: number, m: number, vs: number, winter = false) {
    if (winter !== this.winter) { this.empty.clear(); this.winter = winter; }
    const near = new Set<string>();
    for (const [name, k] of Object.entries(BIRDS)) {
      const span = Math.ceil(k.live / m / k.cell), pcx = Math.floor(px / m / k.cell), pcy = Math.floor(pz / m / k.cell);
      for (let cy = pcy - span; cy <= pcy + span; cy++) for (let cx = pcx - span; cx <= pcx + span; cx++) {
        const mx = Math.max(cx * k.cell * m - px, 0, px - (cx + 1) * k.cell * m), mz = Math.max(cy * k.cell * m - pz, 0, pz - (cy + 1) * k.cell * m);
        if (Math.hypot(mx, mz) > k.live) continue;
        const key = `${name}:${cx},${cy}`;
        near.add(key);
        if (this.live.has(key) || this.empty.has(key)) continue;
        const plan = flockIn(this.terrain, this.seed, name, cx, cy, winter);
        if (plan) this.live.set(key, this.wake(plan, m, vs));
        else this.empty.add(key);
      }
    }
    for (const key of this.live.keys()) if (!near.has(key)) this.live.delete(key);
    for (const key of this.empty) if (!near.has(key)) this.empty.delete(key);
    dt = Math.min(dt, 0.1);
    if (dt > 0) for (const flock of this.live.values()) this.step(flock, dt, px, pz, m, vs);
  }

  // A shot, from (x, z) metres: every flock within `radius` takes off.
  startle(x: number, z: number, radius: number, m: number) {
    for (const flock of this.live.values()) {
      if (flock.mode !== 'rest' && flock.mode !== 'wary') continue;
      if (flock.birds.some(b => Math.hypot(b.x - x, b.z - z) < radius)) this.takeOff(flock, x, z, m);
    }
  }

  private ground(x: number, z: number, m: number) { return this.terrain.sample(x / m, z / m); }
  // The surface under (x, z): water where there's water, else the ground.
  private surface(x: number, z: number, m: number, vs: number) {
    const s = this.ground(x, z, m);
    return (s.wet > 0 ? Math.max(s.waterLevel, s.height) : s.height) * vs;
  }
  private fits(k: BirdKind, x: number, z: number, m: number) {
    const s = this.ground(x, z, m);
    if (k.on === 'water') return onWater(this.terrain, s, x / m, z / m);
    return dry(s) && (!k.hidden || (k.home[this.terrain.biomeOf(s)] ?? 0) > 0);
  }

  private wake(plan: FlockPlan, m: number, vs: number): Flock {
    const k = BIRDS[plan.kind], rand = randomFrom(`flock-life:${this.seed}:${plan.id}`);
    const x = plan.x * m, z = plan.y * m;
    const birds = plan.members.map((b): Bird => {
      // On water, only where there's water.
      const slot: [number, number] = this.fits(k, x + b.dx, z + b.dy, m) ? [b.dx, b.dy] : [0, 0];
      return {
        model: b.model, x: x + slot[0], z: z + slot[1], y: this.surface(x + slot[0], z + slot[1], m, vs), vx: 0, vy: 0, vz: 0,
        heading: rand() * Math.PI * 2, pitch: 0, roll: 0, beat: rand() * 6, flap: 0, fold: 1, slot, until: rand() * 8,
        act: 'still', aloft: false, down: true, lag: 0, shown: !k.hidden,
      };
    });
    return { plan, kind: k, mode: 'rest', x, z, since: 0, target: null, away: [1, 0], nextCall: rand() * k.every, birds };
  }

  private become(flock: Flock, mode: Mode) { flock.mode = mode; flock.since = 0; }

  private step(flock: Flock, dt: number, px: number, pz: number, m: number, vs: number) {
    const k = flock.kind;
    flock.since += dt;
    if (flock.mode === 'gone') return;
    const near = Math.min(...flock.birds.map(b => Math.hypot(b.x - px, b.z - pz)));

    if (flock.mode === 'rest') {
      if (near < k.flight) this.takeOff(flock, px, pz, m);
      else if (near < k.wary) this.become(flock, 'wary');
    } else if (flock.mode === 'wary') {
      if (near < k.flight || (flock.since > k.patience && near < (k.wary + k.flight) / 2)) this.takeOff(flock, px, pz, m);
      else if (near > k.wary * 1.2 && flock.since > 4) this.become(flock, 'rest');
    }

    // Calls: now and then at rest, more often in the air.
    flock.nextCall -= dt;
    if (flock.nextCall < 0) {
      const b = flock.birds[Math.floor(Math.random() * flock.birds.length)];
      if (flock.mode === 'rest' && k.rest) this.onCall(k.rest, b.x, b.z, flock);
      if (flock.mode === 'flying' && k.aloft && b.aloft) this.onCall(k.aloft, b.x, b.z, flock);
      flock.nextCall = flock.mode === 'flying' ? 1 + Math.random() * 3 : k.every * (0.5 + Math.random()) / Math.sqrt(flock.birds.length / 4);
    }

    if (flock.mode === 'flying') this.fly(flock, dt, px, pz, m, vs);
    else this.sit(flock, dt, px, pz, m, vs);
  }

  // Up, all of them, the first at once and the rest close behind, away from you.
  private takeOff(flock: Flock, px: number, pz: number, m: number) {
    const k = flock.kind;
    this.become(flock, 'flying');
    const ax = flock.x - px, az = flock.z - pz, d = Math.hypot(ax, az) || 1;
    flock.away = [ax / d, az / d];
    flock.target = null;
    // Somewhere like this, further from you, mostly the way they're going.
    for (let tries = 0; tries < 40 && !flock.target; tries++) {
      const turn = (Math.random() - 0.5) * 2.4, far = k.settle[0] + Math.random() * (k.settle[1] - k.settle[0]);
      const c = Math.cos(turn), s = Math.sin(turn);
      const x = px + (flock.away[0] * c - flock.away[1] * s) * far, z = pz + (flock.away[0] * s + flock.away[1] * c) * far;
      if (this.fits(k, x, z, m) && flock.birds.every(b => this.fits(k, x + b.slot[0], z + b.slot[1], m) || (b.slot[0] === 0 && b.slot[1] === 0))) flock.target = [x, z];
    }
    flock.birds.forEach((b, i) => {
      b.lag = i === 0 ? 0 : Math.random() * (k.on === 'water' ? 0.6 : 0.3);
      b.act = 'still';
      b.down = false;
    });
    if (k.alarm) this.onCall(k.alarm, flock.x, flock.z, flock);
    if (k.on === 'water') this.onCall('whirr', flock.x, flock.z, flock);
  }

  // Flying: boids, making for the target.
  private fly(flock: Flock, dt: number, px: number, pz: number, m: number, vs: number) {
    const k = flock.kind;
    const up = flock.birds.filter(b => b.aloft);
    const n = up.length || 1;
    let cx = 0, cy = 0, cz = 0, avx = 0, avy = 0, avz = 0;
    for (const b of up) { cx += b.x; cy += b.y; cz += b.z; avx += b.vx; avy += b.vy; avz += b.vz; }
    cx /= n; cy /= n; cz /= n; avx /= n; avy /= n; avz /= n;
    const leader = flock.birds[0];

    flock.birds.forEach((b, i) => {
      if (b.down) return;
      if (!b.aloft) {
        if (flock.since < b.lag) return;
        // Leaping up: ducks spring off the water, geese run along it, land birds jump.
        const spring = k.formation ? 1.6 : k.on === 'water' ? 3.6 : 2.6, out = k.formation ? 0.5 : 0.3;
        b.vx = flock.away[0] * k.cruise * out; b.vz = flock.away[1] * k.cruise * out; b.vy = spring;
        b.aloft = true; b.shown = true;
      }
      // Where it's making for, and how high above the ground under it.
      let tx: number, tz: number;
      if (flock.target) { tx = flock.target[0] + b.slot[0]; tz = flock.target[1] + b.slot[1]; }
      else { tx = b.x + flock.away[0] * 200; tz = b.z + flock.away[1] * 200; }
      const dx = tx - b.x, dz = tz - b.z, dist = Math.hypot(dx, dz) || 1;
      const under = this.surface(b.x, b.z, m, vs);
      const height = k.height * Math.min(1, dist / (k.height * 3 + 6));
      const climb = Math.max(-3, Math.min(4, (under + height - b.y) * 1.2));
      const pace = k.cruise * Math.min(1, Math.max(0.25, dist / 10));
      let ax = (dx / dist * pace - b.vx) * 1.3, ay = (climb - b.vy) * 2, az = (dz / dist * pace - b.vz) * 1.3;

      // Boids: clear of neighbours, with them, among them; or, for geese, in a V.
      const clear = k.span * 1.6;
      for (const o of up) {
        if (o === b) continue;
        const ox = b.x - o.x, oy = b.y - o.y, oz = b.z - o.z, d2 = ox * ox + oy * oy + oz * oz;
        if (d2 < clear * clear && d2 > 1e-6) { const push = 6 * clear / d2; ax += ox * push; ay += oy * push * 0.5; az += oz * push; }
      }
      if (k.formation && i > 0 && leader.aloft) {
        const speed = Math.hypot(leader.vx, leader.vz) || 1, fx = leader.vx / speed, fz = leader.vz / speed;
        const rank = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
        const sx = leader.x - fx * rank * 1.7 + fz * side * rank * 1.5, sz = leader.z - fz * rank * 1.7 - fx * side * rank * 1.5;
        if (dist > 25) { ax = (sx - b.x) * 1.5 + (leader.vx - b.vx) * 1.2; az = (sz - b.z) * 1.5 + (leader.vz - b.vz) * 1.2; ay += (leader.y - b.y) * 0.8; }
      } else if (up.length > 1) {
        ax += (cx - b.x) * 0.25 + (avx - b.vx) * 0.6;
        ay += (cy - b.y) * 0.15 + (avy - b.vy) * 0.3;
        az += (cz - b.z) * 0.25 + (avz - b.vz) * 0.6;
      }
      const most = 14, a = Math.hypot(ax, ay, az);
      if (a > most) { ax *= most / a; ay *= most / a; az *= most / a; }

      // Sparrows bound: a burst of beats, then a dip on folded wings.
      const t = flock.since + i * 0.13;
      const bursting = !k.bounding || (t * 1.7) % 1 < 0.6;
      if (k.bounding) ay += bursting ? 3 : -7;

      b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt;
      const flat = Math.hypot(b.vx, b.vz), fastest = k.cruise * 1.35;
      if (flat > fastest) { b.vx *= fastest / flat; b.vz *= fastest / flat; }
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      const floor = this.surface(b.x, b.z, m, vs);
      if (b.y < floor + 0.3 && dist > 3) { b.y = floor + 0.3; b.vy = Math.max(b.vy, 0); }

      // Facing the way it flies, nose up as it climbs, banked into turns.
      const flatNow = Math.hypot(b.vx, b.vz);
      if (flatNow > 0.3) {
        const heading = Math.atan2(b.vx, b.vz), turn = wrap(heading - b.heading);
        b.heading = wrap(b.heading + turn * Math.min(1, dt * 8));
        b.roll += (Math.max(-0.9, Math.min(0.9, -turn / dt * 0.15)) - b.roll) * Math.min(1, dt * 4);
      }
      b.pitch += (-Math.atan2(b.vy, Math.max(flatNow, 1)) * 0.6 - b.pitch) * Math.min(1, dt * 5);
      // Wings: beating, faster as it climbs away; crows now and then glide.
      const gliding = !bursting || (k.models[0] === 'crow' && Math.sin(flock.since * 0.4 + i) > 0.55 && flock.since > 3);
      b.beat += dt * k.beats * Math.PI * 2 * (flock.since < 1.5 ? 1.3 : 1);
      b.flap = gliding ? 0.1 : 0.25 + 0.75 * Math.sin(b.beat);
      b.fold += ((k.bounding && !bursting ? 1 : 0) - b.fold) * Math.min(1, dt * 12);

      // Down: on the target, near enough and low enough.
      if (flock.target && dist < 2.5 && b.y - this.surface(tx, tz, m, vs) < 1.2) {
        b.aloft = false; b.down = true; b.vx = b.vy = b.vz = 0; b.x = tx; b.z = tz; b.y = this.surface(tx, tz, m, vs);
        b.pitch = 0; b.roll = 0; b.until = 2 + Math.random() * 6;
        if (k.hidden) b.shown = false;
      }
    });

    if (flock.target && flock.birds.every(b => b.down)) {
      flock.x = flock.target[0]; flock.z = flock.target[1];
      this.become(flock, 'rest');
    } else if (!flock.target && Math.min(...flock.birds.map(b => Math.hypot(b.x - px, b.z - pz))) > Math.min(k.live, 300)) {
      for (const b of flock.birds) b.shown = false;
      this.become(flock, 'gone');
    }
  }

  // On the water or the ground: paddling or walking about its place, feeding;
  // moving off from you when wary.
  private sit(flock: Flock, dt: number, px: number, pz: number, m: number, vs: number) {
    const k = flock.kind, wary = flock.mode === 'wary';
    // The middle: drifting while calm, away from you while wary, if it can.
    const ax = flock.x - px, az = flock.z - pz, d = Math.hypot(ax, az) || 1;
    const drift = wary ? (k.on === 'water' ? 0.7 : 1.1) : 0.08;
    const dir: [number, number] = wary ? [ax / d, az / d] : [Math.sin(flock.since * 0.02 + flock.x), Math.cos(flock.since * 0.02 + flock.x)];
    const nx = flock.x + dir[0] * drift * dt, nz = flock.z + dir[1] * drift * dt;
    if (!k.hidden && this.fits(k, nx, nz, m)) { flock.x = nx; flock.z = nz; }

    for (const b of flock.birds) {
      b.until -= dt;
      if (b.until < 0) {
        if (!wary && Math.random() < 0.3 && k.spread > 0) {
          const reach = k.spread * Math.sqrt(flock.birds.length) * 0.6, a = Math.random() * Math.PI * 2, r = reach * Math.sqrt(Math.random());
          if (this.fits(k, flock.x + Math.cos(a) * r, flock.z + Math.sin(a) * r, m)) b.slot = [Math.cos(a) * r, Math.sin(a) * r];
        }
        b.act = !wary && Math.random() < (k.on === 'water' ? 0.3 : 0.5) ? 'feed' : 'still';
        b.until = b.act === 'feed' ? (k.on === 'water' ? 2 + Math.random() * 4 : 0.4 + Math.random() * 0.8) : 2 + Math.random() * 6;
      }
      const tx = flock.x + b.slot[0], tz = flock.z + b.slot[1], dx = tx - b.x, dz = tz - b.z, off = Math.hypot(dx, dz);
      const pace = k.on === 'water' ? (wary ? 0.9 : 0.3) : (wary ? 1.3 : 0.6);
      if (off > 0.3 && !k.hidden) {
        const step = Math.min(off, pace * dt), x = b.x + dx / off * step, z = b.z + dz / off * step;
        if (this.fits(k, x, z, m)) { b.x = x; b.z = z; }
        b.heading = wrap(b.heading + wrap(Math.atan2(dx, dz) - b.heading) * Math.min(1, dt * 3));
      }
      // Up-ending to feed on the water; pecking on the ground.
      const feeding = b.act === 'feed' && off < 1.5;
      const lean = feeding ? (k.on === 'water' ? (b.model === 'goose' ? 0.9 : 1.7) : 0.55 * (0.5 + 0.5 * Math.sin(flock.since * 14))) : 0;
      b.pitch += (lean - b.pitch) * Math.min(1, dt * 5);
      b.roll *= 1 - Math.min(1, dt * 4);
      b.y = this.surface(b.x, b.z, m, vs) + (k.on === 'water' ? 0.015 * Math.sin(flock.since * 1.7 + b.slot[0]) : 0);
      b.flap += (0 - b.flap) * Math.min(1, dt * 6);
      b.fold += (1 - b.fold) * Math.min(1, dt * 6);
    }
  }
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
