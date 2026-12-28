// How plainly animals can see and hear you. Both are multiples of the distance
// at which a kind starts to watch you (`wary` in HERDS): at 2, a deer whose
// wary is 30 m notices you from 60. Cover between you and an animal cuts what
// it sees but not what it hears; that's found for each animal (Herds.sight).
// No DOM or Three.js here.

import type { WeatherEvent } from '../weather';
import type { PlantId } from './grass';
import type { Ground } from './sound';

// `running`: you're running, which may set a bear after you. `facing`: which
// way you're looking, as a heading in herds.ts (0 towards +z, + towards +x),
// which wolves stalking you go by.
export interface Presence { seen: number; heard: number; running?: boolean; facing?: number }

export interface Bearing {
  speed: number;    // metres a second
  walk: number;     // your walking speed
  running: boolean;
  low: number;      // 0 upright to 1 crouched
  ground: Ground;
  cover: number;    // 0 to 1: how well the plants about you would hide you, crouched (coverFrom)
  dark: number;     // 0 by day to 1 at night
  lamp: boolean;
  weather: WeatherEvent;
  water: number;    // 0 to 1: how loud rivers and surf are here
  veiled?: boolean; // you've the Hunter's Veil
}

export const CROUCH = {
  drop: 0.7,    // metres your eyes come down
  pace: 0.33,   // as a share of a walk
  tread: 0.35,  // how heavy your footsteps are, as a share of a walk's
  steady: 0.5,  // how much of the rifle's sway it takes away, if you keep still
};

// Standing still, and what moving adds at a full walk (or crouched, a full creep).
const SEEN = { upright: 1.3, walking: 0.7, running: 0.9, crouched: 0.45, creeping: 0.45 };
const HEARD = { walking: 0.8, running: 1.8, creeping: 0.3 };
// The Hunter's Veil (artifacts.ts), a mesh that takes on the colours behind it a moment late: how much of you shows
// through it while you go no faster than `slow`, as a share of a walk. By `fast` it can't keep up. It muffles nothing.
const VEIL = { shows: 0.5, slow: 0.45, fast: 0.9 };
const LAMPLIT = 2.4; // seen by your lantern on a dark night, however you hold yourself
const TREAD: Record<Ground, number> = {
  grass: 0.85, sand: 0.7, mud: 0.9, snow: 1.1, ice: 1.1, rock: 1.1, stone: 1.2, leaves: 1.3, shallows: 1.4, wading: 1.4,
  'dry leaves': 1.9, 'wet leaves': 0.6,
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function presence(b: Bearing): Presence {
  const { type, intensity } = b.weather;
  const walking = Math.min(1, b.speed / b.walk), creeping = Math.min(1, b.speed / (b.walk * CROUCH.pace));
  const upright = SEEN.upright + SEEN.walking * walking + (b.running ? SEEN.running : 0);
  const crouched = (SEEN.crouched + SEEN.creeping * creeping) * (1 - 0.5 * b.cover);
  const haze = { blizzard: 0.2, snow: 0.08, fog: 0.2, rain: 0.1, thunderstorm: 0.1, overcast: 0, clear: 0 }[type] * intensity;
  const veil = b.veiled ? mix(VEIL.shows, 1, Math.max(0, Math.min(1, (b.speed / b.walk - VEIL.slow) / (VEIL.fast - VEIL.slow)))) : 1;
  const seen = mix(upright, crouched, b.low) * (1 - 0.5 * b.dark) * (1 - haze) * veil;

  const step = mix(b.running ? HEARD.running : HEARD.walking * walking, HEARD.creeping * creeping, b.low);
  const din = Math.max(b.water, { blizzard: 0.3, snow: 0.1, rain: 0.2, thunderstorm: 0.3, fog: 0, overcast: 0, clear: 0 }[type] * intensity);
  return {
    seen: b.lamp ? Math.max(seen, LAMPLIT * b.dark * (1 - haze)) : seen,
    heard: step * TREAD[b.ground] * (1 - 0.6 * Math.min(1, din)),
    running: b.running && b.speed > b.walk * 0.5,
  };
}

// How well what grows here hides you, crouched: from the plants to a square metre (coverAt in grass.ts).
export function coverFrom(plants: Partial<Record<PlantId, number>>): number {
  const { reed = 0, fern = 0, tall = 0, scrub = 0, heather = 0 } = plants;
  return Math.min(1, reed + fern * 1.8 + tall * 2.5 + scrub * 5 + heather * 0.15);
}

// How much of you shows past tree trunks, each `metres` from you along an animal's line of sight to you.
export function pastTrunks(metres: number[]): number {
  return Math.max(0.2, metres.reduce((shows, d) => shows * (d < 1.5 ? 0.35 : 0.65), 1)); // one right by you hides most of you
}
