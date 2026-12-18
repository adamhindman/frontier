// Draws animals: one instanced mesh per kind, each instance posed in the
// vertex shader from the 16 numbers animalMotion.ts works out (four vec4
// attributes), turning each part (animalShapes.ts's PART) about its joint.
// The legs turn at the hip and again at the knee or hock; the neck bends
// along its length so its root stays in the shoulders, carrying the head,
// which tips again at the nape; then the whole body rises and rocks.

import * as THREE from 'three';
import { addHorizonFog } from './environment';
import { PART, PARTS, buildHoofed, type Rig } from './animalShapes';

const GLSL = /* glsl */ `
  attribute float part;
  attribute vec4 pose0, pose1, pose2, pose3;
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
    int k = int(part + 0.5);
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

function createAnimalMaterial(kind: string, rig: Rig): THREE.Material {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = shader => {
    addHorizonFog(shader);
    shader.uniforms.uJoints = { value: rig.joints.map(j => new THREE.Vector3(...j)) };
    shader.uniforms.uReach = { value: new THREE.Vector3(...rig.reach) };
    shader.uniforms.uBend = { value: rig.bend };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${GLSL}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = posed(transformed);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>',
      '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 2.2;');
  };
  mat.customProgramCacheKey = () => `animal-${kind}`; // its own program, so its own joints
  return mat;
}

// A herd of one kind, up to `most` of them. Set each one's place with
// setMatrixAt and its pose with poseAt, then `count` how many to draw.
export class AnimalMesh extends THREE.InstancedMesh {
  readonly rig: Rig;
  private poses: THREE.InstancedBufferAttribute[];
  constructor(kind: string, most: number) {
    const model = buildHoofed(kind);
    const geometry = model.geometry.clone();
    const poses = [0, 1, 2, 3].map(i => {
      const attribute = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4);
      attribute.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(`pose${i}`, attribute);
      return attribute;
    });
    super(geometry, createAnimalMaterial(kind, model.rig), most);
    this.rig = model.rig;
    this.poses = poses;
    this.frustumCulled = false; // posed legs and necks reach outside the still model's bounds
  }

  // Takes the pose at pose[at...] for animal i.
  poseAt(i: number, pose: Float32Array, at = 0) {
    for (let v = 0; v < 4; v++) {
      (this.poses[v].array as Float32Array).set(pose.subarray(at + v * 4, at + v * 4 + 4), i * 4);
      this.poses[v].needsUpdate = true;
    }
  }
}
