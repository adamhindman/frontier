// The sketch map you keep as you go: the path you've walked, an x wherever you
// surveyed, and notes of your bearings, taken on high ground or at a place you
// know. Headless; mapView.ts draws it, and it's saved with the game.

import { MILES_PER_TILE } from '../playerStats';

const STEP = 1.5;          // tiles walked between points of the track
const GAP = 25;            // a longer jump (a fast flight, a restart elsewhere) begins a new line
const SURVEY_APART = 4;    // tiles: surveying again nearby adds no new x
const NOTES_KEPT = 8;
export const SEEN_RADIUS = 12;    // tiles of country either side of your path the map shows
export const SURVEY_RADIUS = 60;  // and around wherever you surveyed

export interface SketchSave {
  track: number[][];   // lines of x, y pairs, in tiles
  surveys: number[];   // x, y pairs
  notes: string[];     // bearings, newest first
  guesses?: Guess[];   // a ? about where you made out something far off
  circles?: Circle[];  // drawn with the compass
}

export interface Guess { id: string; x: number; y: number; from: number }
// A circle drawn with the map's compass: its centre in tiles, and its radius in miles.
export interface Circle { x: number; y: number; miles: number }

const round = (v: number) => Math.round(v * 10) / 10;

export class Sketch {
  readonly track: number[][];
  readonly surveys: number[];
  readonly notes: string[];
  readonly guesses: Guess[];
  readonly circles: Circle[];
  // Bumped on every change, so the map knows to redraw.
  version = 0;

  constructor(save?: Partial<SketchSave>) {
    this.track = save?.track?.map(line => [...line]) ?? [];
    this.surveys = [...(save?.surveys ?? [])];
    this.notes = [...(save?.notes ?? [])];
    this.guesses = (save?.guesses ?? []).map(g => ({ ...g }));
    this.circles = (save?.circles ?? []).map(c => ({ ...c }));
  }

  toSave(): SketchSave {
    return { track: this.track, surveys: this.surveys, notes: this.notes, guesses: this.guesses, circles: this.circles };
  }

  // A circle drawn with the compass, kept until rubbed out.
  circle(x: number, y: number, miles: number): Circle {
    const c = { x: round(x), y: round(y), miles };
    this.circles.push(c);
    this.version++;
    return c;
  }
  resize(c: Circle, miles: number) {
    if (c.miles === miles) return;
    c.miles = miles;
    this.version++;
  }
  rubOut(c: Circle) {
    const i = this.circles.indexOf(c);
    if (i < 0) return;
    this.circles.splice(i, 1);
    this.version++;
  }

  // Where you are now; adds to the track once you've gone far enough.
  record(x: number, y: number) {
    const line = this.track[this.track.length - 1];
    if (line) {
      const d = Math.hypot(x - line[line.length - 2], y - line[line.length - 1]);
      if (d < STEP) return;
      if (d <= GAP) { line.push(round(x), round(y)); this.version++; return; }
    }
    this.track.push([round(x), round(y)]);
    this.version++;
  }

  // You've been moved without knowing the way: the track starts again here.
  startAfresh(x: number, y: number) {
    this.track.push([round(x), round(y)]);
    this.version++;
  }

  // The last point of the track: about where you are.
  get latest(): { x: number; y: number } | null {
    const line = this.track[this.track.length - 1];
    return line ? { x: line[line.length - 2], y: line[line.length - 1] } : null;
  }

  // You surveyed from here: an x on the map.
  survey(x: number, y: number) {
    for (let i = 0; i < this.surveys.length; i += 2) {
      if (Math.hypot(this.surveys[i] - x, this.surveys[i + 1] - y) < SURVEY_APART) return;
    }
    this.surveys.push(round(x), round(y));
    this.version++;
  }

  // You made out a place (id, at x, y) far off from (fromX, fromY): a ? on the
  // map about where it lies, off by a tenth to a fifth of the way there, in any
  // direction. Only a nearer look moves it. Returns whether it moved.
  guess(id: string, fromX: number, fromY: number, x: number, y: number): boolean {
    const from = Math.hypot(x - fromX, y - fromY);
    const old = this.guesses.find(g => g.id === id);
    if (old && old.from <= from * 1.1) return false;
    const angle = wobble(fromX, fromY, id, 3) * Math.PI;
    const off = from * (0.15 + 0.05 * wobble(fromX, fromY, id, 4));
    const guess = { id, x: round(x + Math.cos(angle) * off), y: round(y + Math.sin(angle) * off), from: round(from) };
    if (old) Object.assign(old, guess); else this.guesses.push(guess);
    this.version++;
    return true;
  }

  // A note of your bearings. Returns false if it says nothing new.
  note(text: string): boolean {
    if (this.notes[0] === text) return false;
    this.notes.unshift(text);
    this.notes.length = Math.min(this.notes.length, NOTES_KEPT);
    this.version++;
    return true;
  }
}

// --- Bearings ---

export interface KnownPlace { id: string; name: string; x: number; y: number }

const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

// A steady pseudo-random number in -1..1 for a spot and a place, so taking
// your bearings twice from the same place gives the same answer.
function wobble(x: number, y: number, id: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (const c of `${Math.floor(x / 4)},${Math.floor(y / 4)},${id}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) / 4294967295) * 2 - 1;
}

// Roughly which way and how far, as you'd judge it: within a point of the
// compass, and the distance give or take a sixth.
export function roughly(fromX: number, fromY: number, place: KnownPlace): string {
  const dx = place.x - fromX, dy = place.y - fromY; // y grows southward
  const bearing = Math.atan2(dx, -dy) * 180 / Math.PI + 20 * wobble(fromX, fromY, place.id, 1);
  const way = POINTS[Math.round((((bearing % 360) + 360) % 360) / 45) % 8];
  const miles = Math.hypot(dx, dy) * MILES_PER_TILE * (1 + wobble(fromX, fromY, place.id, 2) / 6);
  const far = miles < 0.5 ? 'close by'
    : miles < 1.5 ? 'about a mile off'
    : miles < 5 ? `perhaps ${Math.round(miles)} miles off`
    : `perhaps ${Math.round(miles / 2) * 2} miles off`;
  return `${place.name} should lie to the ${way}, ${far}.`;
}

// Your bearings from (x, y) on the nearest few places you know, leaving out
// the one you're at.
export function bearings(x: number, y: number, places: KnownPlace[], at: string | null, count = 3): string[] {
  return places
    .filter(p => p.id !== at)
    .map(p => ({ p, d: Math.hypot(p.x - x, p.y - y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, count)
    .map(({ p }) => roughly(x, y, p));
}

// How far a lookout must stand above the country around it, on average: at 10 m
// you're typically about half a mile from one.
export const LOOKOUT_RISE = 10; // metres
const COUNTRY = 40;             // tiles out to the country it's measured against

// Whether (x, y) looks out over the country around: higher than all the
// ground in two rings around it, and well above the country beyond, so a mere
// knoll won't do. height(x, y) is the ground's, or the water's over it, in metres.
export function isLookout(x: number, y: number, height: (x: number, y: number) => number): boolean {
  const here = height(x, y);
  const ring = (r: number, count: number) => Array.from({ length: count }, (_, i) => {
    const a = i / count * Math.PI * 2;
    return height(x + Math.cos(a) * r, y + Math.sin(a) * r);
  });
  if ([8, 16].some(r => ring(r, 12).some(h => h > here - 1))) return false;
  const country = ring(COUNTRY, 24);
  return here - country.reduce((sum, h) => sum + h, 0) / country.length >= LOOKOUT_RISE;
}
