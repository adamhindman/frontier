import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Debris } from './debris';
import { Expedition } from './expedition';
import { coverAt } from './grass';
import { insulation } from './crafting';
import type { Item } from './inventory';
import { Builder, SEASON } from './modelBuilder';
import { neverSnowed, shelter } from './shelter';
import { SnowCover, freezes, isWarm, snowless } from './snowfall';
import { Solids, type Block } from './solids';
import { createTerrain, METRES_PER_TILE as M } from './terrain';
import { Trees, drawTree } from './trees';
import type { WeatherEvent, WeatherType } from '../weather';

const terrain = createTerrain('expedition-1');
const event = (type: WeatherType): WeatherEvent => ({ type, intensity: 1, durationHours: 1, startDays: 0 });
const FALL = 40, WINTER = 46, SPRING = 60.5;

function find(ok: (s: ReturnType<typeof terrain.sample>, biome: string) => boolean) {
  for (let r = 0; r < 3000; r += 5) for (let a = 0; a < 6.28; a += 0.2) {
    const x = Math.cos(a) * r, y = Math.sin(a) * r, s = terrain.sample(x, y);
    if (ok(s, terrain.biomeOf(s))) return { x, y, s };
  }
  throw new Error('no such place');
}
const plains = find((s, b) => b === 'plains' && s.wet < -3 && s.moist > 0.35);
const desert = find((s, b) => b === 'desert' && s.moist < 0.165 && s.wet < -1);
const forest = find((s, b) => b === 'forest' && s.wet < -3 && s.elev < 0.6);

describe('snow', () => {
  it('settles after ordinary snow too', () => {
    const snow = new SnowCover();
    snow.feel(WINTER, event('snow'));
    expect(snow.settle(WINTER)).toBe(true);
  });

  it('settles only when you rest in winter after a blizzard', () => {
    const snow = new SnowCover();
    expect(snow.settle(WINTER)).toBe(false); // no blizzard yet
    snow.feel(WINTER, event('rain'));
    expect(snow.settle(WINTER)).toBe(false);
    snow.feel(WINTER, event('blizzard'));
    expect(snow.lying).toBe(false); // not till you rest
    expect(snow.settle(WINTER)).toBe(true);
    expect(snow.lying).toBe(true);
    expect(snow.settle(WINTER + 3)).toBe(false); // nothing more to change
  });

  it('takes no account of a blizzard in the fall', () => {
    const snow = new SnowCover();
    snow.feel(FALL, event('blizzard'));
    expect(snow.settle(FALL)).toBe(false);
    snow.feel(WINTER, event('clear'));
    expect(snow.settle(WINTER)).toBe(false);
  });

  it('lies till you rest in spring, and needs another blizzard the next winter', () => {
    const snow = new SnowCover({ fallen: true, lying: true });
    snow.feel(SPRING, event('blizzard'));
    expect(snow.lying).toBe(true);
    expect(snow.settle(SPRING)).toBe(true);
    expect(snow.lying).toBe(false);
    expect(snow.settle(WINTER + 60)).toBe(false);
    snow.feel(WINTER + 60, event('blizzard'));
    expect(snow.settle(WINTER + 60)).toBe(true);
  });

  it('is felt as time passes, and saved', () => {
    const e = new Expedition(terrain);
    e.stats.daysTraveled = WINTER; // midnight, when it's cold enough for one
    e.weatherOverride = event('blizzard');
    e.update(0.05, plains.x, plains.y, 0);
    expect(e.snow.fallen).toBe(true);
    e.snow.settle(WINTER);
    const save = JSON.parse(JSON.stringify(e.toSave()));
    expect(new Expedition(terrain, save).snow.toSave()).toEqual({ fallen: true, lying: true, since: WINTER });
    delete save.snow; // from an older build
    expect(new Expedition(terrain, save).snow.lying).toBe(false);
  });

  it('never lies in the desert or on water', () => {
    expect(snowless(terrain, plains.s)).toBe(0);
    expect(snowless(terrain, desert.s)).toBe(1);
    expect(snowless(terrain, find(s => s.wet > 0.35).s)).toBe(1);
  });

  it('buries flowers and most grass, but not in the desert', () => {
    const cover = ({ x, y, s }: typeof plains, snowy: boolean) => coverAt(terrain, s, x, y, 0, snowy);
    expect(cover(plains, true).grass!).toBeLessThan(cover(plains, false).grass! * 0.1);
    expect(cover(plains, true).daisy).toBe(0);
    expect(cover(desert, true)).toEqual(cover(desert, false));
  });

  it('buries mushrooms and small stones, and moves nothing you can bump into', () => {
    const lay = (snowy: boolean) => {
      const solids = new Solids(), blocks: Block[] = [], add = solids.add.bind(solids);
      solids.add = (id, x, z, list) => { blocks.push(...list); add(id, x, z, list); };
      const debris = new Debris(terrain, solids, () => new THREE.Color(0.2, 0.2, 0.2), () => true);
      debris.snowy = snowy;
      debris.update(forest.x, forest.y, M, 1, Infinity);
      return { blocks, kinds: new Set(debris.group.children.map(m => m.name)) };
    };
    const before = lay(false), after = lay(true);
    expect(before.kinds.has('brown_caps')).toBe(true);
    expect(after.kinds.has('brown_caps')).toBe(false);
    expect(after.blocks).toEqual(before.blocks);
  });

  it('leaves broadleaved trees bare where they stood, and evergreens as they were', () => {
    const trees = new Trees(terrain, new THREE.Vector3(6, 1, 6), () => false);
    trees.update(forest.x, forest.y, 200);
    const meshes = trees.group.children as THREE.InstancedMesh[];
    const look = () => meshes.map(m => ({ name: m.name, shape: m.geometry.getAttribute('position'), lift: [...m.geometry.getAttribute('lift').array], count: m.count }));
    const leafy = look();
    trees.setBare(true);
    const bare = look();
    expect(new Set(leafy.map(t => t.name)).size).toBeGreaterThan(2);
    bare.forEach((t, i) => {
      expect(t.lift).toEqual(leafy[i].lift);
      expect(t.shape !== leafy[i].shape, t.name).toBe(['oak', 'birch', 'willow'].includes(t.name));
    });
    trees.setBare(false);
    expect(look()).toEqual(leafy);
  });
});

