// How an animal moves: from its speed, whether it's grazing and where it's
// looking, the angle of each part (animalShapes.ts's PART) for the shader in
// animalModels.ts. Gaits are worked out from the stride, not stored:
//   walk   four beats, one leg at a time, the head nodding with each step
//   trot   diagonal pairs together
//   gallop the hind legs then the fore, the body rocking
// blended by speed against the animal's size, so a goat trots where a moose
// still walks. Grazing bows the neck until the muzzle meets the grass, and
// chews; standing still, the tail flicks now and then. `watch()` turns the
// head towards something, and the body too if it's far round.

import type { Rig } from './animalShapes';

// A pose: 16 numbers, as four vec4s for the shader.
//   0–3   upper legs, fore left, fore right, hind left, hind right: radians, + swings the hoof forward
//   4–7   lower legs, the same order: + folds the knee or hock
//   8     neck bow, + head down     9  head tip, + nose down
//   10    neck turn, + to its left  11 tail, + lifted
//   12    body rise, metres         13 body pitch, + nose down
//   14    tail swish, radians       15 head turn at the nape, + to its left
export const POSE_SIZE = 16;

export interface Motion {
  phase: number;   // through the stride, 0 to 1, going round
  speed: number;   // metres a second
  graze: number;   // 0 head up, 1 muzzle in the grass
  alert: number;   // 0 at ease, 1 head high, ears up, still
  look: number;    // radians the head is turned from straight ahead, + to its left
  turn: number;    // radians a second the body is turning on the spot, + to its left
  time: number;    // seconds, for idle fidgets
  rest: number;    // 0 standing, 1 lying down: forelegs out in front, hind legs folded under
  howl: number;    // 0 not, 1 muzzle raised to the sky
  limp: number;    // 0 alive, 1 dead and slack, for herds.ts to lay on its side
  rear: number;    // 0 on all fours, 1 standing up on its hind legs (a bear)
}

export const motionAt = (phase = 0): Motion => ({ phase, speed: 0, graze: 0, alert: 0, look: 0, turn: 0, time: 0, rest: 0, howl: 0, limp: 0, rear: 0 });

// Standing up: radians the body tips back, from all fours.
export const REAR = 1.2;

// How far round an animal looks with its neck and head alone; past EASY it
// would rather turn its body, at up to TURN_RATE radians a second.
export const MOST_LOOK = 1.5, EASY_LOOK = 0.9, TURN_RATE = 1.4;
const NECK_SHARE = 0.7; // of a look, the rest turning the head at the nape

// Turns the head towards `want` (radians from straight ahead, + to its left),
// easing round in about a third of a second, and if it's further round than
// is easy, sets the body turning towards it (m.turn); the caller turns the
// body by m.turn * dt, which brings `want` back within reach. On the move only
// the head turns, and not so far.
export function watch(m: Motion, want: number, dt: number, moving = m.speed > 0.1) {
  const reach = moving ? EASY_LOOK * 0.6 : MOST_LOOK;
  const target = Math.max(-reach, Math.min(reach, want));
  m.look += (target - m.look) * (1 - Math.exp(-dt * 6));
  const beyond = moving ? 0 : want - Math.max(-EASY_LOOK, Math.min(EASY_LOOK, want));
  const turn = Math.max(-TURN_RATE, Math.min(TURN_RATE, beyond * 2.5));
  m.turn += (turn - m.turn) * (1 - Math.exp(-dt * 5));
}

// Speed as a share of the natural pace of a leg this long (a Froude-like
// number): about 0.5 is an easy walk, 1.3 a trot, 2.5 a gallop for any size.
export const pace = (rig: Rig, speed: number) => speed / Math.sqrt(9.8 * rig.leg);
export const WALK = 0.45, TROT = 1.3, GALLOP = 2.6; // typical paces of each gait

// Strides a second at this speed. Flat out, most of the speed comes from longer
// strides, but they quicken a little too.
export function cadence(rig: Rig, speed: number): number {
  const p = pace(rig, speed);
  return Math.sqrt(9.8 / rig.leg) * (0.17 + 0.13 * Math.min(p, 2.8) + 0.05 * Math.min(Math.max(p - 2.8, 0), 4));
}

// Moves the stride on by dt seconds.
export function advance(m: Motion, rig: Rig, dt: number) {
  m.phase = (m.phase + cadence(rig, m.speed) * dt) % 1;
  m.time += dt;
}

