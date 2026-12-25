// Whole days in every village and homestead. Apart from village.test.ts so that the two run at once.

import { beforeAll, describe, expect, it } from 'vitest';
import type { Village } from './village';
import { PLACES } from './villagePlaces';
import type { Waterside } from './waterside';

describe.each(Object.keys(PLACES))('%s', name => {
  let village: Village;
  beforeAll(() => { village = PLACES[name](); });

  it('is as big as a village should be, or small enough for a homestead to fit where a village wouldn’t', () => {
    const reach = Math.max(...village.people.map(v => Math.hypot(v.home.x, v.home.z)));
    if (name.includes('village')) expect(reach).toBeGreaterThan(25); else expect(reach).toBeLessThan(16);
  });

  it('has nobody standing or walking inside anything, all day', () => {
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
