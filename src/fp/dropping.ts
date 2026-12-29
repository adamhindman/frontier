// Dropping off things: a wall, a dock, a mesa's edge. While there's something
// close under your feet you follow it down; walk off an edge and you fall, as
// anything does, till you land, and your knees give with the speed of it.
// Headless; main.ts moves you by it. Losing your feet on a slope is footing.ts.

const GRAVITY = 9.8;
const STEP_DOWN = 0.5; // metres you can step down without falling
const SLOPE = 1.2;     // metres down to each along the flat that you can walk down, as on stairs
const RECOVER = 2;     // and metres a second besides
const KNEES = 9;       // how quickly you straighten up again, per second
const HARDEST = 20;    // m/s: landing faster than this bends you no lower, or your eyes would go into the ground

export class Dropping {
  isAirborne = false;
  dip = 0;                // metres your eyes are lower for having just landed
  private speed = 0;      // m/s, downwards
  private stepped = 0;    // metres you've lately stepped down, over what you'd walk
  private bare: number | null = null; // how high the bare ground was last time, or null if you've been put here some other way
  private rising = 0;     // m/s that `dip` is growing

  // Something else has moved you: next time, you're simply on whatever's there.
  reset() {
    this.isAirborne = false;
    this.bare = null;
    this.speed = this.stepped = this.dip = this.rising = 0;
  }

  // feet: how high they were. floor: the highest thing under them now, and
  // `bare` the ground or water there without any stonework, which you follow
  // however steep it is. moved: metres along the flat. Returns how high your
  // feet are now, and how fast you've just landed, or 0.
  update(dt: number, feet: number, floor: number, bare: number, moved: number): { feet: number; landed: number } {
    const fell = this.bare === null ? 0 : Math.max(0, feet - floor - Math.max(0, this.bare - bare));
    this.bare = bare;
    this.straighten(dt);
    if (!this.isAirborne) {
      this.stepped = Math.max(0, this.stepped + fell - moved * SLOPE - RECOVER * dt);
      if (this.stepped <= STEP_DOWN) return { feet: floor, landed: 0 };
      this.isAirborne = true;
      this.speed = this.stepped = 0;
    }
    const now = feet - this.speed * dt - GRAVITY * dt * dt / 2;
    this.speed += GRAVITY * dt;
    if (now > floor) return { feet: now, landed: 0 };
    const landed = this.speed;
    this.isAirborne = false;
    this.speed = 0;
    this.rising = Math.min(HARDEST, landed);
    return { feet: floor, landed };
  }

  // A critically damped spring, exactly, so that it's the same at any frame rate.
  private straighten(dt: number) {
    const keeps = Math.exp(-KNEES * dt), pull = this.rising + KNEES * this.dip;
    this.dip = (this.dip + pull * dt) * keeps;
    this.rising = (this.rising - KNEES * pull * dt) * keeps;
  }
}
