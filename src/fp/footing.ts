// Keeping your feet on steep ground, and losing them. Going down too steeply
// for how you're going, your footing slips little by little, and you hear it;
// let it go too far and you skid, then slide. That much is no matter of luck,
// as in undertow.ts, but what comes of it is: a slide either stops within a few
// feet or turns to a tumble, the likelier the steeper it is and the faster you
// were going. Headless; main.ts moves you and the camera by it, and takes what
// a tumble costs from your health, some at each thump.
//
// Slopes are metres of fall to a metre along the flat, and all speeds and
// distances are along the flat too, unless they say otherwise.

import type { Ground } from './sound';
import type { TerrainSample } from './terrain';

const slope = (degrees: number) => Math.tan(degrees * Math.PI / 180);

// The steepest you can go straight down for ever: however you like, and slowly, crouched with the stick.
export const SAFE = { upright: slope(40), careful: slope(60) };
// The Balance Wheel (artifacts.ts), a flywheel at your belt that pushes back as you lean: how steep is safe
// upright, how fast your footing goes over that, and the chance of a tumble, as shares of what they'd be. You
// hear it work from `heard` up.
export const BALANCED = { upright: slope(48), slips: 0.5, tumbles: 0.5, heard: slope(33) };
const VERY_STEEP = slope(50); // from which it's harder to save yourself, and likelier than not to be bad
export const CANOE_SAFE = slope(40); // the steepest you'll carry a canoe down
// Whether it's too steep to carry one from here to a spot `metres` ahead. Water is as high as its
// surface, where you'd launch, not its bed: rivers are deep right up to their banks.
export function tooSteepForCanoe(here: Spot, ahead: Spot, metres: number): boolean {
  const top = ahead.wet > 0 ? Math.max(ahead.height, ahead.waterLevel) : ahead.height;
  return here.wet <= 0 && here.height - top > CANOE_SAFE * metres;
}
type Spot = Pick<TerrainSample, 'height' | 'waterLevel' | 'wet'>;
export const CAREFUL_FROM = slope(27); // crouched on anything steeper, you pick your way with the stick
const FAST = 1.4;          // walking speeds: coasting on faster than this is as risky as running
const ACROSS = 0.35;      // share of a hillside's own steepness that tells on you, whichever way you cross it
const BUILD = 1.1;         // slip a second, for each unit of slope over what's safe: walking down 50°, about 2.5 s
const RASH = 2.5;          // and how much more when you're running: about 1 s
const CARE = 0.35;         // and how much of that when you're careful
const BRACED = 0.4;        // and with a tree in reach
const RECOVER = { still: 0.5, moving: 0.2 }; // a second
export const WARN = { pebbles: 0.25, scrape: 0.6 }; // slip at which you hear it going

const SKID = 0.7;          // seconds in which digging in saves you
// How fast you slow, per second, on turf: a couple of metres and it's over, however steep. But if you're going to tumble, you're carried on into it.
const SKIDDING = 2.2, SLIDING = 4, CARRIED = 0.3;
const DIG_IN = 1.8;        // times as fast with the stick dug in
// The chance that a slide becomes a tumble, for a walk down 50°, and what each
// unit of slope and each walking speed over that adds; digging in, it's cut to `digging` of that.
const TUMBLES = { base: 0.35, steep: 0.7, speed: 0.55, least: 0.2, most: 0.97, digging: 0.6 };
const GOES = [0.1, 0.5];   // seconds into the slide that it does
const KICK = 3;            // m/s downhill a tumble starts with, at least
const GRAVITY = 9.8, DRAG = 0.04;
const TUMBLING = 0.75;     // friction, rolling over and over: about 37° to come to rest
const STRUCK = 5;          // m/s lost against a tree or a rock that sends you tumbling
const CATCH = { click: 0.06, most: 0.15 }; // the chance, each time you hit the ground, of catching hold: for each click since the last, and at best
const HOLDING = 5;         // how fast that stops you, per second
const GET_UP = 1;         // seconds
const SHORTEST = 0.9;      // seconds a tumble lasts at least