// Each gait: when each leg (fore left, fore right, hind left, hind right) sets
// down in the stride, and the share of the stride each spends on the ground.
interface Gait { offsets: number[]; duty: number }
const GAITS: Gait[] = [
  { offsets: [0.25, 0.75, 0, 0.5], duty: 0.64 },     // walk: left hind, left fore, right hind, right fore
  { offsets: [0, 0.5, 0.5, 0], duty: 0.42 },         // trot
  { offsets: [0.52, 0.62, 0.02, 0.12], duty: 0.3 },  // gallop
];
// Goats and sheep bound instead of galloping: the hind legs push off together,
// a long leap, the fore legs land together and the hind come under them.
const BOUND: Gait = { offsets: [0.55, 0.58, 0, 0.03], duty: 0.2 };
// A rabbit never walks: slowly it lollops, the fore paws down one after the
// other, then the hind feet together reaching past them.
const HOP: Gait = { offsets: [0.5, 0.6, 0, 0.02], duty: 0.42 };
const gaitsOf = (rig: Rig) => rig.hops ? [HOP, HOP, BOUND] : rig.bounds ? [GAITS[0], GAITS[1], BOUND] : GAITS;
// A rise and fall through part of the stride, from `start` to `end`.
const arc = (phase: number, start: number, end: number) => {
  const u = (phase - start) / (end - start);
  return u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0;
};

