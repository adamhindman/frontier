import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import type { Biome } from '../biomes';
import { fallenUnder, hitAnimal, middleOf } from './animalHits';
import { HERDS, Herds, WOUNDS, type Animal, type Herd, type HerdTerrain } from './herds';
import { Solids } from './solids';

const flat = (biome: Biome): HerdTerrain => ({
  sample: () => ({ height: 10, waterLevel: 0, wet: -1, elev: 0.5, moist: 0.5, lake: -1 }),
  biomeOf: () => biome,
});
const M = 6;

// A live herd of a kind, and one of its animals stood by itself, facing +z.
function standing(kind: string) {
  const home = Object.keys(HERDS[kind].home)[0] as Biome, herds = new Herds(flat(home), 'test');
  for (let x = 0; x < 200; x++) {
    herds.update(0, x * 400, 0, M, 1);
    const herd = [...herds.live.values()].find(h => h.plan.kind === kind);
    if (!herd) continue;
    const a = herd.animals[0];
    Object.assign(a, { x: herd.x + 3000, z: herd.z, heading: 0, pitch: 0, roll: 0 });
    Object.assign(a.m, { graze: 0, rest: 0, look: 0, speed: 0 });
    return { herds, herd, a, at: { x: x * 400, z: 0 } };
  }
  throw new Error(`no ${kind}`);
}
// Fired level from its left side, at a spot on it: metres up and along.
const broadside = (herds: Herds, a: Animal, up: number, along: number) =>
  hitAnimal(herds.live.values(), new THREE.Vector3(a.x + 40, a.y + up, a.z + along), new THREE.Vector3(-1, 0, 0), 300);