// How soon it stops you sliding, and how well your boots grip it, as against dry turf.
interface Surface { drag: number; hold: number }
const TURF: Surface = { drag: 1, hold: 1 };
const SURFACES: Partial<Record<Ground, Surface>> = {
  snow: { drag: 0.65, hold: 0.7 },
  ice: { drag: 0.5, hold: 0.5 },
  sand: { drag: 1.3, hold: 0.85 },
  mud: { drag: 0.9, hold: 0.75 },
  rock: { drag: 1.2, hold: 1 },
  stone: { drag: 1.1, hold: 1 },
  'wet leaves': { drag: 0.8, hold: 0.75 },
  'dry leaves': { drag: 0.9, hold: 0.85 },
};
export function surfaceOf(ground: Ground, raining: boolean): Surface {
  const s = SURFACES[ground] ?? TURF;
  return raining ? { ...s, drag: s.drag * 0.85, hold: s.hold * 0.8 } : s;
}

export interface Going {
  downhill: { x: number; y: number }; // the way the ground falls, as a unit vector
  steep: number;     // and how steeply
  height: number;    // of the ground here, in metres
  surface: Surface;
  safe: boolean;     // somewhere you can't slip: on stonework or a road, afloat, flying and so on
  wet: boolean;      // in the water, which stops a fall
  walk: number;      // m/s, an ordinary walk
  running: boolean;
  careful: boolean;  // crouched, with the stick
  unsteady: number;  // 0 to 1: tired, or with a bad ankle
  braced: boolean;   // a tree in reach
  digging: boolean;  // pulling back
  balanced?: boolean; // you've the Balance Wheel
}

// The chance that a slide on a slope this steep becomes a tumble, if you lost your feet at `speed` walking speeds.
export function tumbleChance(steep: number, speed: number, digging = false): number {
  const { base, least, most } = TUMBLES;
  return Math.max(least, Math.min(most, base + TUMBLES.steep * (steep - VERY_STEEP) + TUMBLES.speed * (speed - 0.7))) * (digging ? TUMBLES.digging : 1);
}

export type Mishap = 'pebbles' | 'scrape' | 'skid' | 'saved' | 'slide' | 'tumble' | 'stopped' | 'landed' | 'up';

export class Footing {
  state: 'sure' | 'skid' | 'slide' | 'tumble' | 'down' = 'sure';
  slip = 0;                  // 0 sure-footed to 1 going
  whir = 0;                  // how hard the Balance Wheel is working, 0 to 1, if you have it
  readonly v = { x: 0, y: 0 }; // m/s, once you've lost your feet
  t = 0;                     // seconds in this state
  drop = 0;                  // metres you've tumbled down
  blow = 0;                  // m/s you struck something at, the hardest
  headlong = false;          // you were running, so you land on your hands
  paid = 0;                  // health this tumble has cost you so far: some at each thump
  caught = false;            // you've caught hold of something as you tumbled, and are stopping
  private grabs = 0;         // clicks since you last hit the ground
  private dug = 0;
  private from = 0;          // the height your tumble began at

  private lostAt = 0;        // how fast you were going when you lost your feet, in walking speeds
  private luck = 1;          // drawn as you lose them: under the chance of a tumble, you'll have one
  private goes = 0;          // and when, in seconds into the slide

  constructor(private random: () => number = Math.random) {}

  // Whether you've lost your feet, so your legs can't take you anywhere.
  get isOff() { return this.state !== 'sure'; }

  // Health that how far you've tumbled has cost you, but you've yet to lose.
  get owed() { return Math.max(0, harm(this.drop, this.blow) - this.paid); }

  reset() {
    this.state = 'sure';
    this.caught = false;
    this.slip = this.whir = this.t = this.drop = this.blow = this.paid = this.dug = this.v.x = this.v.y = 0;
  }

  // Tumbling, you snatch at the ground: a click.
  grab() { if (this.state === 'tumble') this.grabs++; }

