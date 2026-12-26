import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Expedition } from './expedition';
import { Foliage, frostAt, inFruit, litterAt, type Leaves } from './foliage';
import { Grass, coverAt } from './grass';
import { peltsOf } from './harvest';
import { HERDS, Herds, RUTTING, inRut } from './herds';
import { presence, type Bearing } from './stealth';
import { createTerrain, METRES_PER_TILE as M } from './terrain';
import { Trees } from './trees';
import type { WeatherEvent, WeatherType } from '../weather';

const terrain = createTerrain('expedition-1');
const event = (type: WeatherType, intensity: 1 | 2 | 3 = 2): WeatherEvent => ({ type, intensity, durationHours: 1, startDays: 0 });
// Sleeps from one day to another, and says how the leaves are after it.
const sleep = (f: Foliage, from: number, to = from + 0.4): Leaves => {
  for (let d = from; d <= to; d += 0.05) f.settle(d);
  f.wake();
  return f.leaves;
};

function find(ok: (s: ReturnType<typeof terrain.sample>, biome: string) => boolean) {
  for (let r = 0; r < 3000; r += 5) for (let a = 0; a < 6.28; a += 0.2) {
    const x = Math.cos(a) * r, y = Math.sin(a) * r, s = terrain.sample(x, y);
    if (ok(s, terrain.biomeOf(s))) return { x, y, s };
  }
  throw new Error('no such place');
}

describe('the leaves', () => {
  it('turn at the first sleep of fall, and stay turned till a storm late in it', () => {
    const f = new Foliage();
    expect(sleep(f, 28)).toBe('green');
    expect(f.settle(31)).toBe(true);
    f.wake();
    expect(f.leaves).toBe('turned');
    f.feel(35, event('thunderstorm'));
    expect(sleep(f, 35)).toBe('turned'); // too early
    f.feel(39, event('rain', 1));
    expect(sleep(f, 39)).toBe('turned'); // not much of a storm
    f.feel(40, event('rain', 2));
    expect(f.leaves).toBe('turned'); // not till you sleep
    expect(sleep(f, 40)).toBe('bare');
    expect(sleep(f, 44)).toBe('bare');
    expect(sleep(f, 50)).toBe('bare');
    expect(sleep(f, 60.2)).toBe('green');
    f.feel(61, event('rain'));
    expect(sleep(f, 91)).toBe('turned');
    expect(sleep(f, 99)).toBe('turned'); // last year's storm doesn't count
  });

  it('fall once winter begins, if no storm has come', () => {
    const f = new Foliage();
    sleep(f, 31);
    expect(sleep(f, 44)).toBe('turned');
    expect(sleep(f, 45.1)).toBe('bare');
    expect(f.stormed).toBe(false);
  });

  it('never both turn and fall in one sleep, unless it is winter', () => {
    const late = new Foliage();
    late.feel(41, event('blizzard'));
    expect(sleep(late, 41)).toBe('turned');
    expect(sleep(late, 42)).toBe('bare');
    expect(sleep(new Foliage(), 46)).toBe('bare');
  });

  it('are saved, and bare in an older save with snow lying', () => {
    const e = new Expedition(terrain);
    e.stats.daysTraveled = 40.5;
    e.weatherOverride = event('rain', 3);
    e.foliage.leaves = 'turned';
    e.update(0.05, 0, 0, 0);
    expect(e.foliage.stormed).toBe(true);
    const save = JSON.parse(JSON.stringify(e.toSave()));
    expect(new Expedition(terrain, save).foliage.toSave()).toEqual({ leaves: 'turned', stormed: true });
    delete save.foliage;
    expect(new Expedition(terrain, save).foliage.leaves).toBe('green');
    save.snow = { fallen: true, lying: true };
    expect(new Expedition(terrain, save).foliage.leaves).toBe('bare');
  });
});

