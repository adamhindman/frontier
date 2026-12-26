// Where people live: big villages, rare enough that coming on one is an event,
// and homesteads of one or two families, met with far more often. Each lies in
// a cell of its own grid, at the spot in that cell where it sits most
// naturally, or there's none: better rarer than forced. Nations aren't kept
// apart. Each cell's goes by what its land suits, and the nations whose land
// it is take their chance: the Aurenni the uplands, the Hargan open country
// near a river, the Lethmari still water or a slow river, and the Brennoi deep
// forest.
//
// Villages are built on the level, and the land is seldom level over a
// village's breadth, so each is set on a terrace: the ground within its reach
// is eased to one height. The spot chosen is where that takes least, and it's
// never much. Where they live depends on nothing but the land, the seed and
// what `avoid` keeps them off, so it's recomputed rather than saved.
// DOM-free. Tiles, Y south; heights in metres; a facing is from +y (south),
// turning towards +x, as a village's way in faces +z.

import type { Biome } from '../biomes';
import { randomFrom } from './landmarks';
import { METRES_PER_TILE, type TerrainSample } from './terrain';
import { BANK } from './villagePlan';

export type Nation = 'aurenni' | 'hargan' | 'lethmari' | 'brennoi';
export const NATIONS: Nation[] = ['aurenni', 'hargan', 'lethmari', 'brennoi'];
export type Size = 'village' | 'homestead';

export interface Site {
  id: string; size: Size; nation: Nation;
  seed: string;          // what its plan is laid out from
  families: 1 | 2;       // at a homestead; a village has many
  x: number; y: number;  // its middle, tiles: over water, on the shore
  facing: number;        // the way in faces this way. Over water, the way to the land.
  reach: number;         // metres from the middle that it covers
  level: number;         // its floor, metres, that the ground is eased to. Over water, the water's surface.
  eased: number;         // the most the ground has to be raised or lowered for it, metres
  around: number;        // how far the land just beyond strays from its level, metres, which the terrace eases back into
  river?: boolean;       // over water: whether it's a river; for a village, whether it's laid out along one (lethmariPlan.ts)
}

export interface SettleTerrain {
  sample(x: number, y: number): TerrainSample;
  biomeOf(s: TerrainSample): Biome;
  flow(x: number, y: number): { x: number; y: number; fall: number };
}

// `cell` and `inset` (tiles) keep neighbours at least twice the inset apart; `step` is how closely a cell is searched.
// On land, `reach` is how far it spreads, and the ground may stray `eased` from level at most, and `around` just beyond.
// Over water, it needs `out` metres of open water from the shore, `across` either side, deep from `deep` on (`wet` above `deepWet`, or 0.45), and `back` metres of land behind.
export interface Grid { cell: number; inset: number; step: number; reach: number; eased: number; around: number; out: number; across: number; deep: number; back: number; deepWet?: number }
export const GRIDS: Record<Size, Grid> = {
  village:   { cell: 600, inset: 100, step: 2.5, reach: 50, eased: 1.6, around: 8, out: 95, across: 52, deep: 25, back: 45 },
  homestead: { cell: 150, inset: 22, step: 1.5, reach: 24, eased: 0.9, around: 5, out: 22, across: 18, deep: 10, back: 22 },
};
// A Lethmari village laid out along a river needs less open water out from the bank, but a longer stretch of it.
// The edges of a river are shallower than a lake's, so it needs to be less deep, and as rivers run in
// valleys, only the land just behind the bank, where it has its rack and trades, need be level.
const RIVER_VILLAGE: Grid = { ...GRIDS.village, out: 38, across: 54, deep: 14, deepWet: 0.2, back: 22 };
export const waterGrid = (s: Site) => s.size === 'village' && s.river ? RIVER_VILLAGE : GRIDS[s.size];
const KEEP_APART = 30; // tiles between a homestead's reach and a village's
const UPLAND = 0.47;   // the lowest the Aurenni live, as elevation
const RIVER_NEAR = 45; // tiles a Hargan village may be from a river or lake
const TRIES = 6;       // the likeliest spots each nation looks at closely
const LETHMARI: Record<Size, number> = { village: 0.3, homestead: 0.5 }; // the share of cells where the Lethmari are looked for at all

