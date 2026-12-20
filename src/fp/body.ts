// What you see of yourself: a walking stick in your right hand, swung forward
// and planted every other step, and your legs and boots when you look down.
// It turns with you but doesn't tilt with your gaze, so the stick reaches the
// ground and your feet stay under you.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const STICK_LENGTH = 1.7; // a hiking staff, nearly your height
const HAND = new THREE.Vector3(0.34, -0.42, -0.42); // from the eye: right, down, ahead
const HIP_Y = 0.95, HIP_X = 0.1, FEET_BACK = 0.08; // metres; feet a little behind the eye
const STRIDE = 0.34;  // how far each foot swings ahead and behind
const LIFT = 0.09;    // how high a swinging foot rises

const UP = new THREE.Vector3(0, 1, 0);

function stickGeometry() {
  // A staff, thicker where it's held, tip at the origin, running up +y.
  return new THREE.CylinderGeometry(0.013, 0.009, STICK_LENGTH, 10).translate(0, STICK_LENGTH / 2, 0);
}

function bootGeometry() {
  // Heel at the back, toe forward (-z), sole at y = 0.
  return mergeGeometries([
    new THREE.BoxGeometry(0.1, 0.09, 0.2).translate(0, 0.045, 0.03),
    new THREE.SphereGeometry(0.055, 8, 6).scale(1, 0.8, 1.3).translate(0, 0.045, -0.08),
    new THREE.CylinderGeometry(0.055, 0.06, 0.13, 8).translate(0, 0.14, 0.05), // the shaft, round the ankle
  ].map(g => g.toNonIndexed()))!;
}

export type BodyMode = 'walking' | 'carrying' | 'hidden';

export class Body {
  readonly group = new THREE.Group();
  private stick: THREE.Mesh;
  private legs: THREE.Mesh[] = [];
  private boots: THREE.Mesh[] = [];
  private wasPlanted = true;
  private carried = 0; // 0 walking with the stick, 1 carrying it while running

  constructor() {
    const wood = new THREE.MeshLambertMaterial({ color: '#a07a52', emissive: '#2a1f14' }); // a little of its own light, so it reads against the sun
    const leather = new THREE.MeshLambertMaterial({ color: '#3b2a1e' });
    const canvas = new THREE.MeshLambertMaterial({ color: '#5a5446' });
    this.stick = new THREE.Mesh(stickGeometry(), wood);
    this.group.add(this.stick);
    const leg = new THREE.CylinderGeometry(0.075, 0.06, 1, 7).translate(0, 0.5, 0); // ankle at the origin, up +y
    for (let i = 0; i < 2; i++) {
      this.legs.push(new THREE.Mesh(leg, canvas));
      this.boots.push(new THREE.Mesh(bootGeometry(), leather));
    }
    this.group.add(...this.legs, ...this.boots);
  }

  // feet: the point on the ground under you, in metres; eye: the camera's
  // height above it. steps and strength come from the Gait. Returns true on
  // the frame the stick is planted.
  update(feet: THREE.Vector3, eye: number, yaw: number, steps: number, stepLength: number, strength: number,
    running: boolean, dt: number, mode: BodyMode): boolean {
    this.group.visible = mode !== 'hidden';
    if (mode === 'hidden') return false;
    this.group.position.copy(feet);
    this.group.rotation.y = yaw;
    const walking = Math.min(1, strength);

    // Legs: each foot swings ahead lifted, then is planted and passes behind.
    for (let i = 0; i < 2; i++) {
      const a = Math.PI * steps + i * Math.PI;
      const z = FEET_BACK - STRIDE * walking * Math.cos(a);
      const y = LIFT * walking * Math.max(0, Math.sin(a));
      const x = (i ? -1 : 1) * HIP_X;
      this.boots[i].position.set(x, y, z);
      // Crouched, your hips come down and back.
      const hipY = Math.min(HIP_Y, Math.max(0.4, eye - 0.75));
      const ankle = new THREE.Vector3(x, y + 0.12, z + 0.05), hip = new THREE.Vector3(x, hipY, FEET_BACK + (HIP_Y - hipY) * 0.5);
      const along = hip.clone().sub(ankle);
      this.legs[i].position.copy(ankle);
      this.legs[i].scale.set(1, along.length(), 1);
      this.legs[i].quaternion.setFromUnitVectors(UP, along.normalize());
    }

    // The stick is planted ahead on one step, passes behind as you walk on,
    // then swings forward through the next.
    this.stick.visible = mode === 'walking';
    const cycle = ((steps / 2) % 1 + 1) % 1;   // one plant every two steps
    const planted = cycle < 0.5;
    const through = planted ? cycle / 0.5 : (cycle - 0.5) / 0.5;
    const reach = Math.min(1.3, stepLength);
    const tipZ = walking > 0.05
      // Planted, the tip falls behind as you walk a step past it: as far as an
      // arm allows, since game steps are longer than real ones.
      ? (planted ? -reach / 2 + reach * through : reach / 2 - reach * through) * walking - 0.25 * (1 - walking)
      : -0.25;
    const tipY = planted ? 0 : 0.15 * Math.sin(Math.PI * through) * walking;
    const hand = new THREE.Vector3(HAND.x, eye + HAND.y, HAND.z + 0.12 * Math.sin(2 * Math.PI * cycle) * walking);
    const tip = new THREE.Vector3(HAND.x + 0.05, tipY, tipZ);

    // Running, you don't use it: you carry it at your side, top leaning
    // forward and foot trailing behind, jogging with your stride.
    this.carried += ((running ? 1 : 0) - this.carried) * (1 - Math.exp(-dt * 8));
    if (this.carried > 0.001) {
      const jog = 0.03 * Math.sin(2 * Math.PI * steps);
      const runHand = new THREE.Vector3(HAND.x, eye - 0.6 + jog, -0.4);
      const runTip = new THREE.Vector3(HAND.x + 0.05, eye - 1.3 + jog * 0.5, 0.35);
      hand.lerp(runHand, this.carried);
      tip.lerp(runTip, this.carried);
    }
    this.stick.position.copy(tip);
    this.stick.quaternion.setFromUnitVectors(UP, hand.clone().sub(tip).normalize());

    const plant = this.stick.visible && planted && !this.wasPlanted && walking > 0.2 && this.carried < 0.5;
    this.wasPlanted = planted;
    return plant;
  }
}
