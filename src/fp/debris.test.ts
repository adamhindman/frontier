import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Debris } from './debris';
import { Solids, type Block } from './solids';
import { METRES_PER_TILE as M, createTerrain, drawnHeight, findStart } from './terrain';

const terrain = createTerrain('expedition-1'), start = findStart(terrain);
const grey = new THREE.Color(0.2, 0.2, 0.2);
const MOUNTAINS = { x: 568, y: 1229 }, WOODS = { x: -1444, y: 33 };

function scatter({ x, y }: { x: number; y: number }, isClear: (x: number, y: number, r: number) => boolean = () => true) {
  const solids = new Solids(), blocks: Block[] = [], add = solids.add.bind(solids);
  solids.add = (id, bx, bz, list) => { blocks.push(...list); add(id, bx, bz, list); };
  const debris = new Debris(terrain, solids, () => grey, isClear);
  debris.update(x, y, M, 1, Infinity);
  const things: { id: string; x: number; y: number; foot: number; top: number }[] = [];
  const matrix = new THREE.Matrix4(), at = new THREE.Vector3();
  for (const mesh of debris.group.children as THREE.InstancedMesh[]) {
    mesh.geometry.computeBoundingBox();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      at.setFromMatrixPosition(matrix).add(mesh.position);
      const box = mesh.geometry.boundingBox!.clone().applyMatrix4(matrix);
      things.push({ id: mesh.name, x: at.x / M, y: at.z / M, foot: at.y, top: box.max.y });
    }
  }
  return { debris, solids, blocks, things };
}

describe('Debris', () => {
  it('suits the country, and is the same each time', () => {
    const ids = (place: typeof start) => new Set(scatter(place).things.map(t => t.id));
    for (const id of ['boulder', 'slab', 'stones', 'scree']) expect(ids(MOUNTAINS)).toContain(id);
    for (const id of ['log', 'stump', 'limb', 'brown_caps', 'red_caps']) expect(ids(WOODS)).toContain(id);
    expect(scatter(WOODS).things).toEqual(scatter(WOODS).things);
  });

  it('lies on the ground as drawn, dry, and too low to pass for a landmark', () => {
    for (const place of [start, MOUNTAINS, WOODS]) {
      const { things } = scatter(place), height = drawnHeight(terrain);
      expect(things.length).toBeGreaterThan(50);
      expect(things.filter(t => terrain.sample(t.x, t.y).wet > 0)).toEqual([]);
      expect(things.filter(t => Math.abs(t.foot - height(t.x, t.y)) > 0.2)).toEqual([]);
      // Measured from the foot, so what a log gains by lying up a slope is counted too.
      expect(things.filter(t => !['log', 'limb', 'driftwood'].includes(t.id) && t.top - t.foot > 2.4)).toEqual([]);
    }
  });

  it('is solid where it looks solid, and gone once you leave it behind', () => {
    const { debris, solids, blocks, things } = scatter(MOUNTAINS);
    const boulders = things.filter(t => t.id === 'boulder');
    expect(boulders.length).toBeGreaterThan(10);
    for (const b of boulders) expect(solids.floorAt(b.x * M, b.y * M, Infinity)).not.toBeNull();
    expect(blocks.some(b => solids.blocked(b.x, b.z, b.y0 + 1))).toBe(true);
    debris.update(start.x, start.y, M, 1, 0);
    for (const b of boulders) expect(solids.floorAt(b.x * M, b.y * M, Infinity)).toBeNull();
  });

  it('keeps off what must stay clear', () => {
    const { things } = scatter(WOODS, x => x > WOODS.x);
    expect(things.length).toBeGreaterThan(20);
    expect(things.filter(t => t.x < WOODS.x - 0.01)).toEqual([]);
  });
});
