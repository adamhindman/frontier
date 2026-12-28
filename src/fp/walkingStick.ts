// What you see of yourself: a walking stick in your right hand, swung forward
// and planted every fourth step. It turns with you but doesn't tilt with your
// gaze, so it reaches the ground. With a bad wrist it's in your left hand
// (footing.ts), and you lean on it more with a bad ankle or on steep ground.

import * as THREE from 'three';
import { inHand as held } from './environment';

const STICK_LENGTH = 1.7; // a hiking staff, nearly your height
const HAND = new THREE.Vector3(0.34, -0.42, -0.42); // from the eye: right, down, ahead

const UP = new THREE.Vector3(0, 1, 0);

// How you're leaning on it, if you are.
export interface Leaning {
  left: boolean;   // in your left hand, your right wrist being hurt
  often: boolean;  // planted every other step, not every fourth: with each step on a bad ankle, or picking your way down
  downhill: number; // picking your way down: how steeply the ground falls away in front, or 0
}

function stickGeometry() {
  // A staff, thicker where it's held, tip at the origin, running up +y.
  return new THREE.CylinderGeometry(0.013, 0.009, STICK_LENGTH, 10).translate(0, STICK_LENGTH / 2, 0);
}

export class WalkingStick {
  readonly group = new THREE.Group();
  private stick: THREE.Mesh;
  private wasPlanted = true;
  private carried = 0; // 0 walking with the stick, 1 carrying it while running
  private side: number | null = null; // 1 in your right hand to -1 in your left, passing between them

  constructor() {
    const wood = held(new THREE.MeshLambertMaterial({ color: '#a07a52', emissive: '#2a1f14' })); // a little of its own light, so it reads against the sun
    this.stick = new THREE.Mesh(stickGeometry(), wood);
    this.group.add(this.stick);
  }

  // feet: the point on the ground under you, in metres; eye: the camera's
  // height above it. steps and strength come from the Gait. Returns true on
  // the frame the stick is planted.
  update(feet: THREE.Vector3, eye: number, yaw: number, steps: number, stepLength: number, strength: number,
    running: boolean, dt: number, inHand: boolean, { left, often, downhill }: Leaning = { left: false, often: false, downhill: 0 }): boolean {
    this.group.visible = inHand;
    const hold = left ? -1 : 1;
    this.side = this.side === null || !inHand ? hold : this.side + (hold - this.side) * (1 - Math.exp(-dt * 4));
    if (!inHand) return false;
    this.group.position.copy(feet);
    this.group.rotation.y = yaw;
    const walking = Math.min(1, strength);

    // The stick is planted ahead, passes behind as you walk on for two steps,
    // then swings forward through the next two.
    const cycle = ((steps / (often ? 2 : 4)) % 1 + 1) % 1; // one plant every four steps, or two
    const planted = cycle < 0.5;
    const through = planted ? cycle / 0.5 : (cycle - 0.5) / 0.5;
    const reach = Math.min(1.3, stepLength);
    const tipZ = walking > 0.05
      // Planted, the tip falls behind as you walk past it: only as far as an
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
    // Going down with care, you reach further ahead, to the ground below you.
    if (downhill > 0) { hand.x += 0.16; tip.x += 0.3; tip.z -= 0.25; tip.y += tip.z * Math.min(1.8, downhill) * 0.8; }
    hand.x *= this.side; tip.x *= this.side;
    this.stick.position.copy(tip);
    this.stick.quaternion.setFromUnitVectors(UP, hand.clone().sub(tip).normalize());

    const plant = planted && !this.wasPlanted && walking > 0.2 && this.carried < 0.5;
    this.wasPlanted = planted;
    return plant;
  }
}
