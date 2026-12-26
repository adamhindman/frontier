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

  it('has brown caps to pick, which stay picked when laid out again', () => {
    const { debris, things } = scatter(WOODS), caps = things.filter(t => t.id === 'brown_caps');
    const near = caps.sort((a, b) => Math.hypot(a.x - WOODS.x, a.y - WOODS.y) - Math.hypot(b.x - WOODS.x, b.y - WOODS.y))[0];
    const above = new THREE.Ray(new THREE.Vector3(near.x * M, near.foot + 1.6, near.y * M), new THREE.Vector3(0, -1, 0));
    const count = () => (debris.group.children as THREE.InstancedMesh[]).filter(m => m.name === 'brown_caps').reduce((n, m) => n + m.count, 0);
    expect(debris.patchUnder(above, 1)).toBeNull(); // out of reach
    const tile = debris.pick(debris.patchUnder(above, 4)!);
    expect(tile).toBe(`${Math.floor(near.x)},${Math.floor(near.y)}`);
    expect(debris.patchUnder(above, 4)).toBeNull();
    expect(count()).toBe(caps.length - 1);
    debris.isPicked = t => t === tile;
    debris.clear();
    debris.update(WOODS.x, WOODS.y, M, 1, Infinity);
    expect(debris.patchUnder(above, 4)).toBeNull();
    expect(count()).toBe(caps.length - 1);
  });

  it('has only the brown caps to pick, not the red', () => {
    const { debris, things } = scatter(WOODS);
    const nearest = (id: string) => things.filter(t => t.id === id).sort((a, b) => Math.hypot(a.x - WOODS.x, a.y - WOODS.y) - Math.hypot(b.x - WOODS.x, b.y - WOODS.y))[0];
    const under = (id: string) => { const t = nearest(id); return debris.patchUnder(new THREE.Ray(new THREE.Vector3(t.x * M, t.foot + 1.6, t.y * M), new THREE.Vector3(0, -1, 0)), 4); };
    expect(under('red_caps')).toBeNull();
    expect(under('brown_caps')).not.toBeNull();
  });

  it('keeps off what must stay clear', () => {
    const { things } = scatter(WOODS, x => x > WOODS.x);
    expect(things.length).toBeGreaterThan(20);
    expect(things.filter(t => t.x < WOODS.x - 0.01)).toEqual([]);
  });
});
