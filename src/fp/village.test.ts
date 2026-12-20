import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { AurenniVillage } from './aurenniVillage';
import { HarganVillage } from './harganVillage';
import { AurenniHomestead, HarganHomestead } from './homesteads';
import type { Village } from './village';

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
};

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

describe('a homestead', () => {
  it('is small enough to fit where a village wouldn’t', () => {
    for (const [name, build] of Object.entries(PLACES)) {
      const reach = Math.max(...build().people.map(v => Math.hypot(v.home.x, v.home.z)));
      if (name.includes('village')) expect(reach, name).toBeGreaterThan(25); else expect(reach, name).toBeLessThan(16);
    }
  });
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
