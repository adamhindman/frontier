// Draws animals: one instanced mesh per kind, each instance posed in the
// vertex shader from the 16 numbers animalMotion.ts works out (four vec4
// attributes), turning each part (animalShapes.ts's PART) about its joint.
// The legs turn at the hip and again at the knee or hock; the neck bends
// along its length so its root stays in the shoulders, carrying the head,
// which tips again at the nape; then the whole body rises and rocks.

import * as THREE from 'three';
import { addHorizonFog, createModelMaterial, warmed } from './environment';
import { Builder } from './modelBuilder';
import { PART, PARTS, buildHoofed, type Rig } from './animalShapes';
import { POSE_SIZE, pose } from './animalMotion';
import type { Herd } from './herds';

const GLSL = /* glsl */ `
  attribute float tag;           // the part it moves with, plus 16 times how it's recoloured
  attribute vec4 pose0, pose1, pose2, pose3;
  attribute vec4 coat; attribute vec3 points, shins; // multipliers for this animal's coat, mane and tail, and lower legs; coat.a is how warm it is
  varying float vAlive;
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
  // The same as posed() in animalHits.ts: change both together.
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
        vColor.rgb *= paint == 3 ? shins : paint == 2 ? points : paint == 1 ? coat.rgb : vec3(1.0);
        vAlive = coat.a;`);
    warmed(shader, 'vAlive');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAlive;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 2.2;');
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
    const coats = [attribute('coat', 4, 1), attribute('points', 3, 1), attribute('shins', 3, 1)];
    super(geometry, createAnimalMaterial(kind, model.rig), most);
    this.rig = model.rig;
    this.poses = poses;
    this.coats = coats;
    this.frustumCulled = false; // posed legs and necks reach outside the still model's bounds
  }

  coatAt(i: number, coat: { coat: number[]; points: number[]; shins: number[] }) {
    [coat.coat, coat.points, coat.shins].forEach((tint, k) => {
      (this.coats[k].array as Float32Array).set(tint, i * this.coats[k].itemSize);
      this.coats[k].needsUpdate = true;
    });
  }

  // How warm animal i is, 0 to 1, as the Night Lenses show it: 1 unless you say otherwise. Goes to the card with its coat.
  warmAt(i: number, warmth: number) { (this.coats[0].array as Float32Array)[i * 4 + 3] = warmth; }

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

// A rabbit's burrow: a dark hole in the side of a low mound of dug earth,
// the spoil spread out in front of it.
function burrow(): THREE.BufferGeometry {
  const b = new Builder('burrow');
  b.blob(0, -0.03, -0.05, 0.3, 0.12, '#6e5a44');
  b.blob(0, -0.02, 0.25, 0.26, 0.05, '#7a644b');
  b.posed([0, 0.04, 0.12], [-1.1, 0, 0], () => b.blob(0, 0, 0, 0.1, 0.03, '#17120e'));
  return b.build().geometry;
}

// Draws the live herds (herds.ts), each kind as one mesh. Animals beyond
// `reach` metres aren't drawn, nor rabbits underground.
const MOST = 192; // of a kind at once
const MOST_HOLES = 256;
const HOLES_SEEN = 90; // metres
const COLD_AFTER = 0.4; // days a carcass takes to cool
export class Animals {
  readonly group = new THREE.Group();
  private meshes = new Map<string, AnimalMesh>();
  private pose = new Float32Array(POSE_SIZE);
  private holes = new THREE.InstancedMesh(burrow(), createModelMaterial(2.2), MOST_HOLES);

  constructor() {
    this.holes.frustumCulled = false;
    this.holes.count = 0;
    this.group.add(this.holes);
  }

  // day is the days traveled, by which the dead have cooled.
  update(live: Iterable<Pick<Herd, 'holes' | 'animals' | 'fallen'>>, px: number, pz: number, reach: number, day = 0) {
    const counts = new Map<string, number>(), herds = [...live];
    // Placed from where you are, not the world's middle, or far from there they'd tremble (see Joints in peopleModels.ts).
    this.group.position.set(px, 0, pz);
    let holes = 0;
    for (const herd of herds) {
      // A warren's burrows, each turned its own way.
      for (const [x, y, z] of herd.holes) {
        if (holes >= MOST_HOLES || Math.hypot(x - px, z - pz) > HOLES_SEEN) continue;
        PLACE.makeRotationY((x * 7.31 + z * 3.17) % (Math.PI * 2)).setPosition(x - px, y, z - pz);
        this.holes.setMatrixAt(holes++, PLACE);
      }
    }
    this.holes.count = holes;
    this.holes.instanceMatrix.needsUpdate = true;
    for (const herd of herds) for (const a of [...herd.animals, ...herd.fallen]) {
      if (a.under >= 0 || Math.hypot(a.x - px, a.z - pz) > reach) continue;
      let mesh = this.meshes.get(a.kind);
      if (!mesh) {
        this.meshes.set(a.kind, mesh = new AnimalMesh(a.kind, MOST));
        this.group.add(mesh);
      }
      const i = counts.get(a.kind) ?? 0;
      if (i >= MOST) continue;
      counts.set(a.kind, i + 1);
      mesh.place(i, a.x - px, a.y, a.z - pz, a.heading, a.pitch, a.roll);
      mesh.poseAt(i, pose(a.rig, a.m, this.pose));
      mesh.coatAt(i, a.coat);
      mesh.warmAt(i, herd.fallen.includes(a) ? Math.max(0, 1 - (day - a.died) / COLD_AFTER) : 1);
    }
    for (const [kind, mesh] of this.meshes) mesh.count = counts.get(kind) ?? 0;
  }
}
