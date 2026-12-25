import * as THREE from 'three';
import { beforeAll, expect, it } from 'vitest';
import { WAY_IN, YOU } from './commodoresTent';
import { ExpeditionCamp } from './expeditionCamp';

// Smoke's puffs are painted on a canvas, which there isn't one of here.
beforeAll(() => {
  const context = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  (globalThis as { document?: unknown }).document ??= { createElement: () => ({ getContext: () => context }) };
});

it('leaves the way clear to walk in to be briefed', () => {
  const { solids, commodore } = new ExpeditionCamp(new THREE.MeshBasicMaterial());
  const tentZ = commodore.home.z - 1.45; // the tent's middle, in the camp's frame: he stands that far behind it
  expect(WAY_IN[WAY_IN.length - 1]).toEqual(YOU);
  for (const [i, to] of WAY_IN.slice(1).entries()) for (let t = 0; t <= 1; t += 0.01) {
    const from = WAY_IN[i], x = from.x + (to.x - from.x) * t, z = tentZ + from.z + (to.z - from.z) * t;
    expect(solids.blocked(x, z, 0.1, 0.4), `${x}, ${z}`).toBe(false);
  }
});