// How much of each gait, by pace: [walk, trot, gallop] summing to 1.
export function gaitMix(p: number): number[] {
  const toTrot = smooth(0.75, 1.0, p), toGallop = smooth(1.75, 2.1, p);
  return [1 - toTrot, toTrot * (1 - toGallop), toGallop];
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const TAU = Math.PI * 2;
// A rabbit's crouch and sitting up: radians at each joint, + swinging the foot
// forward or folding; the body lowered or raised, as a share of the leg; tilted nose-up.
export const HUNCH = { shoulder: 0.1, knee: 0.3, hip: 0.6, hock: 1.4, drop: 0.3 };
export const SIT = { shoulder: -0.1, knee: 0.5, hip: 0.4, hock: 0.3, rise: 0, tilt: 0.45 };
// A dead animal's pose: legs half folded, each a little differently, the neck and head fallen.
const SLACK = [0.12, 0.45, -0.1, 0.3, 0.45, 0.75, 0.3, 0.55, 0.45, 0.25, 0, -0.2, 0, 0, 0, 0];

export function pose(rig: Rig, m: Motion, out: Float32Array, at = 0): Float32Array {
  out.fill(0, at, at + POSE_SIZE);
  const p = pace(rig, m.speed), mix = gaitMix(p), gaits = gaitsOf(rig);
  const moving = smooth(0.02, 0.12, p), bound = rig.bounds ? mix[2] : 0;
  const duty = mix.reduce((s, w, i) => s + w * gaits[i].duty, 0);
  // Metres the body covers each stride, and how far a leg must swing to cover
  // its share of that on the ground: less than the hip alone would, since the
  // shoulder blade swings too and the pasterns give.
  const stride = m.speed / cadence(rig, m.speed);
  // Turning on the spot, it shuffles round in small steps.
  const stepping = smooth(0.1, 0.6, Math.abs(m.turn)) * (1 - moving);
  const reach = Math.min(0.5, 0.6 * Math.atan2(stride * duty / 2, rig.leg)) * moving + 0.1 * stepping;
  for (let leg = 0; leg < 4; leg++) {
    const offset = mix.reduce((s, w, i) => s + w * gaits[i].offsets[leg], 0);
    const u = ((m.phase - offset) % 1 + 1) % 1;
    const hind = leg >= 2;
    let swing: number, fold: number;
    if (u < duty) { // on the ground, sweeping back under the body
      swing = reach * (1 - 2 * u / duty);
      fold = 0;
    } else {        // lifted and carried forward, the knee or hock folding
      // In a bound the hind legs trail stretched out after the push and come
      // forward late; the fore tuck up early and reach out long for the landing.
      const lifted = (u - duty) / (1 - duty);
      const shaped = hind ? Math.max(0, (lifted - 0.4) / 0.6) : Math.min(1, lifted * 1.7);
      const s = lifted + (shaped - lifted) * bound;
      swing = reach * (-1 + 2 * (0.5 - 0.5 * Math.cos(Math.PI * s)));
      fold = Math.sin(Math.PI * s) * (moving * (0.35 + 0.45 * mix[1] + 0.75 * mix[2]) + 0.3 * stepping) * (hind ? 0.7 : 1);
    }
    out[at + leg] = swing + (hind ? -0.04 : 0.02) * mix[2] * moving; // in a gallop the fore legs reach, the hind tuck under
    out[at + 4 + leg] = fold;
  }

  // Body: dips at each footfall when walking, floats in a trot, rocks in a gallop.
  // In a gallop the body is highest as the fore legs leave the ground, the
  // legs gathered under it, and lowest as each pair takes the weight; the
  // front rises while the hind legs push, and dips onto the fore.
  const beat = Math.sin(m.phase * TAU * 2), gathered = m.phase - 0.97, gallop = mix[2] - bound;
  out[at + 12] = moving * rig.shoulder * (-0.012 * mix[0] * (1 + beat) + 0.02 * mix[1] * beat + 0.02 * gallop * (Math.cos(2 * TAU * gathered) - 0.6));
  out[at + 13] = -moving * gallop * 0.08 * Math.sin(TAU * gathered);
  // A bound: crouching onto the hind legs, a high leap off them, landing on
  // the fore with the front dipping, and a short hop as the hind come under.
  if (bound > 0) {
    const ph = m.phase;
    const loaded = arc(ph, 0, 0.2) + arc(ph, 0.55, 0.75);              // a pair taking the weight
    const leap = arc(ph, 0.18, 0.6) + 0.35 * arc(ph, 0.73, 1.02);      // in the air
    out[at + 12] += moving * bound * rig.shoulder * (0.16 * leap - 0.05 * loaded);
    out[at + 13] += moving * bound * (-0.2 * arc(ph, -0.02, 0.3) + 0.16 * arc(ph, 0.5, 0.8) - 0.04 * arc(ph, 0.8, 1.02));
  }

  // Neck and head: a nod each step at a walk, pumping in a gallop; down to
  // graze, chewing; up and still when alert.
  const graze = m.graze * (1 - moving), alert = m.alert * (1 - graze);
  const chew = graze > 0.9 ? Math.sin(m.time * 9) * 0.03 + Math.max(0, Math.sin(m.time * 0.7)) * 0.06 : 0;
  out[at + 8] = graze * rig.graze + moving * (0.05 * mix[0] * beat + 0.12 * mix[2] * Math.sin(m.phase * TAU + 0.3) + 0.05 * mix[2]) - alert * 0.22 + chew;
  out[at + 9] = graze * rig.tip - alert * 0.12;
  out[at + 10] = m.look * NECK_SHARE;
  out[at + 15] = m.look * (1 - NECK_SHARE);
  // Grazing, one foreleg stands forward.
  out[at] += graze * 0.22;
  out[at + 2] -= graze * 0.04;

  // Tail: lifts when running, flicks now and then when standing.
  const flick = Math.max(0, Math.sin(m.time * 1.3) * Math.sin(m.time * 0.37 + 1)) ** 3;
  out[at + 11] = moving * (0.15 * mix[1] + 0.5 * mix[2]);
  out[at + 14] = (1 - moving) * flick * Math.sin(m.time * 14) * 0.5;

  // Lying down: the body lowered onto the ground, forelegs stretched out in
  // front, hind legs folded under; the head laid down, unless it's looking about.
  const rest = m.rest * (1 - moving);
  if (rest > 0) {
    for (let leg = 0; leg < 4; leg++) {
      const hind = leg >= 2;
      out[at + leg] += rest * ((hind ? 1.15 : 1.45) - out[at + leg]);
      out[at + 4 + leg] += rest * ((hind ? 2.5 : 0.15) - out[at + 4 + leg]);
    }
    out[at + 12] -= rest * rig.leg * 0.78;
    const down = rest * (1 - Math.min(1, m.alert + Math.abs(m.look) * 2));
    out[at + 8] += down * 0.2;
    out[at + 9] += down * 0.1;
    out[at + 11] -= rest * 0.4; // the tail laid along the ground
  }
  // A rabbit at rest crouches, hind feet drawn up under its haunches; alert,
  // it sits up on them, the front lifted, forepaws hanging, head held level.
  if (rig.hops) {
    const hunch = 1 - moving, sit = hunch * m.alert;
    for (let leg = 0; leg < 4; leg++) {
      const hind = leg >= 2;
      out[at + leg] += hunch * (hind ? HUNCH.hip : HUNCH.shoulder) + sit * (hind ? SIT.hip : SIT.shoulder);
      out[at + 4 + leg] += hunch * (hind ? HUNCH.hock : HUNCH.knee) + sit * (hind ? SIT.hock : SIT.knee);
    }
    out[at + 12] += rig.leg * (-HUNCH.drop * hunch + SIT.rise * sit);
    out[at + 13] -= SIT.tilt * sit;
    out[at + 8] += SIT.tilt * sit * 0.9;
  }
  // Standing up on its hind legs: the body tipped back about its middle and
  // lifted so the hips stay where they were, the hind legs swung to stand
  // straight under it, the forelegs hanging in front, paws dangling, and the
  // head bowed to look ahead rather than at the sky.
  const rear = m.rear * (1 - moving);
  if (rear > 0) {
    const tip = REAR * rear, hips = rig.joints[4 + 2 * 2][2] - rig.joints[0][2];
    out[at + 13] -= tip;
    out[at + 12] += -hips * Math.sin(tip);
    for (let leg = 0; leg < 4; leg++) {
      const hind = leg >= 2;
      out[at + leg] += rear * ((hind ? -REAR : -REAR * 0.55) - out[at + leg]);
      out[at + 4 + leg] += rear * ((hind ? 0 : 0.7) - out[at + 4 + leg]);
    }
    out[at + 8] += tip * 0.75;
    out[at + 9] += tip * 0.2;
    out[at + 11] -= tip * 0.5;
  }
  // Howling: the muzzle raised to the sky.
  out[at + 8] -= m.howl * 0.4;
  out[at + 9] -= m.howl * 0.75;
  if (m.limp > 0) for (let i = 0; i < POSE_SIZE; i++) out[at + i] += m.limp * (SLACK[i] - out[at + i]);
  return out;
}
