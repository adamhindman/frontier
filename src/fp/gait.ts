// Your stride: how far each step carries you, when your feet land, and how
// your head rises, falls and sways with it. No DOM or Three.js; main.ts moves
// the camera by these offsets, and footfalls time the footstep sounds.

export const gaitTuning = {
  bob: 1,    // how much the stride shows: 0 is a steady camera, 2 a heavy one
  pace: 1.9, // steps a second walking; each step covers whatever ground that takes
};

// The game's walking speed is several times a real walk, so steps are paced
// by time, not length: a real cadence, lengthened to fit the speed. Moving
// slowly, steps are never shorter than a real one.
const SHORTEST_STEP = 0.75; // metres
const RUN_PACE = 1.3;       // running steps come this much faster
const HEAVY_PACE = 0.85;    // and tired or laden ones slower
const RISE  = 0.045;    // metres the head rises from footfall to mid-step, walking
const SWAY  = 0.03;     // metres the head shifts over the planted foot
const ROLL  = 0.006;    // radians of tilt with the sway
const NOD   = 0.005;    // radians the head dips at each footfall
const SETTLE = 6;       // per second: how fast the stride grows or dies away

export interface Stride {
  running: boolean;
  tired: boolean;    // heavier, shorter steps
  burdened: boolean; // carrying something heavy, such as a canoe
}

export class Gait {
  private steps = 0;  // steps taken, with the fraction of the current one
  private amount = 0; // 0 standing to 1 walking, more running
  private length = SHORTEST_STEP; // metres the current step covers

  // Advance by `metres` walked over dt seconds. Returns how many feet landed.
  update(dt: number, metres: number, stride: Stride | null): number {
    const speed = dt > 0 ? metres / dt : 0;
    let target = 0;
    if (stride && speed > 0.05) {
      const heavy = stride.tired || stride.burdened;
      const pace = gaitTuning.pace * (stride.running ? RUN_PACE : 1) * (heavy ? HEAVY_PACE : 1);
      this.length = Math.max(SHORTEST_STEP, speed / pace);
      target = Math.min(1, speed / 1.5) * (stride.running ? 1.6 : 1) * (heavy ? 1.3 : 1);
    }
    this.amount += (target - this.amount) * (1 - Math.exp(-dt * SETTLE));
    const before = this.steps;
    if (stride) this.steps += metres / this.length;
    else if (this.amount < 0.01) this.steps = Math.round(this.steps); // standing still, both feet down
    return Math.floor(this.steps) - Math.floor(before);
  }

  // The head's offset from where it would be standing still: up and to the
  // right in metres, and roll and pitch in radians.
  get offsets() {
    const s = this.amount * gaitTuning.bob;
    const t = this.steps % 1;               // through the current step
    const side = Math.sin(Math.PI * this.steps); // left foot, right foot
    return {
      up: s * RISE * (Math.sin(Math.PI * t) - 0.64), // lowest as each foot lands; level on average
      right: s * SWAY * side,
      roll: -s * ROLL * side,
      pitch: -s * NOD * Math.cos(Math.PI * t) ** 8,
    };
  }

  get stepsTaken() { return this.steps; }
  // Metres the current step covers.
  get stepLength() { return this.length; }
  // How much the stride shows, 0 standing to about 1 walking and more running.
  get strength() { return this.amount; }
}

// How winded you are, 0 to 1. Running, climbing and wading deep raise it;
// it eases off as you walk on and faster when you stop. Low energy leaves you
// short of breath even at rest.
export interface Effort {
  running: boolean;
  rise: number;      // gradient ahead, while moving
  wading: boolean;   // pushing through deep water
  moving: boolean;
  energy: number;    // 0 to 100
}

// Per second. Running from rest, heavy breathing starts after about 40 seconds.
const WINDING = { running: 0.024, climbing: 0.024, wading: 0.012 };

export function exertion(winded: number, dt: number, e: Effort): number {
  let gain = 0;
  if (e.running) gain += WINDING.running;
  if (e.moving && e.rise > 0.1) gain += Math.min(WINDING.climbing, e.rise * WINDING.climbing * 5 / 3);
  if (e.wading) gain += WINDING.wading;
  const recover = e.moving ? 0.05 : 0.15;
  const floor = Math.max(0, (25 - e.energy) / 25) * 0.6;
  return Math.max(floor, Math.min(1, winded + (gain > 0 ? gain : -recover) * dt));
}
