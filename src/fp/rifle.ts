// Handling the rifle: bringing it out, aiming down the barrel, firing, and the
// long reload, when it drops out of sight and comes back loaded, and the path
// the ball takes. No drawing or hits here: rifleModel.ts draws it, and main.ts
// finds what the ball strikes.

import { WET_FROM, WET_PENALTY_SOAKED } from '../playerStats';
import type { Inventory } from './inventory';
import type { Point } from './sight';
import { CROUCH } from './stealth';

export const rifleTuning = {
  reload: 6, // seconds from one shot until you could aim the next
  fov: 40,    // the view down the barrel, degrees
  sway: 1,    // how much the aim wanders
  zero: 50,   // metres at which the ball strikes just where the sights point
  drop: 1.25, // how far it falls, as a share of what a real one would
};
const RAISE = 0.35;  // seconds to bring it up, or lower it
const AIM = 0.35;    // seconds from your side to your eye
const RECOIL = 0.45; // seconds after a shot that it stays at your eye
// With a bad wrist (footing.ts).
const HURT = {
  hold: 2.5,  // seconds you can keep it at your eye
  raise: 1.5, // how much longer it takes to raise and aim: this many times as long again
  load: 1,    // and to load
  sway: 3,    // and how much more the aim wanders, likewise
};

// Damp powder: the chance that a shot misfires when you're just wet enough to
// be told, and when you're as wet as rain or a river gets you.
const DAMP = { least: 0.1, most: 0.5 };

// The chance that a shot misfires when you're this wet (stats.wetPenalty).
// Your powder dries as you do, so nothing else needs keeping.
export function misfireChance(wet: number): number {
  if (wet < WET_FROM) return 0;
  return DAMP.least + (DAMP.most - DAMP.least) * Math.min(1, (wet - WET_FROM) / (WET_PENALTY_SOAKED - WET_FROM));
}

// The ball: metres a second as it leaves, and the metres over which the air
// slows it to about a third of that. That's roughly how a real round ball
// flies, so it falls away fast past a hundred metres.
const BALL = { speed: 450, slowed: 250, gravity: 9.8 };
const LEG = 10; // metres: its path is taken as straight for this far at a time

// How many metres it has fallen by `far` metres from the muzzle.
function fallen(far: number): number {
  const seconds = BALL.slowed / BALL.speed * (Math.exp(far / BALL.slowed) - 1);
  return rifleTuning.drop * BALL.gravity / 2 * seconds ** 2;
}

// A straight piece of the ball's path. dir is a unit vector, and start how far it had come before.
export interface Leg { from: Point; dir: Point; start: number; length: number }

// The path of a ball fired from your eye with the sights along dir (a unit
// vector), out to `range` metres. The barrel points a hair above the sights, so
// it flies slightly high up to the distance they're set for, and low past it.
export function ballPath(from: Point, dir: Point, range: number): Leg[] {
  const tilt = fallen(rifleTuning.zero) / rifleTuning.zero, level = Math.hypot(dir.x, dir.z);
  // Square to the sights, upwards.
  const up = level > 1e-6 ? { x: -dir.x * dir.y / level, y: level, z: -dir.z * dir.y / level } : { x: 0, y: 0, z: 0 };
  const at = (d: number): Point => ({
    x: from.x + (dir.x + up.x * tilt) * d, y: from.y + (dir.y + up.y * tilt) * d - fallen(d), z: from.z + (dir.z + up.z * tilt) * d,
  });
  const legs: Leg[] = [];
  let a = at(0), start = 0;
  for (let d = 0; d < range;) {
    d = Math.min(range, d + LEG);
    const b = at(d), x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, length = Math.hypot(x, y, z);
    legs.push({ from: a, dir: { x: x / length, y: y / length, z: z / length }, start, length });
    start += length;
    a = b;
  }
  return legs;
}

// How steady you are, for how much the aim wanders.
export interface Steadiness {
  winded: number; // 0 to 1
  tired: boolean;
  weak: number;   // from hunger, 0 to 1
  moving: number; // as a share of a walk
  crouched?: number; // 0 to 1
  hurt?: number;  // your wrist, 0 to 1
}

export type RifleSound = 'ram' | 'cock';

