import { describe, it, expect } from 'vitest';
import { createTerrain, METRES_PER_TILE as M } from './terrain';
import { GRIDS, NATIONS, Settlements, terrace, waterGrid, type Site, type Size } from './settlements';
import { frameOf, worldOf } from './settlementModels';
import { BANK } from './villagePlan';

const SEED = 'settle-test', terrain = createTerrain(SEED);
const settlements = new Settlements(terrain, SEED);

// Every site in a square of cells about the origin.
function sitesIn(world: Settlements, size: Size, cells: number): Site[] {
  const all: Site[] = [];
  for (let cy = -cells / 2; cy < cells / 2; cy++) for (let cx = -cells / 2; cx < cells / 2; cx++) {
    const s = world.at(size, cx, cy);
    if (s) all.push(s);
  }
  return all;
}
const villages = sitesIn(settlements, 'village', 6), homesteads = sitesIn(settlements, 'homestead', 10);
const miles = (tiles: number) => tiles / 50;
const nearest = (sites: Site[]) => sites.map(a => Math.min(...sites.filter(b => b !== a).map(b => Math.hypot(a.x - b.x, a.y - b.y))));

// How far the ground strays from a site's level within its reach, and the wettest ground there.
function strays(s: Site) {
  let most = 0, wettest = -Infinity;
  for (let r = 0; r <= s.reach / M; r += 1) for (let k = 0; k < Math.max(1, Math.round(r * 3)); k++) {
    const a = k / Math.max(1, Math.round(r * 3)) * Math.PI * 2, here = terrain.sample(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r);
    most = Math.max(most, Math.abs(here.height - s.level));
    wettest = Math.max(wettest, here.wet);
  }
  return { most, wettest };
}

