import { afterEach, describe, it, expect, vi } from 'vitest';
import type { Biome } from '../biomes';
import { HERDS, Herds, herdIn, packBoldness, type Animal, type HerdTerrain } from './herds';

const flat = (biome: Biome): HerdTerrain => ({
  sample: () => ({ height: 10, waterLevel: 0, wet: -1, elev: 0.5, moist: 0.5, lake: -1 }),
  biomeOf: () => biome,
});
const M = 6;
const H = HERDS.wolf.hunt!;
const NIGHT = 23;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// A pack in the snow at night, you standing `away` metres south of it, and
// how bold it is. You can turn (`look`), run, and stand by a fire.
function packNear(away: number, bold = 1) {
  for (let cx = 0; ; cx++) {
    const plan = herdIn(flat('snow'), 'test', cx, 0);
    if (plan?.kind !== 'wolf') continue;
    const herds = new Herds(flat('snow'), 'test');
    herds.shuns = (x, y) => x !== plan.x || y !== plan.y; // no others, which are slow to build
    herds.boldness = () => bold;
    herds.update(0, plan.x * M, plan.y * M, M, 1, NIGHT);
    for (const key of [...herds.live.keys()]) if (key !== plan.id) herds.live.delete(key);
    const herd = herds.live.get(plan.id)!;
    const px = herd.x, pz = herd.z + away;
    const you = { facing: undefined as number | undefined, running: false };
    const bites: { a: Animal; faced: boolean }[] = [];
    const faced = (a: Animal) => you.facing !== undefined && Math.abs(wrap(Math.atan2(a.x - px, a.z - pz) - you.facing)) < H.cone;
    herds.bite = (_, a) => { bites.push({ a, faced: faced(a) }); return true; };
    // Steps `seconds`, or until `until` is true.
    const step = (seconds: number, until = () => false) => {
      for (let t = 0; t < seconds && !until(); t += 0.05) {
        herds.update(0.05, px, pz, M, 1, NIGHT, { seen: 2, heard: 0.8, running: you.running, facing: you.facing });
        for (const key of [...herds.live.keys()]) if (key !== plan.id) herds.live.delete(key);
      }
    };
    // Which way from you the pack is: as a heading, the way you'd face to look at it.
    const towards = () => Math.atan2(herd.x - px, herd.z - pz);
    const distance = (a: Animal) => Math.hypot(a.x - px, a.z - pz);
    const stalked = () => { step(300, () => herd.mode === 'stalk'); expect(herd.mode).toBe('stalk'); };
    return { herds, herd, px, pz, you, bites, step, towards, distance, stalked };
  }
}

afterEach(() => vi.restoreAllMocks());

