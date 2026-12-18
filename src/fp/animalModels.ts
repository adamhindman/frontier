// Draws animals: one instanced mesh per kind, each instance posed in the
// vertex shader from the 16 numbers animalMotion.ts works out (four vec4
// attributes), turning each part (animalShapes.ts's PART) about its joint.
// The legs turn at the hip and again at the knee or hock; the neck bends
// along its length so its root stays in the shoulders, carrying the head,
// which tips again at the nape; then the whole body rises and rocks.

import * as THREE from 'three';
import { addHorizonFog } from './environment';
import { PART, PARTS, buildHoofed, type Rig } from './animalShapes';
import { POSE_SIZE, pose } from './animalMotion';
import type { Herd } from './herds';

const GLSL = /* glsl */ `
  attribute float tag;           // the part it moves with, plus 16 times how it's recoloured
  attribute vec4 pose0, pose1, pose2, pose3;
  attribute vec3 coat, points, shins; // multipliers for this animal's coat, mane and tail, and lower legs
  uniform vec3 uJoints[${PARTS}];
  uniform vec3 uReach;
  uniform float uBend;
  // p turned about o by a, nose-down (or hoof-back) for positive a.
  vec3 pitch(vec3 p, vec3 o, float a) {
    vec3 d = p - o; float c = cos(a), s = sin(a);
    return o + vec3(d.x, d.y * c - d.z * s, d.y * s + d.z * c);
  }
  vec3 yaw(vec3 p, vec3 o, float a) {   // + turns the front to the animal's left (+x)
    vec3 d = p - o; float c = cos(a), s = sin(a);
    return o + vec3(d.x * c + d.z * s, d.y, -d.x * s + d.z * c);
  }
  vec3 roll(vec3 p, vec3 o, float a) {  // about the long axis, for the tail's swish
    vec3 d = p - o; float c = cos(a), s = sin(a);
    return o + vec3(d.x * c - d.y * s, d.x * s + d.y * c, d.z);
  }
  vec3 posed(vec3 p) {
    int k = int(mod(tag + 0.5, 16.0));
    if (k >= ${PART.leg}) {
      int leg = (k - ${PART.leg}) / 2;
      bool hind = leg >= 2;
      if (k - ${PART.leg} - leg * 2 == 1) p = pitch(p, uJoints[k], hind ? -pose1[leg] : pose1[leg]);
      p = pitch(p, uJoints[${PART.leg} + leg * 2], -pose0[leg]);
    } else if (k == ${PART.neck} || k == ${PART.head}) {
      vec3 o = uJoints[${PART.neck}];
      if (k == ${PART.head}) p = yaw(pitch(p, uJoints[${PART.head}], pose2.y), uJoints[${PART.head}], pose3.w);
      float w = k == ${PART.head} ? 1.0 : smoothstep(-0.25, 1.0, dot(p - o, uReach) / uBend);
      p = yaw(p, o, pose2.z * w);
      p = pitch(p, o, pose2.x * w);
    } else if (k == ${PART.tail}) {
      vec3 o = uJoints[${PART.tail}];
      p = roll(pitch(p, o, pose2.w), o, pose3.z);
    }
    p = pitch(p, uJoints[${PART.body}], pose3.y);
    p.y += pose3.x;
    return p;
  }
`;

const PLACE = new THREE.Matrix4();
const TILT = new THREE.Euler();

