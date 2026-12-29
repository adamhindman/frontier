import { afterEach, describe, it, expect, vi } from 'vitest';
import type { Biome } from '../biomes';
import { RUN_SPEED } from './expedition';
import { carcassSmell, HERDS, Herds, livesNear, MAUL_REACH, PROWL, type Herd, type HerdTerrain, type Larder } from './herds';
import type { Presence } from './stealth';

const flat = (biome: Biome): HerdTerrain => ({
  sample: () => ({ height: 10, waterLevel: 0, wet: -1, elev: 0.5, moist: 0.5, lake: -1 }),
  biomeOf: () => biome,
});
const M = 6;
const WALK = 6; // walkSpeed in main.ts
const UPRIGHT: Presence = { seen: 2, heard: 0.8 };                // walking in the open
const RUNNING: Presence = { seen: 2.9, heard: 1.8, running: true };
const B = HERDS.bear;

// A bear on its own ground, you `away` metres south of it.
function bearAt(away: number) {
  const herds = new Herds(flat('mountains'), 'test');
  for (let x = 0; x < 400; x++) {
    herds.update(0, x * 400, 0, M, 1);
    const herd = [...herds.live.values()].find(h => h.plan.kind === 'bear');
    if (!herd) continue;
    const a = herd.animals[0];
    for (const other of [...herds.live.keys()]) if (herds.live.get(other) !== herd) herds.live.delete(other);
    Object.assign(a, { x: herd.x, z: herd.z, heading: 0 });
    let px = herd.x, pz = herd.z + away;
    const step = (seconds: number, you = UPRIGHT, move = (_: number) => {}) => {
      for (let t = 0; t < seconds; t += 0.05) { move(0.05); herds.update(0.05, px, pz, M, 1, 12, you); }
    };
    const you = { get x() { return px; }, get z() { return pz; }, set z(v: number) { pz = v; }, set x(v: number) { px = v; } };
    return { herds, herd, a, step, you };
  }
  throw new Error('no bear');
}
const distance = (herd: Herd, x: number, z: number) => Math.hypot(herd.animals[0].x - x, herd.animals[0].z - z);

afterEach(() => vi.restoreAllMocks());

