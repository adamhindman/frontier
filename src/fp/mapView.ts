// Draws the sketch map in the journal: the country you've seen, near your
// path and around wherever you surveyed, inked on parchment; your path, an x
// wherever you surveyed, the places you know, your finds, the villages you've
// seen or been to, and about where you've bundles to take. North is up.
// Drag to pan, scroll to zoom.
//
// Three instruments, taken from the icons in its corner (#map-tools), or with C,
// S and P while the map's open: a drawing
// compass, set at a point with a click and opened or closed a mile at a time
// with the arrow keys, which draws a faint circle with its radius written on it,
// kept in the sketch (so saved) once drawn; a measuring string, pinned at
// each click, drawn in red only while it's out, which tells its length (#map-reading);
// Delete or Backspace draws out the last pin; and pins, the same ones as are
// dropped through the spyglass. With the compass in hand, a click on a circle's
// centre rubs it out, and with the pins, a click on one deletes it. Esc puts any
// away (and rubs out the circle being sized), and so does closing the map. The
// string is forgotten.

import { BIOMES, type Biome } from '../biomes';
import { MILES_PER_TILE } from '../playerStats';
import { type Terrain } from './terrain';
import { isCity, type Place } from './journey';
import { type Find } from './renown';
import { type KnownVillage } from './relations';
import { NATIONS } from './peoples';
import { Sketch, type Circle, SEEN_RADIUS, SURVEY_RADIUS } from './sketch';

const PAPER = '#e9dcc0';
const INK = '#3a2c1c';
const STRING = '#b3261a'; // the measuring string, red to stand out
const WATER = [120, 152, 176];
const CELL = 5;             // CSS pixels per sampled square of ground
const CONTOUR = 25;         // metres between contour lines
const BUCKET = 16;          // tiles: grid for finding track points near a spot
const MIN_SCALE = 0.1, MAX_SCALE = 16; // pixels per tile
// Names you'd have written in yourself: the ruins and the stops on the way.
const HAND = '15px "Bradley Hand", "Segoe Print", Noteworthy, "Comic Sans MS", cursive';

// A stop on the way you've come up to; marked once you've touched it.
export interface MapMark { id: string; name: string; x: number; y: number; marked: boolean }

interface Ground { wet: number; height: number; rgb: number[] }