const M = METRES_PER_TILE;
const BIOMES: Biome[] = ['deep_water', 'shallow_water', 'beach', 'swamp', 'plains', 'forest', 'desert', 'hills', 'mountains', 'snow'];

// How a spot sits: the level halfway between its highest and lowest ground,
// how far that is from either, the wettest ground, and how far the ground
// beyond strays from that level, which the terrace eases back into over a
// ring the wider for it.
interface Fit { level: number; eased: number; wettest: number; beyond: number }

// Within `reach` metres of (x, y), in rings, and, if asked, in rings beyond the terrace's level.
function fitAt(terrain: SettleTerrain, x: number, y: number, reach: number, outside = false): Fit {
  const R = reach / M, rings: number[] = [0, 1, 2, 3, 4, 5].map(k => R * k / 5);
  let lo = Infinity, hi = -Infinity, wettest = -Infinity;
  const around = (r: number, each: (s: TerrainSample) => void) => {
    const n = r ? Math.round(r * 2) + 6 : 1;
    for (let k = 0; k < n; k++) { const a = (k + r) / n * Math.PI * 2; each(terrain.sample(x + Math.cos(a) * r, y + Math.sin(a) * r)); }
  };
  for (const r of rings) around(r, s => { lo = Math.min(lo, s.height); hi = Math.max(hi, s.height); wettest = Math.max(wettest, s.wet); });
  const level = (lo + hi) / 2;
  let beyond = 0;
  if (outside) for (const r of [3, 10, 20, 35].map(d => (reach + FLAT + d) / M)) around(r, s => { beyond = Math.max(beyond, Math.abs(s.height - level)); });
  return { level, eased: (hi - lo) / 2, wettest, beyond };
}

// Where each nation on land would live, by the ground at the middle, and the share of the spot that's the right country.
// The Aurenni, who live in the hills, are used to terracing them, and will dig a little deeper.
const LAND: Record<Exclude<Nation, 'lethmari'>, { suits: (s: TerrainSample, b: Biome) => boolean; country: Biome[]; share: number; deeper?: number }> = {
  aurenni: { suits: (s, b) => s.elev >= UPLAND && b !== 'forest' && b !== 'swamp', country: ['hills', 'plains', 'desert'], share: 0.8, deeper: 1.3 },
  hargan:  { suits: (s, b) => b === 'plains' || b === 'desert', country: ['plains', 'desert'], share: 0.8 },
  brennoi: { suits: (s, b) => b === 'forest' && s.moist > 0.6, country: ['forest'], share: 0.9 },
};

// The terrace: level out to `FLAT` metres past a site's reach, then easing back
// to the land as it was over `BLEND` metres and `BLEND_PER` more for each metre
// it was eased, so that it's never steeper than the land about. Nothing built
// over water is on a terrace.
const FLAT = 4, BLEND = 30, BLEND_PER = 12;
export const terrace = (s: Site) => ({ flat: s.reach + FLAT, out: s.reach + FLAT + BLEND + BLEND_PER * Math.max(s.eased, s.around) });
// So no cell's reaches into its neighbour's, and a point need only look at the cell it's in.
for (const g of Object.values(GRIDS)) {
  if ((g.reach + FLAT + BLEND + BLEND_PER * g.around) / M >= g.inset || Math.max(g.out, g.back) / M >= g.inset) throw new Error('A settlement could reach past its cell');
}