  // You hit the ground as you tumble, which is when what you've snatched at may hold.
  hitGround() {
    if (this.state === 'tumble' && this.random() < Math.min(CATCH.most, this.grabs * CATCH.click)) this.caught = true;
    this.grabs = 0;
  }

  // How steep the way you're moving is, and how much of the hillside tells on you. Negative going up.
  static grade(velocity: { x: number; y: number }, { downhill, steep }: Pick<Going, 'downhill' | 'steep'>): number {
    const speed = Math.hypot(velocity.x, velocity.y);
    return speed > 0.05 ? steep * (velocity.x * downhill.x + velocity.y * downhill.y) / speed : 0;
  }

  // velocity: how you're moving on your feet. Returns what has just happened.
  update(dt: number, velocity: { x: number; y: number }, g: Going): Mishap[] {
    if (g.safe && !this.isOff) { this.slip = this.whir = 0; return []; }
    if (this.state === 'sure') return this.walk(dt, velocity, g);
    this.t += dt;
    this.whir = g.balanced && (this.state === 'skid' || this.state === 'slide') ? 1 : 0;
    if (this.state === 'down') {
      if (this.t < GET_UP) return [];
      this.reset();
      return ['up'];
    }
    return this.fall(dt, g);
  }

  private walk(dt: number, velocity: { x: number; y: number }, g: Going): Mishap[] {
    const speed = Math.hypot(velocity.x, velocity.y), along = Footing.grade(velocity, g);
    const grade = along < -0.2 ? 0 : Math.max(along, g.steep * ACROSS); // climbing, you've your hands to the slope
    const fast = g.running || speed > FAST * g.walk;
    const over = speed > 0.3 ? grade - (g.careful && !fast ? SAFE.careful : g.balanced ? BALANCED.upright : SAFE.upright) : 0;
    const before = this.slip;
    if (over > 0) this.slip += over * BUILD * (g.balanced ? BALANCED.slips : 1) * (fast ? RASH : g.careful ? CARE : 1) * (g.braced ? BRACED : 1) * (1 + 0.5 * g.unsteady) / g.surface.hold * dt;
    else this.slip = Math.max(0, this.slip - (speed > 0.3 ? RECOVER.moving : RECOVER.still) * dt);
    // It turns over quietly as the ground steepens, and climbs as your footing goes.
    const leaning = speed > 0.3 ? Math.max(0, Math.min(1, (grade - BALANCED.heard) / (BALANCED.upright - BALANCED.heard))) : 0;
    this.whir = g.balanced ? Math.max(leaning * 0.25, this.slip && 0.25 + 0.75 * Math.min(1, this.slip)) : 0;
    if (this.slip >= 1) {
      this.go('skid');
      this.headlong = fast;
      this.lostAt = speed / g.walk;
      this.dug = 0;
      this.luck = this.random();
      this.goes = GOES[0] + (GOES[1] - GOES[0]) * this.random();
      this.v.x = velocity.x; this.v.y = velocity.y;
      return ['skid'];
    }
    const passed = (at: number) => before < at && this.slip >= at;
    return passed(WARN.scrape) ? ['scrape'] : passed(WARN.pebbles) ? ['pebbles'] : [];
  }

