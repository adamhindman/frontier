// Draws birds: one instanced mesh per model, each bird placed and tilted by
// its instance matrix, its wings beaten and folded in the vertex shader from a
// per-bird `wing` (angle up from level, and how folded).

import * as THREE from 'three';
import { addHorizonFog, warmed } from './environment';
import { BIRD_MODELS, buildBird, type BirdModel } from './birdShapes';
import type { Flock } from './birds';

const GLSL = /* glsl */`
  attribute float part;
  attribute vec2 wing;
  uniform vec3 uShoulder;
  // A wing (part 1 on +x, 2 on -x): folded back along the body by wing.y, then
  // beaten up by wing.x, both about the shoulder.
  vec3 winged(vec3 p) {
    if (part < 0.5) return p;
    float side = part < 1.5 ? 1.0 : -1.0;
    vec3 q = p - uShoulder;
    q.x *= 1.0 - 0.5 * wing.y;
    float t = side * wing.y * 1.45, c = cos(t), s = sin(t);
    q = vec3(q.x * c + q.z * s, q.y, -q.x * s + q.z * c);
    float f = side * wing.x * (1.0 - wing.y);
    c = cos(f); s = sin(f);
    q = vec3(q.x * c - q.y * s, q.x * s + q.y * c, q.z);
    return q + uShoulder;
  }
`;

function createBirdMaterial(model: BirdModel, shoulder: THREE.Vector3): THREE.Material {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = shader => {
    addHorizonFog(shader);
    warmed(shader, '0.9');
    shader.uniforms.uShoulder = { value: shoulder };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${GLSL}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = winged(transformed);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>',
      '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 2.2;');
  };
  mat.customProgramCacheKey = () => `bird-${model}`;
  return mat;
}

const MOST = 64;
const PLACE = new THREE.Matrix4(), TILT = new THREE.Euler();

export class BirdMesh extends THREE.InstancedMesh {
  private wings: THREE.InstancedBufferAttribute;
  constructor(readonly model: BirdModel, most = MOST) {
    const shape = buildBird(model);
    const geometry = shape.geometry.clone();
    for (const unused of ['paint', 'glow']) geometry.deleteAttribute(unused);
    const wings = new THREE.InstancedBufferAttribute(new Float32Array(most * 2), 2);
    wings.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('wing', wings);
    super(geometry, createBirdMaterial(model, new THREE.Vector3(...shape.shoulder)), most);
    this.wings = wings;
    this.frustumCulled = false; // spread wings reach outside the folded model's bounds
    this.count = 0;
  }

  // Bird i at (x, y, z) metres facing `heading`, nose down by `pitch`, left side up
  // by `roll`; its wings `flap` up from level and `fold` folded (0 to 1).
  place(i: number, x: number, y: number, z: number, heading: number, pitch: number, roll: number, flap: number, fold: number) {
    PLACE.makeRotationFromEuler(TILT.set(pitch, heading, roll, 'YXZ')).setPosition(x, y, z);
    this.setMatrixAt(i, PLACE);
    this.instanceMatrix.needsUpdate = true;
    (this.wings.array as Float32Array).set([flap, fold], i * 2);
    this.wings.needsUpdate = true;
  }
}

export class Birds {
  readonly group = new THREE.Group();
  private meshes = new Map<BirdModel, BirdMesh>();

  constructor() {
    for (const model of BIRD_MODELS) {
      const mesh = new BirdMesh(model);
      this.meshes.set(model, mesh);
      this.group.add(mesh);
    }
  }

  update(flocks: Iterable<Flock>, px: number, pz: number, reach: number) {
    const counts = new Map<BirdModel, number>();
    this.group.position.set(px, 0, pz); // placed from where you are, as animals are (animalModels.ts)
    for (const flock of flocks) for (const b of flock.birds) {
      if (!b.shown || Math.hypot(b.x - px, b.z - pz) > reach) continue;
      const mesh = this.meshes.get(b.model)!, i = counts.get(b.model) ?? 0;
      if (i >= MOST) continue;
      counts.set(b.model, i + 1);
      mesh.place(i, b.x - px, b.y, b.z - pz, b.heading, b.pitch, b.roll, b.flap, b.fold);
    }
    for (const [model, mesh] of this.meshes) mesh.count = counts.get(model) ?? 0;
  }
}