describe('on the ground', () => {
  const trees = new Trees(terrain, new THREE.Vector3(M, 1, M), () => false);
  // Somewhere in a wood with a broadleaved tree close by.
  const wood = find((s, b) => {
    if (b !== 'forest' || s.wet > -3 || s.elev > 0.55) return false;
    return true;
  });
  trees.update(wood.x, wood.y, Infinity);
  const tree = trees.broadleavesNear(wood.x, wood.y, 60).sort((a, b) => Math.hypot(a.x - wood.x, a.y - wood.y) - Math.hypot(b.x - wood.x, b.y - wood.y))[0];

  const lay = (leaves: Leaves, snowy = false) => {
    const grass = new Grass(terrain, () => new THREE.Color(0.1, 0.2, 0.05), () => 1);
    Object.assign(grass, { leaves, snowy, broadleaves: (x: number, y: number, r: number) => trees.broadleavesNear(x, y, r) });
    grass.update(tree.x, tree.y, M, 1, Infinity, new THREE.Vector3(), [], 0);
    return (grass.group.children as THREE.InstancedMesh[]).filter(m => m.name === 'fallen').reduce((n, m) => n + m.count, 0);
  };

  it('leaves lie under the trees they fell from, till snow buries them', () => {
    expect(tree).toBeDefined();
    const bare = lay('bare');
    expect(lay('green')).toBe(0);
    expect(bare).toBeGreaterThan(200);
    expect(lay('turned')).toBeLessThan(bare * 0.4);
    expect(lay('bare', true)).toBe(0);
    expect(litterAt([tree], tree.x, tree.y, M)).toEqual({ thick: 1, from: tree });
    expect(litterAt([tree], tree.x + 2, tree.y, M).thick).toBe(0);
  }, 60000);

  it('flowers are gone, and grass is not', () => {
    const { x, y, s } = find((s, b) => b === 'plains' && s.wet < -3 && s.moist > 0.35);
    expect(coverAt(terrain, s, x, y, 0, false, 'turned').daisy).toBeUndefined();
    expect(coverAt(terrain, s, x, y, 0, false, 'turned').grass).toBe(coverAt(terrain, s, x, y, 0).grass);
  });

  it('dry leaves give you away, and wet ones hide your steps', () => {
    const b: Bearing = { speed: 1.4, walk: 1.4, running: false, low: 0, ground: 'leaves', cover: 0, dark: 0, lamp: false, weather: event('clear'), water: 0 };
    const on = (ground: Bearing['ground'], weather = event('clear')) => presence({ ...b, ground, weather }).heard;
    expect(on('dry leaves')).toBeGreaterThan(on('wading'));
    expect(on('wet leaves', event('rain'))).toBeLessThan(on('leaves', event('rain')));
    expect(on('wet leaves', event('rain'))).toBeLessThan(on('dry leaves') * 0.4);
  });
});

describe('late in the year', () => {
  it('frost whitens clear, cold mornings and is gone by ten', () => {
    const at = (hour: number, day = 42, weather = event('clear'), temp = 30) => frostAt(day + hour / 24, weather, temp);
    expect(at(6.5)).toBeGreaterThan(0.95);
    expect(at(10)).toBeCloseTo(0);
    expect(at(23)).toBe(0);
    expect(at(6.5, 35)).toBe(0);
    expect(at(6.5, 42, event('overcast'))).toBe(0);
    expect(at(6.5, 42, event('clear'), 50)).toBe(0);
  });

  it('some coats are worth a pelt more', () => {
    expect(peltsOf('doe', 39)).toBe(3);
    expect(peltsOf('doe', 41)).toBe(4);
    expect(peltsOf('bison', 59)).toBe(9);
    expect(peltsOf('doe', 61)).toBe(3);
    expect(peltsOf('rabbit', 50)).toBe(1);
  });

  it('berries ripen in summer, and last till late in the fall or the leaves come down', () => {
    expect([5, 19, 20, 35, 41, 55, 60 + 25].map(day => inFruit(day, day === 35 ? 'turned' : 'green'))).toEqual([false, false, true, true, false, false, true]);
    expect(inFruit(39.5, 'bare')).toBe(false);
  });

  it('deer in rut mind you less, all fall', () => {
    expect([29, 30, 44.9, 45, 95].map(inRut)).toEqual([false, true, true, false, true]);
    const herds = new Herds({ sample: () => ({ height: 10, wet: -5, elev: 0.5, moist: 0.5 }) as ReturnType<typeof terrain.sample>, biomeOf: () => 'forest' }, 'rut');
    herds.update(0, 0, 0, M, 1);
    const deer = [...herds.live.values()].find(h => h.plan.kind === 'deer')!;
    herds.rut = true;
    expect(deer.kind).toBe(RUTTING);
    expect(deer.kind.wary).toBeLessThan(HERDS.deer.wary);
    herds.clear();
    herds.update(0, 0, 0, M, 1);
    expect([...herds.live.values()].find(h => h.plan.kind === 'deer')!.kind).toBe(RUTTING);
    herds.rut = false;
    expect([...herds.live.values()].find(h => h.plan.kind === 'deer')!.kind).toBe(HERDS.deer);
  });
});
