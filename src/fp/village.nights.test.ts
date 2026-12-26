// Nights in every village and homestead: everyone goes home to bed, on foot, and is back by morning.

import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Village } from './village';
import { PLACES } from './villagePlaces';
import { Waterside } from './waterside';

const EYE = new THREE.Vector3(0, 1.6, 0), HOUR = 25; // seconds in one, in the game

// Lets the hours pass as in the game, with you there.
function pass(village: Village, from: number, to: number, each: () => void = () => {}) {
  const dt = 0.1;
  for (let h = from, t = 0; h < to; h += dt / HOUR, t += dt) { village.update(dt, t, 1, EYE, { hour: h % 24, unseen: false }); each(); }
}

describe.each(Object.keys(PLACES))('a night in %s', name => {
  let village: Village;
  const strays = new Set<string>(), stuck = new Set<string>(), stops = new Map<object, number>();
  let up = 0, evening = 0;
  beforeAll(() => {
    village = PLACES[name]();
    evening = village.people.length;
    pass(village, 19, 26.5, () => {
      for (const v of village.people) {
        if (v.night?.strayed) strays.add(v.role);
        const n = v.night, path = n?.phase === 'leaving' ? n.path : null;
        if (!n || !path) continue;
        if (!stops.has(v)) stops.set(v, path.length);
        if (path.length === stops.get(v) || path.length <= n.way.length) continue; // still getting clear of their seat, or on the doorstep
        const { x, y, z } = v.person.position;
        if (village.solids.blocked(x, z, y, 0.15)) stuck.add(`${v.role} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        if (village instanceof Waterside && y < 0) stuck.add(`${v.role} in the water at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
    });
    up = village.people.filter(v => !v.abed && v.person.act !== 'lead').length;
  });

  it('has everyone find the way home', () => { expect([...strays]).toEqual([]); });
  it('has nobody walk through anything', () => { expect([...stuck]).toEqual([]); });
  it('leaves one or two up in a village, and nobody in a homestead', () => {
    if (name.includes('village')) { expect(up).toBeGreaterThan(0); expect(up).toBeLessThanOrEqual(2); } else expect(up).toBe(0);
    expect(evening).toBeGreaterThan(up);
  });
  // Some of the Lethmari work ashore, a couple of hours' walk away as the game's clock goes.
  it('has them all back where they were before noon', () => {
    pass(village, 26.5, 35);
    for (const v of village.people.filter(v => v.night)) {
      expect(v.abed).toBe(false);
      expect(v.night!.phase).toBe('up');
      if (!v.route) expect(Math.hypot(v.person.position.x - v.home.x, v.person.position.z - v.home.z)).toBeLessThan(0.01);
    }
  });
});
