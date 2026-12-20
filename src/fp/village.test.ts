import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { AurenniVillage } from './aurenniVillage';
import { HarganVillage } from './harganVillage';
import { TRADES, everything, planBrennoi, within, type BrennoiPlan } from './brennoiPlan';
import { BrennoiVillage } from './brennoiVillage';
import { AurenniHomestead, BrennoiHomestead, HarganHomestead, LethmariHomestead } from './homesteads';
import { LethmariVillage } from './lethmariVillage';
import { fromPath, type Village } from './village';
import type { Waterside } from './waterside';

// Smoke's puffs are painted on a canvas, which there isn't one of here.
beforeAll(() => {
  const context = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  (globalThis as { document?: unknown }).document ??= { createElement: () => ({ getContext: () => context }) };
});

const material = new THREE.MeshBasicMaterial();
const PLACES: Record<string, () => Village> = {
  'the Aurenni village': () => new AurenniVillage(material),
  'the Hargan village': () => new HarganVillage(material),
  'two Aurenni families’ home': () => new AurenniHomestead(material, 2),
  'one Aurenni family’s home': () => new AurenniHomestead(material, 1),
  'two Hargan families’ home': () => new HarganHomestead(material, 2),
  'one Hargan family’s home': () => new HarganHomestead(material, 1),
  'the Lethmari village': () => new LethmariVillage(material),
  'two Lethmari families’ home': () => new LethmariHomestead(material, 2),
  'one Lethmari family’s home': () => new LethmariHomestead(material, 1),
  ...Object.fromEntries(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'].map(seed => [`Brennoi village ${seed}`, () => new BrennoiVillage(material, seed)])),
  'two Brennoi families’ home': () => new BrennoiHomestead(material, 2),
  'one Brennoi family’s home': () => new BrennoiHomestead(material, 1),
};

// Walks in short steps towards each point in turn, climbing what can be climbed, and says where it ends up.
function stroll(village: Village, from: [number, number], points: [number, number][]) {
  let [x, z] = from, y = 0;
  for (const [tx, tz] of points) {
    while (Math.hypot(tx - x, tz - z) > 0.06) {
      const far = Math.hypot(tx - x, tz - z), nx = x + (tx - x) / far * 0.05, nz = z + (tz - z) / far * 0.05;
      if (village.solids.blocked(nx, nz, y)) return { x, y, z };
      x = nx; z = nz; y = Math.max(village.groundAt(x, z), village.solids.floorAt(x, z, y) ?? 0);
    }
  }
  return { x, y, z };
}

// Seeds that between them have every layout, way in, bell-frame and trade, with and without a loft.
const BRENNOI = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];

describe('Brennoi villages', () => {
  it('come in every sort there is', () => {
    const plans = BRENNOI.map(planBrennoi), sorts = (of: (p: BrennoiPlan) => unknown[]) => new Set(plans.flatMap(of)).size;
    expect(sorts(p => [p.layout])).toBe(3);
    expect(sorts(p => [p.way])).toBe(3);
    expect(sorts(p => [p.frame])).toBe(4);
    expect(sorts(p => [p.oak.loft])).toBe(2);
    expect(sorts(p => p.trades.map(t => t.kind))).toBe(Object.keys(TRADES).length);
    expect(sorts(p => [p.houses.length])).toBeGreaterThan(3);
  });

  it('are the same for the same seed', () => {
    expect(JSON.stringify(planBrennoi('7'))).toBe(JSON.stringify(planBrennoi('7')));
  });

  it('can be laid out from any seed, with nothing on top of anything else or across a path', () => {
    for (let i = 0; i < 150; i++) {
      const p = planBrennoi(`any ${i}`), things = everything(p);
      expect(p.houses.length).toBeGreaterThanOrEqual(4);
      expect(p.trades.length).toBeGreaterThanOrEqual(2);
      things.forEach((a, k) => things.slice(k + 1).forEach(b => {
        if ((a === p.oak && b === p.swing)) return; // it hangs from it
        expect(Math.hypot(a.x - b.x, a.z - b.z), `seed ${i}`).toBeGreaterThan(a.walk + b.walk);
      }));
      for (const s of things) for (const path of p.paths) expect(fromPath(s.x, s.z, path), `seed ${i}`).toBeGreaterThan(s.walk - 0.8);
      for (const h of [p.chief, ...p.houses]) expect(fromPath(h.x, h.z, [within(p.gate, 0, -6), within(p.gate, 0, -20)]), `a house blocks the way in, seed ${i}`).toBeGreaterThan(4.5);
    }
  }, 30000);

  it.each(BRENNOI)('can be walked into and all round: %s', seed => {
    const village = new BrennoiVillage(material, seed), { paths } = village.plan;
    for (const path of paths) {
      const points = path.map(({ x, z }): [number, number] => [x, z]), end = points[points.length - 1], at = stroll(village, points[0], points.slice(1));
      expect(Math.hypot(at.x - end[0], at.z - end[1]), `stopped at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`).toBeLessThan(0.1);
    }
  });

  it('have a stair up the oak that you can climb to the loft, if there is one', () => {
    for (const seed of BRENNOI) {
      const village = new BrennoiVillage(material, seed), { oak } = village.plan;
      if (!oak.loft) continue;
      const round = (a: number, r: number): [number, number] => { const { x, z } = within(oak, Math.sin(a) * r, Math.cos(a) * r); return [x, z]; };
      expect(stroll(village, round(0.6, 6), Array.from({ length: 60 }, (_, i) => round(0.8 + i * 0.1, 3))).y, seed).toBeCloseTo(7.4);
    }
  }, 30000); // it builds a dozen villages
});

