import { expect, it } from 'vitest';
import { motionAt } from './animalMotion';
import { buildHoofed } from './animalShapes';
import { castMaps, createGroundMaterial, createPlantMaterial } from './environment';
import { Casters, castAnimal, castBy, castPerson } from './shade';
import { createTerrain } from './terrain';
import { Trees } from './trees';
import * as THREE from 'three';

const NUMBERS = 12;
const shapes = (c: Casters) => Array.from({ length: c.count }, (_, i) => {
  const [ax, ay, az, ar, bx, by, bz, br] = c.numbers.slice(i * NUMBERS, i * NUMBERS + NUMBERS);
  return { a: { x: ax, y: ay, z: az, r: ar }, b: { x: bx, y: by, z: bz, r: br } };
});

it('casts shadows away from the light, longer the lower it is, but never without end', () => {
  const noon = castBy(new THREE.Vector3(0.2, 0.95, 0.2).normalize()), late = castBy(new THREE.Vector3(-0.8, 0.4, 0.4).normalize()), last = castBy(new THREE.Vector3(-1, 0.001, 0).normalize());
  expect(noon.x).toBeLessThan(0);
  expect(late.x).toBeGreaterThan(0);
  expect(late.z).toBeLessThan(0);
  expect(Math.hypot(late.x, late.z)).toBeGreaterThan(Math.hypot(noon.x, noon.z));
  expect(Math.hypot(last.x, last.z)).toBeLessThan(5);
  const overhead = castBy({ x: 0, y: 1, z: 0 });
  expect(Math.hypot(overhead.x, overhead.z)).toBe(0);
});

it('measures them from the middle of the map, as finely far out as anywhere, and keeps them all', () => {
  const FAR = { x: 70_123.4567, z: 215_321.7654 }, c = new Casters();
  c.begin(70_120, 215_320);
  for (let i = 0; i < 700; i++) castPerson(c, FAR.x + i * 0.01, FAR.z, 1);
  expect(c.count).toBe(700);
  shapes(c).forEach(({ a }, i) => {
    expect(a.x).toBeCloseTo(3.4567 + i * 0.01, 3);
    expect(a.z).toBeCloseTo(1.7654, 3);
  });
});

it('looks a spot up in the same place in the map wherever you see it from, however far out', () => {
  const spot = { x: 70_123.4567, z: 215_321.7654 };
  castMaps.still.show(new THREE.Texture(), 70_120, 215_320, 128);
  for (const [dx, dz] of [[0, 0], [31.7, -12.3], [-60, 45]]) {
    const { x, y, z: each } = castMaps.still.measure(spot.x + dx, spot.z + dz);
    expect(-dx * each + x).toBeCloseTo(0.5 + 3.4567 / 256, 6);
    expect(-dz * each + y).toBeCloseTo(0.5 + 1.7654 / 256, 6);
  }
});

it("gives an animal's body a shadow as long as it is, the way it faces, and lower when it lies dead", () => {
  const { rig } = buildHoofed('bison'), standing = new Casters(), dead = new Casters(), m = motionAt(0);
  castAnimal(standing, 5, 7, Math.PI / 2, rig, m); // facing +x
  castAnimal(dead, 5, 7, Math.PI / 2, rig, m, true);
  const [body] = shapes(standing);
  expect(body.b.x - body.a.x).toBeGreaterThan(0.6);
  expect(body.b.z).toBeCloseTo(body.a.z, 3);
  expect(shapes(dead)[0].a.y).toBeLessThan(body.a.y);
});

it("casts every tree's trunk and crown, within reach only, and fainter once it's bare", () => {
  const terrain = createTerrain('shade'), trees = new Trees(terrain, new THREE.Vector3(6, 1, 6), () => false);
  let x = 0;
  const c = new Casters();
  for (; x < 6000 && c.count < 40; x += 150) {
    trees.clear();
    trees.update(x, 0, Infinity);
    c.begin(x * 6, 0);
    trees.cast(c, x * 6, 0, 150);
  }
  expect(c.count).toBeGreaterThanOrEqual(40);
  expect(c.count % 2).toBe(0);
  for (const { a, b } of shapes(c)) {
    expect(Math.hypot(a.x, a.z)).toBeLessThan(150.01);
    expect(b.y).toBeGreaterThan(a.y);
  }
  const before = trees.version;
  trees.setBare(true);
  expect(trees.version).toBeGreaterThan(before);
});

it('dims the ground and the grass by lines of three.js that are still there', () => {
  for (const mat of [createGroundMaterial(), createPlantMaterial()]) {
    const { vertexShader, fragmentShader } = THREE.ShaderLib.lambert, shader = { uniforms: {}, vertexShader, fragmentShader };
    mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
    expect(shader.fragmentShader).toContain('directLight.color *= vSunlit * (1.0 - keptOff.x);');
    expect(shader.fragmentShader).toContain('vec2 keptOff = ');
    expect(shader.fragmentShader).toContain('reflectedLight.indirectDiffuse *= 1.0 - keptOff.y;');
  }
});