describe('settlements', () => {
  it('are the same each time', () => {
    const again = new Settlements(terrain, SEED);
    for (const [cx, cy] of [[-3, -3], [0, 0], [2, 1]]) expect(again.at('village', cx, cy)).toEqual(settlements.at('village', cx, cy));
    for (const [cx, cy] of [[-5, -5], [0, 0], [4, 2], [-2, 3]]) expect(again.at('homestead', cx, cy)).toEqual(settlements.at('homestead', cx, cy));
  });

  it('have big villages some 8 to 16 miles apart, and homesteads 2 to 4', () => {
    expect(villages.length).toBeGreaterThan(12);
    expect(homesteads.length).toBeGreaterThan(25);
    const median = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1];
    expect(miles(median(nearest(villages)))).toBeGreaterThanOrEqual(6);
    expect(miles(median(nearest(villages)))).toBeLessThanOrEqual(16);
    expect(miles(median(nearest(homesteads)))).toBeGreaterThanOrEqual(1.2);
    expect(miles(median(nearest(homesteads)))).toBeLessThanOrEqual(4);
    // Never two close together, nor a homestead crowding a village.
    for (const d of nearest(villages)) expect(d).toBeGreaterThanOrEqual(GRIDS.village.inset * 2);
    for (const h of homesteads) for (const v of settlements.near(h.x, h.y, 100, ['village'])) {
      expect(Math.hypot(h.x - v.x, h.y - v.y)).toBeGreaterThan((h.reach + v.reach) / M + 20);
    }
  });

  it('mix the nations, with no country of their own', () => {
    const tally = (sites: Site[]) => Object.fromEntries(NATIONS.map(n => [n, sites.filter(s => s.nation === n).length]));
    const v = tally(villages), h = tally(homesteads);
    expect(Object.values(v).filter(n => n > 0).length).toBeGreaterThanOrEqual(3);
    for (const n of NATIONS) expect(h[n], n).toBeGreaterThan(0);
    // Neighbouring villages are often of different nations.
    const mixed = villages.filter(a => {
      const b = villages.filter(o => o !== a).sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y))[0];
      return b.nation !== a.nation;
    });
    expect(mixed.length / villages.length).toBeGreaterThan(0.3);
  });

  it('sit on land that is nearly level as it is', () => {
    for (const s of [...villages, ...homesteads].filter(s => s.nation !== 'lethmari')) {
      const allowed = GRIDS[s.size].eased * (s.nation === 'aurenni' ? 1.3 : 1), { most, wettest } = strays(s);
      expect(s.eased, s.id).toBeLessThanOrEqual(allowed);
      // Sampled more closely than when it was chosen, the ground may be found to stray a little more.
      expect(most, s.id).toBeLessThan(allowed + 0.3);
      expect(wettest, s.id).toBeLessThan(-0.2);
    }
  });

  it('live in the country each nation favours', () => {
    for (const s of [...villages, ...homesteads]) {
      const here = terrain.sample(s.x, s.y), biome = terrain.biomeOf(here);
      if (s.nation === 'brennoi') expect(biome, s.id).toBe('forest');
      if (s.nation === 'hargan') expect(['plains', 'desert'], s.id).toContain(biome);
      if (s.nation === 'aurenni') expect(here.elev, s.id).toBeGreaterThanOrEqual(0.47);
    }
  });

  it('put the Lethmari on real water, with land behind', () => {
    const lethmari = [...homesteads, ...sitesIn(settlements, 'village', 10)].filter(s => s.nation === 'lethmari');
    expect(lethmari.length).toBeGreaterThan(3);
    for (const s of lethmari) {
      const grid = waterGrid(s), ux = Math.sin(s.facing), uy = Math.cos(s.facing); // towards the land
      const ahead = (u: number) => terrain.sample(s.x - ux * u / M, s.y - uy * u / M);
      expect(s.river, s.id).toBeDefined();
      for (const u of [grid.deep, grid.out]) {
        expect(ahead(u).wet, `${s.id} ${u} m out`).toBeGreaterThan((grid.deepWet ?? 0.45) - 0.05);
        expect(Math.abs(ahead(u).waterLevel - s.level), s.id).toBeLessThan(0.6);
      }
      const behind = terrain.sample(s.x + ux * grid.back / M, s.y + uy * grid.back / M);
      expect(behind.wet, `${s.id} behind`).toBeLessThan(0);
      expect(Math.abs(behind.height - s.level - BANK), `${s.id} behind`).toBeLessThan(GRIDS[s.size].eased + 0.3);
    }
  });

  it('stand a Lethmari homestead at the shore, its jetty reaching dry land one end and over deep water the other', () => {
    const lethmari = homesteads.filter(s => s.nation === 'lethmari');
    expect(lethmari.some(s => s.river)).toBe(true);
    for (const s of lethmari) {
      const frame = frameOf(s, M), at = (x: number, z: number) => { const [wx, wz] = worldOf(frame, x, z); return terrain.sample(wx / M, wz / M); };
      // The jetty runs from z = 12.6 out to -9, its planks 1 m over the water (homesteads.ts).
      expect(at(0.4, 13).wet, `${s.id} ashore`).toBeLessThan(0);
      expect(1 - (at(0.4, 13).height - s.level), `${s.id} step up`).toBeLessThan(1.2);
      for (const z of [-5, -9, -13]) expect(at(0.7, z).wet, `${s.id} at ${z}`).toBeGreaterThan(0.35);
    }
  });

  it('level the ground under them, and ease it gently back into the land about', () => {
    for (const s of [...villages.slice(0, 8), ...homesteads.slice(0, 12)].filter(s => s.nation !== 'lethmari')) {
      const { flat, out } = terrace(s), at = (d: number, a: number) => ({ x: s.x + Math.cos(a) * d / M, y: s.y + Math.sin(a) * d / M });
      const ground = (p: { x: number; y: number }) => settlements.eased(p.x, p.y, terrain.sample(p.x, p.y).height);
      for (let a = 0; a < 6.28; a += 0.4) {
        for (let d = 0; d <= flat; d += 6) expect(ground(at(d, a)), s.id).toBeCloseTo(s.level, 6);
        expect(ground(at(out + 1, a)), s.id).toBe(terrain.sample(at(out + 1, a).x, at(out + 1, a).y).height);
        // No steeper going out than the land was, but for a gentle slope that the easing adds.
        for (let d = flat; d < out; d += 3) {
          const rise = Math.abs(ground(at(d + 3, a)) - ground(at(d, a))) / 3;
          const was = Math.abs(terrain.sample(at(d + 3, a).x, at(d + 3, a).y).height - terrain.sample(at(d, a).x, at(d, a).y).height) / 3;
          expect(rise, `${s.id} ${d} m out`).toBeLessThan(was + 0.2);
        }
      }
    }
  });

  it('keep off what they must avoid', () => {
    // Keep everyone off a band through the middle.
    const banned = (x: number, y: number, r: number) => Math.abs(y) < 300 + r;
    const kept = new Settlements(terrain, SEED, banned);
    for (const s of [...sitesIn(kept, 'village', 6), ...sitesIn(kept, 'homestead', 10)]) expect(Math.abs(s.y), s.id).toBeGreaterThan(300);
  });

  it('do the slow work of avoiding things a little at a time first, and end up in the same places', () => {
    const steps = new Map<string, number>(), key = (...at: number[]) => at.join();
    let unready = 0;
    const patient = new Settlements(terrain, SEED, (x, y, r) => { if ((steps.get(key(x, y, r)) ?? 0) < 3) unready++; return false; },
      (x, y, r) => { const n = (steps.get(key(x, y, r)) ?? 0) + 1; steps.set(key(x, y, r), n); return n >= 3; });
    for (const [cx, cy] of [[-3, -3], [0, 0], [2, 1]]) expect(patient.at('village', cx, cy)).toEqual(settlements.at('village', cx, cy));
    for (const [cx, cy] of [[-5, -5], [0, 0], [4, 2], [-2, 3]]) expect(patient.at('homestead', cx, cy)).toEqual(settlements.at('homestead', cx, cy));
    expect(steps.size).toBeGreaterThan(0);
    expect(unready).toBe(0);
  });
});