export class Rifle {
  out = false;   // in hand, though it's lowered while your hands are busy
  raised = 0;    // 0 out of sight, 1 in hand at your side
  aimed = 0;     // 0 at your side, 1 at your eye
  kick = 0;      // 1 as it fires, falling to 0
  private wantsAim = false;
  private loading = 0; // seconds left before it's loaded
  private held = 0;    // seconds it's been at your eye

  constructor(private inventory: Inventory) {}

  get isLoaded() { return this.loading <= 0; }
  // At your eye, loaded: pulling the trigger fires it.
  get isReady() { return this.out && this.aimed >= 1 && this.isLoaded; }
  // At your eye or on its way there, so you look at nothing else.
  get isAiming() { return this.wantsAim || this.aimed > 0.5; }

  // Brings it out or puts it away. Why not, or null.
  toggle(): string | null {
    if (this.out) { this.out = false; return null; }
    if (!this.inventory.has('rifle')) return 'You have no rifle.';
    if (!this.inventory.has('cartridges')) return 'You have no cartridges for the rifle.';
    this.out = true;
    return null;
  }

  // Raises it to your eye, or lowers it again. Not while it's being loaded.
  toggleAim() {
    if (this.out && this.isLoaded && this.raised > 0) this.wantsAim = !this.wantsAim;
  }

  // Pulls the trigger, if it's at your eye and loaded, using up a cartridge.
  // A misfire doesn't kick, but costs you the cartridge and the reload all the same.
  fire(misfires = false): boolean {
    if (!this.isReady || !this.inventory.take('cartridges')) return false;
    this.kick = misfires ? 0 : 1;
    this.loading = Math.max(RECOIL + RAISE, rifleTuning.reload);
    this.wantsAim = false;
    return true;
  }

  // busy: your hands are needed for something else, so it's lowered, and
  // loading waits. hurt: how bad your wrist is, 0 to 1. It's all slower, and
  // you can't hold it up for long. Returns what's heard of the loading.
  update(dt: number, busy: boolean, hurt = 0): RifleSound | null {
    const fired = Math.max(RECOIL + RAISE, rifleTuning.reload) - this.loading; // seconds since the shot
    const recoiling = !this.isLoaded && fired < RECOIL;
    let sound: RifleSound | null = null;
    if (busy || !this.out) this.wantsAim = false;
    // With nothing left to load, it's put away.
    else if (!this.isLoaded && !recoiling && !this.inventory.has('cartridges')) { this.out = false; this.loading = 0; }
    else if (!this.isLoaded) {
      const before = this.loading;
      this.loading = Math.max(0, before - (recoiling ? dt : dt / (1 + HURT.load * hurt)));
      const passed = (left: number) => before > left && this.loading <= left;
      if (passed(rifleTuning.reload * 0.5)) sound = 'ram';
      if (passed(RAISE)) sound = 'cock';
    }
    this.kick *= Math.exp(-dt * 9);
    const up = this.out && !busy && (recoiling || this.loading <= RAISE);
    const slower = 1 + HURT.raise * hurt;
    this.raised = towards(this.raised, up ? 1 : 0, dt / RAISE / slower);
    this.held = this.aimed === 1 ? this.held + dt : 0;
    if (hurt > 0 && this.held > HURT.hold / hurt) this.wantsAim = false;
    if (!recoiling) this.aimed = towards(this.aimed, this.wantsAim && this.raised === 1 ? 1 : 0, dt / AIM / slower);
    return sound;
  }

  // Where the aim wanders to at `time` seconds, in radians: [left, up].
  wander(time: number, { winded, tired, weak, moving, crouched = 0, hurt = 0 }: Steadiness): [number, number] {
    const size = 0.0011 * rifleTuning.sway * this.aimed * (1 + 4 * winded + (tired ? 1.5 : 0) + 3 * weak + 3 * moving)
      * (1 - CROUCH.steady * crouched * (1 - moving)) * (1 + HURT.sway * hurt);
    return [size * (Math.sin(time * 0.9) + 0.5 * Math.sin(time * 2.1 + 1)), size * (Math.sin(time * 1.3 + 2) + 0.4 * Math.sin(time * 2.9))];
  }
}

const towards = (from: number, to: number, most: number) => from < to ? Math.min(to, from + most) : Math.max(to, from - most);
