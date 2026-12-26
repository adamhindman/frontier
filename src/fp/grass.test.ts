import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PLANTS_THIN } from './environment';
import { Grass, coverAt, grassTuning } from './grass';
import { Solids } from './solids';
import { METRES_PER_TILE as M, createTerrain, findStart } from './terrain';

const terrain = createTerrain('expedition-1'), start = findStart(terrain);
const green = new THREE.Color(0.1, 0.3, 0.05);

function plant(x: number, y: number, growth: (x: number, y: number) => number = () => 1) {
  const grass = new Grass(terrain, () => green, growth);
  grass.update(x, y, M, 1, Infinity, new THREE.Vector3(x * M, 0, y * M), [], 0);
  const plants: { id: string; x: number; y: number; height: number }[] = [], matrix = new THREE.Matrix4(), at = new THREE.Vector3();
  for (const mesh of grass.group.children as THREE.InstancedMesh[]) for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    at.setFromMatrixPosition(matrix).add(mesh.position);
    plants.push({ id: mesh.name, x: at.x / M, y: at.z / M, height: at.y });
  }
  return { grass, plants };
}

// The first spot of each kind of country met with, looking outward from the start.
function find(want: (s: ReturnType<typeof terrain.sample>) => boolean) {
  for (let r = 0; r < 3000; r += 12) for (let a = 0; a < 24; a++) {
    const x = start.x + Math.cos(a / 24 * Math.PI * 2) * r, y = start.y + Math.sin(a / 24 * Math.PI * 2) * r;
    if (want(terrain.sample(x, y))) return { x, y };
  }
  throw new Error('nowhere');
}

describe('Grass', () => {
  it('grows on the ground all round you, the same each time, and never in water', () => {
    const shore = find(s => s.wet > -0.03 && s.wet < 0);
    for (const { x, y } of [start, shore]) {
      const { plants } = plant(x, y);
      expect(plants.length).toBeGreaterThan(5000);
      expect(plant(x, y).plants).toEqual(plants);
      const few = plants.filter((_, i) => i % 50 === 0);
      expect(few.filter(p => terrain.sample(p.x, p.y).wet > 0.02)).toEqual([]);
      // The mesh's flat triangles stray a little from the true ground, no more.
      expect(few.filter(p => Math.abs(terrain.sample(p.x, p.y).height - p.height) > 0.5).length).toBeLessThan(few.length * 0.02);
      // In all four directions, unless it's water that way.
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const land = [3, 4, 5, 6].every(d => terrain.sample(x + dx * d, y + dy * d).wet < -0.03);
        if (land) expect(plants.some(p => Math.hypot(p.x - x - dx * 4.5, p.y - y - dy * 4.5) < 1.5), `${dx},${dy} of ${x},${y}`).toBe(true);
        else expect({ x, y }, 'the start is dry all round').not.toEqual({ x: start.x, y: start.y });
      }
    }
  });

  it('keeps off where nothing may grow', () => {
    const { plants } = plant(start.x, start.y, x => (x < start.x ? 0 : 1));
    expect(plants.filter(p => p.x < start.x - 0.001)).toEqual([]);
    expect(plants.length).toBeGreaterThan(2000);
  });

  it('makes way for something built on it later', () => {
    const solids = new Solids(), X = start.x * M, Z = start.y * M, ground = terrain.sample(start.x, start.y).height;
    const grass = new Grass(terrain, () => green, (x, y, height) => solids.covers(x * M, y * M, height) ? 0 : 1);
    solids.onAdd = (x, z, radius) => grass.replant(x / M, z / M, radius / M);
    const update = () => grass.update(start.x, start.y, M, 1, Infinity, new THREE.Vector3(X, 0, Z), [], 0);
    const matrix = new THREE.Matrix4(), at = new THREE.Vector3();
    const within = () => (grass.group.children as THREE.InstancedMesh[]).reduce((sum, mesh) => {
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        at.setFromMatrixPosition(matrix).add(mesh.position);
        if (Math.abs(at.x - X) < 3 && Math.abs(at.z - Z) < 3) sum++;
      }
      return sum;
    }, 0);
    update();
    const before = within(), cells = grass.planted;
    expect(before).toBeGreaterThan(20);
    // An arch well overhead changes nothing; a floor does.
    solids.add('arch', X, Z, [{ x: X, z: Z, rot: 0, w: 6, d: 6, y0: ground + 4, y1: ground + 5 }]);
    update();
    expect(within()).toBe(before);
    solids.add('floor', X, Z, [{ x: X, z: Z, rot: 0, w: 6, d: 6, y0: ground - 3, y1: ground + 3 }]);
    expect(within()).toBe(before); // nothing blinks out meanwhile
    update();
    expect(within()).toBe(0);
    expect(grass.planted).toBe(cells);
  });

  it('suits the country: reeds by the water, scrub in the desert, nothing on snow', () => {
    const at = (biome: string) => find(s => terrain.biomeOf(s) === biome && s.wet < -1);
    const cover = ({ x, y }: { x: number; y: number }) => coverAt(terrain, terrain.sample(x, y), x, y, 0);
    expect(Object.keys(cover(at('desert')))).toContain('scrub');
    expect(Object.keys(cover(at('forest')))).toContain('fern');
    expect(cover(at('snow'))).toEqual({});
    expect(cover(at('plains')).reed).toBeUndefined();
    expect(Object.keys(cover(find(s => s.wet > -0.1 && s.wet < -0.03 && terrain.biomeOf(s) === 'plains')))).toContain('reed');
  });

  it('leaves out only plants too far off to be seen, and brings them back', () => {
    const { grass } = plant(start.x, start.y), X = start.x * M, Z = start.y * M, matrix = new THREE.Matrix4(), at = new THREE.Vector3();
    const meshes = [...grass.group.children] as THREE.InstancedMesh[], counts = () => meshes.map(m => m.count);
    let left = 0;
    for (const mesh of meshes) for (let i = mesh.count; i < mesh.instanceMatrix.count; i++) {
      mesh.getMatrixAt(i, matrix);
      at.setFromMatrixPosition(matrix).add(mesh.position);
      // As createPlantMaterial has it: gone this far from you, by its luck.
      const gone = grassTuning.reach * (PLANTS_THIN + (1 - PLANTS_THIN) * matrix.elements[3]);
      expect(Math.hypot(at.x - X, at.z - Z)).toBeGreaterThan(gone);
      left++;
    }
    expect(left).toBeGreaterThan(5000);
    const before = counts(), go = (x: number) => grass.update(x, start.y, M, 1, Infinity, new THREE.Vector3(x * M, 0, Z), [], 0);
    go(start.x + 3);
    expect(counts()).not.toEqual(before);
    go(start.x);
    expect(counts()).toEqual(before);
  });

  it('is cleared behind you as you go', () => {
    const { grass } = plant(start.x, start.y), before = grass.planted;
    for (let d = 0; d < 60; d += 3) grass.update(start.x + d, start.y, M, 1, Infinity, new THREE.Vector3(), [], 0);
    expect(grass.planted).toBeLessThan(before * 1.8);
    const reach = grassTuning.reach / M + 4 * 2.5;
    for (const mesh of grass.group.children) expect(Math.hypot(mesh.position.x / M - start.x - 57, mesh.position.z / M - start.y)).toBeLessThan(reach + 4);
  });
});
