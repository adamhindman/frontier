import { describe, it, expect } from 'vitest';
import { MILES_PER_TILE, TILES_PER_MILE } from '../playerStats';
import { coatFor } from './animalShapes';
import { CARRIED, REWARD, STOCK, WOLVES_HAVE, aboutWhere, accepted, asked, brought, bundleTo, delivered, entry, handedOver, honoured, isListed, isRaided, raidOn, raidedBy, reminded, rewardFor, thankedForWolves, told, wanted, type Errand, type Task } from './errands';
import { HARVEST } from './harvest';
import { randomFrom } from './landmarks';
import { NATION_IDS, type NationId } from './peoples';
import type { Site } from './settlements';
import type { TerrainSample } from './terrain';

const site = (id: string, nation: NationId = 'brennoi', x = 0, y = 0, size: Site['size'] = 'village') => ({ id, nation, x, y, size, facing: 1, reach: 60, seed: id }) as unknown as Site;
const land = (wet: (x: number, y: number) => number, height = (_x: number, _y: number) => 10) => ({ sample: (x: number, y: number) => ({ wet: wet(x, y), height: height(x, y), waterLevel: 0, elev: 0.5, moist: 0.5, lake: -1 }) as TerrainSample });
const dry = land(() => -1);
const many = Array.from({ length: 300 }, (_, i) => site(`village:${i},0`));

describe('wolves', () => {
  it('trouble about half the villages, the same ones each time', () => {
    const raided = many.filter(s => isRaided(s, 'seed')).length / many.length;
    expect(Math.abs(raided - WOLVES_HAVE)).toBeLessThan(0.1);
    expect(many.map(s => isRaided(s, 'seed'))).toEqual(many.map(s => isRaided(s, 'seed')));
  });

  it('lie up a mile or two out, and leave their kills just outside the village', () => {
    for (const s of many.slice(0, 60)) {
      const { lair, bait, plan } = raidOn(s, 'seed', dry)!;
      expect(Math.hypot(lair.x, lair.y)).toBeGreaterThanOrEqual(TILES_PER_MILE);
      expect(Math.hypot(lair.x, lair.y)).toBeLessThanOrEqual(2 * TILES_PER_MILE);
      const out = Math.hypot(bait.x, bait.y) * 6 - 60; // metres past the houses
      expect(out).toBeGreaterThanOrEqual(44.9);
      expect(out).toBeLessThanOrEqual(70.1);
      expect(plan).toMatchObject({ x: lair.x, y: lair.y, kind: 'wolf' });
      expect(raidedBy(plan.id)).toBe(s.id);
      expect(plan.members.filter(m => m.kind === 'alpha')).toHaveLength(1);
    }
    expect(raidedBy('12,4')).toBeNull();
  });

  it('are led by one of the colour the chief says', () => {
    const coats = many.map(s => {
      const { coat, plan } = raidOn(s, 'seed', dry)!, [leader] = plan.members;
      expect(coatFor(leader.kind, leader.coat, leader.shade).name).toBe(coat);
      return coat;
    });
    expect(new Set(coats).size).toBe(2);
  });

  it('keep off water, steep ground and whatever’s to be avoided, or there are none', () => {
    expect(raidOn(many[0], 'seed', land(() => 1))).toBeNull();
    expect(raidOn(many[0], 'seed', land(() => -1, x => x * 6))).toBeNull();
    expect(raidOn(many[0], 'seed', dry, () => true)).toBeNull();
    const shore = land(x => x > 5 ? -1 : 1);
    for (const s of many.slice(0, 40)) {
      const raid = raidOn(s, 'seed', shore);
      if (raid) { expect(raid.lair.x).toBeGreaterThan(5); expect(raid.bait.x).toBeGreaterThan(5); }
    }
  });
});

describe('a bundle', () => {
  const near = [site('homestead:1,1', 'hargan', 100, 0, 'homestead'), site('village:5,5', 'aurenni', 0, 450)];

  it('goes to a village or homestead in reach, but never back to the same one', () => {
    const to = many.map(s => bundleTo(s, 'seed', [s, ...near])!.to.id);
    expect(new Set(to)).toEqual(new Set(near.map(n => n.id)));
    expect(bundleTo(many[0], 'seed', [many[0]])).toBeNull();
    expect(bundleTo(many[0], 'seed', [site('homestead:9,9', 'hargan', (CARRIED.homestead + 1) / MILES_PER_TILE, 0, 'homestead')])).toBeNull();
  });

  it('goes to the same place in whatever order they come', () => {
    for (const s of many.slice(0, 40)) expect(bundleTo(s, 'seed', near)).toEqual(bundleTo(s, 'seed', [...near].reverse()));
  });

  it('wins more the further it goes', () => {
    const by = (x: number) => rewardFor({ x: 0, y: 0, task: { kind: 'carry', to: { id: 'a', nation: 'hargan', size: 'village', x, y: 0 } } });
    expect(by(TILES_PER_MILE * 10)).toBeCloseTo(REWARD.carry + 10 * REWARD.eachMile);
    expect(by(TILES_PER_MILE * 10)).toBeGreaterThan(by(TILES_PER_MILE * 2));
  });
});

