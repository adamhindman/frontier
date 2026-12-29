import { afterEach, describe, it, expect, vi } from 'vitest';
import type { Biome } from '../biomes';
import { coatFor } from './animalShapes';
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
  it('are grey or tawny, but for a leader who is white or black, one as often as the other', () => {
    const picks = Array.from({ length: 100 }, (_, i) => i / 100), names = (kind: string) => picks.map(p => coatFor(kind, p, 0.5).name);
    expect(new Set(names('wolf'))).toEqual(new Set(['grey', 'tawny']));
    expect(names('alpha').filter(n => n === 'white')).toHaveLength(50);
    expect(names('alpha').filter(n => n === 'black')).toHaveLength(50);
    // The leader is far lighter or darker than any other wolf, however each is shaded.
    const light = (kind: string) => picks.flatMap(p => [0, 1].map(shade => coatFor(kind, p, shade).coat[1]));
    const others = light('wolf');
    for (const l of light('alpha')) expect(l > Math.max(...others) * 1.5 || l < Math.min(...others) / 1.5).toBe(true);
  });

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
    p.step(H.patience + 90, () => p.herd.mode !== 'stalk'); // (they've first to come up to it)
    p.step(0);
    for (const a of p.herd.animals) closest = Math.min(closest, p.distance(a));
    expect(p.bites.length).toBe(0);
    expect(p.herd.mode).not.toBe('stalk');
    expect(p.herd.spent).toBeGreaterThan(0);
    expect(closest).toBeGreaterThan(H.fire);
  });

  it('are drawn to you by your fire, circle it at a distance, watching you and howling, and come in once it’s out', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.05);
    const p = packNear(150);
    let lit = true;
    p.herds.fires = () => lit ? [{ x: p.px + 1, z: p.pz }] : [];
    p.stalked(); // though you were by it all along
    p.step(100, () => p.herd.hold < H.keep + H.sway);
    p.step(20);
    // All round you, not to one side.
    const angles = p.herd.animals.map(a => Math.atan2(a.x - p.px, a.z - p.pz)).sort((a, b) => a - b);
    const gaps = angles.map((a, i) => (angles[i + 1] ?? angles[0] + Math.PI * 2) - a);
    expect(Math.max(...gaps)).toBeLessThan(Math.PI * 2 / angles.length + 0.8);
    let howls = 0, was = false, nearest = Infinity, furthest = 0, round = 0, last = p.herd.ring;
    const howled = new Set<Animal>();
    p.step(100, () => {
      if (p.herd.howling >= 0 && !was) howls++;
      was = p.herd.howling >= 0;
      for (const a of p.herd.animals) {
        if (a.m.howl > 0.8) howled.add(a);
        nearest = Math.min(nearest, p.distance(a)); furthest = Math.max(furthest, p.distance(a));
      }
      round += wrap(p.herd.ring - last); last = p.herd.ring;
      return false;
    });
    expect(howls).toBeGreaterThan(2);
    expect(howled.size).toBe(p.herd.animals.length);
    expect(Math.abs(round)).toBeGreaterThan(1.5);
    expect(nearest).toBeGreaterThan(H.fire + 5);
    expect(furthest).toBeLessThan(H.keep + H.sway + 8);
    expect(p.bites.length).toBe(0);
    lit = false;
    p.step(60, () => p.bites.length > 0);
    expect(p.bites.length).toBeGreaterThan(0);
  });

  // A doe lying dead `east` metres from the pack, you well away.
  const withDoe = (east: number, kind = 'doe') => {
    const p = packNear(500, 0), a = p.herd.animals[0];
    const doe: Animal = { ...a, kind, x: p.herd.x + east, z: p.herd.z, m: { ...a.m, limp: 1 } };
    p.herd.fallen.push(doe);
    const off = (w: Animal) => Math.hypot(w.x - doe.x, w.z - doe.z);
    return { ...p, doe, off };
  };

  it('come to a carcass they smell, gather round it and eat it, but not one of their own', () => {
    const p = withDoe(500), eaten: Animal[] = [];
    p.herds.eaten = c => eaten.push(c);
    p.step(400, () => p.herd.fed > 20);
    expect(p.herd.meal).toBe(p.doe);
    expect(Math.max(...p.herd.animals.map(p.off))).toBeLessThan(4);
    expect(p.herd.animals.some(w => w.m.graze > 0.8)).toBe(true);
    p.step(320, () => eaten.length > 0);
    expect(eaten).toEqual([p.doe]);
    const q = withDoe(200, 'wolf');
    q.step(10);
    expect(q.herd.scent).toBeNull();
  });

  it('raid a rack, but only prowl round it while a fire burns there, or when you’ve scared them', () => {
    const p = packNear(500, 0), raids: unknown[] = [];
    const rack = { x: p.herd.x + 250, z: p.herd.z, reach: 500, key: {}, guarded: true };
    p.herds.larders = () => raids.length ? [] : [rack];
    p.herds.raided = (l, by) => raids.push([l.key, by]);
    p.step(240);
    expect(p.herd.scent?.prowl).toBe(true);
    expect(Math.min(...p.herd.animals.map(a => Math.hypot(a.x - rack.x, a.z - rack.z)))).toBeGreaterThan(60);
    rack.guarded = false;
    p.herd.spent = 60;
    p.step(5);
    expect(p.herd.scent).toBeNull();
    p.step(400, () => raids.length > 0);
    expect(raids).toEqual([[rack.key, 'wolves']]);
  });

  it('leave a carcass by a fire alone', () => {
    const p = withDoe(100);
    p.herds.fires = () => [{ x: p.doe.x + 3, z: p.doe.z }];
    p.step(10);
    expect(p.herd.scent).toBeNull();
  });

  // A pack that raids a village (errands.ts), lying up 400 m from its kill, and the hour. You're 700 m off till you move.
  const raiding = () => {
    const herds = new Herds(flat('snow'), 'test'), at = { hour: 12, day: 10, x: 400, z: 700 };
    herds.shuns = () => true; // no others
    herds.boldness = () => 0;
    const bait = herds.layDead('goat', 400, 0, 0, M, 1), members = [0, 1, 2, 3].map(i => ({ kind: i ? 'wolf' : 'alpha', dx: i * 2, dy: 0, coat: 0.2, shade: 0.5 }));
    herds.raids = () => [{ plan: { id: 'raid:v', kind: 'wolf', x: 0, y: 0, members }, bait, village: { x: 500, z: 0, r: 50 } }];
    const step = (seconds: number, until = () => false) => {
      for (let t = 0; t < seconds && !until(); t += 0.05) { herds.day = at.day + at.hour / 24; herds.update(0.05, at.x, at.z, M, 1, at.hour); }
    };
    step(0.1);
    const herd = herds.live.get('raid:v')!;
    return { herds, herd, at, bait, step, fromBait: () => Math.hypot(herd.x - bait.x, herd.z - bait.z), fromHome: () => Math.hypot(herd.x - herd.homeX, herd.z - herd.homeZ) };
  };

  it('that raid a village lie up by day, come to their kill at night without eating it up, and go home by morning', () => {
    const p = raiding();
    p.step(120);
    expect(p.fromHome()).toBeLessThan(30);
    p.at.hour = 22;
    p.step(600, () => p.fromBait() < 10);
    expect(p.fromBait()).toBeLessThan(10);
    p.step(400);
    expect(p.fromBait()).toBeLessThan(10);
    p.at.hour = 7; p.at.day = 11;
    p.step(900, () => p.fromHome() < 20);
    expect(p.fromHome()).toBeLessThan(20);
  });

  it('that raid a village keep off for the night if they’re scared away, and are back the next', () => {
    const p = raiding();
    p.at.hour = 21;
    p.step(600, () => p.fromBait() < 10);
    p.herds.rout(p.bait.x, p.bait.z, 200);
    p.step(1);
    p.step(300, () => p.herd.mode === 'calm');
    p.step(600);
    expect(p.herd.scent).toBeNull();
    expect(p.fromBait()).toBeGreaterThan(200);
    p.at.day = 11;
    p.step(900, () => p.fromBait() < 10);
    expect(p.fromBait()).toBeLessThan(10);
  });

  it('that raid a village hunt you at night, whatever the season, as soon as you’re in reach', () => {
    const p = raiding();
    let bites = 0;
    p.herds.bite = () => { bites++; return true; };
    p.at.hour = 22;
    p.step(600, () => p.fromBait() < 10);
    Object.assign(p.at, { x: 400, z: 200 });
    p.step(20, () => p.herd.mode === 'stalk');
    expect(p.herd.mode).toBe('stalk');
    p.step(150, () => bites > 0);
    expect(bites).toBeGreaterThan(0);
  });

  it('that raid a village come at you by day if they notice you, instead of running, but not from far off', () => {
    const p = raiding();
    Object.assign(p.at, { x: 0, z: 120 });
    p.step(120);
    expect(p.herd.mode).toBe('calm');
    Object.assign(p.at, { x: 0, z: 25 });
    const seen = new Set<string>();
    p.step(10, () => (seen.add(p.herd.mode), p.herd.mode === 'stalk'));
    expect(p.herd.mode).toBe('stalk');
    expect(seen).not.toContain('flee');
  });

  it('that raid a village come at whoever shoots at them, and take more shots to break than others', () => {
    const p = raiding(), shots = (step: () => void, herd: { mode: string }, fire: () => void) => { let n = 0; while (herd.mode === 'stalk' || !n) { fire(); n++; step(); } return n; };
    Object.assign(p.at, { x: 0, z: 100 });
    p.step(1);
    const raiders = shots(() => p.step(0.1), p.herd, () => p.herds.startle(p.at.x, p.at.z, 400));
    const q = packNear(100);
    q.stalked();
    expect(raiders).toBeGreaterThan(shots(() => q.step(0.1), q.herd, () => q.herds.startle(q.px, q.pz, 400)));
  });

  it('that raid a village leave you be inside it, and break off if you get back there', () => {
    const p = raiding();
    p.at.hour = 22;
    p.step(600, () => p.fromBait() < 10);
    Object.assign(p.at, { x: 500, z: 30 });
    p.step(60, () => p.herd.mode === 'stalk');
    expect(p.herd.mode).not.toBe('stalk');
    Object.assign(p.at, { x: 500, z: 120 });
    p.step(20, () => p.herd.mode === 'stalk');
    expect(p.herd.mode).toBe('stalk');
    p.step(30);
    Object.assign(p.at, { x: 500, z: 30 });
    p.step(1);
    expect(p.herd.mode).not.toBe('stalk');
    // They're soon back at their kill, the same night.
    p.step(60);
    p.step(600, () => p.fromBait() < 10);
    expect(p.fromBait()).toBeLessThan(10);
  });

  it('that raid a village never come back once their leader is dead', () => {
    const p = raiding(), fell: string[] = [];
    p.herds.fell = (herd, a) => fell.push(`${herd.plan.id} ${a.kind}`);
    p.at.hour = 21;
    p.step(600, () => p.fromBait() < 10);
    p.herds.wound(p.herd, p.herd.animals[0], 'head', 0, -1, p.bait.x, p.bait.z + 50);
    expect(fell).toEqual(['raid:v alpha']);
    p.at.day = 11;
    p.step(5);
    expect(p.herd.bait).toBeNull();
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