function createAnimalMaterial(kind: string, rig: Rig): THREE.Material {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = shader => {
    addHorizonFog(shader);
    shader.uniforms.uJoints = { value: rig.joints.map(j => new THREE.Vector3(...j)) };
    shader.uniforms.uReach = { value: new THREE.Vector3(...rig.reach) };
    shader.uniforms.uBend = { value: rig.bend };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${GLSL}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = posed(transformed);')
      .replace('#include <color_vertex>', `#include <color_vertex>
        int paint = int((tag + 0.5) / 16.0);
        vColor.rgb *= paint == 3 ? shins : paint == 2 ? points : paint == 1 ? coat : vec3(1.0);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>',
      '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 2.2;');
  };
  mat.customProgramCacheKey = () => `animal-${kind}`; // its own program, so its own joints
  return mat;
}

// Animals of one kind, up to `most` of them. Set each one's place with
// setMatrixAt (or place), its pose with poseAt and its coat with coatAt, then
// `count` how many to draw.
export class AnimalMesh extends THREE.InstancedMesh {
  readonly rig: Rig;
  private poses: THREE.InstancedBufferAttribute[];
  private coats: THREE.InstancedBufferAttribute[];
  constructor(readonly kind: string, most: number) {
    const model = buildHoofed(kind);
    const geometry = model.geometry.clone();
    // Part and paint in one attribute, to keep within WebGL's sixteen.
    const part = geometry.getAttribute('part'), paint = geometry.getAttribute('paint');
    const tag = new Float32Array(part.count).map((_, i) => part.getX(i) + 16 * paint.getX(i));
    geometry.setAttribute('tag', new THREE.BufferAttribute(tag, 1));
    for (const unused of ['part', 'paint', 'glow']) geometry.deleteAttribute(unused);
    const attribute = (name: string, size: number, fill = 0) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(most * size).fill(fill), size);
      a.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(name, a);
      return a;
    };
    const poses = [0, 1, 2, 3].map(i => attribute(`pose${i}`, 4));
    const coats = [attribute('coat', 3, 1), attribute('points', 3, 1), attribute('shins', 3, 1)];
    super(geometry, createAnimalMaterial(kind, model.rig), most);
    this.rig = model.rig;
    this.poses = poses;
    this.coats = coats;
    this.frustumCulled = false; // posed legs and necks reach outside the still model's bounds
  }

  coatAt(i: number, coat: { coat: number[]; points: number[]; shins: number[] }) {
    [coat.coat, coat.points, coat.shins].forEach((tint, k) => {
      (this.coats[k].array as Float32Array).set(tint, i * 3);
      this.coats[k].needsUpdate = true;
    });
  }

  // Stands animal i at (x, y, z), metres, facing `heading` (radians, 0 facing +z).
  // At (x, y, z) facing `heading`, tilted nose-down by `pitch` and left side up by `roll`.
  place(i: number, x: number, y: number, z: number, heading: number, pitch = 0, roll = 0) {
    PLACE.makeRotationFromEuler(TILT.set(pitch, heading, roll, 'YXZ')).setPosition(x, y, z);
    this.setMatrixAt(i, PLACE);
    this.instanceMatrix.needsUpdate = true;
  }

  // Takes the pose at pose[at...] for animal i.
  poseAt(i: number, pose: Float32Array, at = 0) {
    for (let v = 0; v < 4; v++) {
      (this.poses[v].array as Float32Array).set(pose.subarray(at + v * 4, at + v * 4 + 4), i * 4);
      this.poses[v].needsUpdate = true;
    }
  }
}

// Draws the live herds (herds.ts), each kind as one mesh. Animals beyond
// `reach` metres aren't drawn.
const MOST = 96; // of a kind at once
export class Animals {
  readonly group = new THREE.Group();
  private meshes = new Map<string, AnimalMesh>();
  private pose = new Float32Array(POSE_SIZE);

  update(herds: Iterable<Herd>, px: number, pz: number, reach: number) {
    const counts = new Map<string, number>();
    for (const herd of herds) for (const a of herd.animals) {
      if (Math.hypot(a.x - px, a.z - pz) > reach) continue;
      let mesh = this.meshes.get(a.kind);
      if (!mesh) {
        this.meshes.set(a.kind, mesh = new AnimalMesh(a.kind, MOST));
        this.group.add(mesh);
      }
      const i = counts.get(a.kind) ?? 0;
      if (i >= MOST) continue;
      counts.set(a.kind, i + 1);
      mesh.place(i, a.x, a.y, a.z, a.heading, a.pitch, a.roll);
      mesh.poseAt(i, pose(a.rig, a.m, this.pose));
      mesh.coatAt(i, a.coat);
    }
    for (const [kind, mesh] of this.meshes) mesh.count = counts.get(kind) ?? 0;
  }
}