describe('a hunter', () => {
  it('wants meat, or fish only if you can catch them, and the Lethmari mostly fish', () => {
    const fish = (nation: NationId, line: boolean) => many.filter(s => wanted({ ...s, nation }, 'seed', line).kind === 'fish').length / many.length;
    for (const n of NATION_IDS) expect(fish(n, false)).toBe(0);
    expect(fish('lethmari', true)).toBeGreaterThan(0.6);
    expect(fish('hargan', true)).toBeLessThan(0.4);
  });

  it('takes it raw, cooked or smoked, raw first, and only all of it', () => {
    const has = (pack: Record<string, number>) => (item: string) => pack[item] ?? 0;
    expect(handedOver({ kind: 'meat', count: 8 }, has({ meat: 5, cooked: 2, fish: 9 }))).toBeNull();
    expect(handedOver({ kind: 'meat', count: 8 }, has({ meat: 5, cooked: 2, smoked: 4 }))).toEqual([{ item: 'meat', count: 5 }, { item: 'cooked', count: 2 }, { item: 'smoked', count: 1 }]);
    expect(handedOver({ kind: 'fish', count: 4 }, has({ fish: 6 }))).toEqual([{ item: 'fish', count: 4 }]);
  });
});

describe('what’s said', () => {
  const at = { x: 0, y: 0 };
  const tasks: Task[] = [
    { kind: 'wolves', coat: 'white', lair: { x: 70, y: -70 }, bait: { x: 0, y: 20 } },
    { kind: 'wolves', coat: 'black', lair: { x: 0, y: 90 }, bait: { x: 0, y: 20 } },
    { kind: 'carry', to: { id: 'homestead:1,1', nation: 'aurenni', size: 'homestead', x: 200, y: 0 } },
    { kind: 'meat', count: 8 }, { kind: 'fish', count: 5 },
  ];
  const errand = (task: Task, more: Partial<Errand> = {}): Errand => ({ site: 'village:0,0', nation: 'hargan', x: 0, y: 0, by: 'chief', task, given: 1, ...more });

  const last = ({ lines }: { lines: string[] }) => lines[lines.length - 1];

  it('always ends an errand asked of you with what’s wanted and how to accept', () => {
    const rand = randomFrom('asked');
    for (const nation of NATION_IDS) for (const woman of [true, false]) for (const task of tasks) for (let i = 0; i < 10; i++) {
      expect(last(asked({ nation, woman }, task, at, rand))).toMatch(woman ? /^She is asking you to .*\. Click her again to accept\.$/ : /^He is asking you to .*\. Click him again to accept\.$/);
    }
    expect(last(asked({ nation: 'hargan', woman: true }, tasks[0], at, rand))).toBe('She is asking you to kill a wolf that has been attacking the village. Click her again to accept.');
  });

  it('tells you plainly how it’s done', () => {
    const p = { nation: 'hargan', woman: false } as const;
    expect(told(p, tasks[0], at)).toBe('The wolves come at night to the carcasses south of the village. By day they lie up about 2 miles northeast. Kill the big white one that leads them, and the rest won’t come back.');
    expect(told(p, tasks[2], at)).toBe('Take it to the elder of an Aurenni homestead, about 4 miles east of here. It’s marked on your map.');
    expect(told(p, tasks[3], at)).toBe('Bring him eight pieces of meat. Raw, cooked or smoked will do.');
  });

  it('leaves nothing unfilled, for anyone', () => {
    const rand = randomFrom('said');
    for (const nation of NATION_IDS) for (const woman of [true, false]) for (const fluency of [0, 1]) for (let i = 0; i < 10; i++) {
      const p = { nation, woman, fluency };
      const all = [...tasks.flatMap(t => [asked(p, t, at, rand), accepted(p, t, at, rand), reminded(p, t, at, rand)]), thankedForWolves(p, 'black', rand),
        brought(p, [{ item: 'meat', count: 3 }, { item: 'cooked', count: 1 }], rand), delivered(p, nation, rand), delivered(p, 'aurenni', rand), honoured(p, 'Shrieking Coil', rand)];
      for (const { lines } of all) for (const line of lines) {
        expect(line).not.toMatch(/undefined|NaN|\{|\}|\ba [AEIOU]/);
        expect(line.split('“').length).toBe(line.split('”').length);
      }
    }
  });

  it('lists what you’re on in the journal, till you’re far off, but a bundle till it’s delivered', () => {
    expect(entry(errand(tasks[0]))).toEqual({ title: 'Kill the white wolf that raids a Hargan village', detail: 'The wolves come at night to the carcasses south of the village. By day they lie up about 2 miles northeast.' });
    expect(entry(errand(tasks[2])).title).toBe('Take a bundle to the elder of an Aurenni homestead');
    expect(entry(errand(tasks[4])).title).toBe('Bring five fish to the hunter of a Hargan village');
    const far = { x: 5000, y: 0 };
    expect(isListed(errand(tasks[0]), at)).toBe(true);
    expect(isListed(errand(tasks[0]), far)).toBe(false);
    expect(isListed(errand(tasks[0], { done: 3 }), far)).toBe(true);
    expect(isListed(errand(tasks[2]), far)).toBe(true);
  });

  it('marks where a bundle goes only as well as you’ve been told', () => {
    const { x, y } = aboutWhere(at, { x: 190, y: 30 });
    expect(x).toBeCloseTo(4 * TILES_PER_MILE);
    expect(y).toBeCloseTo(0);
    const south = aboutWhere(at, { x: 0, y: 200 });
    expect(south.y).toBeCloseTo(200);
  });

  it('gives every nation animals that there are models for', () => {
    for (const n of NATION_IDS) expect(STOCK[n].kind, n).toBeTruthy();
    expect(HARVEST[STOCK.brennoi.kind as keyof typeof HARVEST]).toBeDefined();
  });
});
