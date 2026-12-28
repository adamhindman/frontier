// Lone peaks and large lakes anywhere, not only those the directions use, to
// sight through the spyglass and discover. Those the directions use keep their
// own ids, so each is one find. Worked out when asked for, and remembered. No
// Three.js or DOM.

import { LAKE_CELL, lakeAt, lakeCells, peakNear, type NaturalStop } from './features';
import type { Terrain } from './terrain';

const PEAK_CELL = 4; // tiles: points this close share an answer
const SAME = 3;      // tiles: one the directions use this close is the same one
// A lone peak is the highest for 60 tiles around (PEAK_REIGN), so summits found
// this close, climbing from different sides, are the same one.
const SAME_PEAK = 30;
const ON_TOP = 8;         // tiles: this close to a summit the directions use, you're on it, whatever stands higher a stride off
const STRIDES = [24, 12]; // tiles, climbing before peakNear() takes over
const peakKey = (x: number, y: number) => `${Math.round(x / PEAK_CELL)},${Math.round(y / PEAK_CELL)}`;

export class NaturalFinds {
  private peaks = new Map<string, NaturalStop | null>(); // by PEAK_CELL square
  private lakes = new Map<string, NaturalStop | null>(); // by LAKE_CELL square
  private offRoute: NaturalStop[] = [];                   // peaks found that the directions don't use

  // known: the peaks and lakes the directions use, or at least any near (x, y).
  constructor(private terrain: Terrain, private known: (x: number, y: number) => NaturalStop[]) {}

  // Whether peakAt() has the answer for (x, y) already, and won't have to work it out.
  knowsPeak(x: number, y: number): boolean { return this.peaks.has(peakKey(x, y)); }

  // The lone peak whose slopes (x, y) is on, if it's one.
  peakAt(x: number, y: number): NaturalStop | null {
    const key = peakKey(x, y);
    let peak = this.peaks.get(key);
    if (peak === undefined) {
      const here = this.known(x, y).find(p => p.natural === 'peak' && Math.hypot(p.x - x, p.y - y) < ON_TOP);
      if (here) { this.peaks.set(key, here); return here; }
      // Up the mountain in long strides first, over the bumps on its flanks.
      const h = (px: number, py: number) => this.terrain.sample(px, py).height;
      for (const step of STRIDES) {
        for (let i = 0; i < 40; i++) {
          let best = h(x, y), bx = x, by = y;
          for (let a = 0; a < 8; a++) {
            const px = x + Math.cos(a * Math.PI / 4) * step, py = y + Math.sin(a * Math.PI / 4) * step, v = h(px, py);
            if (v > best) { best = v; bx = px; by = py; }
          }
          if (bx === x && by === y) break;
          x = bx; y = by;
        }
      }
      const found = peakNear(this.terrain, x, y, ''), top = found ?? { x, y };
      const near = (p: NaturalStop) => p.natural === 'peak' && Math.hypot(p.x - top.x, p.y - top.y) < SAME_PEAK;
      // One the directions use counts however high it is, even where the climb
      // ends on a shoulder of it. Others only if they're snow-capped, really
      // tall, and nothing stands on them.
      peak = this.known(top.x, top.y).find(near) ?? (!found ? null : this.offRoute.find(near)
        ?? (this.terrain.biomeOf(this.terrain.sample(found.x, found.y)) === 'snow' ? { ...found, id: `peak:${found.x},${found.y}`, marker: undefined } : null));
      if (peak?.id.startsWith('peak:') && !this.offRoute.includes(peak)) this.offRoute.push(peak);
      this.peaks.set(key, peak);
    }
    return peak;
  }

  // The large lake (x, y) is in, if it's one.
  lakeAt(x: number, y: number): NaturalStop | null {
    const key = `${Math.round(x / LAKE_CELL)},${Math.round(y / LAKE_CELL)}`;
    let lake = this.lakes.get(key);
    if (lake !== undefined) return lake;
    const cells = lakeCells(this.terrain, x, y);
    const found = cells && lakeAt(this.terrain, x, y, '');
    lake = found ? this.same(found, { ...found, id: `lake:${found.x},${found.y}` }) : null;
    for (const c of cells ?? [key]) this.lakes.set(c, lake);
    return lake;
  }

  private same(found: NaturalStop, own: NaturalStop): NaturalStop {
    return this.known(found.x, found.y).find(k => k.natural === found.natural && Math.hypot(k.x - found.x, k.y - found.y) < SAME) ?? own;
  }
}