describe('a ball', () => {
  it('finds the heart, lungs, head, gut and legs of every kind where they are', () => {
    for (const kind of Object.keys(HERDS)) {
      const { herds, a } = standing(kind), { rig } = a;
      a.m.alert = 0;
      const still = !rig.hops; // a rabbit crouches, so its parts are lower
      if (!still) { expect(broadside(herds, a, rig.leg * 0.8, 0)?.animal, kind).toBe(a); continue; }
      expect(broadside(herds, a, rig.heart.at[1], rig.heart.at[2])?.zone, kind).toBe('heart');
      expect(broadside(herds, a, rig.lungs.at[1] + rig.lungs.r * 0.5, rig.lungs.at[2] - rig.lungs.r * 0.5)?.zone, kind).toBe('lungs');
      expect(broadside(herds, a, rig.leg, rig.joints[0][2] - 0.1 * rig.shoulder)?.zone, kind).toBe('body');
      expect(broadside(herds, a, rig.shoulder * 0.12, rig.joints[4][2])?.zone, kind).toBe('leg');
      const [, y, z] = rig.joints[2]; // the nape: the head is ahead of it
      const head = [0.05, 0.1, 0.15].map(d => broadside(herds, a, y - d * 0.5, z + d)?.zone);
      expect(head, kind).toContain('head');
      expect(broadside(herds, a, rig.shoulder * 3, 0), kind).toBeNull();
    }
  });

  it('strikes where it is, however it faces, and the nearest first', () => {
    const { herds, herd, a } = standing('deer');
    a.heading = 1.1;
    const from = new THREE.Vector3(a.x - 30, a.y + a.rig.leg, a.z - 20), to = new THREE.Vector3(a.x, a.y + a.rig.leg, a.z);
    const hit = hitAnimal(herds.live.values(), from, to.clone().sub(from).normalize(), 300)!;
    expect(hit.animal).toBe(a);
    expect(hit.distance).toBeGreaterThan(from.distanceTo(to) - 1.2);
    expect(hit.distance).toBeLessThan(from.distanceTo(to));
    const nearer = herd.animals[1];
    Object.assign(nearer, { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2, heading: 0 });
    expect(hitAnimal(herds.live.values(), from, to.clone().sub(from).normalize(), 300)!.animal).toBe(nearer);
    expect(hitAnimal(herds.live.values(), from, to.clone().sub(from).normalize(), 5)).toBeNull();
  });

  it('stops at a wall', () => {
    const solids = new Solids(), wall = { x: 10, z: 0, rot: 0.3, w: 1, d: 6, y0: 0, y1: 3 };
    solids.add('wall', 10, 0, [wall]);
    expect(solids.strike({ x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, 50)).toBeCloseTo(10 - 0.5 / Math.cos(0.3), 1);
    expect(solids.strike({ x: 0, y: 4, z: 0 }, { x: 1, y: 0, z: 0 }, 50)).toBeNull();
    expect(solids.strike({ x: 0, y: 1, z: 0 }, { x: -1, y: 0, z: 0 }, 50)).toBeNull();
    expect(solids.strike({ x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, 5)).toBeNull();
  });
});

describe('animals that are shot at', () => {
  const herdOf = (kind: string) => {
    const s = standing(kind);
    const a = s.herd.animals[0];
    Object.assign(a, { x: s.herd.x, z: s.herd.z });
    return { ...s, a, x: s.herd.x, z: s.herd.z + 80 }; // you, well beyond where they'd mind you
  };
  const pass = (herds: Herds, x: number, z: number, seconds: number) => { for (let t = 0; t < seconds; t += 0.05) herds.update(0.05, x, z, M, 1); };
  const aloneWith = (herds: Herds, a: Animal) => [...herds.live.values()].find(h => [...h.animals, ...h.fallen].includes(a)) as Herd;

  it('bolt from the bang within earshot, and not beyond', () => {
    const { herds, herd, x, z } = herdOf('deer');
    herds.startle(x, z, 40);
    expect(herd.mode).toBe('calm');
    herds.startle(x, z, 300);
    expect(herd.mode).toBe('flee');
    pass(herds, x, z, 10);
    expect(Math.hypot(herd.x - x, herd.z - z)).toBeGreaterThan(110);
  });

  it('drop where they stand from a ball through the head or heart (a bear only the head), and lie on their side on the ground', () => {
    for (const kind of Object.keys(HERDS)) for (const zone of HERDS[kind].bear ? ['head'] as const : ['head', 'heart'] as const) {
      const { herds, herd, a, x, z } = herdOf(kind), alive = herd.animals.length;
      herds.wound(herd, a, zone, 0, -1, x, z);
      expect([herd.animals.length, herd.fallen]).toEqual([alive - 1, [a]]);
      pass(herds, x, z, 4);
      expect(Math.abs(a.roll)).toBeCloseTo(Math.PI / 2, 1);
      expect(Math.hypot(a.x - herd.homeX, a.z - herd.homeZ)).toBeLessThan(1);
      // Its middle is now half its width off the ground.
      const middle = a.y + a.rig.leg * Math.cos(a.roll) - 10;
      expect(middle).toBeGreaterThan(0.3 * a.rig.width);
      expect(middle).toBeLessThan(0.6 * a.rig.width);
    }
  });

  it('run on from a ball through the lungs, but not for long', () => {
    const { herds, herd, a, x, z } = herdOf('deer');
    herds.wound(herd, a, 'lungs', 0, -1, x, z);
    expect(herd.animals).not.toContain(a); // by itself now
    const alone = aloneWith(herds, a);
    pass(herds, x, z, 2);
    expect(alone.animals).toEqual([a]);
    pass(herds, x, z, 8);
    expect(alone.fallen).toEqual([a]);
    expect(Math.hypot(a.x - herd.homeX, a.z - herd.homeZ)).toBeGreaterThan(8);
  });

  it('fall behind when lamed, and live; a second ball in the leg doesn’t mend it', () => {
    const { herds, herd, a, x, z } = herdOf('deer');
    herds.wound(herd, a, 'leg', 0, -1, x, z);
    pass(herds, x, z, 8);
    const gone = (h: { x: number; z: number }) => Math.hypot(h.x - herd.homeX, h.z - herd.homeZ);
    expect(gone(a)).toBeGreaterThan(8);
    expect(gone(a)).toBeLessThan(gone(herd) * 0.7);
    expect(a.health).toBe(HERDS.deer.health - WOUNDS.leg.damage);
    herds.wound(aloneWith(herds, a), a, 'leg', 0, -1, x, z);
    expect([a.lame, aloneWith(herds, a).animals]).toEqual([true, [a]]);
  });

  it('can all be killed, and the herd doesn’t come back while you’re there', () => {
    const { herds, herd, x, z } = herdOf('deer'), all = herd.animals.length;
    while (herd.animals.length) herds.wound(herd, herd.animals[0], 'heart', 0, -1, x, z);
    pass(herds, x, z, 5);
    expect([herd.animals.length, herd.fallen.length, herds.live.get(herd.plan.id)]).toEqual([0, all, herd]);
  });

  it('can be picked out once they’ve come to rest, and taken away', () => {
    for (const kind of Object.keys(HERDS)) {
      const { herds, herd, a, x, z } = herdOf(kind);
      const look = (far: number) => {
        const at = middleOf(a), from = new THREE.Vector3(at.x, at.y + 1.6, at.z + 1.5);
        return fallenUnder(herds.live.values(), from, at.clone().sub(from).normalize(), far);
      };
      expect(look(3.5), kind).toBeNull(); // alive
      herds.wound(herd, a, 'head', 0, -1, x, z);
      expect(look(3.5), kind).toBeNull(); // still falling
      pass(herds, x, z, 4);
      expect(look(3.5), kind).toBe(a);
      expect(look(0.5), kind).toBeNull();
      expect([herds.take(a), herds.take(a), herd.fallen.length, look(3.5)]).toEqual([true, false, 0, null]);
    }
  });
});
