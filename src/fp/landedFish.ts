// Fish you've landed, as you see them: each drops off the hook, flops about on
// the bank, lies gasping a while and then is still, till you pick it up.
// fishing.ts has where they come down, and expedition.ts keeps them.

import * as THREE from 'three';
import { createModelMaterial } from './environment';
import type { Landed } from './fishing';
import { SWING, DROP } from './fishingLine';
import { fishModel } from './wildlife';

const SEEN = 60;          // metres
const LONG = 0.5;         // metres, nose to tail: a fine one, to be seen
const THICK = 0.029;     // from its middle to its side
const FALL = Math.sqrt(2 * DROP / 9.8); // seconds
const HOP = 0.42;         // seconds each
const HOPS = 11;
const TURNS = 4;          // how many of the first hops turn it over: even, so it always ends on the same side
const GASPING = 25;       // seconds till it's still
const GRASP = 0.24;       // metres from it that a click still takes hold

interface Shown { group: THREE.Group; fish: ReturnType<typeof fishModel>; age: number } // seconds since it left the hook: below 0 it's still on it

const smooth = (t: number) => t * t * (3 - 2 * t);

export class LandedFish {
  readonly group = new THREE.Group();
  private material = createModelMaterial(2.2, true) as THREE.MeshLambertMaterial;
  private shown = new Map<Landed, Shown>();
  private fresh = new Set<Landed>();

  constructor() { this.material.color.setScalar(1.7); } // wet and shining, to stand out from the ground at dusk

  // One that's only now being swung in: it shows once it drops.
  swing(fish: Landed) { this.fresh.add(fish); }

  // height is the ground's, in metres at a spot in metres. You're at (px, pz) metres.
  // Returns how hard any slapped down on the ground just now, 0 to 1.
  update(dt: number, landed: Landed[], metresPerTile: number, height: (x: number, z: number) => number, px: number, pz: number): number {
    const near = new Set(landed.filter(f => Math.hypot(f.x * metresPerTile - px, f.y * metresPerTile - pz) < SEEN));
    for (const [fish, s] of this.shown) if (!near.has(fish)) { this.remove(s); this.shown.delete(fish); }
    let slap = 0;
    for (const fish of near) {
      let s = this.shown.get(fish);
      if (!s) {
        s = this.lay(fish, metresPerTile, height);
        this.shown.set(fish, s);
      } else if (s.age > FALL + GASPING) continue;
      slap = Math.max(slap, this.move(s, dt));
    }
    return slap;
  }

  // The nearest along a ray, if any's in reach and off the hook.
  pick(ray: THREE.Raycaster): Landed | null {
    let nearest = ray.far, found: Landed | null = null;
    const at = new THREE.Vector3();
    for (const [fish, { group, age }] of this.shown) {
      if (age < FALL) continue;
      ray.ray.closestPointToPoint(group.position, at);
      const d = at.distanceTo(ray.ray.origin);
      if (at.distanceTo(group.position) < GRASP && d < nearest) { nearest = d; found = fish; }
    }
    return found;
  }

  clear() {
    for (const s of this.shown.values()) this.remove(s);
    this.shown.clear();
    this.fresh.clear();
  }

  // Set down level with the ground under it.
  private lay(fish: Landed, m: number, height: (x: number, z: number) => number): Shown {
    const group = new THREE.Group(), model = fishModel(LONG, this.material), x = fish.x * m, z = fish.y * m, d = LONG / 2;
    group.position.set(x, fish.top ?? height(x, z), z);
    const up = fish.top !== undefined ? new THREE.Vector3(0, 1, 0)
      : new THREE.Vector3(height(x - d, z) - height(x + d, z), d * 2, height(x, z - d) - height(x, z + d)).normalize();
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), fish.heading));
    group.add(model.object);
    this.group.add(group);
    return { group, fish: model, age: this.fresh.delete(fish) ? -SWING : Infinity };
  }

  private move(s: Shown, dt: number): number {
    const { object, tail } = s.fish, before = s.age;
    s.age += dt;
    const { age } = s;
    object.visible = age >= 0;
    object.position.set(0, THICK, 0);
    object.rotation.set(0, 0, Math.PI / 2); // on its side, its +x side up
    tail.rotation.y = 0;
    if (age < 0 || age > FALL + GASPING) return 0;
    if (age < FALL) {
      // Off the hook, nose up, and over onto its side as it comes down.
      const t = age / FALL;
      object.position.y = THICK + DROP * (1 - t * t);
      object.rotation.set(-Math.PI / 2 * (1 - smooth(t)), 0, Math.PI / 2 * smooth(t));
      tail.rotation.y = 0.6 * Math.sin(age * 30);
      return 0;
    }
    const since = age - FALL, hop = Math.floor(since / HOP), t = since / HOP - hop, left = 1 - hop / HOPS;
    if (hop < HOPS) {
      object.position.y = THICK + 0.17 * left * 4 * t * (1 - t);
      object.rotation.z += Math.PI * Math.min(TURNS, hop + smooth(t));
      object.rotation.x = 0.35 * left * Math.sin(t * Math.PI) * (hop % 2 ? 1 : -1);
      tail.rotation.y = 0.9 * left * Math.sin(t * Math.PI * 2);
      const landed = before < FALL || Math.floor((before - FALL) / HOP) < hop;
      return landed ? left : 0;
    }
    // Then only its tail lifts now and then, less and less.
    tail.rotation.y = -0.5 * (1 - since / GASPING) * Math.max(0, Math.sin(since * 2.6)) ** 6;
    return 0;
  }

  private remove({ group, fish: { object } }: Shown) {
    this.group.remove(group);
    object.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  }
}