  private fall(dt: number, g: Going): Mishap[] {
    const { v } = this, speed = Math.hypot(v.x, v.y);
    if (this.state === 'tumble') {
      this.drop = Math.max(this.drop, this.from - g.height);
      if (g.wet) return this.stop(true);
      if (this.caught) {
        const keeps = Math.exp(-dt * HOLDING);
        v.x *= keeps; v.y *= keeps;
        return speed * keeps < 1.5 ? this.stop(true) : [];
      }
      // Gravity pulls you down the hill, and the ground and the air hold you back.
      const flat = 1 / (1 + g.steep ** 2); // cos² of the slope
      const slowing = Math.min(speed / dt, GRAVITY * flat * TUMBLING + DRAG * speed ** 2);
      const pull = GRAVITY * flat * g.steep, k = speed > 1e-6 ? slowing / speed : 0;
      v.x += (g.downhill.x * pull - v.x * k) * dt;
      v.y += (g.downhill.y * pull - v.y * k) * dt;
      return this.t > SHORTEST && g.steep < TUMBLING && Math.hypot(v.x, v.y) < 2.5 ? this.stop(true) : [];
    }
    if (g.wet) return this.stop(false);

    const skidding = this.state === 'skid';
    const going = this.luck < tumbleChance(g.steep, this.lostAt, g.digging) * (g.balanced ? BALANCED.tumbles : 1);
    const keeps = Math.exp(-dt * (going ? CARRIED : skidding ? SKIDDING : SLIDING) * g.surface.drag * (g.digging ? DIG_IN : 1));
    v.x *= keeps; v.y *= keeps;
    if (skidding) {
      if (g.digging) this.dug += dt;
      // The steeper it is, the longer you must dig in to hold.
      if (this.dug > 0.25 + 0.3 * Math.max(0, g.steep - VERY_STEEP)) {
        this.reset();
        this.slip = 0.4;
        return ['saved'];
      }
      if (this.t < SKID) return [];
      this.go('slide');
      return ['slide'];
    }
    if (going && this.t >= this.goes) {
      this.roll(g.height);
      if (speed < KICK) { v.x = g.downhill.x * KICK; v.y = g.downhill.y * KICK; }
      return ['tumble'];
    }
    return this.t > GOES[1] && speed * keeps < 0.7 ? this.stop(false) : [];
  }

  // Something was in the way, and took `lost` m/s off you.
  struck(lost: number, height: number): Mishap[] {
    if (!this.isOff || this.state === 'down' || lost < STRUCK) return [];
    this.blow = Math.max(this.blow, lost);
    if (this.state === 'tumble') return [];
    this.roll(height);
    return ['tumble'];
  }

  private roll(height: number) {
    this.go('tumble');
    this.from = height;
    this.drop = this.paid = this.grabs = 0;
    this.caught = false;
  }

  private stop(hard: boolean): Mishap[] {
    this.go('down');
    this.v.x = this.v.y = 0;
    return [hard ? 'landed' : 'stopped'];
  }

  private go(state: Footing['state']) { this.state = state; this.t = 0; }
}

// ── What a tumble costs ───────────────────────────────────────────────────────

const HARM: [metres: number, health: number][] = [[0, 5], [10, 15], [25, 40], [60, 100]];
const BLOW = 1.5;          // health for each m/s over STRUCK that you hit something at
export const OUT_COLD_FROM = 20; // health lost in one tumble that knocks you out, and injures you

// Health lost to a tumble so many metres down, with a blow on the way. A great one kills.
export function harm(drop: number, blow = 0): number {
  const hit = Math.max(0, blow - STRUCK) * BLOW;
  for (let i = 1; i < HARM.length; i++) {
    const [d0, h0] = HARM[i - 1], [d1, h1] = HARM[i];
    if (drop <= d1 || i === HARM.length - 1) return hit + h0 + (h1 - h0) * (Math.max(0, drop) - d0) / (d1 - d0);
  }
  return hit;
}

// ── Injuries ──────────────────────────────────────────────────────────────────

export interface Injury {
  kind: 'ankle' | 'wrist';
  left: number;       // days till it's mended
  splinted: boolean;
  told?: number;      // the day you were last reminded of it
}
export const MENDS = 2;       // days
export const MENDS_ABED = 2;  // times as fast, asleep in camp or as a guest

// How much it hinders you, 0 to 1.
export const hindrance = (injury: Injury | null, kind: Injury['kind']) => injury?.kind !== kind ? 0 : injury.splinted ? 0.5 : 1;

export const INJURED: Record<Injury['kind'], string> = {
  ankle: 'Your ankle is badly wrenched. You can’t run on it until it mends.',
  wrist: 'Your wrist is badly hurt. Until it mends you can hardly hold the rifle, or a paddle.',
};
export const SPLINT_IT = 'A splint would help: sit down in camp to make one, from a pelt.';
export const CATCH_HOLD = 'Click as fast as you can to catch hold of something!';
export const TAKE_CARE ='On steep ground, crouch (X) to pick your way down with your stick.';