describe.each(Object.keys(PLACES))('%s', name => {
  it('has nobody standing or walking inside anything, all day', () => {
    const village = PLACES[name]();
    const stuck = new Set<string>();
    for (let t = 0; t < 120; t += 0.1) {
      village.update(0.1, t, 1, null);
      for (const { person, role } of village.people) {
        const { x, y, z } = person.position;
        // Sitters are up against their seats.
        if (person.act !== 'sit' && village.solids.blocked(x, z, y)) stuck.add(`${role} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
      for (const { beast } of village.riders) {
        const { x, y, z } = beast.group.position;
        if (village.solids.blocked(x, z, y)) stuck.add(`a rider at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
    }
    expect([...stuck]).toEqual([]);
  });
});

describe.each(Object.keys(PLACES).filter(n => n.includes('Lethmari')))('%s, on the water', name => {
  it('keeps everyone’s feet dry, and boats clear of decks, the bottom and each other', () => {
    const village = PLACES[name]() as Waterside, wrong = new Set<string>();
    for (let t = 0; t < 400; t += 0.2) {
      village.update(0.2, t, 1, null);
      for (const { person, role } of village.people) if (person.act !== 'sit' && person.position.y < 0.3) wrong.add(`${role} in the water at ${person.position.x.toFixed(1)}, ${person.position.z.toFixed(1)}`);
      village.boats.forEach((o, i) => {
        const { x, z } = o.group.position, a = o.group.rotation.y, where = `${i} at ${x.toFixed(0)}, ${z.toFixed(0)}`;
        for (const along of [-2, 0, 2]) {
          const px = x + Math.sin(a) * along, pz = z + Math.cos(a) * along;
          if (village.solids.blocked(px, pz, 0)) wrong.add(`boat ${where} under a deck`);
          if (village.groundAt(px, pz) > -0.35) wrong.add(`boat ${where} aground`);
        }
        village.boats.slice(i + 1).forEach(p => { if (Math.hypot(p.group.position.x - x, p.group.position.z - z) < 2) wrong.add(`boat ${where} struck another`); });
      });
    }
    expect([...wrong]).toEqual([]);
  });
});

describe('a homestead', () => {
  it('is small enough to fit where a village wouldn’t', () => {
    for (const [name, build] of Object.entries(PLACES)) {
      const reach = Math.max(...build().people.map(v => Math.hypot(v.home.x, v.home.z)));
      if (name.includes('village')) expect(reach, name).toBeGreaterThan(25); else expect(reach, name).toBeLessThan(16);
    }
  }, 30000); // it builds every place there is
});

describe('the Hargan village', () => {
  let village: Village;
  beforeAll(() => { village = new HarganVillage(material); });

  it.each(['the Hargan village', 'two Hargan families’ home'])('keeps riders going round, and off people on foot: %s', name => {
    const village = PLACES[name]();
    const visited = village.riders.map(() => new Set<number>());
    let nearest = Infinity;
    for (let t = 0; t < 120; t += 0.1) {
      village.update(0.1, t, 1, null);
      village.riders.forEach((r, i) => {
        visited[i].add(r.next);
        const { x, z } = r.beast.group.position;
        for (const { person } of village.people) nearest = Math.min(nearest, Math.hypot(person.position.x - x, person.position.z - z));
      });
    }
    village.riders.forEach((r, i) => expect(visited[i].size).toBe(r.route.length));
    expect(nearest).toBeGreaterThan(0.9);
  });

  it('has riders pull up for you, and go on when you move', () => {
    const { beast } = village.riders[0], { position, rotation } = beast.group;
    const you = new THREE.Vector3(position.x + Math.sin(rotation.y) * 4, 1.6, position.z + Math.cos(rotation.y) * 4);
    for (let t = 0; t < 6; t += 0.1) village.update(0.1, t, 1, you);
    expect(beast.m.speed).toBeLessThan(0.1);
    expect(Math.hypot(position.x - you.x, position.z - you.z)).toBeGreaterThan(1.5);
    for (let t = 0; t < 6; t += 0.1) village.update(0.1, t, 1, null);
    expect(beast.m.speed).toBeGreaterThan(2);
  });
});
