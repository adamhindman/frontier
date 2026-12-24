import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { TRADES as AURENNI_TRADES, everything as aurenniThings, fromPodium, groundOf, planAurenni, stepsFoot, type AurenniPlan } from './aurenniPlan';
import { AurenniVillage } from './aurenniVillage';
import { HarganVillage } from './harganVillage';
import { TRADES, everything, planBrennoi, within, type BrennoiPlan } from './brennoiPlan';
import { TRADES as HARGAN_TRADES, everything as harganThings, planHargan, type HarganPlan } from './harganPlan';
import { BrennoiVillage } from './brennoiVillage';
import { AurenniHomestead, BrennoiHomestead, HarganHomestead, LethmariHomestead } from './homesteads';
import { TRADES as LETHMARI_TRADES, RIVER, fromBox, gap, planLethmari, type LethmariPlan } from './lethmariPlan';
import { LethmariVillage } from './lethmariVillage';
import { fromPath, type Village } from './village';
import { HAIRS } from './peoples';
import type { Waterside } from './waterside';

// Smoke's puffs are painted on a canvas, which there isn't one of here.
beforeAll(() => {
  const context = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  (globalThis as { document?: unknown }).document ??= { createElement: () => ({ getContext: () => context }) };
});

const material = new THREE.MeshBasicMaterial();
const PLACES: Record<string, () => Village> = {
  ...Object.fromEntries(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'].map(seed => [`Aurenni village ${seed}`, () => new AurenniVillage(material, seed)])),
  ...Object.fromEntries(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'].map(seed => [`Hargan village ${seed}`, () => new HarganVillage(material, seed)])),
  'two Aurenni families’ home': () => new AurenniHomestead(material, 2),
  'one Aurenni family’s home': () => new AurenniHomestead(material, 1),
  'two Hargan families’ home': () => new HarganHomestead(material, 2),
  'one Hargan family’s home': () => new HarganHomestead(material, 1),
  ...Object.fromEntries(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'].map(seed => [`Lethmari village ${seed}`, () => new LethmariVillage(material, seed)])),
  ...Object.fromEntries(['1', '2', '3', '4', '5', '6'].map(seed => [`Lethmari river village ${seed}`, () => new LethmariVillage(material, seed, true)])),
  'two Lethmari families’ home': () => new LethmariHomestead(material, 2),
  'one Lethmari family’s home': () => new LethmariHomestead(material, 1),
  ...Object.fromEntries(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'].map(seed => [`Brennoi village ${seed}`, () => new BrennoiVillage(material, seed)])),
  'two Brennoi families’ home': () => new BrennoiHomestead(material, 2),
  'one Brennoi family’s home': () => new BrennoiHomestead(material, 1),
};

// Walks in short steps towards each point in turn, climbing what can be climbed, and says where it ends up.
function stroll(village: Village, from: [number, number], points: [number, number][]) {
  let [x, z] = from, y = village.groundAt(x, z);
  for (const [tx, tz] of points) {
    while (Math.hypot(tx - x, tz - z) > 0.06) {
      const far = Math.hypot(tx - x, tz - z), nx = x + (tx - x) / far * 0.05, nz = z + (tz - z) / far * 0.05;
      if (village.solids.blocked(nx, nz, y)) return { x, y, z };
      x = nx; z = nz; y = Math.max(village.groundAt(x, z), village.solids.floorAt(x, z, y) ?? 0);
    }
  }
  return { x, y, z };
}

// Seeds that between them have every layout, way in, lamp and trade.
const AURENNI = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];

describe('Aurenni villages', () => {
  it('come in every sort there is', () => {
    const plans = AURENNI.map(planAurenni), sorts = (of: (p: AurenniPlan) => unknown[]) => new Set(plans.flatMap(of)).size;
    expect(sorts(p => [p.layout])).toBe(3);
    expect(sorts(p => [p.way])).toBe(3);
    expect(sorts(p => [p.holder])).toBe(3);
    expect(sorts(p => p.trades.map(t => t.kind))).toBe(Object.keys(AURENNI_TRADES).length);
    expect(sorts(p => [p.houses.length])).toBeGreaterThan(3);
  });

  it('are the same for the same seed', () => {
    expect(JSON.stringify(planAurenni('7'))).toBe(JSON.stringify(planAurenni('7')));
  });

  it('can be laid out from any seed, with nothing on top of anything else, across a path or on the podium', () => {
    for (let i = 0; i < 150; i++) {
      const p = planAurenni(`any ${i}`), things = aurenniThings(p), where = `seed ${i}`;
      expect(p.houses.length).toBeGreaterThanOrEqual(4);
      expect(p.trades.length).toBeGreaterThanOrEqual(2);
      things.forEach((a, k) => things.slice(k + 1).forEach(b => expect(Math.hypot(a.x - b.x, a.z - b.z), where).toBeGreaterThan(a.walk + b.walk)));
      for (const s of things) {
        for (const path of p.paths) expect(fromPath(s.x, s.z, path), where).toBeGreaterThan(s.walk - 0.8);
        expect(fromPodium(p.podium, s), `on the podium, ${where}`).toBeGreaterThan(s.walk);
      }
      for (const path of p.paths) for (const { x, z } of path) expect(fromPodium(p.podium, { x, z }), `a path over the podium, ${where}`).toBeGreaterThan(0.5);
      for (const h of p.houses) expect(fromPath(h.x, h.z, [within(p.gate, 0, -6), within(p.gate, 0, -20)]), `a house blocks the way in, ${where}`).toBeGreaterThan(4.5);
    }
  }, 30000);

  it.each(AURENNI)('can be walked into and all round, and up to the chief: %s', seed => {
    const village = new AurenniVillage(material, seed), { paths, podium, chief } = village.plan;
    for (const path of paths) {
      const points = path.map(({ x, z }): [number, number] => [x, z]), end = points[points.length - 1], at = stroll(village, points[0], points.slice(1));
      expect(Math.hypot(at.x - end[0], at.z - end[1]), `stopped at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`).toBeLessThan(0.1);
    }
    const foot = stepsFoot(podium), door = within(chief, 0.9, 5), top = stroll(village, [foot.x, foot.z], [[door.x, door.z]]);
    expect(Math.hypot(top.x - door.x, top.z - door.z)).toBeLessThan(0.1);
    expect(top.y).toBeCloseTo(groundOf(village.plan, door.x, door.z));
    expect(top.y).toBe(podium.h);
    // Out in the world there's only what you bump into to stand on, as the game has it (main.ts: a step up of 0.3 m at most).
    let y = 0;
    for (let k = 0; k <= 200; k++) {
      const t = k / 200, x = foot.x + (door.x - foot.x) * t, z = foot.z + (door.z - foot.z) * t;
      const floor = village.solids.floorAt(x, z, y + 0.3) ?? 0;
      expect(village.solids.blocked(x, z, y), `stopped at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(false);
      y = Math.max(0, floor);
    }
    expect(y).toBeCloseTo(podium.h);
    // Its walls stand on the ground, a parapet's height above the top: they keep you from walking off, but no more.
    const wall = within(podium, podium.w / 2, 0);
    expect(village.solids.blocked(wall.x, wall.z, podium.h)).toBe(true);
    expect(village.solids.blocked(wall.x, wall.z, podium.h + 0.2)).toBe(false);
  });
});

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

// Seeds that between them have every shape of street, start to it, cover for the raft's table and trade, with and without an arch.
const LETHMARI = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];

describe('Lethmari villages', () => {
  it('come in every sort there is', () => {
    const plans = LETHMARI.map(seed => planLethmari(seed)), sorts = (of: (p: LethmariPlan) => unknown[]) => new Set(plans.flatMap(of)).size;
    expect(sorts(p => [p.layout])).toBe(3);
    expect(sorts(p => [p.way])).toBe(3);
    expect(sorts(p => [p.cover])).toBe(3);
    expect(sorts(p => [p.arch === null])).toBe(2);
    expect(sorts(p => p.trades.map(t => t.kind))).toBe(Object.keys(LETHMARI_TRADES).length);
    expect(sorts(p => [p.huts.length])).toBeGreaterThan(3);
  });

  it('are the same for the same seed', () => {
    expect(JSON.stringify(planLethmari('7'))).toBe(JSON.stringify(planLethmari('7')));
  });

  it('along a river, keep near the bank, with every sort but a straight street, and no arch out in the stream', () => {
    const plans = LETHMARI.map(seed => planLethmari(seed, true));
    expect(new Set(plans.map(p => p.layout))).toEqual(new Set(['bent', 'forked']));
    expect(new Set(plans.map(p => p.way)).size).toBe(3);
    for (const p of plans) {
      expect(p.lake.kind).toBe('river');
      expect(p.arch).toBeNull();
      // Everything afloat, and the boats, between the near bank and the far one, as the world's rivers are wide (settlements.ts).
      for (const at of [...p.circuit, ...p.pieces.filter(s => s !== p.shore).flatMap(s => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => within(s, u * s.w / 2, v * s.d / 2)))]) {
        expect(at.z).toBeGreaterThan(RIVER.bank - 38);
        expect(Math.abs(at.x)).toBeLessThan(62);
      }
    }
  });

  it('can be laid out from any seed, with nothing on top of anything else, and the boats clear of it all', () => {
    for (let i = 0; i < 150; i++) {
      const p = planLethmari(`any ${i}`, i % 3 === 0), where = `seed ${i}`, joined = new Set(p.touching.map(([a, b]) => `${Math.min(a, b)} ${Math.max(a, b)}`));
      expect(p.huts.length).toBeGreaterThanOrEqual(4);
      expect(p.trades.length).toBeGreaterThanOrEqual(2);
      p.pieces.forEach((a, k) => p.pieces.forEach((b, j) => { if (j > k && !joined.has(`${k} ${j}`)) expect(gap(a, b), where).toBeGreaterThan(0.5); }));
      const afloat = p.pieces.filter(s => s !== p.shore && s !== p.rack && !p.trades.some(t => t === s && !t.entry));
      for (const at of p.circuit) for (const s of afloat) expect(fromBox(s, at), `boats too near, ${where}`).toBeGreaterThan(3.5);
      for (const loop of [p.learning ?? [], ...p.pools]) for (const at of loop) for (const s of afloat) expect(fromBox(s, at), `ducks or the learner too near, ${where}`).toBeGreaterThan(1.5);
    }
  }, 30000);

  it.each([...LETHMARI.map(seed => [seed, false] as const), ...['1', '2', '3'].map(seed => [seed, true] as const)])('can be walked into and all round, dry-shod: %s (along a river: %s)', (seed, river) => {
    const village = new LethmariVillage(material, seed, river), { paths } = village.plan;
    for (const path of paths) {
      const points = path.map(({ x, z }): [number, number] => [x, z]), end = points[points.length - 1], at = stroll(village, points[0], points.slice(1));
      expect(Math.hypot(at.x - end[0], at.z - end[1]), `stopped at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`).toBeLessThan(0.1);
      for (let i = 0; i + 1 < points.length; i++) for (let t = 0; t <= 1; t += 0.1) {
        const x = points[i][0] + (points[i + 1][0] - points[i][0]) * t, z = points[i][1] + (points[i + 1][1] - points[i][1]) * t;
        expect(village.groundAt(x, z), `wet at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeGreaterThan(0.3);
      }
    }
  });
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

// Seeds that between them have every layout, way in, stand for the horn and trade, with and without a statue.
const HARGAN = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];

describe('Hargan villages', () => {
  it('come in every sort there is', () => {
    const plans = HARGAN.map(planHargan), sorts = (of: (p: HarganPlan) => unknown[]) => new Set(plans.flatMap(of)).size;
    expect(sorts(p => [p.layout])).toBe(3);
    expect(sorts(p => [p.way])).toBe(3);
    expect(sorts(p => [p.stand])).toBe(3);
    expect(sorts(p => [p.statue === null])).toBe(2);
    expect(sorts(p => p.trades.map(t => t.kind))).toBe(Object.keys(HARGAN_TRADES).length);
    expect(sorts(p => [p.carts.length])).toBeGreaterThan(3);
  });

  it('are the same for the same seed', () => {
    expect(JSON.stringify(planHargan('7'))).toBe(JSON.stringify(planHargan('7')));
  });

  it('can be laid out from any seed, with nothing on top of anything else or across a path, and the riders clear of it all', () => {
    for (let i = 0; i < 150; i++) {
      const p = planHargan(`any ${i}`), things = harganThings(p), where = `seed ${i}`;
      expect(p.carts.length).toBeGreaterThanOrEqual(4);
      expect(p.trades.length).toBeGreaterThanOrEqual(2);
      things.forEach((a, k) => things.slice(k + 1).forEach(b => {
        if (a === p.chief && b === p.back) return; // the hall's shafts
        expect(Math.hypot(a.x - b.x, a.z - b.z), where).toBeGreaterThan(a.walk + b.walk);
      }));
      const walked = [p.paths[0].slice(4), ...p.paths.slice(1)];
      for (const s of things) for (const path of p.paths) expect(fromPath(s.x, s.z, path), where).toBeGreaterThan(s.walk - 0.8);
      for (const h of [p.chief, ...p.carts]) expect(fromPath(h.x, h.z, [within(p.gate, 0, -6), within(p.gate, 0, -20)]), `a cart blocks the way in, ${where}`).toBeGreaterThan(4.5);
      for (const s of things) expect(fromPath(s.x, s.z, p.circuit, true), `riders too near, ${where}`).toBeGreaterThan(s.walk + 2.5);
      for (const path of walked) for (const { x, z } of path) expect(fromPath(x, z, p.circuit, true), `a path too near the riders, ${where}`).toBeGreaterThan(2.5);
    }
  }, 30000);

  it.each(HARGAN)('can be walked into and all round: %s', seed => {
    const village = new HarganVillage(material, seed), { paths } = village.plan;
    for (const path of paths) {
      const points = path.map(({ x, z }): [number, number] => [x, z]), end = points[points.length - 1], at = stroll(village, points[0], points.slice(1));
      expect(Math.hypot(at.x - end[0], at.z - end[1]), `stopped at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`).toBeLessThan(0.1);
    }
  });
});

describe('Hargan riders', () => {
  let village: Village;
  beforeAll(() => { village = new HarganVillage(material, '1'); });

  it.each([...HARGAN.slice(0, 6).map(seed => `Hargan village ${seed}`), 'two Hargan families’ home'])('keep going round, and off people on foot: %s', name => {
    const village = PLACES[name]();
    const visited = village.riders.map(() => new Set<number>());
    let nearest = Infinity;
    for (let t = 0; t < 160; t += 0.1) { // long enough to go all the way round the biggest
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

  it('pull up for you, and go on when you move', () => {
    const { beast } = village.riders[0], { position, rotation } = beast.group;
    const you = new THREE.Vector3(position.x + Math.sin(rotation.y) * 4, 1.6, position.z + Math.cos(rotation.y) * 4);
    for (let t = 0; t < 6; t += 0.1) village.update(0.1, t, 1, you);
    expect(beast.m.speed).toBeLessThan(0.1);
    expect(Math.hypot(position.x - you.x, position.z - you.z)).toBeGreaterThan(1.5);
    for (let t = 0; t < 6; t += 0.1) village.update(0.1, t, 1, null);
    expect(beast.m.speed).toBeGreaterThan(2);
  });
});

describe('a trader’s blanket', () => {
  const stalls: [string, () => Village][] = [
    ['Aurenni', () => new AurenniVillage(material, '3')], ['Hargan', () => new HarganVillage(material, '3')],
    ['Brennoi', () => new BrennoiVillage(material, '3')], ['Lethmari', () => new LethmariVillage(material, '3')],
  ];

  it.each(stalls)('an %s trader’s goods lie on the blanket, within reach of the trader', (_, make) => {
    const village = make(), lots = village.laidOut, trader = village.trader!;
    expect(lots.length).toBeGreaterThan(3);
    expect(trader).toBeDefined();
    for (const { at } of lots) {
      const under = village.solids.floorAt(at.x, at.z, at.y + 0.3) ?? village.groundAt(at.x, at.z);
      expect(Math.abs(at.y - under - 0.08)).toBeLessThan(0.12); // on the blanket, which lies on what's under it
      expect(Math.hypot(at.x - trader.person.position.x, at.z - trader.person.position.z)).toBeLessThan(3);
    }
  });

  it.each(stalls)('looking down on an %s lot finds it, and once it’s sold, nothing there', (_, make) => {
    const village = make(), down = new THREE.Vector3(0, -1, 0);
    for (const { ware, at } of village.laidOut) expect(village.wareOn(at.clone().setY(at.y + 1.6), down, 4)?.ware.item).toBe(ware.item);
    const coat = village.laidOut.find(l => l.ware.item === 'hat') ?? village.laidOut[0], eye = coat.at.clone().setY(coat.at.y + 1.6);
    expect(village.wareOn(eye, down, 1)).toBeNull(); // out of reach
    const before = village.left(coat.ware.item);
    while (village.sell(coat.ware.item));
    expect(before).toBeGreaterThan(0);
    expect(village.left(coat.ware.item)).toBe(0);
    expect(village.wareOn(eye, down, 4)?.ware.item).not.toBe(coat.ware.item);
  });
});

describe('someone you speak to', () => {
  // Someone walking a route, and a ray from 3 m in front of them at eye height, looking at their chest.
  const walker = (village: Village) => {
    for (let t = 0; t < 3; t += 0.1) village.update(0.1, t, 1, null); // under way
    const v = village.people.find(p => p.route && p.person.act === 'walk')!, { position: p, rotation } = v.person;
    const eye = new THREE.Vector3(p.x + Math.sin(rotation.y) * 3, p.y + 1.6, p.z + Math.cos(rotation.y) * 3);
    return { v, eye, dir: new THREE.Vector3(p.x, p.y + 1.2, p.z).sub(eye).normalize() };
  };

  it('is the one you point at, and nobody when you point past them', () => {
    const village = new AurenniVillage(material, '1'), { v, eye, dir } = walker(village);
    expect(village.villagerOn(eye, dir, 4)?.villager).toBe(v);
    expect(village.villagerOn(eye, dir, 2)).toBeNull();
    const past = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(0.6).add(dir).normalize();
    expect(village.villagerOn(eye, past, 4)?.villager).not.toBe(v);
  });

  it('stops, turns to you, and goes on their way when you leave', () => {
    const village = new AurenniVillage(material, '1'), { v, eye } = walker(village), { position: p } = v.person;
    village.attend(v);
    const at = p.clone();
    for (let t = 0; t < 3; t += 0.1) village.update(0.1, t, 1, eye);
    expect(p.distanceTo(at)).toBeLessThan(0.01);
    const facing = Math.atan2(eye.x - p.x, eye.z - p.z) - v.person.rotation.y;
    expect(Math.cos(facing)).toBeGreaterThan(0.95);
    expect(v.person.act).toBe('talk');
    const away = eye.clone().add(new THREE.Vector3(eye.x - p.x, 0, eye.z - p.z).normalize().multiplyScalar(5));
    for (let t = 0; t < 3; t += 0.1) village.update(0.1, t, 1, away);
    expect(v.heeding).toBe(0);
    expect(p.distanceTo(at)).toBeGreaterThan(0.5);
  });

  it('once shot, goes down, stays down, and pays you no heed', () => {
    const village = new AurenniVillage(material, '1'), { v, eye } = walker(village), { position: p } = v.person;
    village.wound(v);
    const at = p.clone();
    village.attend(v);
    for (let t = 0; t < 5; t += 0.1) village.update(0.1, t, 1, eye);
    expect(v.person.act).toBe('hurt');
    expect(v.heeding).toBe(0);
    expect(p.distanceTo(at)).toBeLessThan(0.01);
  });

  it('is passed close by a shot that misses them, and not by one wide of them', () => {
    const village = new AurenniVillage(material, '1'), { v, eye, dir } = walker(village);
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
    const close = dir.clone().multiplyScalar(3).addScaledVector(side, 0.9).normalize(), wide = dir.clone().multiplyScalar(3).addScaledVector(side, 3).normalize();
    expect(village.villagerOn(eye, close, 50)?.villager).not.toBe(v);
    expect(village.passedBy(eye, close, 50, 1.5).map(p => p.villager)).toContain(v);
    expect(village.passedBy(eye, wide, 50, 1.5).map(p => p.villager)).not.toContain(v);
    expect(village.passedBy(eye, close, 1, 1.5).map(p => p.villager)).not.toContain(v); // the ball stopped short of them
  });
});

describe('a village’s chief', () => {
  it.each([
    ['Aurenni', () => new AurenniVillage(material, '3')], ['Hargan', () => new HarganVillage(material, '3')],
    ['Brennoi', () => new BrennoiVillage(material, '3')], ['Lethmari', () => new LethmariVillage(material, '3')],
  ] as [string, () => Village][])('is found in an %s village', (_, make) => {
    expect(make().chief?.person.who.role).toBe('chief');
  });
});

describe('a homestead’s elder', () => {
  it.each([
    ['Aurenni', AurenniHomestead], ['Hargan', HarganHomestead], ['Brennoi', BrennoiHomestead], ['Lethmari', LethmariHomestead],
  ] as const)('heads an %s homestead of one family or two, grey-haired, and no chief with them', (_, Home) => {
    for (const families of [1, 2] as const) {
      const home = new Home(material, families), elders = home.people.filter(v => v.person.who.role === 'elder');
      expect(elders).toHaveLength(1);
      expect(home.head).toBe(elders[0]);
      expect(home.chief).toBeUndefined();
      expect(elders[0].person.who.hair).toBe(HAIRS[5]);
    }
  });
});
