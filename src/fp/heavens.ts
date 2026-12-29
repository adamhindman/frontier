// Where the stars and the moon are, and what comes of staring at the stars. No
// Three.js here; stars.ts draws them. The whole sky turns about the pole star,
// once a day and once more in a year, so it stays put due north while the rest
// rise in the east and set in the west, and each season has its own evening stars.
// The same in every game, and nothing's saved.

import { DAYS_PER_SEASON } from '../weather';
import { CONSTELLATIONS } from './constellations';
import { randomFrom } from './landmarks';

export type Vec = readonly [x: number, y: number, z: number]; // x east, y up and z south, as in the world
const RAD = Math.PI / 180, DAYS_PER_YEAR = DAYS_PER_SEASON * 4;
export const POLE_HEIGHT = 40; // degrees up the pole star stands
const EVENING = 22.5; // the hour that a constellation's `evening` goes by

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v: Vec): Vec => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };
const sum = (...parts: [number, Vec][]): Vec => [0, 1, 2].map(i => parts.reduce((s, [k, v]) => s + k * v[i], 0)) as unknown as Vec;

// Stars are kept in axes that turn with the sky: x and y in its equator, and z to its pole.
// `round` is how far round to the east a star is, and `dec` how far north, in radians.
const starAt = (round: number, dec: number): Vec => [Math.cos(dec) * Math.cos(round), Math.cos(dec) * Math.sin(round), Math.sin(dec)];
/** How far the sky has turned, in radians: the stars `round` by this much are at their highest, in the south. */
export const turned = (hour: number, daysTraveled: number) => 2 * Math.PI * ((hour / 24 + daysTraveled / DAYS_PER_YEAR) % 1);

/** The stars' axes as they lie in the world, once the sky has turned so far. */
export function axes(turn: number): [Vec, Vec, Vec] {
  const h = POLE_HEIGHT * RAD, c = Math.cos(turn), s = Math.sin(turn);
  const south: Vec = [0, Math.cos(h), Math.sin(h)], east: Vec = [1, 0, 0]; // where the equator crosses the south, and the horizon
  return [sum([c, south], [-s, east]), sum([s, south], [c, east]), [0, Math.sin(h), -Math.cos(h)]];
}
/** A star's direction in the world, and back again. */
export const toWorld = (star: Vec, [x, y, z]: [Vec, Vec, Vec]): Vec => sum([star[0], x], [star[1], y], [star[2], z]);
export const toStars = (d: Vec, [x, y, z]: [Vec, Vec, Vec]): Vec => [dot(d, x), dot(d, y), dot(d, z)];

// --- The constellations, laid on the sky ---
const roundOf = (evening: number) => turned(EVENING, evening + EVENING / 24);
// Where a point of a constellation, in its own degrees, comes on the sky.
function placer({ dec, evening, turn }: (typeof CONSTELLATIONS)[number]) {
  const round = roundOf(evening), d = dec * RAD, c = Math.cos(turn * RAD), s = Math.sin(turn * RAD);
  const middle = starAt(round, d), west: Vec = [Math.sin(round), -Math.cos(round), 0]; // the right, facing south
  const north: Vec = [-Math.sin(d) * Math.cos(round), -Math.sin(d) * Math.sin(round), Math.cos(d)];
  return (x: number, y: number): Vec => unit(sum([1, middle], [(x * c - y * s) * RAD, west], [(x * s + y * c) * RAD, north]));
}

/** An SVG path of M, L, C, Q and Z as strokes of points, no more than `step` apart. */
export function strokes(path: string, step: number): [number, number][][] {
  const out: [number, number][][] = [], tokens = path.match(/[MLCQZ]|-?[\d.]+/g)!;
  let command = 'M', i = 0;
  const point = (): [number, number] => [Number(tokens[i++]), Number(tokens[i++])];
  while (i < tokens.length) {
    if (/[A-Z]/.test(tokens[i])) command = tokens[i++];
    if (command === 'M') { out.push([point()]); command = 'L'; continue; }
    const stroke = out[out.length - 1], from = stroke[stroke.length - 1];
    const through = command === 'Z' ? [stroke[0]] : Array.from({ length: { L: 1, Q: 2, C: 3 }[command]! }, point), bends = [from, ...through];
    const long = bends.slice(1).reduce((l, p, j) => l + Math.hypot(p[0] - bends[j][0], p[1] - bends[j][1]), 0), n = Math.ceil(long / step);
    for (let k = 1; k <= n; k++) {
      let on = bends; // de Casteljau
      while (on.length > 1) on = on.slice(1).map((p, j): [number, number] => [on[j][0] + (p[0] - on[j][0]) * k / n, on[j][1] + (p[1] - on[j][1]) * k / n]);
      stroke.push(on[0]);
    }
  }
  return out;
}

