import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Debris, debrisAt, isBerries } from './debris';
import { BERRIES_AT } from './foliage';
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

  it('has every scattered stone resting on the ground, however steep', () => {
    const { debris } = scatter(MOUNTAINS), height = drawnHeight(terrain), matrix = new THREE.Matrix4(), v = new THREE.Vector3();
    let stones = 0;
    const floating: string[] = [];
    for (const mesh of debris.group.children as THREE.InstancedMesh[]) {
      if (mesh.name !== 'stones' && mesh.name !== 'scree') continue;
      const p = mesh.geometry.getAttribute('position');
      for (let i = 0; i < mesh.count; i++, stones++) {
        mesh.getMatrixAt(i, matrix);
        let lowest = Infinity;
        for (let k = 0; k < p.count; k++) {
          v.fromBufferAttribute(p, k).applyMatrix4(matrix).add(mesh.position);
          lowest = Math.min(lowest, v.y - height(v.x / M, v.z / M));
        }
        if (lowest > -0.01) floating.push(`${mesh.name} ${i}: ${lowest}`);
      }
    }
    expect(stones).toBeGreaterThan(200);
    expect(floating).toEqual([]);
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

  // A thicket of berry bushes, found by how thick they'd grow.
  const thicket = (() => {
    for (let r = 0; r < 3000; r += 4) for (let a = 0; a < Math.PI * 2; a += 4 / Math.max(4, r)) {
      const x = start.x + Math.cos(a) * r, y = start.y + Math.sin(a) * r;
      if ((debrisAt(terrain, terrain.sample(x, y), x, y, 0).bush ?? 0) > 0.3) return { x, y };
    }
    throw new Error('no berry bushes');
  })();
  function bushes(set: Partial<Pick<Debris, 'inFruit' | 'leaves' | 'isPicked'>>) {
    const debris = new Debris(terrain, new Solids(), () => grey, () => true);
    Object.assign(debris, set);
    debris.update(thicket.x, thicket.y, M, 1, Infinity);
    const meshes = (id: string) => (debris.group.children as THREE.InstancedMesh[]).filter(m => m.name === id);
    return { debris, meshes, count: (id: string) => meshes(id).reduce((n, m) => n + m.count, 0) };
  }

  it('has berry bushes only where they would grow', () => {
    const found = new Map<string, number>(), all = new Map<string, number>();
    for (let y = -1500; y < 1500; y += 23) for (let x = -1500; x < 1500; x += 23) {
      const s = terrain.sample(x, y), biome = terrain.biomeOf(s), n = debrisAt(terrain, s, x, y, 0).bush ?? 0;
      all.set(biome, (all.get(biome) ?? 0) + 1);
      if (n) found.set(biome, (found.get(biome) ?? 0) + n);
    }
    expect([...found.keys()].sort()).toEqual(['forest', 'hills', 'plains']);
    // A treat you come on now and then, not something always to hand: bushes to a tile, over all the woods and all the plains.
    for (const biome of ['forest', 'plains']) {
      expect(found.get(biome)! / all.get(biome)!).toBeGreaterThan(0.002);
      expect(found.get(biome)! / all.get(biome)!).toBeLessThan(0.06);
    }
  });

  it('has berries on the bushes only in their season, and none on one you have picked, though it still stands', () => {
    const spring = bushes({}), ripe = bushes({ inFruit: true }), all = ripe.count('bush');
    expect(all).toBeGreaterThan(5);
    expect([spring.count('bush'), spring.count('berries'), ripe.count('berries')]).toEqual([all, 0, all * 10]);
    const mesh = ripe.meshes('bush')[0], at = new THREE.Vector3(), matrix = new THREE.Matrix4();
    mesh.getMatrixAt(0, matrix);
    at.setFromMatrixPosition(matrix).add(mesh.position);
    // It's only near enough to pick if its cell is near enough for little things to be drawn.
    ripe.debris.update(at.x / M, at.z / M, M, 1, Infinity);
    const above = new THREE.Ray(at.clone().setY(at.y + 2), new THREE.Vector3(0, -1, 0));
    const before = ripe.count('berries'), standing = ripe.count('bush'), picked = new Set<string>();
    // A sprig at a time, ten to a bush, without moving.
    for (let n = 1; n <= 10; n++) {
      const patch = ripe.debris.patchUnder(above, 4)!;
      expect(isBerries(patch)).toBe(true);
      picked.add(ripe.debris.pick(patch));
      expect([ripe.count('berries'), ripe.count('bush')]).toEqual([before - n, standing]);
    }
    expect(picked.size).toBe(10);
    for (const p of picked) expect(p.startsWith(`${BERRIES_AT}${Math.floor(at.x / M)},${Math.floor(at.z / M)}:`)).toBe(true);
    expect(ripe.debris.patchUnder(above, 4)).toBeNull();
    const later = bushes({ inFruit: true, isPicked: p => picked.has(p) });
    expect([later.count('berries'), later.count('bush')]).toEqual([all * 10 - 10, all]);
  });

  it('knows which bushes have berries, for bears to strip', () => {
    const { debris, count } = bushes({ inFruit: true }), all = count('bush');
    expect(debris.fruiting.size).toBe(all);
    const bush = [...debris.fruiting.values()][0];
    expect(`${Math.floor(bush.x / M)},${Math.floor(bush.z / M)}`).toBe(bush.tile);
    expect(new Set(debris.strip(bush)).size).toBe(10);
    expect([debris.fruiting.size, count('berries'), count('bush')]).toEqual([all - 1, (all - 1) * 10, all]);
    debris.clear();
    expect(debris.fruiting.size).toBe(0);
  });

  it('has bushes bare once the leaves are down', () => {
    const shape = (leaves: 'green' | 'bare') => bushes({ leaves }).meshes('bush')[0].geometry;
    expect(shape('bare')).not.toBe(shape('green'));
  });

  it('keeps off what must stay clear', () => {
    const { things } = scatter(WOODS, x => x > WOODS.x);
    expect(things.length).toBeGreaterThan(20);
    expect(things.filter(t => t.x < WOODS.x - 0.01)).toEqual([]);
  });
});