function hex(c: string): number[] {
  return [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
}
const PAPER_RGB = hex(PAPER);
const UNSEEN = [217, 203, 169]; // the paper where you haven't been, a shade darker
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

// The compass opens from 1 to 100 miles between its points (the circle's radius), a mile a press.
export const COMPASS_MILES = { min: 1, max: 100 };
const CENTRE_PICK = 7; // pixels from a circle's centre a click rubs it out
const PIN_PICK = 8; // and from a pin's, it's deleted
const CLICK_SLOP = 4; // pixels a press may wander and still be a click, not a drag

export type InstrumentSound = 'take' | 'stow' | 'prick' | 'hinge' | 'pin' | 'unpin' | 'rub';
type Instrument =
  | { kind: 'compass'; circle: Circle | null } // the circle it's sizing, already in the sketch
  | { kind: 'string'; points: { x: number; y: number }[] }
  | { kind: 'pin' };
const KINDS = ['compass', 'string', 'pin'] as const;
const KEYS: Record<string, Instrument['kind']> = { KeyC: 'compass', KeyS: 'string', KeyP: 'pin' };

// The length of a string pinned at these points, in miles.
export function stringMiles(points: { x: number; y: number }[]): number {
  let tiles = 0;
  for (let i = 1; i < points.length; i++) tiles += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return tiles * MILES_PER_TILE;
}
const milesText = (miles: number) => `${miles} mile${miles === 1 ? '' : 's'}`;

export class SketchMap {
  private ctx: CanvasRenderingContext2D;
  private view = { x: 0, y: 0, scale: 4 };
  private ground = new Map<string, Ground>();
  private buckets = new Map<string, number[]>();
  private indexed = -1;   // sketch version the buckets were built from
  private drawn = '';     // what the canvas shows, to skip needless redraws
  private scratch = document.createElement('canvas');
  private instrument: Instrument | null = null;
  // Played as the instruments are used: main.ts passes them to sound.instrument().
  hear: (what: InstrumentSound, amount?: number) => void = () => {};
  // Where you are, in tiles, marked on the map: main.ts gives the player's position.
  here: () => { x: number; y: number } | null = () => null;
  // Drop a pin at a spot in tiles, and delete one: main.ts does it, and saves.
  dropPin: (x: number, y: number) => void = () => {};
  deletePin: (id: string) => void = () => {};
  // Whether something's over the map, such as the pause screen, so keys aren't for it.
  isCovered: () => boolean = () => false;

  constructor(private canvas: HTMLCanvasElement, private terrain: Terrain, private sketch: Sketch,
    private places: () => Place[], private marks: () => MapMark[] = () => [], private finds: () => Find[] = () => [],
    private villages: () => KnownVillage[] = () => [], private ahead: () => string | null = () => null,
    private bundles: () => { x: number; y: number; name: string }[] = () => []) {
    this.ctx = canvas.getContext('2d')!;
    let drag: { x: number; y: number } | null = null, press: { x: number; y: number; moved: number } | null = null;
    canvas.addEventListener('pointerdown', e => {
      canvas.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY };
      press = { x: e.clientX, y: e.clientY, moved: 0 };
    });
    canvas.addEventListener('pointermove', e => {
      if (!drag) return;
      if (press) press.moved = Math.max(press.moved, Math.hypot(e.clientX - press.x, e.clientY - press.y));
      this.view.x -= (e.clientX - drag.x) / this.view.scale;
      this.view.y -= (e.clientY - drag.y) / this.view.scale;
      drag = { x: e.clientX, y: e.clientY };
      this.draw();
    });
    const stop = () => { drag = null; press = null; };
    canvas.addEventListener('pointerup', e => {
      if (press && press.moved <= CLICK_SLOP && e.button === 0) this.place(e);
      stop();
    });
    canvas.addEventListener('pointercancel', stop);

    // The icons in the corner take an instrument up, or put it away if it's in hand.
    for (const kind of KINDS) {
      document.getElementById(`tool-${kind}`)?.addEventListener('click', e => {
        (e.currentTarget as HTMLElement).blur(); // so keys aren't taken by the button
        this.take(kind);
      });
    }
    // While the map is open, C, S and P do the same, rather than make camp, walk back or pause,
    // and the keys of the one in hand are for it.
    addEventListener('keydown', e => {
      if (!canvas.offsetParent || this.isCovered() || e.metaKey || e.ctrlKey) return;
      const tool = this.instrument;
      let used = false;
      if (e.code in KEYS) {
        if (!e.repeat) this.take(KEYS[e.code]);
        used = true;
      } else if (!tool) return;
      else if (e.code === 'Escape') {
        if (!e.repeat) {
          if (tool.kind === 'compass' && tool.circle) this.sketch.rubOut(tool.circle);
          this.putAway();
        }
        used = true;
      } else if (tool.kind === 'compass' && e.code.startsWith('Arrow')) {
        used = true;
        const c = tool.circle, wider = e.code === 'ArrowUp' || e.code === 'ArrowRight' ? 1 : -1;
        const miles = c && Math.min(COMPASS_MILES.max, Math.max(COMPASS_MILES.min, c.miles + wider));
        if (c && miles && miles !== c.miles) { this.sketch.resize(c, miles); this.hear('hinge', miles); this.draw(); }
      } else if (tool.kind === 'string' && (e.code === 'Backspace' || e.code === 'Delete')) {
        used = true;
        if (tool.points.length) { tool.points.pop(); this.hear('unpin'); this.showInstrument(); }
      }
      if (used) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      const px = e.clientX - r.left - r.width / 2, py = e.clientY - r.top - r.height / 2;
      const before = this.view.scale;
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, before * Math.exp(-e.deltaY * 0.002)));
      // Keep the spot under the pointer where it is.
      this.view.x += px / before - px / scale;
      this.view.y += py / before - py / scale;
      this.view.scale = scale;
      this.draw();
    }, { passive: false });
  }

  // Centre on the newest part of your path. Called as the map opens, so
  // whatever instrument was left out when it closed has been put away.
  centre() {
    const at = this.here() ?? this.sketch.latest;
    if (at) { this.view.x = at.x; this.view.y = at.y; }
    this.instrument = null;
    this.showInstrument();
  }

  // Takes an instrument up in place of any other, or puts it away if it's in hand.
  private take(kind: Instrument['kind']) {
    if (this.instrument?.kind === kind) { this.putAway(); return; }
    this.instrument = kind === 'compass' ? { kind, circle: null } : kind === 'string' ? { kind, points: [] } : { kind };
    this.hear('take');
    this.showInstrument();
  }

  putAway() {
    if (!this.instrument) return;
    this.instrument = null;
    this.hear('stow');
    this.showInstrument();
  }

  // A click on the map with an instrument in hand: the compass's point set there, the string pinned, or a pin dropped or deleted.
  private place(e: PointerEvent) {
    const tool = this.instrument;
    if (!tool) return;
    const r = this.canvas.getBoundingClientRect();
    const at = {
      x: this.view.x + (e.clientX - r.left - r.width / 2) / this.view.scale,
      y: this.view.y + (e.clientY - r.top - r.height / 2) / this.view.scale,
    };
    if (tool.kind === 'compass') {
      // On a circle's centre, it's rubbed out (the nearest, if they crowd together).
      const near = (c: Circle) => Math.hypot(c.x - at.x, c.y - at.y) * this.view.scale;
      const hit = this.sketch.circles.filter(c => near(c) <= CENTRE_PICK).sort((a, b) => near(a) - near(b))[0];
      if (hit) {
        this.sketch.rubOut(hit);
        if (tool.circle === hit) tool.circle = null;
        this.hear('rub');
      } else {
        // A new circle each time: the last one stays as it was left.
        tool.circle = this.sketch.circle(at.x, at.y, COMPASS_MILES.min);
        this.hear('prick');
      }
    }
    else if (tool.kind === 'pin') {
      // On a pin, it's deleted (the nearest, or of those in one place the one on top).
      const near = (p: Place) => Math.hypot(p.tileX - at.x, p.tileY - at.y) * this.view.scale;
      const hit = this.places().filter(p => p.id.startsWith('pin_') && near(p) <= PIN_PICK).reverse().sort((a, b) => near(a) - near(b))[0];
      if (hit) { this.deletePin(hit.id); this.hear('unpin'); }
      else { this.dropPin(at.x, at.y); this.hear('prick'); }
    }
    else { tool.points.push(at); this.hear('pin', stringMiles(tool.points)); }
    this.showInstrument();
  }

  // The icons, the cursor and the string's reading, then the map.
  private showInstrument() {
    const tool = this.instrument;
    for (const kind of KINDS) document.getElementById(`tool-${kind}`)?.classList.toggle('active', tool?.kind === kind);
    this.canvas.style.cursor = tool ? 'crosshair' : '';
    const reading = document.getElementById('map-reading');
    if (reading) {
      reading.hidden = tool?.kind !== 'string';
      if (tool?.kind === 'string') {
        const miles = stringMiles(tool.points);
        reading.textContent = tool.points.length ? `${miles < 10 ? miles.toFixed(1) : Math.round(miles)} miles` : 'Click to pin the string';
      }
    }
    this.draw();
  }

  // Redraws if anything shown has changed.
  draw() {
    const { canvas, view } = this;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const places = this.places(), marks = this.marks(), finds = this.finds().filter(f => !marks.some(m => m.id === f.id));
    const here = this.here(), villages = this.villages(), ahead = this.ahead(), bundles = this.bundles();
    const key = JSON.stringify([view, width, height, this.sketch.version, ahead, places.map(p => [p.id, p.name, p.known, p.color]), marks,
      finds.map(f => [f.id, f.name]), villages.map(v => [v.id, v.visited]), bundles, here && [Math.round(here.x * 4), Math.round(here.y * 4)],
      this.instrument?.kind === 'string' ? this.instrument.points : null]);
    if (key === this.drawn) return;
    this.drawn = key;

    const ratio = devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
    if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
    const ctx = this.ctx;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = `rgb(${UNSEEN.join(',')})`;
    ctx.fillRect(0, 0, width, height);

    const toScreen = (x: number, y: number) => [(x - view.x) * view.scale + width / 2, (y - view.y) * view.scale + height / 2];
    this.drawGround(width, height);

    // Your path.
    ctx.strokeStyle = '#8a4b22';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    for (const line of this.sketch.track) {
      ctx.beginPath();
      for (let i = 0; i < line.length; i += 2) {
        const [sx, sy] = toScreen(line[i], line[i + 1]);
        if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // An x wherever you surveyed.
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    const s = this.sketch.surveys;
    for (let i = 0; i < s.length; i += 2) {
      const [sx, sy] = toScreen(s[i], s[i + 1]);
      ctx.beginPath();
      ctx.moveTo(sx - 3.5, sy - 3.5); ctx.lineTo(sx + 3.5, sy + 3.5);
      ctx.moveTo(sx + 3.5, sy - 3.5); ctx.lineTo(sx - 3.5, sy + 3.5);
      ctx.stroke();
    }

    // A ? about where you reckoned, from high ground, the next place on your way lies, until you've come to it.
    ctx.font = 'bold 17px Alegreya, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = INK;
    for (const g of this.sketch.guesses) {
      if (g.id !== ahead) continue;
      const [sx, sy] = toScreen(g.x, g.y);
      ctx.fillText('?', sx, sy);
    }
    ctx.textAlign = 'left';

    // Places you know.
    for (const p of places) {
      const [sx, sy] = toScreen(p.tileX, p.tileY);
      if (sx < -100 || sy < -20 || sx > width + 100 || sy > height + 20) continue;
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = INK;
      ctx.beginPath();
      if (p.id.startsWith('pin_')) {
        ctx.fillStyle = p.color;
        ctx.arc(sx, sy, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.id === 'start') {
        ctx.arc(sx, sy, 4, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const r = isCity(p.id) ? 6 : 4.5;
        ctx.rect(sx - r, sy - r, r * 2, r * 2);
        ctx.fillStyle = INK;
        if (p.known === 'found') ctx.fill();
        ctx.stroke();
      }
      if (p.id.startsWith('pin_')) continue; // pins go by colour alone
      const written = isCity(p.id) || p.id.startsWith('ruins_');
      this.label(p.id === 'start' ? 'where you began' : p.name, sx, sy, written ? HAND : 'italic 14px Alegreya, Georgia, serif');
    }

    // Stops on the way you've come up to: a diamond, filled once touched.
    for (const m of marks) {
      const [sx, sy] = toScreen(m.x, m.y);
      if (sx < -100 || sy < -20 || sx > width + 100 || sy > height + 20) continue;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 5.5); ctx.lineTo(sx + 5.5, sy); ctx.lineTo(sx, sy + 5.5); ctx.lineTo(sx - 5.5, sy); ctx.closePath();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = INK;
      ctx.fillStyle = m.marked ? INK : PAPER;
      ctx.fill();
      ctx.stroke();
      this.label(m.name, sx, sy, HAND);
    }

    // Finds, for renown: faint and nameless where you only sighted them, about
    // where you judged they lay, inked and named once discovered.
    for (const f of finds) {
      const [sx, sy] = toScreen(f.x, f.y);
      if (sx < -100 || sy < -20 || sx > width + 100 || sy > height + 20) continue;
      const discovered = f.name !== undefined;
      ctx.globalAlpha = discovered ? 1 : 0.45;
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = INK;
      ctx.fillStyle = discovered ? INK : PAPER;
      ctx.beginPath();
      if (f.kind === 'lake') {
        // Two ripples.
        for (const dy of [-2, 2.5]) {
          ctx.moveTo(sx - 6, sy + dy);
          ctx.quadraticCurveTo(sx - 3, sy + dy - 3, sx, sy + dy);
          ctx.quadraticCurveTo(sx + 3, sy + dy + 3, sx + 6, sy + dy);
        }
        ctx.stroke();
      } else {
        const r = f.kind === 'peak' ? 6.5 : 4.5;
        ctx.moveTo(sx, sy - r); ctx.lineTo(sx + r, sy + r * 0.75); ctx.lineTo(sx - r, sy + r * 0.75); ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (discovered) this.label(f.name!, sx, sy, HAND);
    }

    // Villages: three little houses, faint where you only surveyed them, about
    // where you judged they lay, inked and named by their people once you've been.
    for (const v of villages) {
      const [sx, sy] = toScreen(v.x, v.y);
      if (sx < -100 || sy < -20 || sx > width + 100 || sy > height + 20) continue;
      const visited = v.visited !== undefined;
      ctx.globalAlpha = visited ? 1 : 0.45;
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = INK;
      ctx.fillStyle = visited ? INK : PAPER;
      for (const [dx, dy, s] of [[-4.5, 2, 1], [4.5, 2, 1], [0, -2.5, 1.15]]) {
        const x = sx + dx, y = sy + dy, w = 3 * s, h = 2.6 * s;
        ctx.beginPath();
        ctx.moveTo(x - w, y + h); ctx.lineTo(x - w, y - h * 0.2); ctx.lineTo(x, y - h * 1.3); ctx.lineTo(x + w, y - h * 0.2); ctx.lineTo(x + w, y + h); ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (visited) this.label(`${NATIONS[v.nation].name} village`, sx + 4, sy, 'italic 14px Alegreya, Georgia, serif');
    }

    // Where you've bundles to take (errands.ts), only about where you were told: a little parcel, tied with cord, and whose it is.
    for (const b of bundles) {
      const [sx, sy] = toScreen(b.x, b.y);
      if (sx < -100 || sy < -20 || sx > width + 100 || sy > height + 20) continue;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = INK;
      ctx.fillStyle = PAPER;
      ctx.beginPath();
      ctx.rect(sx - 5.5, sy - 4, 11, 8);
      ctx.fill();
      ctx.moveTo(sx, sy - 4); ctx.lineTo(sx, sy + 4);
      ctx.moveTo(sx - 5.5, sy); ctx.lineTo(sx + 5.5, sy);
      ctx.stroke();
      ctx.globalAlpha = 1;
      this.label(b.name, sx, sy, HAND);
    }

    // You: a dot in the colour of your path, ringed in ink.
    if (here) {
      const [sx, sy] = toScreen(here.x, here.y);
      ctx.beginPath();
      ctx.arc(sx, sy, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#8a4b22';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = PAPER;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, 7, 0, Math.PI * 2);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }

    for (const c of this.sketch.circles) this.drawCircle(c, toScreen, width, height);
    if (this.instrument?.kind === 'string') this.drawString(this.instrument.points, toScreen);
    this.drawFurniture(width, height);
  }

  // The measuring string while it's out: bright red thread on a wash of paper so
  // it stands out over anything, with a bead at every pin.
  private drawString(points: { x: number; y: number }[], toScreen: (x: number, y: number) => number[]) {
    if (!points.length) return;
    const ctx = this.ctx, at = points.map(p => toScreen(p.x, p.y));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [style, w] of [[PAPER, 5], [STRING, 2.2]] as const) {
      ctx.strokeStyle = style;
      ctx.lineWidth = w;
      ctx.beginPath();
      at.forEach(([sx, sy], i) => (i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy)));
      ctx.stroke();
    }
    for (const [sx, sy] of at) {
      ctx.beginPath();
      ctx.arc(sx, sy, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = STRING;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = PAPER;
      ctx.stroke();
    }
  }

  // A circle drawn with the compass, faintly as if in pencil, with its radius written on it at the top.
  private drawCircle(c: Circle, toScreen: (x: number, y: number) => number[], width: number, height: number) {
    const ctx = this.ctx, [sx, sy] = toScreen(c.x, c.y);
    const r = c.miles / MILES_PER_TILE * this.view.scale;
    if (sx + r < -60 || sy + r < -20 || sx - r > width + 60 || sy - r > height + 20) return;
    ctx.strokeStyle = 'rgba(58, 44, 28, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.stroke();
    // The point's prick.
    ctx.fillStyle = 'rgba(58, 44, 28, 0.7)';
    ctx.beginPath();
    ctx.arc(sx, sy, 1.6, 0, Math.PI * 2);
    ctx.fill();
    const text = milesText(c.miles);
    ctx.font = HAND;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width;
    ctx.fillStyle = PAPER;
    ctx.globalAlpha = 0.7;
    ctx.fillRect(sx - w / 2 - 3, sy - r - 9, w + 6, 17);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(58, 44, 28, 0.8)';
    ctx.fillText(text, sx, sy - r);
    ctx.textAlign = 'left';
  }

  // Country you've seen, sampled at the corners of a grid fixed to the world
  // so samples can be kept between redraws. The colours are drawn as a small
  // image scaled up smoothly; shores and contours are traced between samples.
  private drawGround(width: number, height: number) {
    const { ctx, view } = this;
    const step = 2 ** Math.round(Math.log2(CELL / view.scale)); // tiles between samples
    const px = step * view.scale;
    const x0 = Math.floor((view.x - width / 2 / view.scale) / step) - 1, x1 = Math.ceil((view.x + width / 2 / view.scale) / step) + 1;
    const y0 = Math.floor((view.y - height / 2 / view.scale) / step) - 1, y1 = Math.ceil((view.y + height / 2 / view.scale) / step) + 1;
    this.index();
    if (this.ground.size > 300000) this.ground.clear();

    const cols = x1 - x0 + 1, rows = y1 - y0 + 1;
    const seen = new Float32Array(cols * rows), cells: (Ground | null)[] = [];
    const image = new ImageData(cols, rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const n = j * cols + i;
      const amount = this.seen((x0 + i) * step, (y0 + j) * step);
      seen[n] = amount;
      const g = amount > 0 ? this.groundAt(x0 + i, y0 + j, step) : null;
      cells.push(g);
      const rgb = g ? mix(UNSEEN, g.rgb, amount) : UNSEEN;
      image.data.set([rgb[0], rgb[1], rgb[2], 255], n * 4);
    }
    this.scratch.width = cols;
    this.scratch.height = rows;
    this.scratch.getContext('2d')!.putImageData(image, 0, 0);
    const [ox, oy] = [(x0 * step - view.x) * view.scale + width / 2, (y0 * step - view.y) * view.scale + height / 2];
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.scratch, ox - px / 2, oy - px / 2, cols * px, rows * px);

    // Marching squares: where a level passes between the four corners of each
    // square, a short line across it.
    const trace = (value: (g: Ground) => number, level: number, i: number, j: number, a: Ground[]) => {
      const v = a.map(value), corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
      const points: number[][] = [];
      for (let k = 0; k < 4; k++) {
        const p = v[k] - level, q = v[(k + 1) % 4] - level;
        if ((p < 0) === (q < 0)) continue;
        const f = p / (p - q), [ax, ay] = corners[k], [bx, by] = corners[(k + 1) % 4];
        points.push([ox + (i + ax + (bx - ax) * f) * px, oy + (j + ay + (by - ay) * f) * px]);
      }
      for (let k = 0; k + 1 < points.length; k += 2) {
        ctx.moveTo(points[k][0], points[k][1]);
        ctx.lineTo(points[k + 1][0], points[k + 1][1]);
      }
    };
    ctx.lineWidth = 1;
    ctx.lineCap = 'round';
    for (let j = 0; j + 1 < rows; j++) for (let i = 0; i + 1 < cols; i++) {
      const n = j * cols + i, idx = [n, n + 1, n + cols + 1, n + cols];
      const a = idx.map(k => cells[k]);
      if (a.some(g => !g)) continue;
      const g = a as Ground[], alpha = Math.min(...idx.map(k => seen[k]));
      const heights = g.map(c => c.height);
      const low = Math.ceil(Math.min(...heights) / CONTOUR), high = Math.floor(Math.max(...heights) / CONTOUR);
      if (high >= low && g.some(c => c.wet <= 0)) {
        ctx.strokeStyle = `rgba(58, 44, 28, ${0.3 * alpha})`;
        ctx.beginPath();
        for (let level = low; level <= high; level++) if (level > 0) trace(c => c.height, level * CONTOUR, i, j, g);
        ctx.stroke();
      }
      if (g.some(c => c.wet > 0) && g.some(c => c.wet <= 0)) {
        ctx.strokeStyle = `rgba(40, 60, 80, ${0.8 * alpha})`;
        ctx.beginPath();
        trace(c => c.wet, 0, i, j, g);
        ctx.stroke();
      }
    }
  }

  private groundAt(i: number, j: number, step: number): Ground {
    const key = `${step}:${i},${j}`;
    let g = this.ground.get(key);
    if (!g) {
      const s = this.terrain.sample(i * step, j * step);
      const biome = this.terrain.biomeOf(s) as Biome;
      const tint = mix(PAPER_RGB, hex(BIOMES[biome].color), 0.28);
      // A little darker the higher you go.
      const rgb = s.wet > 0 ? WATER : mix(tint, [120, 100, 75], Math.min(0.35, Math.max(0, s.height) / 1200));
      g = { wet: s.wet, height: s.height, rgb };
      this.ground.set(key, g);
    }
    return g;
  }

  // How well you've seen a spot, 0 to 1: fading out at the edge of what you saw.
  private seen(x: number, y: number): number {
    let best = 0;
    const fade = (d: number, r: number) => Math.min(1, Math.max(0, (r - d) / (r * 0.35)));
    const s = this.sketch.surveys;
    for (let i = 0; i < s.length; i += 2) {
      const dx = s[i] - x, dy = s[i + 1] - y;
      if (Math.abs(dx) < SURVEY_RADIUS && Math.abs(dy) < SURVEY_RADIUS) best = Math.max(best, fade(Math.hypot(dx, dy), SURVEY_RADIUS));
      if (best >= 1) return 1;
    }
    const bx = Math.floor(x / BUCKET), by = Math.floor(y / BUCKET);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const points = this.buckets.get(`${bx + dx},${by + dy}`);
      if (!points) continue;
      for (let i = 0; i < points.length; i += 2) {
        const ex = points[i] - x, ey = points[i + 1] - y;
        if (Math.abs(ex) < SEEN_RADIUS && Math.abs(ey) < SEEN_RADIUS) best = Math.max(best, fade(Math.hypot(ex, ey), SEEN_RADIUS));
        if (best >= 1) return 1;
      }
    }
    return best;
  }

  // Track points by grid square, rebuilt when the track grows.
  private index() {
    if (this.indexed === this.sketch.version) return;
    this.indexed = this.sketch.version;
    this.buckets.clear();
    for (const line of this.sketch.track) for (let i = 0; i < line.length; i += 2) {
      const key = `${Math.floor(line[i] / BUCKET)},${Math.floor(line[i + 1] / BUCKET)}`;
      let b = this.buckets.get(key);
      if (!b) this.buckets.set(key, b = []);
      b.push(line[i], line[i + 1]);
    }
  }

  // North arrow and a scale bar.
  // A name beside a mark, on a wash of paper so it reads over the ink.
  private label(text: string, sx: number, sy: number, font: string) {
    const ctx = this.ctx;
    ctx.font = font;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PAPER;
    ctx.globalAlpha = 0.7;
    const w = ctx.measureText(text).width;
    ctx.fillRect(sx + 8, sy - 8, w + 4, 16);
    ctx.globalAlpha = 1;
    ctx.fillStyle = INK;
    ctx.fillText(text, sx + 10, sy + 1);
  }

  private drawFurniture(width: number, height: number) {
    const { ctx, view } = this;
    ctx.fillStyle = INK;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.font = '14px Alegreya, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.beginPath();
    ctx.moveTo(width - 18, 30); ctx.lineTo(width - 18, 12);
    ctx.moveTo(width - 22, 17); ctx.lineTo(width - 18, 11); ctx.lineTo(width - 14, 17);
    ctx.stroke();
    ctx.fillText('N', width - 18, 40);

    const pxPerMile = view.scale / MILES_PER_TILE;
    const miles = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50].find(m => m * pxPerMile >= 50) ?? 50;
    const len = miles * pxPerMile;
    ctx.beginPath();
    ctx.moveTo(12, height - 14); ctx.lineTo(12 + len, height - 14);
    ctx.moveTo(12, height - 18); ctx.lineTo(12, height - 10);
    ctx.moveTo(12 + len, height - 18); ctx.lineTo(12 + len, height - 10);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillText(miles < 1 ? `${miles} mi` : `${miles} mile${miles > 1 ? 's' : ''}`, 18 + len, height - 13);
    ctx.textAlign = 'start';
  }
}