export interface Stroke { points: Vec[]; from: number; to: number } // when it's drawn, from 0 to 1 in the drawing of them all
export interface Placed { id: string; middle: Vec; reach: number; stars: { at: Vec; bright: number }[]; lines: Stroke[]; figure: Vec[][] }
const GAP = 0.55, STEP = 0.6; // degrees that a line stops short of a star, and between the points along it
export const PLACED: readonly Placed[] = CONSTELLATIONS.map(c => {
  const at = placer(c), all = c.lines.flatMap(l => l.slice(1).map((to, i) => [c.stars[l[i]], c.stars[to]] as const));
  const long = (([a, b]: (typeof all)[number]) => Math.hypot(b[0] - a[0], b[1] - a[1])), total = all.reduce((s, l) => s + long(l), 0);
  let drawn = 0;
  return {
    id: c.id, middle: at(0, 0), reach: Math.max(...c.stars.map(([x, y]) => Math.hypot(x, y))),
    stars: c.stars.map(([x, y, bright]) => ({ at: at(x, y), bright })),
    lines: all.map(line => {
      const [a, b] = line, l = long(line), n = Math.ceil((l - 2 * GAP) / STEP), from = drawn / total;
      drawn += l;
      return { points: Array.from({ length: n + 1 }, (_, i) => { const t = (GAP + (l - 2 * GAP) * i / n) / l; return at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); }), from, to: drawn / total };
    }),
    figure: strokes(c.figure, STEP).map(s => s.map(([x, y]) => at(x, y))),
  };
});

// --- The rest of the stars ---
export interface Star { at: Vec; bright: number; warm: number } // warm: from -1, blue, to 1, orange
const FAINT = 1500, STRAY = 34; // how many there are, and of brighter ones out between the constellations
const BAND: Vec = unit([0.5, 0.35, 0.79]); // the faint ones crowd along a great circle, square to this
export const degreesApart = (a: Vec, b: Vec) => Math.acos(Math.min(1, Math.max(-1, dot(a, b)))) / RAD;
export function fieldStars(): Star[] {
  const random = randomFrom('stars'), out: Star[] = [];
  const anywhere = () => starAt(random() * 2 * Math.PI, Math.asin(random() * 2 - 1)), warmth = () => (random() - 0.5) * 2 * random();
  const shapes = PLACED.flatMap(p => p.stars);
  while (out.length < FAINT) {
    const at = anywhere(), off = dot(at, BAND);
    if (random() > 0.35 + 0.65 * Math.exp(-off * off * 22)) continue;
    // Only the faintest near a constellation's own, so that its shape can be made out.
    const near = shapes.some(s => degreesApart(s.at, at) < 3);
    out.push({ at, bright: random() ** 2.5 * (near ? 0.2 : 0.45), warm: warmth() });
  }
  while (out.length < FAINT + STRAY) {
    const at = anywhere();
    if (PLACED.every(p => degreesApart(p.middle, at) > p.reach + 3)) out.push({ at, bright: 0.45 + random() * 0.25, warm: warmth() });
  }
  return out;
}

// --- The moon ---
// Always full, so it's up from dusk to dawn, `night` going from 0 to 1.
export function moonAt(night: number): Vec {
  const a = night * Math.PI;
  return unit([Math.cos(a), Math.sin(a), 0.6]);
}

// --- Staring ---
const WITHIN = 9, LETS_GO = 15; // degrees from the middle of your view to a constellation's, to begin with and then to keep it
const LEAST_HEIGHT = 0.2;       // how far up it must be, as the y of its direction
const SECONDS = { stare: 2, lines: 3, figure: 2, back: 1, gone: 2.5 };

/** Joins up the stars of whichever constellation you've stared at for a while, one at a time, and lets it go when you look away. */
export class Gaze {
  /** For each constellation, 0 to 1: how much of its lines is drawn, how plain its figure is, and how plain it all is. */
  readonly shown = PLACED.map(() => ({ lines: 0, figure: 0, plain: 0 }));
  private at = -1; private held = 0;

  /** `look` is the middle of your view and `now` the stars' axes; `isClear` whether the stars are out. */
  update(dt: number, look: Vec, now: [Vec, Vec, Vec], isClear: boolean) {
    const star = toStars(look, now), off = PLACED.map(p => isClear && toWorld(p.middle, now)[1] > LEAST_HEIGHT ? degreesApart(p.middle, star) : Infinity);
    if (this.at < 0 || off[this.at] > LETS_GO) {
      const nearest = off.indexOf(Math.min(...off));
      this.at = off[nearest] < WITHIN ? nearest : -1;
      this.held = 0;
    }
    this.held += dt;
    this.shown.forEach((s, i) => {
      if (i === this.at && (s.plain > 0 || this.held > SECONDS.stare)) {
        s.plain = Math.min(1, s.plain + dt / SECONDS.back);
        s.lines = Math.min(1, s.lines + dt / SECONDS.lines);
        if (s.lines === 1) s.figure = Math.min(1, s.figure + dt / SECONDS.figure);
      } else if ((s.plain = Math.max(0, s.plain - dt / SECONDS.gone)) === 0) s.lines = s.figure = 0;
    });
  }
}
