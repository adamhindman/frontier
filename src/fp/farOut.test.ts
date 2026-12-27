import * as THREE from 'three';
import { expect, it } from 'vitest';
import { Animals } from './animalModels';
import { Birds } from './birdModels';
import type { Flock } from './birds';
import { Pattern, addHorizonFog, measureAir } from './environment';
import { FallingLeaves } from './fallingLeaves';
import type { Broadleaf } from './foliage';
import { Footprints } from './footprints';
import { Gunsmoke } from './gunsmoke';
import { Herds } from './herds';
import { meshOf } from './ruinSites';
import type { Sound } from './sound';
import { createTerrain } from './terrain';
import { Wildlife, type WildTerrain } from './wildlife';

// The graphics card gets 32-bit numbers, which 200 km from the world's middle are
// only good to a centimetre or two. What moves must be placed finer than that there.
const FAR = { x: 70_123.4567, z: 215_321.7654 }, FINE = 0.0005; // metres
const placed = (mesh: THREE.InstancedMesh, i: number) => {
  mesh.updateWorldMatrix(true, false);
  const m = new THREE.Matrix4();
  mesh.getMatrixAt(i, m);
  return new THREE.Vector3().setFromMatrixPosition(m.premultiply(mesh.matrixWorld));
};
const meshesIn = (group: THREE.Group) => { const all: THREE.InstancedMesh[] = []; group.traverse(o => { if (o instanceof THREE.InstancedMesh && o.count) all.push(o); }); return all; };
const isAt = (at: THREE.Vector3, x: number, z: number) => {
  expect(Math.abs(at.x - x)).toBeLessThan(FINE);
  expect(Math.abs(at.z - z)).toBeLessThan(FINE);
};

it('places animals and burrows finely, however far out', () => {
  const herds = new Herds(createTerrain('far-out'), 'far-out');
  let animal;
  for (let x = 0; !animal && x < 4000; x += 60) {
    herds.update(0.1, x, 0, 6, 12);
    animal = [...herds.live.values()].find(h => h.animals.length)?.animals[0];
  }
  expect(animal).toBeDefined();
  Object.assign(animal!, { x: FAR.x + 12.3456, y: 5, z: FAR.z - 7.8912, under: -1 });
  const animals = new Animals(), hole = [FAR.x + 3.2109, 5, FAR.z + 4.5678] as [number, number, number];
  animals.update([{ animals: [animal!], fallen: [], holes: [hole] }] as unknown as Parameters<Animals['update']>[0], FAR.x, FAR.z, 500);
  const [holes, mesh] = meshesIn(animals.group);
  isAt(placed(holes, 0), hole[0], hole[2]);
  isAt(placed(mesh, 0), animal!.x, animal!.z);
});

it("keeps the ground's and water's patterns in place as the spot they're measured from moves with you", () => {
  for (const repeats of [256, 1024]) {
    const pattern = new Pattern(repeats), turns = [[0.13, 0, 0, 0.13], [0.28 * 23.87, -0.96 * 23.87, 0.96 * 23.87, 0.28 * 23.87]];
    turns.forEach(([a, b, c, d]) => pattern.shift(a, b, c, d));
    // Where a spot falls in each pattern, as the graphics card works it out, seen from (x, z).
    const seenFrom = (x: number, z: number) => {
      pattern.measureFrom(x, z, 0);
      const { uEye, uShift } = pattern.uniforms, px = FAR.x - x + uEye.value.x, pz = FAR.z - z + uEye.value.y;
      expect(Math.hypot(uEye.value.x, uEye.value.y)).toBeLessThan(20);
      return turns.flatMap(([a, b, c, d], i) => {
        const { x: sx, y: sz } = uShift.value[i];
        expect(Math.max(Math.abs(sx), Math.abs(sz))).toBeLessThan(repeats); // small enough to be fine
        return [a * px + b * pz + sx, c * px + d * pz + sz];
      });
    };
    const first = seenFrom(FAR.x, FAR.z);
    for (const [dx, dz] of [[30, 0], [-200, 75], [900, -900]]) seenFrom(FAR.x + dx, FAR.z + dz).forEach((v, i) => {
      const squares = (v - first[i]) / repeats; // the same but for whole repeats
      expect(Math.abs(squares - Math.round(squares)) * repeats).toBeLessThan(1e-4);
    });
  }
});