const cellKey = (cx: number, cy: number) => (cx + 32768) * 65536 + (cy + 32768);
const soft = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Settlements {
  private cells: Record<Size, Map<number, Site | null>> = { village: new Map(), homestead: new Map() };
  // Cells being worked out a little at a time (settleNear), which can take a frame or more each.
  private pending: Record<Size, Map<number, Generator<void, Site | null>>> = { village: new Map(), homestead: new Map() };

  // avoid(x, y, r): whether anything is in the way within r tiles of (x, y), such as ruins, roads and landmarks.
  // ready(x, y, r): does a little of the slow work avoid() would need there, such as planning a road, and says whether that's all done.
  constructor(private terrain: SettleTerrain, private seed: string, private avoid: (x: number, y: number, r: number) => boolean = () => false,
    private ready: (x: number, y: number, r: number) => boolean = () => true) {}

  // The sites whose ground (x, y) is part of, if any: a terrace's, or, over water, its whole reach.
  // Working out where they are is slow, so with `settle` false it goes only by the cells already worked out.
  under(x: number, y: number, settle = true): Site[] {
    const found: Site[] = [];
    for (const size of ['village', 'homestead'] as Size[]) {
      const { cell } = GRIDS[size], cx = Math.floor(x / cell), cy = Math.floor(y / cell);
      const s = settle ? this.at(size, cx, cy) : this.known(size, cx, cy);
      if (s && Math.hypot(s.x - x, s.y - y) * M < (s.nation === 'lethmari' ? s.reach * 2 : terrace(s).out)) found.push(s);
    }
    return found;
  }

  // The height of the ground at (x, y) once it's terraced, from what it was.
  // With `settle` false, only by the terraces already worked out, which is enough for ground seen from afar.
  eased(x: number, y: number, height: number, settle = true): number {
    for (const s of this.under(x, y, settle)) {
      if (s.nation === 'lethmari') continue;
      const { flat, out } = terrace(s), d = Math.hypot(s.x - x, s.y - y) * M;
      height += (s.level - height) * soft(out, flat, d);
    }
    return height;
  }

  // How freely things grow at (x, y), from 0 where people live to 1 where nobody does.
  growth(x: number, y: number): number {
    let grows = 1;
    for (const s of this.under(x, y)) grows = Math.min(grows, soft(s.reach + FLAT, s.reach + FLAT + 10, Math.hypot(s.x - x, s.y - y) * M));
    return grows;
  }

  // Every village and homestead whose middle is within radius tiles; with `settle` false, of those already worked out.
  near(x: number, y: number, radius: number, sizes: Size[] = ['village', 'homestead'], settle = true): Site[] {
    const found: Site[] = [];
    for (const size of sizes) {
      const { cell } = GRIDS[size];
      for (let cy = Math.floor((y - radius) / cell); cy <= Math.floor((y + radius) / cell); cy++) {
        for (let cx = Math.floor((x - radius) / cell); cx <= Math.floor((x + radius) / cell); cx++) {
          const s = settle ? this.at(size, cx, cy) : this.known(size, cx, cy);
          if (s && Math.hypot(s.x - x, s.y - y) <= radius) found.push(s);
        }
      }
    }
    return found;
  }

  // Works out the cells within radius tiles of (x, y) not yet worked out, nearest first, until
  // budgetMs has gone, stopping partway through one if need be; how many it finished. Only of `sizes`, if given.
  settleNear(x: number, y: number, radius: number, budgetMs: number, sizes: Size[] = ['village', 'homestead']): number {
    const deadline = performance.now() + budgetMs, todo: { size: Size; cx: number; cy: number; d: number }[] = [];
    for (const size of sizes) {
      const { cell } = GRIDS[size];
      for (let cy = Math.floor((y - radius) / cell); cy <= Math.floor((y + radius) / cell); cy++) {
        for (let cx = Math.floor((x - radius) / cell); cx <= Math.floor((x + radius) / cell); cx++) {
          if (this.known(size, cx, cy) !== undefined) continue;
          const d = Math.hypot(Math.max(cx * cell - x, 0, x - (cx + 1) * cell), Math.max(cy * cell - y, 0, y - (cy + 1) * cell));
          if (d <= radius) todo.push({ size, cx, cy, d });
        }
      }
    }
    todo.sort((a, b) => a.d - b.d);
    let done = 0;
    for (const { size, cx, cy } of todo) {
      for (const working = this.working(size, cx, cy); !working.next().done;) if (performance.now() > deadline) return done;
      done++;
    }
    return done;
  }

  // The one in a cell, if it's been worked out: null if there's none, undefined if not yet known.
  known(size: Size, cx: number, cy: number): Site | null | undefined {
    return this.cells[size].get(cellKey(cx, cy));
  }

  // The one in a cell, if any, worked out at once if need be.
  at(size: Size, cx: number, cy: number): Site | null {
    const site = this.cells[size].get(cellKey(cx, cy));
    if (site !== undefined) return site;
    const working = this.working(size, cx, cy);
    for (;;) { const step = working.next(); if (step.done) return step.value; }
  }

  // Works on a cell until it's known, yielding as it goes. What's done is kept,
  // so it can be taken up again later, here or by at().
  private *working(size: Size, cx: number, cy: number): Generator<void, Site | null> {
    const cells = this.cells[size], pending = this.pending[size], key = cellKey(cx, cy);
    for (;;) {
      const site = cells.get(key);
      if (site !== undefined) return site;
      let job = pending.get(key);
      if (!job) pending.set(key, job = this.settle(size, cx, cy, `${size}:${cx},${cy}`));
      const step = job.next();
      if (step.done) {
        pending.delete(key);
        if (cells.size > 4000) cells.clear();
        cells.set(key, step.value);
        return step.value;
      }
      yield;
    }
  }

  // Each nation's best spot in the cell, if it has one, and then which of them it is. Yields every so often.
  private *settle(size: Size, cx: number, cy: number, id: string): Generator<void, Site | null> {
    const grid = GRIDS[size], rand = randomFrom(`settle:${this.seed}:${id}`), t = this.terrain, R = grid.reach / M;
    const candidates: Site[] = [];
    const site = (nation: Nation, x: number, y: number, facing: number, fit: Fit, river?: boolean): Site => ({
      id, size, nation, seed: `${this.seed}:${id}`, families: 1, x, y, facing, reach: grid.reach, level: fit.level, eased: fit.eased, around: fit.beyond,
      ...(river === undefined ? {} : { river }),
    });
    const free = (x: number, y: number, r: number) => !this.avoid(x, y, r)
      && (size === 'village' || !this.near(x, y, r + KEEP_APART + GRIDS.village.reach / M, ['village']).some(v => Math.hypot(v.x - x, v.y - y) < r + KEEP_APART + v.reach / M));

    // The ground over the cell, every `step` tiles, reaching far enough past the part searched to judge spots at its edge.
    const x0 = cx * grid.cell + grid.inset, y0 = cy * grid.cell + grid.inset, span = grid.cell - grid.inset * 2, g = grid.step;
    const inside = (x: number, y: number) => x >= x0 && x <= x0 + span && y >= y0 && y <= y0 + span;
    const pad = Math.ceil(R / g), n = Math.ceil(span / g) + 1 + pad * 2, at = (i: number, j: number) => ({ x: x0 + (i - pad) * g, y: y0 + (j - pad) * g });
    const height = new Float32Array(n * n), wet = new Float32Array(n * n), biome = new Uint8Array(n * n), water: { x: number; y: number }[] = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const p = at(i, j), s = t.sample(p.x, p.y), k = j * n + i;
        height[k] = s.height; wet[k] = s.wet; biome[k] = BIOMES.indexOf(t.biomeOf(s));
        if (s.wet > 0.5 && s.elev > 0.41 && (i + j) % 4 === 0 && inside(p.x, p.y)) water.push(p);
      }
      if (j % 8 === 7) yield;
    }
    const disc: number[] = [];
    for (let dj = -pad; dj <= pad; dj++) for (let di = -pad; di <= pad; di++) if (Math.hypot(di, dj) * g <= R) disc.push(dj * n + di);

    // Every other point of the part searched: how level, and how dry, the ground about it is.
    const spots: { k: number; x: number; y: number; eased: number }[] = [];
    for (let j = pad; j < n - pad; j += 2) {
      for (let i = pad; i < n - pad; i += 2) {
        const k = j * n + i;
        let lo = Infinity, hi = -Infinity, wettest = -Infinity;
        for (const d of disc) { lo = Math.min(lo, height[k + d]); hi = Math.max(hi, height[k + d]); wettest = Math.max(wettest, wet[k + d]); }
        if (wettest > -0.3 || (hi - lo) / 2 > grid.eased * 2) continue;
        spots.push({ k, ...at(i, j), eased: (hi - lo) / 2 });
      }
      if (j % 16 === 15) yield;
    }
    spots.sort((a, b) => a.eased - b.eased);
    yield;

    // A homestead keeps off villages (`free`), so those near enough to matter are worked out first, a little at a time.
    if (size === 'homestead') {
      const look = Math.max(R + 2, (grid.out + grid.back) / 2 / M + 2) + KEEP_APART + GRIDS.village.reach / M + 1, { cell } = GRIDS.village;
      for (let vy = Math.floor((y0 - look) / cell); vy <= Math.floor((y0 + span + look) / cell); vy++) {
        for (let vx = Math.floor((x0 - look) / cell); vx <= Math.floor((x0 + span + look) / cell); vx++) yield* this.working('village', vx, vy);
      }
    }

    // Each nation on land: the most level of its own country, looked at more closely.
    for (const [nation, { suits, country, share, deeper = 1 }] of Object.entries(LAND) as [Exclude<Nation, 'lethmari'>, typeof LAND[keyof typeof LAND]][]) {
      const kinds = country.map(b => BIOMES.indexOf(b));
      const theirs = (x: number, y: number) => { const s = t.sample(x, y); return suits(s, t.biomeOf(s)); };
      let best: { x: number; y: number; fit: Fit } | null = null, tried = 0;
      for (const s of spots) {
        if (tried >= TRIES || (best && s.eased >= best.fit.eased)) break;
        if (!theirs(s.x, s.y) || disc.filter(d => kinds.includes(biome[s.k + d])).length < disc.length * share) continue;
        tried++;
        // Nudged about while that does better.
        let here = { x: s.x, y: s.y, fit: fitAt(t, s.x, s.y, grid.reach) };
        for (let d = g; d >= g / 4; d /= 2) {
          for (let better = true, tries = 0; better && tries < 4; tries++) {
            better = false;
            for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
              const x = here.x + dx, y = here.y + dy;
              if (!inside(x, y)) continue;
              const fit = fitAt(t, x, y, grid.reach);
              if (fit.eased < here.fit.eased && fit.wettest < -0.3) { here = { x, y, fit }; better = true; }
            }
          }
        }
        yield;
        if (here.fit.eased > grid.eased * deeper || here.fit.wettest > -0.3 || !theirs(here.x, here.y)) continue;
        if (best && here.fit.eased >= best.fit.eased) continue;
        const fit = fitAt(t, here.x, here.y, grid.reach, true);
        if (fit.beyond > grid.around) continue;
        if (nation === 'hargan' && size === 'village' && !this.watered(here.x, here.y)) continue;
        while (!this.ready(here.x, here.y, R + 2)) yield;
        if (!free(here.x, here.y, R + 2)) continue;
        best = { ...here, fit };
      }
      if (best) candidates.push(site(nation, best.x, best.y, rand() * Math.PI * 2, best.fit));
    }

    // On still water, or a slow river: out from a shore. Lakes are few and small, so still water is looked at first.
    // A village goes out over the water if there's room, or else along the bank.
    // Slow rivers are everywhere, so only some cells are looked at for the Lethmari at all (LETHMARI), which keeps them the rarest nation.
    if (rand() < LETHMARI[size]) {
      const moving = (p: { x: number; y: number }) => { const f = t.flow(p.x, p.y); return Math.hypot(f.x, f.y) > 0.02; };
      const boxes: [Grid, boolean | null][] = size === 'village' ? [[grid, false], [RIVER_VILLAGE, true]] : [[grid, null]];
      const shores = [];
      for (const { p } of water.map(p => ({ p, r: rand() + (moving(p) ? 1 : 0) })).sort((a, b) => a.r - b.r).slice(0, 30)) {
        for (const [g, along] of boxes) { const s = this.shoreFrom(p.x, p.y, g); if (s) shores.push({ ...s, g, river: along ?? s.river }); }
        yield;
      }
      shores.sort((a, b) => a.fit.eased - b.fit.eased);
      for (const s of shores) {
        const r = (s.g.out + s.g.back) / 2 / M + 2;
        if (!inside(s.x, s.y)) continue;
        while (!this.ready(s.x, s.y, r)) yield;
        if (!free(s.x, s.y, r)) continue;
        candidates.push(site('lethmari', s.x, s.y, s.facing, s.fit, s.river));
        break;
      }
    }

    if (!candidates.length) return null;
    const chosen = candidates[Math.floor(rand() * candidates.length)];
    return { ...chosen, families: size === 'homestead' && rand() < 0.5 ? 2 : 1 };
  }

  // Whether a river or lake is near enough to water horses.
  private watered(x: number, y: number): boolean {
    for (let r = 10; r <= RIVER_NEAR; r += 7) {
      const n = Math.round(r * 0.6);
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2, s = this.terrain.sample(x + Math.cos(a) * r, y + Math.sin(a) * r);
        if (s.wet > 0.3 && s.elev > 0.41) return true;
      }
    }
    return false;
  }

  // From a point out on the water, the nearest shore, and whether there's
  // room off it: open water out in front and either side, deep enough out
  // where the houses stand, all at one level and hardly moving, and land
  // behind a little above it, as in a plan (villagePlan.ts `BANK`). The
  // site's middle is on the shore, facing the land.
  private shoreFrom(wx: number, wy: number, grid: Grid) {
    const t = this.terrain;
    let near = Infinity, dir = 0;
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, ux = Math.cos(a), uy = Math.sin(a);
      for (let d = 0.5; d < Math.min(near, 30); d += 0.5) if (t.sample(wx + ux * d, wy + uy * d).wet < -0.05) { near = d; dir = a; break; }
    }
    if (near === Infinity) return null;
    // Square to the shore: the way the water falls away from it.
    const sx = wx + Math.cos(dir) * near, sy = wy + Math.sin(dir) * near, e = 2;
    const gx = t.sample(sx + e, sy).wet - t.sample(sx - e, sy).wet, gy = t.sample(sx, sy + e).wet - t.sample(sx, sy - e).wet;
    if (Math.hypot(gx, gy) < 1e-4) return null;
    const lx = -gx / Math.hypot(gx, gy), ly = -gy / Math.hypot(gx, gy); // towards the land
    const at = (u: number, v: number) => t.sample(sx - (lx * u + ly * v) / M, sy - (ly * u - lx * v) / M); // u metres out, v across
    const level = at(grid.deep, 0).waterLevel;
    // The banks shelve gently, so the first few metres may be shallow or dry, as in a plan.
    for (const u of steps(Math.min(12, grid.deep), grid.out)) for (const v of steps(-grid.across, grid.across)) {
      const s = at(u, v);
      if (s.wet < (u >= grid.deep ? grid.deepWet ?? 0.45 : 0) || s.elev < 0.41 || Math.abs(s.waterLevel - level) > 0.5) return null;
    }
    let fall = 0, moving = 0;
    for (const u of [grid.deep, grid.out]) {
      const f = t.flow(sx - lx * u / M, sy - ly * u / M);
      fall = Math.max(fall, f.fall); moving = Math.max(moving, Math.hypot(f.x, f.y));
    }
    if (fall > 0.05) return null;
    let eased = 0;
    for (const u of steps(6, grid.back)) for (const v of steps(-grid.across * 0.6, grid.across * 0.6)) {
      const s = at(-u, v);
      if (s.wet > -0.05) return null;
      eased = Math.max(eased, Math.abs(s.height - level - BANK));
    }
    if (eased > grid.eased) return null;
    return { x: sx, y: sy, facing: Math.atan2(lx, ly), fit: { level, eased, wettest: 1, beyond: 0 }, river: moving > 0.05 };
  }
}

// From a to b, every 6 metres or a little less, ends and all.
function steps(a: number, b: number) {
  const n = Math.ceil((b - a) / 6);
  return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
}
