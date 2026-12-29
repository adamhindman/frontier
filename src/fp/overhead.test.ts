import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildHome } from './homeShapes';
import { buildHumbleHome } from './humbleHomes';
import { createModelObject } from './landmarkModels';
import { CityBuilder } from './cityKit';
import { buildModel } from './landmarkShapes';
import { overhead } from './overhead';
import { NATION_IDS } from './peoples';
import { RUIN_KINDS } from './ruinKinds';
import { RuinSites } from './ruinSites';
import { Solids } from './solids';
import { BARE_SHEDS } from './trees';
import { wonderModel } from './wonderShapes';

const EYE = 1.7;
const plain = new THREE.MeshBasicMaterial();
const roofOver = (groups: THREE.Object3D[], eye: THREE.Vector3) => overhead(groups, eye).roof;

// A model stood somewhere in the world, turned.
function stood(geometry: THREE.BufferGeometry, x = 500, y = 40, z = -300, turned = 1.1, mirror = false) {
  const g = new THREE.Group(), o = createModelObject({ geometry, solid: [], lights: [], plume: null }, plain);
  o.position.set(x, y, z);
  o.rotation.y = turned;
  if (mirror) o.scale.x = -1;
  g.add(o);
  g.updateMatrixWorld(true);
  return { g, at: (lx: number, ly: number, lz: number) => o.localToWorld(new THREE.Vector3(lx, ly, lz)) };
}

describe('a roof over your head', () => {
  it.each(NATION_IDS)('is there in the middle of %s houses, whichever way they face, but not outside', nation => {
    for (const home of [buildHome(nation), buildHumbleHome(nation)]) for (const mirror of [false, true]) {
      const { g, at } = stood(home.model.geometry, 500, 40, -300, 1.1, mirror), inside = home.way[home.way.length - 1];
      expect(roofOver([g], at(inside[0], inside[1] + (nation === 'hargan' ? 1.2 : EYE), inside[2]))).toBe(1); // you'd have to stoop in their wagons
      expect(roofOver([g], at(40, EYE, 0))).toBe(0);
    }
  });

  it('isn’t a tree, nor what’s below your eyes, and an edge covers only some of you', () => {
    const tree = new CityBuilder('t');
    tree.tree(0, 0, 1);
    const wood = stood(tree.build().geometry);
    expect(overhead([wood.g], wood.at(0.8, EYE, 0))).toEqual({ roof: 0, leaves: 1 });
    expect(overhead([wood.g], wood.at(20, EYE, 0))).toEqual({ roof: 0, leaves: 0 });
    // Once the leaves are down, its boughs keep a little off.
    const bare = overhead([wood.g], wood.at(0.8, EYE, 0), true);
    expect(bare.roof).toBe(0);
    expect(bare.leaves).toBeLessThanOrEqual(BARE_SHEDS * 5 / 3);
    const slab = new CityBuilder('s');
    slab.box(0, 3, 0, 4, 0.2, 4, '#888888', false);
    const s = stood(slab.build().geometry);
    expect(roofOver([s.g], s.at(0, EYE, 0))).toBe(1);
    expect(roofOver([s.g], s.at(0, 3.5, 0))).toBe(0);
    const edge = roofOver([s.g], s.at(2.3, EYE, 0));
    expect(edge).toBeGreaterThan(0.1);
    expect(edge).toBeLessThan(0.9);
    s.g.visible = false;
    expect(roofOver([s.g], s.at(0, EYE, 0))).toBe(0);
  });

  it('isn’t the great oak that has split a tower, whose leaves reach well past the walls', () => {
    const { g, at } = stood(buildModel('tree_tower', 'split').geometry);
    expect(overhead([g], at(0, EYE, 11))).toEqual({ roof: 0, leaves: 1 });
  });

  it('is there in the room in a hollow giant, but beside any giant there are only leaves', () => {
    for (const shape of ['giant', 'hollow'] as const) {
      const mesh = new THREE.InstancedMesh(wonderModel(shape, 0).geometry, plain, 2), g = new THREE.Group();
      mesh.setMatrixAt(0, new THREE.Matrix4().setPosition(900, 0, 0));
      mesh.setMatrixAt(1, new THREE.Matrix4().makeRotationY(2).scale(new THREE.Vector3(1.2, 1.2, 1.2)).setPosition(100, 20, 50));
      mesh.userData.trunk = 2.7;
      g.position.set(1000, 0, 1000);
      g.add(mesh);
      g.updateMatrixWorld(true);
      const at = (x: number) => new THREE.Vector3(1100 + x, 20 + EYE, 1050);
      expect(overhead([g], at(4.6)), shape).toEqual({ roof: 0, leaves: 1 });
      expect(overhead([g], at(30)), shape).toEqual({ roof: 0, leaves: 0 });
      if (shape === 'hollow') expect(overhead([g], at(0)).roof).toBe(1);
    }
  });

  it('can be found in ruins that still have some', () => {
    for (const kind of RUIN_KINDS) {
      const sites = new RuinSites('a', new Solids(), undefined, { drawn: () => 30, warm: () => false, species: () => ['oak'] });
      sites.sync([{ id: 'ruins_0', tile: { tileX: 20, tileY: -10 }, kind }], 6, () => 30);
      sites.update(120, -60, Infinity);
      sites.group.updateMatrixWorld(true);
      let covered = 0;
      for (let x = -45; x <= 45; x += 5) for (let z = -45; z <= 45; z += 5) {
        if (roofOver([sites.group], new THREE.Vector3(120 + x, 30 + EYE, -60 + z)) === 1) covered++;
      }
      expect(covered, kind).toBeGreaterThan(0);
    }
  });
});