describe('frozen lakes', () => {
  const lake = find(s => s.wet > 0.5 && s.lake > 0.4 && s.moist > 0.3);
  const river = find((s, b) => s.wet > 0.7 && s.lake < -0.3 && s.elev > 0.42 && b !== 'ocean');
  const winter = (day = WINTER, frozen = true) => {
    const e = new Expedition(terrain);
    e.stats.daysTraveled = day + 0.5;
    e.weatherOverride = event('clear');
    e.snow.lying = frozen;
    return e;
  };

  it('freeze where the water’s still, but not rivers, the sea or in the desert', () => {
    let ice = 0, open = 0;
    for (let x = -900; x < 900; x += 9) for (let y = -900; y < 900; y += 9) {
      const s = terrain.sample(x, y);
      if (s.wet <= 0) continue;
      const flow = terrain.flow(x, y);
      if (!freezes(terrain, s)) { open++; continue; }
      ice++;
      expect(Math.hypot(flow.x, flow.y), `a current under the ice at ${x}, ${y}`).toBe(0);
      expect(s.waterLevel).toBeGreaterThan(0);
      expect(isWarm(terrain, s)).toBe(false);
    }
    expect(ice).toBeGreaterThan(50);
    expect(open).toBeGreaterThan(ice);
  });

  it('are dry, level ground to walk on while the snow lies, and water again after', () => {
    const e = winter(), on = e.ground(lake.x, lake.y);
    expect(e.isIce(lake.x, lake.y)).toBe(true);
    expect(on.wet).toBeLessThan(0);
    expect(on.height).toBe(lake.s.waterLevel);
    expect(e.isIce(river.x, river.y)).toBe(false);
    expect(e.ground(river.x, river.y).wet).toBeGreaterThan(0);
    for (let t = 0; t < 5; t += 0.05) e.update(0.05, lake.x, lake.y, 0);
    expect(e.stats.wetPenalty).toBe(0);
    e.snow.settle(SPRING);
    expect(e.isIce(lake.x, lake.y)).toBe(false);
    expect(e.ground(lake.x, lake.y)).toEqual(lake.s);
  });

  it('can’t be camped on or paddled over, though you can set a canoe down there', () => {
    const e = winter();
    e.stats.canoes = 1;
    expect(e.canoeOption(lake.x, lake.y)).toBe('set_down');
    expect(e.canoeOption(river.x, river.y)).toBe('paddling');
    e.stats.canoes = 0;
    expect(e.startRest(lake.x, lake.y)).toMatch(/on the ice/);
    expect(winter(WINTER, false).startRest(lake.x, lake.y)).not.toMatch(/on the ice/);
  });

  describe('and winter’s water', () => {
    const FURS: Item[] = ['hat', 'boots', 'trousers', 'coat'];
    // A few seconds in a river and then `hours` on the bank in full furs; by a fire, or not.
    const dip = (day: number, hours: number, fire = false, worn = FURS) => {
      const e = winter(day);
      e.insulation = asleep => insulation(i => worn.includes(i), asleep);
      for (let t = 0; t < 3; t += 0.05) e.update(0.05, river.x, river.y, 0);
      const out = e.stats.warmth;
      if (fire) e.fires.push({ x: plains.x + 0.4, y: plains.y, litDays: 0, burnDays: 1 });
      for (let t = 0; t < hours * 25; t += 0.05) e.update(0.05, plains.x, plains.y, 0);
      return { out, ...e.stats };
    };

    it('leaves you freezing in a few seconds, in full furs or not, and dead in hours', () => {
      expect(dip(20, 0).out).toBeGreaterThan(80); // but not in summer
      for (const worn of [FURS, []]) {
        expect(dip(WINTER, 0, false, worn).out).toBe(0);
        const soon = dip(WINTER, 3, false, worn);
        expect(soon.health).toBeGreaterThan(30);
        expect(soon.health).toBeLessThan(70);
        expect(dip(WINTER, 8, false, worn).health).toBe(0);
      }
    });

    it('leaves you freezing if a river sweeps you under', () => {
      const e = winter();
      e.sweepUnder();
      expect(e.stats.warmth).toBe(0);
      expect(e.stats.health).toBeGreaterThanOrEqual(25);
    });

    it('won’t kill you if you get to a fire', () => {
      const saved = dip(WINTER, 5, true);
      expect(saved.warmth).toBeGreaterThan(60);
      expect(saved.health).toBeGreaterThan(70);
    });
  });
});

