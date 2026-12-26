// A person in the world: their model (peopleShapes.ts) on a skeleton, moved by
// peopleMotion.ts. Set what they're doing with `act`.

import * as THREE from 'three';
import { JOINT, JOINTS, newPose, poseOf, sink, type Act } from './peopleMotion';
import { SKELETON, buildPerson } from './peopleShapes';
import type { Look } from './peoples';

const EASE = 6;        // how quickly one pose gives way to another, a second
const HEAD = 1.1;      // a little large, so they read from a distance
const TURN = 1.1;      // how far round they'll look, radians

// Joints as the graphics card gets them, measured from the person and not, as
// three.js has it, from the world's middle: tens of kilometres from there, its
// numbers are only good to the nearest centimetre, and each joint shook by its own.
class Joints extends THREE.Skeleton {
  constructor(bones: THREE.Bone[], private readonly owner: THREE.Object3D) { super(bones); }
  override update() {
    if (!this.owner) return; // while three.js is still setting it up
    const home = new THREE.Matrix4().copy(this.owner.matrixWorld).invert(), at = new THREE.Matrix4();
    this.bones.forEach((bone, i) => at.multiplyMatrices(home, bone.matrixWorld).multiply(this.boneInverses[i]).toArray(this.boneMatrices, i * 16));
    if (this.boneTexture) this.boneTexture.needsUpdate = true;
  }
}

export class Person extends THREE.SkinnedMesh {
  act: Act = 'stand';
  gaze: { yaw: number; pitch: number } | null = null; // where to look, from straight ahead; left and up are +
  private posed = newPose();
  private wanted = newPose();
  private look = { yaw: 0, pitch: 0, share: 0 };
  private time: number;

  // A geometry given is a stand-in, for one to be built later (village.ts).
  constructor(readonly who: Look, material: THREE.Material, private offset = 0, geometry: THREE.BufferGeometry = buildPerson(who)) {
    super(geometry, material);
    const bones = JOINTS.map(() => new THREE.Bone());
    JOINTS.forEach((j, i) => {
      const { at, from } = SKELETON[j], base = from ? SKELETON[from].at : [0, 0, 0];
      bones[i].position.set(at[0] - base[0], at[1] - base[1], at[2] - base[2]);
      (from ? bones[JOINT[from]] : this).add(bones[i]);
    });
    this.updateMatrixWorld(true);
    this.bind(new Joints(bones, this));
    bones[JOINT.head].scale.setScalar(HEAD);
    this.scale.set(who.height * who.breadth, who.height, who.height * who.breadth);
    this.frustumCulled = false; // a pose can reach outside the still model
    this.time = offset;
    this.settle();
  }

  // Joints brings the shape back to the person's own frame, so the shader needn't.
  override updateMatrixWorld(force?: boolean) {
    super.updateMatrixWorld(force);
    this.bindMatrixInverse.identity();
  }
  // Which three.js's own sums, for bounds and rays, still have to.
  override applyBoneTransform(index: number, vector: THREE.Vector3): THREE.Vector3 {
    return super.applyBoneTransform(index, vector).applyMatrix4(new THREE.Matrix4().copy(this.matrixWorld).invert());
  }

  // Takes up the pose for `act` at once.
  settle(at = this.offset) {
    this.time = at;
    poseOf(this.act, this.time, this.posed);
    this.apply();
  }

  update(dt: number) {
    this.time += dt;
    poseOf(this.act, this.time, this.wanted);
    const k = 1 - Math.exp(-dt * EASE * (this.act === 'walk' ? 2.5 : 1));
    for (let i = 0; i < this.posed.length; i++) this.posed[i] += (this.wanted[i] - this.posed[i]) * k;
    const slow = 1 - Math.exp(-dt * 4), clamp = THREE.MathUtils.clamp;
    if (this.gaze) {
      this.look.yaw += (clamp(this.gaze.yaw, -TURN, TURN) - this.look.yaw) * slow;
      this.look.pitch += (clamp(this.gaze.pitch, -0.5, 0.5) - this.look.pitch) * slow;
    }
    this.look.share += ((this.gaze ? 1 : 0) - this.look.share) * slow;
    this.apply();
  }

  private apply() {
    const { bones } = this.skeleton, p = this.posed;
    bones.forEach((bone, i) => bone.rotation.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]));
    const { yaw, pitch, share } = this.look;
    const head = bones[JOINT.head].rotation, spine = bones[JOINT.spine].rotation;
    head.x = THREE.MathUtils.lerp(head.x, -pitch, share);
    head.y = THREE.MathUtils.lerp(head.y, yaw * 0.75, share);
    spine.y += yaw * 0.25 * share;
    bones[JOINT.hips].position.y = SKELETON.hips.at[1] - sink(p);
  }
}