it("keeps clouds' shadows, mist and gusts in place as you move, however far out", () => {
  // Where a spot falls in each, as the graphics card works it out, seen from (x, z); and what each repeats by.
  const seenFrom = (x: number, z: number) => {
    const { uClouds, uMistPatches, uGust } = measureAir(x, 5, z, 1234.5), px = FAR.x - x, pz = FAR.z - z;
    for (const v of [...uClouds.value, ...uMistPatches.value]) expect(Math.max(Math.abs(v.x), Math.abs(v.y))).toBeLessThan(256); // small enough to be fine
    return [
      ...[1, 2.1, 4.3, 9.1].flatMap((k, i) => [[px * 1.3 / 900 * k + uClouds.value[i].x, 256], [pz * 1.3 / 900 * k + uClouds.value[i].y, 256]]),
      ...[170, 53].flatMap((size, i) => [[px / size + uMistPatches.value[i].x, 256], [pz / size + uMistPatches.value[i].y, 256]]),
      [px * 0.21 + pz * 0.09 + uGust.value.x, 2 * Math.PI], [px * -0.05 + pz * 0.11 + uGust.value.y, 2 * Math.PI],
    ];
  };
  const first = seenFrom(FAR.x, FAR.z);
  for (const [dx, dz] of [[30, 0], [-200, 75], [900, -900]]) seenFrom(FAR.x + dx, FAR.z + dz).forEach(([v, repeats], i) => {
    const turns = (v - first[i][0]) / repeats; // the same but for whole repeats
    expect(Math.abs(turns - Math.round(turns)) * repeats).toBeLessThan(1e-4);
  });
});

it('shades the land by a line of three.js that is still there', () => {
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '#include <lights_fragment_begin>' };
  addHorizonFog(shader);
  expect(shader.fragmentShader).toContain('directLight.color *= vSunlit;');
});

it('places birds finely, however far out', () => {
  const birds = new Birds(), bird = { shown: true, model: 'duck', x: FAR.x + 40.1234, y: 30, z: FAR.z + 9.8765, heading: 0, pitch: 0, roll: 0, flap: 0, fold: 0 };
  const model = [...(birds as unknown as { meshes: Map<string, unknown> }).meshes.keys()][0];
  birds.update([{ birds: [{ ...bird, model }] }] as unknown as Flock[], FAR.x, FAR.z, 500);
  isAt(placed(meshesIn(birds.group)[0], 0), bird.x, bird.z);
});

// Where the graphics card is given a point, from its attribute, in world metres.
const point = (o: THREE.Mesh | THREE.Points, name: string, i: number) => {
  o.updateWorldMatrix(true, false);
  const a = (o.geometry as THREE.BufferGeometry).getAttribute(name);
  return new THREE.Vector3(a.getX(i), a.getY(i), a.getZ(i)).applyMatrix4(o.matrixWorld);
};

it('places powder smoke finely, and leaves older puffs where they were as newer ones come', () => {
  const smoke = new Gunsmoke(), still = new THREE.Vector3(), spots = [0, 1, 2].map(i => new THREE.Vector3(FAR.x + i * 7.1234, 5, FAR.z - i * 3.4567));
  for (const at of spots) {
    smoke.shot(at, at, still);
    smoke.update(0, 0, 1);
  }
  const { puffs } = smoke as unknown as { puffs: { at: THREE.Vector3 }[] };
  expect(puffs.length).toBeGreaterThan(200);
  puffs.forEach((p, i) => isAt(point(smoke.mesh, 'place', i), p.at.x, p.at.z));
});

