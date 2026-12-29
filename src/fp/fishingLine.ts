// The fishing line as you see it: the cork on the water, the line to it from
// your hand (which is out of sight, down to your right), rings where it
// twitches, and the fish as you swing it in, till it drops off the hook
// (landedFish.ts). The rules are in fishing.ts.

import * as THREE from 'three';
import { createModelMaterial } from './environment';
import { FLIGHT, type Cast, type CastState } from './fishing';
import { Builder } from './modelBuilder';
import { fishModel } from './wildlife';

const POINTS = 18;       // along the line
const SAG = { flying: 0.25, waiting: 0.55, nibbling: 0.45, under: 0.02 } as const; // metres, midway
const HAND = new THREE.Vector3(0.3, -0.36, -0.45); // from your eye, as you look
export const REEL = 0.65; // seconds to pull it in
export const SWING = 0.8; // seconds to swing a fish in over the bank
export const DROP = 0.7; // metres it then falls
const HANGS = 0.34;      // metres the fish hangs below the cork
const RING_LIFE = 1.6;  // seconds
const DUNKED = 0.45;     // metres under
const TOO_FAR = 25;      // metres: you've been moved somewhere else, so it's just gone

// Bigger than life, to be made out ten metres off, and with a little light of its own for after dusk.
function corkModel(): THREE.BufferGeometry {
  return new Builder('cork')
    .drum(0, -0.08, 0, 0.06, 0.095, 0.11, '#c99a66', 12)
    .drum(0, 0.03, 0, 0.095, 0.065, 0.1, '#c2442e', 12, 0.45)
    .drum(0, 0.13, 0, 0.016, 0.012, 0.1, '#efe6cc', 6, 0.45)
    .build().geometry;
}

export class FishingLine {
  readonly group = new THREE.Group(); // at the cork's spot on the water: everything's measured from there
  private cork: THREE.Mesh;
  private line: THREE.Line;
  private fish: ReturnType<typeof fishModel>;
  private rings: { mesh: THREE.Mesh; age: number }[] = [];
  private reeling: { t: number; from: THREE.Vector3; over: THREE.Vector3 | null; caught: boolean } | null = null; // over: where a fish is to drop, from here
  private dip = 0;       // how far the cork is pulled down, metres
  private out = false;

