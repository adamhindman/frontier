// A fish you've caught with no bank to drop it on, as from a canoe: once it's
// swung in, you hold it up by the line before your eyes for a moment, twisting
// and thrashing, and then put it in your pack. Drawn by nearView.ts, as what you
// hold is. Metres from your eye, looking along -z.

import * as THREE from 'three';
import { inHand } from './environment';
import { bringNear } from './nearView';
import { fishModel } from './wildlife';

const LONG = 0.5;                                // metres, as in fishingLine.ts
const MOUTH = new THREE.Vector3(0.03, 0.2, -0.8); // where you hold it up to
const FROM = new THREE.Vector3(0.3, -0.5, -0.1);  // and where it comes up from, and goes down to, from there
const RAISE = 0.5, HOLD = 2.6, LOWER = 0.35;     // seconds
const NOSE = 0.55;                               // of its length, from its middle (fishModel)
const SKYLIGHT = new THREE.Color('#dfe8f2');

const smooth =(t: number) => t * t * (3 - 2 * t);

export class HeldFish {
  readonly group = new THREE.Group(); // where your eye is
  private hung = new THREE.Group();   // from its mouth
  private fish: ReturnType<typeof fishModel>;
  private lamp = new THREE.PointLight('#fff', 0, 6, 1); // stands in for your lantern, as in workView.ts
  private wait = 0;    // seconds till it's in your hand
  private left = 0;    // and more to hold it up for
  private up = 0;      // 0 to 1
  private age = 0;
  isUp = false;        // from when you've caught it till it's in your pack

  constructor() {
    this.fish = fishModel(LONG, inHand(new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, fog: false, specular: '#5a6266', shininess: 45 }))); // wet
    // Flesh inside the joint, or you'd see through it, this close, as its tail bends.
    const joint = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10).scale(0.045 * LONG, 0.087 * LONG, 0.03 * LONG), inHand(new THREE.MeshLambertMaterial({ color: '#6d7262', fog: false })));
    this.fish.object.add(joint);
    this.fish.object.rotation.x = -Math.PI / 2; // nose up
    this.fish.object.position.y = -NOSE * LONG;
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 1, 5).translate(0, 0.49, 0), inHand(new THREE.MeshLambertMaterial({ color: '#e6dcc0', fog: false })));
    this.hung.add(this.fish.object, line);
    this.lamp.position.set(-0.3, 0.35, -0.2);
    this.group.add(this.hung, this.lamp);
    this.group.visible = false;
    bringNear(this.group);
  }

  // You've caught one, which will be in your hand in `wait` seconds.
  raise(wait: number) {
    this.isUp = true;
    this.wait = wait;
    this.left = HOLD;
    this.up = this.age = 0;
  }

  // Lowers it into your pack now, rather than in a moment.
  stow() { this.left = 0; }

  // It's gone from your hand at once.
  discard() { this.isUp = this.group.visible = false; }

  // Every frame, once the camera's in place. color and lit: your lantern's
  // light. daylight, 0 to 1: how much comes off the water and sky onto the side
  // you see. Returns true once, as it goes in your pack.
  update(dt: number, camera: THREE.Camera, color: THREE.Color, lit: number, daylight: number): boolean {
    if (!this.isUp) return false;
    this.wait -= dt;
    this.group.visible = this.wait <= 0;
    if (this.wait > 0) return false;
    this.age += dt;
    if (this.left > 0) {
      this.up = Math.min(1, this.up + dt / RAISE);
      if (this.up === 1) this.left -= dt;
    } else if ((this.up -= dt / LOWER) <= 0) {
      this.discard();
      return true;
    }
    this.group.position.copy(camera.position);
    this.group.quaternion.copy(camera.quaternion);
    this.hung.position.copy(MOUTH).addScaledVector(FROM, 1 - smooth(this.up));
    // It turns slowly on the line, its flank mostly to you, and thrashes in fits, less and less.
    const t = this.age, fit = Math.max(0, Math.sin(t * 3.4)) ** 2 * Math.exp(-t * 0.25);
    this.hung.rotation.set(0.05 * Math.sin(t * 2.3), Math.PI / 2 + 0.55 * Math.sin(t * 1.5) + 0.12 * fit * Math.sin(t * 21), 0.05 * Math.sin(t * 2.9) + 0.09 * fit * Math.sin(t * 19));
    this.fish.tail.rotation.y = 0.08 * Math.sin(t * 5) + 0.6 * fit * Math.sin(t * 24);
    const sky = 0.15 + 1.1 * daylight;
    this.lamp.color.copy(SKYLIGHT).lerp(color, lit / (lit + sky));
    this.lamp.intensity = lit * 2.2 + sky * 1.2;
    return false;
  }
}
