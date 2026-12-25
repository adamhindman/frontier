// How each kind of ruins looks once drawn in full.

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { RUIN_KINDS } from './ruinKinds';
import { RuinSites } from './ruinSites';
import { Solids } from './solids';

const slope = (x: number, z: number) => 30 + x * 0.08 - z * 0.05;

describe.each(RUIN_KINDS)('a %s, drawn', kind => {
  it.each(['a', 'b'])('is whole, not too heavy, and leaves its carvings in the open (seed %s)', seed => {
    const sites = new RuinSites(seed, new Solids(), undefined, { drawn: slope, warm: () => false, species: () => ['oak'] });
    sites.sync([{ id: 'ruins_0', tile: { tileX: 20, tileY: -10 }, carvings: 5, kind, name: 'Castra Cisensis' }], 6, slope);
    const before = new Set(sites.group.children);
    sites.update(120, -60, Infinity);
    const detail = sites.group.children.find(o => !before.has(o))!;
    expect(detail).toBeDefined();
    let triangles = 0;
    for (const m of detail.children as THREE.Mesh[]) {
      const p = m.geometry.getAttribute('position');
      triangles += p.count / 3;
      expect((p.array as Float32Array).some(v => !Number.isFinite(v))).toBe(false);
    }
    expect(triangles).toBeGreaterThan(20_000);
    expect(triangles).toBeLessThan(350_000);

    // From each carving out to where you'd stand to read it, nothing is drawn in the way.
    detail.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    for (const c of sites.carvingsOf('ruins_0')) {
      c.updateMatrixWorld(true);
      const out = new THREE.Vector3(0, 0, 1).applyQuaternion(c.quaternion);
      for (const [u, v] of [[0, 0], [-0.4, -0.2], [0.4, -0.2], [-0.4, 0.2], [0.4, 0.2]]) {
        const from = c.localToWorld(new THREE.Vector3(u, v, 0.04)); // where the paint is
        ray.set(from, out);
        ray.far = 1;
        const hits: THREE.Intersection[] = [];
        for (const m of detail.children as THREE.Mesh[]) THREE.Mesh.prototype.raycast.call(m, ray, hits);
        expect(hits.length, `stage ${c.userData.stage} at ${u}, ${v}`).toBe(0);
        // And there's stone close behind the paint, but for the joints, so none of it hangs in the air.
        const backed = [[0, 0], [0.05, 0.03], [-0.05, -0.03], [0.03, -0.05]].some(([du, dv]) => {
          ray.set(c.localToWorld(new THREE.Vector3(u + du, v + dv, 0.04)), out.clone().negate());
          ray.far = 0.2;
          const behind: THREE.Intersection[] = [];
          for (const m of detail.children as THREE.Mesh[]) THREE.Mesh.prototype.raycast.call(m, ray, behind);
          return behind.length > 0;
        });
        expect(backed, `stage ${c.userData.stage} on stone at ${u}, ${v}`).toBe(true);
      }
    }

    // Left far behind, it's plain blocks again.
    sites.update(5000, 0, Infinity);
    expect(sites.group.children).not.toContain(detail);
  });
});