  constructor() {
    const material = createModelMaterial(2.2, true);
    this.cork = new THREE.Mesh(corkModel(), material);
    this.fish = fishModel(0.5, material); // as in landedFish.ts
    this.line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xe6dcc0, transparent: true, opacity: 0.75 }));
    this.line.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(POINTS * 3), 3));
    this.line.frustumCulled = false;
    this.group.add(this.cork, this.line, this.fish.object);
    const shape = new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color: 0xf2f6f4, transparent: true, depthWrite: false, opacity: 0 }));
      this.group.add(mesh);
      this.rings.push({ mesh, age: Infinity });
    }
    this.clear();
  }

  // To a spot on the water's surface, in world metres.
  cast(x: number, y: number, z: number) {
    this.clear();
    this.group.position.set(x, y, z);
    this.group.visible = this.out = true;
  }

  // The cork has drifted there, and the rings about it with it.
  drift(x: number, y: number, z: number) { this.group.position.set(x, y, z); }

  ripple() {
    const free = this.rings.find(r => r.age === Infinity);
    if (free) free.age = 0;
  }

  // A tug: the cork jerks down and bobs up again.
  twitch() { this.dip = 0.09; this.ripple(); }

  // Pulls it in, with a fish or without. With somewhere for the fish to come down (world metres), it's swung over that first.
  reel(caught: boolean, spot: THREE.Vector3 | null = null) {
    if (!this.out || this.reeling) return;
    const over = spot && spot.clone().sub(this.group.position);
    if (over) over.y += DROP + HANGS;
    this.reeling = { t: 0, from: new THREE.Vector3(), over, caught };
  }

  clear() {
    this.out = false;
    this.reeling = null;
    this.dip = 0;
    this.group.visible = this.fish.object.visible = false;
    for (const r of this.rings) { r.age = Infinity; r.mesh.visible = false; }
  }

  update(dt: number, clock: number, cast: Cast | null, camera: THREE.Camera) {
    if (!this.out) return;
    const hand = HAND.clone().applyQuaternion(camera.quaternion).add(camera.position).sub(this.group.position);
    if (hand.length() > TOO_FAR) { this.clear(); return; }
    const far = Math.max(1, hand.length() / 10); // further out than that, the cork's bigger, to look the same size
    let state: CastState = cast?.state ?? 'waiting', sag: number = Math.min(SAG[state], hand.y * 0.4); // held in shorter, sitting in a canoe
    const end = new THREE.Vector3();
    if (this.reeling) {
      const r = this.reeling;
      r.t += dt / (r.over ? SWING : REEL);
      if (r.t >= 1 && r.over) this.reeling = { t: 0, from: r.over, over: null, caught: false }; // it's off: only the line's left to pull in
      else if (r.t >= 1) { this.clear(); return; }
      const { t, from, over } = this.reeling;
      state = 'flying'; sag = 0.05;
      end.copy(from).lerp(over ?? hand, t * t * (3 - 2 * t)).y += Math.sin(t * Math.PI) * (r.over && !over ? 0 : 0.5);
    } else if (cast?.state === 'flying') {
      const t = Math.min(1, cast.since / FLIGHT);
      end.copy(hand).multiplyScalar(1 - t).y += Math.sin(t * Math.PI) * 1.1;
    } else {
      const deep = state === 'under';
      this.dip = deep ? this.dip + (DUNKED * far - this.dip) * (1 - Math.exp(-dt * 16)) : this.dip * Math.exp(-dt * 5);
      end.y = 0.05 - this.dip + (deep ? 0 : 0.012 * Math.sin(clock * 1.9) + 0.008 * Math.sin(clock * 3.1));
    }
    this.cork.position.copy(end);
    const off = end.distanceTo(hand), size = Math.max(THREE.MathUtils.clamp(off / 5, 0.3, 1), off / 10);
    this.cork.scale.setScalar(size); // life size by the time it's in your face
    this.cork.rotation.set(state === 'flying' ? (this.reeling ? 0.3 : clock * 4) : 0.12 * Math.sin(clock * 1.3) + this.dip * 1.5, 0, 0.1 * Math.sin(clock * 1.7));
    // The fish hangs head up from the hook, below the cork, thrashing.
    const { object, tail } = this.fish;
    object.visible = !!this.reeling?.caught;
    object.position.copy(end).y -= HANGS;
    object.rotation.set(-Math.PI / 2 + 0.25 * Math.sin(clock * 17), clock * 3, 0);
    tail.rotation.y = 0.6 * Math.sin(clock * 30);
    // The line, hanging between your hand and the cork, or where it goes into the water.
    const at = this.line.geometry.getAttribute('position') as THREE.BufferAttribute, top = Math.max(0.03, end.y + 0.14 * size);
    for (let i = 0; i < POINTS; i++) {
      const t = i / (POINTS - 1), y = hand.y + (top - hand.y) * t - sag * 4 * t * (1 - t);
      at.setXYZ(i, hand.x + (end.x - hand.x) * t, Math.max(0.03, y), hand.z + (end.z - hand.z) * t);
    }
    at.needsUpdate = true;
    for (const r of this.rings) {
      if (r.age !== Infinity) r.age += dt;
      const t = r.age / RING_LIFE;
      if (t >= 1) r.age = Infinity;
      r.mesh.visible = t < 1;
      if (t >= 1) continue;
      r.mesh.position.y = 0.05; // clear of the ripples
      r.mesh.scale.setScalar(0.1 + 0.9 * Math.sqrt(t));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - t) ** 1.3;
    }
  }
}