describe('wolves', () => {
  it('are led by a bigger wolf', () => {
    const { herd } = packNear(150);
    const [leader, ...rest] = herd.animals;
    expect(leader.kind).toBe('alpha');
    expect(rest.every(a => a.kind === 'wolf')).toBe(true);
    expect(leader.rig.shoulder).toBeGreaterThan(rest[0].rig.shoulder * 1.1);
  });

  it('never hunt you when they are not bold', () => {
    const { herd, step, bites } = packNear(120, 0);
    let stalked = false;
    step(900, () => (stalked ||= herd.mode === 'stalk'));
    expect(stalked).toBe(false);
    expect(bites.length).toBe(0);
  });

  it('are boldest in winter and when you are weak', () => {
    const [spring, summer, fall, winter] = [0, 1, 2, 3].map(s => packBoldness(s, 100, 0));
    expect(summer).toBeLessThan(spring);
    expect(spring).toBeLessThan(fall);
    expect(fall).toBeLessThan(winter);
    expect(packBoldness(1, 30, 0)).toBeGreaterThan(summer);
    expect(packBoldness(1, 100, 30)).toBeGreaterThan(summer);
  });

  it('spread round you, creep in, and rush in from behind to bite, one at a time', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.05);
    const p = packNear(150);
    p.stalked();
    p.you.facing = wrap(p.towards() + Math.PI); // your back to them
    p.step(60);
    // Out either side of you as well as in front.
    const round = p.herd.animals.map(a => wrap(Math.atan2(a.x - p.px, a.z - p.pz) - p.towards()));
    expect(Math.max(...round) - Math.min(...round)).toBeGreaterThan(2);
    expect(p.bites.length).toBe(0); // not yet: still creeping in
    p.step(240);
    expect(p.bites.length).toBeGreaterThan(5);
    expect(p.bites.every(b => b.a.kind === 'wolf')).toBe(true); // the leader keeps back
    expect(p.bites.every(b => !b.faced)).toBe(true);
    expect(p.herd.mode).toBe('stalk');
  });

  it('keep further off where you look, bite only from where you are not looking, and break if you stare their leader down', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.05);
    const p = packNear(150);
    p.stalked();
    const leader = p.herd.animals[0];
    p.you.facing = p.towards();
    p.step(300, () => p.herd.hold <= H.near + 0.5);
    p.step(2);
    const others = Math.min(...p.herd.animals.slice(1).map(p.distance));
    expect(p.distance(leader) - others).toBeGreaterThan(H.faced * 0.6);
    p.step(120, () => p.herd.mode !== 'stalk');
    expect(p.herd.mode).toBe('flee');
    expect(p.bites.every(b => !b.faced)).toBe(true);
    // And then they leave you be.
    let again = false;
    p.step(H.scared - 5, () => (again ||= p.herd.mode === 'stalk'));
    expect(again).toBe(false);
  });

  it('fall back from a shot, and a second drives them off', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.02);
    const p = packNear(150, 0.35);
    p.stalked();
    p.step(150);
    const held = p.herd.hold;
    p.herds.startle(p.px, p.pz, 500);
    expect(p.herd.mode).toBe('stalk');
    expect(p.herd.hold).toBeGreaterThan(held + 10);
    p.step(5);
    p.herds.startle(p.px, p.pz, 500);
    expect(p.herd.mode).toBe('flee');
    let again = false;
    p.step(H.scared - 5, () => (again ||= p.herd.mode === 'stalk'));
    expect(again).toBe(false);
  });

  it('scatter at once from the Shrieking Coil, and leave you be', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.05);
    const p = packNear(150);
    p.stalked();
    p.step(60);
    p.herds.rout(p.px, p.pz, 400);
    expect(p.herd.mode).toBe('flee');
    let again = false;
    p.step(H.scared - 5, () => (again ||= p.herd.mode === 'stalk'));
    expect(again).toBe(false);
  });

  it('scatter if you shoot one of them, and hunt you no more once their leader is dead', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.05);
    const p = packNear(150);
    p.stalked();
    p.step(30);
    p.herds.wound(p.herd, p.herd.animals[1], 'leg', 0, -1, p.px, p.pz);
    expect(p.herd.mode).toBe('flee');

    const q = packNear(150);
    q.stalked();
    q.step(30);
    q.herds.wound(q.herd, q.herd.animals[0], 'head', 0, -1, q.px, q.pz);
    expect(q.herd.mode).toBe('flee');
    expect(q.herd.broken).toBe(true);
    let again = false;
    q.step(1800, () => (again ||= q.herd.mode === 'stalk'));
    expect(again).toBe(false);
  });

  it('leave you be 3 minutes for a scare, 5 for a wolf killed, 10 for a second, and for good after a third', () => {
    expect(H.scared).toBe(180);
    const p = packNear(150, 0), kill = () => p.herds.wound(p.herd, p.herd.animals[1], 'head', 0, -1, p.px, p.pz);
    kill(); // whether or not they were hunting you
    expect(p.herd.spent).toBe(300);
    kill();
    expect(p.herd.spent).toBe(600);
    expect(p.herd.broken).toBe(false);
    // Hunting you, a kill counts for more than the scare.
    const q = packNear(150);
    vi.spyOn(Math, 'random').mockReturnValue(0.05);
    q.stalked();
    q.herds.wound(q.herd, q.herd.animals[1], 'head', 0, -1, q.px, q.pz);
    expect(q.herd.spent).toBe(300);
    if (p.herd.animals.length > 1) { kill(); expect(p.herd.broken).toBe(true); }
    else throw new Error('this pack is too small to test a third');
  });

  it('mind just as much when one dies later of its wounds', () => {
    const p = packNear(150, 0), a = p.herd.animals[1];
    p.herds.wound(p.herd, a, 'body', 0, -1, p.px, p.pz);
    expect(p.herd.dead).toBe(0);
    const alone = [...p.herds.live.values()].find(h => h.animals.includes(a))!;
    p.herds.wound(alone, a, 'head', 0, -1, p.px, p.pz);
    expect(p.herd.dead).toBe(1);
    expect(p.herd.spent).toBe(300);
  });

  it('keep off you by a fire, and give up on you there', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.05);
    const p = packNear(150);
    p.stalked();
    p.you.facing = wrap(p.towards() + Math.PI);
    p.herds.fires = () => [{ x: p.px + 1, z: p.pz }];
    let closest = Infinity;
    p.step(H.patience + 5, () => p.herd.mode !== 'stalk');
    p.step(0);
    for (const a of p.herd.animals) closest = Math.min(closest, p.distance(a));
    expect(p.bites.length).toBe(0);
    expect(p.herd.mode).not.toBe('stalk');
    expect(p.herd.spent).toBeGreaterThan(0);
    expect(closest).toBeGreaterThan(H.fire);
  });

  it('come in at once if you run', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.05);
    const p = packNear(150);
    p.stalked();
    p.you.facing = wrap(p.towards() + Math.PI);
    p.you.running = true;
    p.step(40, () => p.bites.length > 0);
    expect(p.bites.length).toBeGreaterThan(0);
  });
});