describe('grizzlies', () => {
  it('warn you when you come too near, then charge and knock you down if you stand there', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9); // no bluff
    const { herds, herd, step, you } = bearAt(B.flight * 1.6);
    const struck: number[] = [];
    herds.strike = h => { struck.push(distance(h, you.x, you.z)); return true; };
    step(0.1);
    expect(herd.mode).toBe('wary');
    step(20);
    expect(['warn', 'charge', 'maul']).toContain(herd.mode);
    step(B.temper!.warn + 6);
    expect(herd.mode).toBe('maul');
    expect(struck.length).toBe(1);
    expect(struck[0]).toBeLessThan(MAUL_REACH);
    // Knocked out, you come round to find it gone, and it leaves you be.
    herds.sendOff(herd, you.x, you.z, M, 260);
    expect(distance(herd, you.x, you.z)).toBeGreaterThan(200);
    step(120);
    expect(herd.mode).toBe('calm');
    expect(struck.length).toBe(1);
  });

  it('come for you if you walk straight up to them, on the level or up a steep hillside', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9); // no bluff
    for (const steep of [0, 5]) { // 5 m a tile: 0.8 m up each metre, too steep for most to graze
      const herds = new Herds({ sample: (_x, y) => ({ height: 200 + y * steep, waterLevel: 0, wet: -1, elev: 0.5, moist: 0.5, lake: -1 }), biomeOf: () => 'mountains' }, 'test');
      let herd: Herd | undefined, x = 0;
      for (; !herd && x < 400; x++) { herds.update(0, x * 400, 0, M, 1); herd = [...herds.live.values()].find(h => h.plan.kind === 'bear'); }
      const px = herd!.x;
      let pz = herd!.z - 120, struck = false;
      herds.strike = () => (struck = true);
      for (let t = 0; t < 40 && !struck; t += 0.05) {
        if (distance(herd!, px, pz) > 3) pz += WALK * 0.05;
        herds.update(0.05, px, pz, M, 1, 12, UPRIGHT);
      }
      expect(struck, `slope ${steep}`).toBe(true);
    }
  });

  it('let you go if you back away while they warn you', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    const { herds, herd, step, you } = bearAt(B.flight * 0.9);
    herds.strike = () => { throw new Error('struck'); };
    step(1.5);
    expect(herd.mode).toBe('warn');
    step(8, UPRIGHT, dt => { you.z += 2.5 * dt * 4; });
    expect(herd.mode).not.toBe('charge');
    step(60);
    expect(['calm', 'wary']).toContain(herd.mode);
  });

  it('sometimes only bluff, stopping short and turning away', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1); // a bluff
    const { herds, herd, step, you } = bearAt(B.flight * 0.4);
    herds.strike = () => { throw new Error('struck'); };
    let nearest = Infinity, charged = false;
    for (let t = 0; t < 20; t += 0.05) {
      step(0.05);
      charged ||= herd.mode === 'charge';
      nearest = Math.min(nearest, distance(herd, you.x, you.z));
    }
    expect(charged).toBe(true);
    expect(nearest).toBeGreaterThan(MAUL_REACH + 1);
    expect(herd.mode).toBe('calm');
    expect(distance(herd, you.x, you.z)).toBeGreaterThan(nearest + 5); // ambling off
  });

  it('break off a charge that cannot reach you', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    const { herds, herd, step } = bearAt(B.flight * 0.4);
    let tries = 0;
    herds.strike = () => { tries++; return false; };
    step(10);
    expect(tries).toBe(1);
    expect(herd.mode).toBe('calm');
  });

  it('outrun you, and may come after you if you run', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0); // always chases, and never bluffs... unless told to
    const { herds, herd, step, you } = bearAt(B.wary * 0.9);
    herds.strike = () => true;
    step(1);
    expect(herd.mode).toBe('wary');
    const sprint = WALK * RUN_SPEED * 1.15; // a little downhill
    step(0.2, RUNNING, dt => { you.z += sprint * dt; });
    expect(herd.mode).toBe('charge');
    herd.bluff = 0;
    step(15, RUNNING, dt => { if (herd.mode === 'charge') you.z += sprint * dt; });
    expect(herd.mode).toBe('maul');
  });

  it('charge or flee at a shot nearby', () => {
    for (const [roll, mode] of [[0.1, 'charge'], [0.9, 'flee']] as const) {
      vi.spyOn(Math, 'random').mockReturnValue(roll);
      const { herds, herd, you } = bearAt(120);
      herds.startle(you.x, you.z, 300);
      expect(herd.mode).toBe(mode);
      vi.restoreAllMocks();
    }
    // Too far off to tell where it came from, it only flees.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { herds, herd, you } = bearAt(B.temper!.provoke + 40);
    herds.startle(you.x, you.z, 300);
    expect(herd.mode).toBe('flee');
  });

  it('run from the Shrieking Coil even in mid-charge, if they can hear it', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const { herds, herd, step, you } = bearAt(B.wary);
    herds.strike = () => { throw new Error('struck'); };
    herds.startle(you.x, you.z, 300);
    expect(herd.mode).toBe('charge');
    step(1);
    herds.rout(you.x, you.z, 20); // too far off to hear it
    expect(herd.mode).toBe('charge');
    herds.rout(you.x, you.z, 400);
    expect(herd.mode).toBe('flee');
    const before = distance(herd, you.x, you.z);
    step(5);
    expect(distance(herd, you.x, you.z)).toBeGreaterThan(before + 20);
  });

  it('drop only to a ball through the head; through the heart they still have some seconds in them', () => {
    const shot = bearAt(80);
    shot.herds.wound(shot.herd, shot.a, 'head', 0, -1, shot.you.x, shot.you.z);
    expect(shot.herd.fallen).toEqual([shot.a]);

    vi.spyOn(Math, 'random').mockReturnValue(0.1); // it makes off
    const heart = bearAt(80);
    heart.herds.wound(heart.herd, heart.a, 'heart', 0, -1, heart.you.x, heart.you.z);
    expect(heart.herd.animals).toEqual([heart.a]);
    expect(heart.herd.mode).toBe('flee');
    heart.step(2);
    expect(heart.herd.fallen).toEqual([]);
    heart.step(12);
    expect(heart.herd.fallen).toEqual([heart.a]);
  });

  it('stand up on their hind legs as they first notice you', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    const { herd, a, step } = bearAt(B.wary * 0.8);
    let most = 0;
    for (let t = 0; t < 2.5; t += 0.1) { step(0.1); most = Math.max(most, a.m.rear); }
    expect(herd.mode).toBe('wary'); // it looks before it does anything
    expect(most).toBeGreaterThan(0.9);
    step(6);
    expect(a.m.rear).toBeLessThan(0.1);
  });

  it('smell a carcass from far off, eat it, and leave only the bones', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    const { herds, herd, a, step, you } = bearAt(1000);
    you.x = a.x - 600; you.z = a.z; // well away, but near enough to keep it alive
    const eaten: unknown[] = [];
    herds.eaten = c => eaten.push(c);
    // A deer lying dead some way off.
    const prey = { ...a, kind: 'doe', x: a.x + 250, z: a.z, m: { ...a.m, limp: 1 } };
    herd.fallen.push(prey);
    step(400);
    expect(herd.meal).toBe(prey);
    expect(Math.hypot(a.x - prey.x, a.z - prey.z)).toBeLessThan(5);
    step(320);
    expect(eaten).toEqual([prey]);
    expect(herd.fallen).toEqual([]);
  });

  it('strip a smoking rack they smell, unless you’ve emptied it first', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    for (const emptied of [false, true]) {
      const { herds, herd, a, step, you } = bearAt(1000);
      you.x = a.x - 600; you.z = a.z;
      const key = {}, raided: object[] = [], rack = { x: a.x + 150, z: a.z, reach: 400 };
      let hung = true;
      herds.larders = () => hung ? [{ ...rack, key }] : [];
      herds.raided = l => { raided.push(l.key); hung = false; };
      step(120);
      expect(herd.meal).toMatchObject({ key });
      expect(Math.hypot(a.x - rack.x, a.z - rack.z)).toBeLessThan(5);
      expect(raided).toEqual([]);
      if (emptied) hung = false;
      step(100);
      expect(raided).toEqual(emptied ? [] : [key]);
      expect(herd.meal).toBeNull();
    }
  });

  it('prowl round a rack while a fire guards it, and come in once it’s out', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    const { herds, herd, a, step, you } = bearAt(1000);
    const rack = { x: a.x + 250, z: a.z, reach: 400, key: {}, guarded: false }, raided: object[] = [];
    you.x = rack.x + 20; you.z = rack.z; // you're up and about by the fire
    herds.larders = () => raided.length ? [] : [rack];
    herds.raided = l => raided.push(l.key);
    const off = () => Math.hypot(a.x - rack.x, a.z - rack.z);
    rack.guarded = true;
    step(240);
    const seen = new Set<number>();
    for (let t = 0; t < 600; t++) {
      step(1);
      expect(off()).toBeGreaterThan(PROWL.from - 25);
      expect(off()).toBeLessThan(PROWL.from + 25);
      expect(['calm', 'wary']).toContain(herd.mode); // it may look at you, but no more
      seen.add(Math.floor(Math.atan2(a.x - rack.x, a.z - rack.z) / (Math.PI / 4)));
    }
    expect(seen.size).toBeGreaterThan(3); // round it, not standing in one place
    expect(raided).toEqual([]);
    you.x += 400; // you go, and the fire dies
    rack.guarded = false;
    step(260);
    expect(raided).toEqual([rack.key]);
  });

  it('go from berry bush to berry bush, but not by a fire, nor when there’s meat', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    const { herds, herd, a, step, you } = bearAt(1000);
    you.x = a.x - 600; you.z = a.z;
    const bush = (off: number, more = {}) => ({ x: a.x + off, z: a.z, reach: 180, key: { off }, berries: true, ...more });
    let left: Larder[] = [bush(60), bush(75), bush(90, { guarded: true }), bush(600)];
    const stripped: unknown[] = [];
    herds.larders = () => left;
    herds.raided = l => { stripped.push(l.key); left = left.filter(o => o.key !== l.key); };
    step(240);
    expect(stripped).toEqual([{ off: 60 }, { off: 75 }]);
    expect(herd.scent).toBeNull(); // it doesn't prowl round the one by the fire
    // Meat comes first, though it's further.
    const rack = { x: a.x + 120, z: a.z, reach: 400, key: {} };
    left = [bush(30), rack];
    step(5);
    expect(herd.scent!.food).toBe(rack);
  });

  it('don’t guard berries as they would a kill', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const { herds, herd, a, step } = bearAt(B.flight * 1.8);
    const bush = { x: a.x, z: a.z, reach: 180, key: {}, berries: true };
    herds.larders = () => [bush];
    herd.meal = bush;
    let struck = false;
    herds.strike = () => (struck = true);
    step(10); // as long as it takes one at a kill to come at you
    expect(struck).toBe(false);
  });

  it('leave a rack they’re at once a fire is lit by it', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    const { herds, herd, a, step, you } = bearAt(1000);
    you.x = a.x - 600; you.z = a.z;
    const rack = { x: a.x + 100, z: a.z, reach: 400, key: {}, guarded: false }, raided: object[] = [];
    herds.larders = () => [rack];
    herds.raided = l => raided.push(l.key);
    step(120);
    expect(herd.meal).toBe(rack);
    rack.guarded = true;
    step(150);
    expect(herd.meal).toBeNull();
    expect(raided).toEqual([]);
    expect(Math.hypot(a.x - rack.x, a.z - rack.z)).toBeGreaterThan(PROWL.from - 25);
  });

  it('live near some places and not others', () => {
    const { herd } = bearAt(1000), { x, y } = herd.plan;
    expect(livesNear('bear', flat('mountains'), 'test', x, y, M, 100)).toBe(true);
    expect(livesNear('bear', flat('desert'), 'test', x, y, M, 100)).toBe(false);
  });

  it('come from far off to the bones of what you’ve harvested, pick them over, and go', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    const { herds, herd, a, step, you } = bearAt(1000);
    you.x = a.x - 300; you.z = a.z;
    const bones = { x: a.x + 500, z: a.z, reach: carcassSmell('doe'), key: {}, bones: 'doe' };
    const left: Larder[] = [bones], done: unknown[] = [];
    herds.larders = () => left;
    herds.raided = (l, by) => { done.push([l.key, by]); left.length = 0; };
    step(340);
    expect(done).toEqual([[bones.key, 'bear']]);
    expect(herd.meal).toBeNull();
  });

  it('and other kills are gone after a day, once you aren’t looking', () => {
    const { herds, herd, a } = bearAt(1000);
    herds.day = 5.5;
    herds.wound(herd, a, 'head', 1, 0, a.x - 10, a.z);
    expect(herd.fallen).toEqual([a]);
    herds.day = 6.4;
    herds.clearOld(() => true);
    expect(herd.fallen).toEqual([a]);
    herds.day = 6.6;
    herds.clearOld(() => false);
    expect(herd.fallen).toEqual([a]);
    herds.clearOld(() => true);
    expect(herd.fallen).toEqual([]);
  });

  it('come at you sooner, and never bluff, over a kill', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1); // would bluff anywhere else
    const { herds, herd, a, step } = bearAt(B.flight * 1.8);
    herd.meal = { ...a };
    herd.fallen.push(herd.meal);
    let struck = false;
    herds.strike = () => (struck = true);
    step(10);
    expect(struck).toBe(true);
  });

  it('follow the smell of meat you carry, but not to a burning fire', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    const { herds, herd, a, step, you } = bearAt(200);
    herds.scents = () => [{ x: you.x, z: you.z, reach: 250 }];
    step(10);
    expect(herd.scent).not.toBeNull();
    const before = distance(herd, you.x, you.z);
    step(30);
    expect(distance(herd, you.x, you.z)).toBeLessThan(before - 15);
    expect(a.m.speed).toBeGreaterThanOrEqual(0);
  });

  it('are asleep in their dens through the winter', () => {
    const herds = new Herds(flat('mountains'), 'test');
    herds.bearTime('denned');
    for (let x = 0; x < 100; x++) herds.update(0, x * 400, 0, M, 1);
    expect([...herds.live.values()].some(h => h.kind.bear)).toBe(false);
    herds.bearTime('about');
    for (let x = 0; x < 100; x++) herds.update(0, x * 400, 0, M, 1);
    expect([...herds.live.values()].some(h => h.kind.bear)).toBe(true);
  });

  it('wounded elsewhere, make off or come on', () => {
    for (const [roll, mode] of [[0.9, 'charge'], [0.1, 'flee']] as const) {
      vi.spyOn(Math, 'random').mockReturnValue(roll);
      const { herds, herd, a, you } = bearAt(80);
      herds.wound(herd, a, 'body', 0, -1, you.x, you.z);
      expect(herd.mode).toBe(mode);
      expect(herd.animals).toEqual([a]);
      vi.restoreAllMocks();
    }
  });
});