describe('a village in winter', () => {
  it('has snow on its roofs but not on what’s under them, by its fires or swept', () => {
    const b = new Builder('shelter');
    b.box(0, 3, 0, 4, 0.2, 4, '#888888', false).box(0, 0, 0, 1, 0.5, 1, '#888888', false).box(6, 0, 0, 1, 0.5, 1, '#888888', false);
    b.box(12, 0, 0, 0.5, 0.2, 0.5, '#888888', false).light([12, 0.3, 0], 1, '#ffffff');
    const model = b.build(), roof = shelter(model), sheltered = model.geometry.getAttribute('sheltered').array;
    const of = (part: number) => [...sheltered.slice(part * 36, part * 36 + 36)];
    expect(new Set(of(0))).toEqual(new Set([0]));      // the roof
    expect(new Set(of(1))).toEqual(new Set([1]));      // the table under it
    expect(of(2)).toContain(0);                        // the top of the one out in the open
    expect(new Set(of(3))).toEqual(new Set([1]));      // the hearth
    expect(roof.top(1, 1)).toBeCloseTo(3.2);
    expect(roof.top(40, 0)).toBe(-Infinity);
  });

  it('has trees that are bare in the snow, but in leaf always in the desert', () => {
    const b = new Builder('trees');
    drawTree(b, 'oak', 1);
    drawTree(b, 'pine', 1);
    const { geometry, lights } = b.build(), season = geometry.getAttribute('season').array;
    expect(new Set(season)).toEqual(new Set([SEASON.leafy, SEASON.bare, SEASON.always]));
    expect(shelter({ geometry, lights }).top(0, 0)).toBe(-Infinity); // trees shelter nothing
    neverSnowed(geometry);
    expect([...season]).not.toContain(SEASON.leafy);
    const p = geometry.getAttribute('position').array;
    season.forEach((s, i) => { if (s === SEASON.bare) expect(p[i * 3 + 1]).toBe(0); });
  });
});
