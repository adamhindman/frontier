// The leaves of the broadleaved trees through the year. They turn once fall has
// begun, come down after the first storm to reach you late in it (or once
// winter begins, if none does), and are back in spring; but, like the snow
// (snowfall.ts), only ever while you rest with your eyes shut. Also the frost
// on clear mornings, which does come and go before your eyes. main.ts puts it
// all into the trees, grass and ground (`showSeason`).

import { DAYS_PER_SEASON, dayOfYear, isWinter, type WeatherEvent } from '../weather';
import { smoothstep } from './terrain';

export type Leaves = 'green' | 'turned' | 'bare';
export interface FoliageSave { leaves: Leaves; stormed: boolean }

const FALL = DAYS_PER_SEASON * 2, STORMS_FROM = 39, LATE_FALL = 40; // days into the year (a storm comes within a day or so, so the color lasts about ten)

// Whether weather is wild enough to strip a tree.
const strips = ({ type, intensity }: WeatherEvent) => type === 'thunderstorm' || type === 'blizzard' || (type === 'rain' && intensity >= 2) || (type === 'snow' && intensity === 3);

export class Foliage {
  leaves: Leaves;
  stormed: boolean; // whether a storm has reached you since late in the fall
  private changed = false; // since you lay down

  // snowy: whether snow lies, for saves from before there were leaves in them.
  constructor(save?: FoliageSave, snowy = false) {
    this.leaves = save?.leaves ?? (snowy ? 'bare' : 'green');
    this.stormed = save?.stormed ?? false;
  }

  toSave(): FoliageSave { return { leaves: this.leaves, stormed: this.stormed }; }

  // The weather where you are, as time goes by.
  feel(daysTraveled: number, weather: WeatherEvent) {
    if (dayOfYear(daysTraveled) < STORMS_FROM) this.stormed = false;
    else if (strips(weather)) this.stormed = true;
  }

  // While your eyes are shut: lets the leaves change, and says whether they
  // did. In one sleep they don't both turn and fall, or you'd never see them
  // turned, unless it's winter already.
  settle(daysTraveled: number): boolean {
    let next: Leaves = 'green';
    if (isWinter(daysTraveled)) next = 'bare';
    else if (dayOfYear(daysTraveled) >= FALL) next = this.leaves === 'green' ? 'turned' : this.leaves === 'turned' && this.stormed && !this.changed ? 'bare' : this.leaves;
    if (next === this.leaves) return false;
    this.leaves = next;
    return this.changed = true;
  }

  // Up and about: the next sleep may change them again.
  wake() { this.changed = false; }
}

// ── Berries ──

export const BERRIES_AT = 'berries:'; // before a bush's tile, in what you've picked (expedition.ts); mushrooms have only the tile
const RIPE_FROM = 20; // days into the year: a third of the way through the summer
// Whether there are berries on the bushes (debris.ts): till the frosts late in the fall, or the leaves come down.
export const inFruit = (daysTraveled: number, leaves: Leaves) =>
  leaves !== 'bare' && dayOfYear(daysTraveled) >= RIPE_FROM && dayOfYear(daysTraveled) < LATE_FALL;

// ── What has fallen ──

export interface Broadleaf { x: number; y: number; species: 'oak' | 'birch' | 'willow' } // tiles
export const LITTER_REACH = 7; // metres from a trunk that its leaves lie

// How thick fallen leaves lie at a spot, 0 to 1, and from which of `trees`.
export function litterAt(trees: Broadleaf[], x: number, y: number, metresPerTile: number): { thick: number; from: Broadleaf | null } {
  let nearest = Infinity, from: Broadleaf | null = null;
  for (const t of trees) {
    const d = Math.hypot(t.x - x, t.y - y);
    if (d < nearest) { nearest = d; from = t; }
  }
  return { thick: from ? 1 - smoothstep(2.5, LITTER_REACH, nearest * metresPerTile) : 0, from };
}

// ── Frost ──

// How white with frost open ground is, 0 to 1: on clear, cold mornings from
// late in the fall, thickest at dawn and gone by the middle of the morning.
export function frostAt(daysTraveled: number, weather: WeatherEvent, tempF: number): number {
  if (dayOfYear(daysTraveled) < LATE_FALL || weather.type !== 'clear') return 0;
  const hour = (daysTraveled % 1) * 24;
  return smoothstep(2, 5.5, hour) * (1 - smoothstep(7.5, 10, hour)) * (1 - smoothstep(38, 46, tempF));
}