it("places a leaping fish's spray finely, however far out", () => {
  const lake = { sample: () => ({ wet: 1, elev: 0.5, waterLevel: 5, height: 0 }), biomeOf: () => 'plains', flow: () => ({ x: 0, y: 0, fall: 0 }) };
  const wildlife = new Wildlife(lake as unknown as WildTerrain, 'far-out', { plop() {}, cry() {} } as unknown as Sound);
  const { rises } = wildlife as unknown as { rises: { drops: THREE.InstancedMesh; bursts: { age: number; x: number; z: number; v: THREE.Vector3[] }[]; splash(x: number, y: number, z: number, size: number): void } };
  rises.splash(FAR.x + 9.8765, 5, FAR.z - 4.3219, 1);
  wildlife.update(0.05, 0, { x: FAR.x, z: FAR.z, yaw: 0, m: 6, vs: 1, hour: 0, season: 'Mid Summer', weather: 'clear' });
  const [b] = rises.bursts;
  b.v.forEach((v, k) => isAt(placed(rises.drops, k), b.x + v.x * b.age, b.z + v.z * b.age));
});

it('lays stepping stones, bridges and ruins finely, however far out', () => {
  const block = (x: number, z: number) => ({ x, z, y0: 0, y1: 1, w: 2, d: 2, rot: 0 });
  const blocks = [block(FAR.x, FAR.z), block(FAR.x + 7.1234, FAR.z - 5.4321)], mesh = meshOf(blocks, () => 0.5, new THREE.MeshBasicMaterial());
  const corners = mesh.geometry.getAttribute('position').count;
  for (let i = 0; i < corners; i++) {
    const at = point(mesh, 'position', i), b = blocks[i < corners / 2 ? 0 : 1];
    expect(Math.abs(Math.abs(at.x - b.x) - 1)).toBeLessThan(FINE);
    expect(Math.abs(Math.abs(at.z - b.z) - 1)).toBeLessThan(FINE);
  }
  // A ray finds them where they stand.
  const ray = new THREE.Raycaster(new THREE.Vector3(blocks[1].x, 9, blocks[1].z), new THREE.Vector3(0, -1, 0));
  expect(ray.intersectObject(mesh)[0]?.distance).toBeCloseTo(8, 3);
});

it('places fireflies as finely far out as at the start', () => {
  const meadow = { sample: (x: number, y: number) => { seen.push([x * 6, y * 6]); return { wet: -1, height: 0 }; }, biomeOf: () => 'swamp', flow: () => ({ x: 0, y: 0, fall: 0 }) };
  const seen: number[][] = [], wildlife = new Wildlife(meadow as unknown as WildTerrain, 'far-out', {} as Sound);
  wildlife.update(0.05, 0, { x: FAR.x, z: FAR.z, yaw: 0, m: 6, vs: 1, hour: 23, season: 'Mid Summer', weather: 'clear' });
  const { points } = (wildlife as unknown as { fireflies: { points: THREE.Points } }).fireflies, flies = points.geometry.getAttribute('position').count;
  expect(flies).toBeGreaterThan(20);
  // Each is over a spot whose ground it looked up.
  for (let i = 0; i < flies; i++) {
    const at = point(points, 'position', i);
    expect(Math.min(...seen.map(([x, z]) => Math.hypot(at.x - x, at.z - z)))).toBeLessThan(FINE);
  }
});

it('drops leaves from the tree they belong to, however far out', () => {
  const leaves = new FallingLeaves(), around = (x: number, z: number) => {
    leaves.falling = true;
    leaves.clear();
    leaves.update(0, x, z, 6, 0, 1, 1, () => [{ x: FAR.x / 6, y: FAR.z / 6, species: 'oak' }] as Broadleaf[], () => 5);
    return Array.from({ length: 10 }, (_, i) => point(leaves.points, 'position', i));
  };
  const first = around(FAR.x + 1.2345, FAR.z), then = around(FAR.x - 20.5432, FAR.z + 11.1111);
  first.forEach((at, i) => {
    expect(Math.hypot(at.x - FAR.x, at.z - FAR.z)).toBeLessThan(3.3);
    isAt(then[i], at.x, at.z);
  });
});

it('keeps footprints where they were made, as you walk on', () => {
  const prints = new Footprints(), up = new THREE.Vector3(0, 1, 0), spots = Array.from({ length: 300 }, (_, i) => ({ x: FAR.x + i * 1.2345, z: FAR.z - i * 0.6789 }));
  for (const { x, z } of spots) prints.add(new THREE.Vector3(x, 5, z), 0, up, 'snow', 0);
  spots.forEach(({ x, z }, i) => isAt(placed(prints.mesh, i), x, z));
});
