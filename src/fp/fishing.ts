// Fishing with a line bought from a village's trader: where fish are, how soon one
// bites, and landing it. You click the water to cast. The cork twitches a few
// times as a fish mouths the hook, then goes under, and only a click while it's
// under lands the fish. main.ts runs it, expedition.ts keeps the clock (which
// goes FISH_PACE times faster meanwhile), fishingLine.ts draws it, and
// landedFish.ts the fish on the bank. From a canoe, or with only water round you,
// heldFish.ts has you hold it up instead, before it goes in your pack. Pure rules.

import type { WeatherType } from '../weather';
import { paceOf, WHITE_WATER } from './current';
import { BOW, STERN } from './paddling';
import type { TerrainSample } from './terrain';

export const FISH_PACE = 4;     // as when you sit making something
export const CAST_REACH = 19.5; // metres from your eye
const DEEP_ENOUGH = 0.4;        // metres of water
const SEA = 0.33;               // elev below which water is the sea's

// How it's done, which you're told on buying your first line.
export const HOW_TO_FISH = [
  'By a lake or a slow river, click the water near you to cast. When the cork goes right under, click again to land the fish on the bank, and then click the fish to pick it up. A click before anything bites pulls the line in, as walking off does.',
  'You can fish from a canoe too, whenever you’re not paddling. Paddling pulls the line in.',
  'They bite best at dawn and dusk, and where you see them rising. A raw fish won’t keep more than a day.',
];

interface Waters { sample(x: number, y: number): TerrainSample; flow(x: number, y: number): { fall: number } }

// Whether there are fish at a spot (in tiles), if it's water: in lakes and slow
// rivers, not in the shallows, white water or the sea.
export function holdsFish(waters: Waters, x: number, y: number, metresPerTile: number, verticalScale: number): boolean {
  const s = waters.sample(x, y);
  if (s.wet <= 0 || s.elev < SEA || (s.waterLevel - s.height) * verticalScale < DEEP_ENOUGH) return false;
  return paceOf(waters.flow(x, y).fall, metresPerTile, verticalScale) <= WHITE_WATER;
}

// Where a cork cast from a canoe drifts to: along with the current, m/s, but no
// further from you than the line lets it, nor through the hull, which points
// along heading (as the player's yaw). All in metres.
export const LINE_LONG = 21;
const BESIDE = 0.6; // from the hull's middle line
export function adrift(cork: { x: number; z: number }, current: { x: number; y: number }, dt: number, you: { x: number; z: number }, heading: number): { x: number; z: number } {
  let dx = cork.x + current.x * dt - you.x, dz = cork.z + current.y * dt - you.z;
  const taut = Math.min(1, LINE_LONG / (Math.hypot(dx, dz) || 1));
  dx *= taut; dz *= taut;
  const s = Math.sin(heading), c = Math.cos(heading), along = -dx * s - dz * c;
  let across = dx * c - dz * s;
  if (along > STERN - 0.2 && along < BOW + 0.2 && Math.abs(across) < BESIDE) across = across < 0 ? -BESIDE : BESIDE;
  return { x: you.x - along * s + across * c, z: you.z - along * c - across * s };
}

// Where you see fish rise, they bite sooner for a while.
export const RISE = { reach: 6, lasts: 60, sooner: 1.8 }; // metres, seconds, times

// Bites to expect in an hour of the game's day: most at dawn and dusk.
export function biteRate(at: { hour: number; weather: WeatherType; winter: boolean; rising: boolean }): number {
  const about = (h: number) => Math.exp(-(((at.hour - h) / 1.5) ** 2));
  const light = at.hour > 5 && at.hour < 21 ? 0.4 : 0.25;
  const storm = at.weather === 'thunderstorm' || at.weather === 'blizzard';
  return (light + 0.6 * (about(6.5) + about(19.5))) * (storm ? 0.4 : 1) * (at.winter ? 0.6 : 1) * (at.rising ? RISE.sooner : 1);
}

// A fish you've landed, lying on the bank till you pick it up.
export interface Landed {
  x: number; y: number;      // tiles
  heading: number;           // radians: the way its nose points
  top?: number;              // metres: the height of what it lies on, if that isn't the ground
  got: number;               // the day you caught it
}

// Where a fish comes down (metres): on dry footing a step or two from you, as
// near as can be to the way you're facing, (dx, dz), and clear of any other
// lying there. top gives the height you could lay something at a spot, or null
// if there's nowhere to. Null if you've only water about you.
const APART = 0.4, STEPS = [1.8, 2.2, 1.4, 2.6, 1, 3];
export function landingSpot(from: { x: number; z: number }, dx: number, dz: number, top: (x: number, z: number) => number | null, others: { x: number; z: number }[]): { x: number; z: number; top: number } | null {
  for (let k = 0; k <= 12; k++) for (const side of k % 12 ? [1, -1] : [1]) for (const step of STEPS) {
    const a = side * k * Math.PI / 12, c = Math.cos(a), s = Math.sin(a);
    const x = from.x + (dx * c - dz * s) * step, z = from.z + (dx * s + dz * c) * step;
    if (others.some(o => Math.hypot(o.x - x, o.z - z) < APART)) continue;
    const height = top(x, z);
    if (height !== null) return { x, z, top: height };
  }
  return null;
}

export const FLIGHT = 0.7;      // seconds for the cork to reach the water
export const UNDER = 1.8;      // seconds it's under, and the fish yours if you click

export type CastState = 'flying' | 'waiting' | 'nibbling' | 'under';
export type CastEvent = 'landed' | 'twitch' | 'under' | 'gone';
export type Strike = 'caught' | 'early' | 'pulled';

export class Cast {
  state: CastState = 'flying';
  since = 0;                    // seconds in this state, or since the last twitch
  private wait: number;         // until a fish comes, counted in bites
  private twitches = 0;         // still to come
  private gap = 0;              // seconds to the next

  constructor(private rand: () => number = Math.random) { this.wait = this.draw(); }

  // Never at once, and seldom very long.
  private draw() { return 0.4 - 0.6 * Math.log(1 - this.rand() * 0.98); }

  private again() {
    this.state = 'waiting';
    this.since = 0;
    this.wait = this.draw();
  }

  // dt is in real seconds, hours of the game's day, and rate from biteRate().
  update(dt: number, hours: number, rate: number): CastEvent | null {
    this.since += dt;
    if (this.state === 'flying') {
      if (this.since < FLIGHT) return null;
      this.state = 'waiting';
      this.since = 0;
      return 'landed';
    }
    if (this.state === 'waiting') {
      this.wait -= hours * rate;
      if (this.wait > 0) return null;
      this.state = 'nibbling';
      this.twitches = Math.floor(this.rand() * 3); // after this first one
      return this.twitch();
    }
    if (this.state === 'nibbling') {
      if (this.since < this.gap) return null;
      if (this.twitches-- > 0) return this.twitch();
      this.state = 'under';
      this.since = 0;
      return 'under';
    }
    if (this.since < UNDER) return null;
    this.again();
    return 'gone';
  }

  private twitch(): CastEvent {
    this.since = 0;
    this.gap = 0.6 + this.rand() * 1.1;
    return 'twitch';
  }

  // You click: the fish is yours, or you frighten it off, or with none there you pull the line in.
  strike(): Strike {
    if (this.state === 'under') return 'caught';
    if (this.state !== 'nibbling') return 'pulled';
    this.again();
    return 'early';
  }
}
