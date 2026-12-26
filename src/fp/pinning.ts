// The Commodore pins a medal on you when you report to him at the City: he
// takes it from the table, comes round to you, fastens it on your chest, steps
// back and salutes, then goes back to his place. All in the camp's own frame
// (expeditionCamp.ts), which moves this on and holds you still meanwhile.

import * as THREE from 'three';
import { COMMODORE_AT, MEDAL_AT, TABLE, isInTent } from './commodoresTent';
import { JOINT } from './peopleMotion';
import { turnToward, type Villager } from './village';

type Spot = { x: number; z: number };

const TAKES = 1, PINS = 4, STEPS_BACK = 0.8, SALUTES = 1.7; // seconds
const SHOWN = [0.7, 2.2, 3.4]; // seconds into pinning: he has it up before you, he moves it to your chest, and it's there
const PACE = 1.5;     // metres a second
const CLOSE = 0.85;   // metres from you he stands to show it to you: any nearer, and his hands are in your face
const LEANS_IN = 0.12; // metres nearer he comes to pin it on
const BACK = 0.45;    // metres he steps back
const ENDS = [-1.95, 2.1]; // x, in the tent, by which he can go round either end of the table
const HAND = new THREE.Vector3(0, -0.25, 0.02); // from his elbow, his arm hanging

const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
// Whether the table's between two spots in the tent.
const isBetween = (a: Spot, b: Spot) => Array.from({ length: 9 }, (_, i) => (i + 1) / 10).some(t =>
  Math.abs(a.x + (b.x - a.x) * t - TABLE.x) < TABLE.w / 2 && Math.abs(a.z + (b.z - a.z) * t - TABLE.z) < TABLE.d / 2);

/** The way he goes to reach you, in the tent, from where he stands: round the nearer end of the table if it's between you. */
export function wayTo(you: Spot): Spot[] {
  if (!isBetween(COMMODORE_AT, you)) return [you];
  const ways = ENDS.map(x => [{ x, z: 1.2 }, { x, z: -0.6 }, you]);
  const long = (way: Spot[]) => way.reduce((sum, p, i) => sum + far(p, way[i - 1] ?? COMMODORE_AT), 0);
  return long(ways[0]) <= long(ways[1]) ? ways[0] : ways[1];
}

/** Where he stands to pin it on you, in the tent: as near as may be to the side he comes from, wherever `isClear`. */
export function besideYou(you: Spot, isClear: (x: number, z: number) => boolean): Spot {
  const way = wayTo(you), from = way[way.length - 2] ?? COMMODORE_AT, first = Math.atan2(from.x - you.x, from.z - you.z);
  const spots = [CLOSE, CLOSE + 0.2, CLOSE + 0.4].flatMap(d => Array.from({ length: 17 }, (_, i) => first + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * Math.PI / 8)
    .map(a => ({ x: you.x + Math.sin(a) * d, z: you.z + Math.cos(a) * d }))); // further off only where it's cramped
  return spots.find(s => isInTent(s.x, s.z, -0.3) && !isBetween(s, you) && isClear(s.x, s.z)) ?? spots[0];
}

export class Pinning {
  private stage: 'taking' | 'coming' | 'pinning' | 'stepping back' | 'saluting' | 'going back' | 'done' = 'taking';
  private t = 0; // seconds into it
  private way: Spot[];
  private been: Spot[] = [];

  /** `floor` is where the tent's middle is on its floor, `eye` where you are, and `isClear` whether he can stand at a spot in the tent. */
  constructor(private readonly him: Villager, private readonly medal: THREE.Object3D, private readonly floor: THREE.Vector3, eye: THREE.Vector3,
    private readonly isClear: (x: number, z: number) => boolean) {
    const you = this.inTent(eye), stand = besideYou(you, isClear);
    this.way = wayTo(stand);
  }

  private inTent(p: Spot): Spot { return { x: p.x - this.floor.x, z: p.z - this.floor.z }; }
  private next(stage: Pinning['stage']) { this.stage = stage; this.t = 0; }

  /** Whether you're to stand still for it. */
  get holdsYou(): boolean { return this.stage !== 'going back' && this.stage !== 'done'; }
  get isDone(): boolean { return this.stage === 'done'; }

  /** Moves him. Call it before his pose is brought up to date. */
  move(dt: number, eye: THREE.Vector3) {
    const { person } = this.him, p = person.position, you = Math.atan2(eye.x - p.x, eye.z - p.z);
    this.t += dt;
    this.him.heeding = 0;
    if (this.stage === 'taking') {
      person.act = 'reach';
      turnToward(person, Math.atan2(this.floor.x + MEDAL_AT.x - p.x, this.floor.z + MEDAL_AT.z - p.z), dt, 6);
      if (this.t > TAKES) this.next('coming');
    } else if (this.stage === 'coming') {
      const here = this.inTent(p), at = this.inTent(eye), d = far(here, at);
      if (!this.way.length || (Math.abs(d - CLOSE) < 0.05 && !isBetween(here, at))) { this.next('pinning'); return; }
      if (this.walk(this.way[0], dt)) this.been.unshift(this.way.shift()!);
    } else if (this.stage === 'pinning') {
      person.act = 'pin';
      turnToward(person, you, dt, 8);
      if (this.t > SHOWN[1] && this.t < SHOWN[2]) this.sidle(you, LEANS_IN / (SHOWN[2] - SHOWN[1]) * dt);
      if (this.t > PINS) this.next('stepping back');
    } else if (this.stage === 'stepping back') {
      person.act = 'walk';
      this.sidle(you, -BACK / STEPS_BACK * dt);
      if (this.t > STEPS_BACK) this.next('saluting');
    } else if (this.stage === 'saluting') {
      person.act = 'salute';
      turnToward(person, you, dt, 8);
      if (this.t > SALUTES) { this.way = [...this.been, COMMODORE_AT]; this.next('going back'); }
    } else if (this.stage === 'going back') {
      if (this.way.length) { if (this.walk(this.way[0], dt)) this.way.shift(); return; }
      person.act = 'stand';
      turnToward(person, COMMODORE_AT.facing, dt);
      if (this.t > 1) this.next('done');
    }
  }

  // So many metres the way he's facing, or back, unless something's behind him.
  private sidle(way: number, metres: number) {
    const p = this.him.person.position, x = p.x + Math.sin(way) * metres, z = p.z + Math.cos(way) * metres, to = this.inTent({ x, z });
    if (metres < 0 && !this.isClear(to.x, to.z)) return;
    p.x = x; p.z = z;
  }

  // Towards a spot in the tent, and whether he's there.
  private walk(to: Spot, dt: number): boolean {
    const { person } = this.him, p = person.position, dx = this.floor.x + to.x - p.x, dz = this.floor.z + to.z - p.z, d = Math.hypot(dx, dz), step = Math.min(d, PACE * dt);
    person.act = 'walk';
    this.t = 0;
    if (d < 0.02) return true;
    turnToward(person, Math.atan2(dx, dz), dt, 9);
    p.x += dx / d * step; p.z += dz / d * step;
    return false;
  }

  /** Moves the medal: off the table to his hand, then to your chest. Call it once his pose is up to date. */
  carry(eye: THREE.Vector3) {
    const { medal, him: { person } } = this;
    medal.visible = this.stage === 'taking' || this.stage === 'coming' || this.stage === 'pinning';
    if (!medal.visible) return;
    person.updateWorldMatrix(true, true);
    const hand = medal.parent!.worldToLocal(person.skeleton.bones[JOINT.foreR].localToWorld(HAND.clone()));
    const facing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), person.rotation.y);
    const { smoothstep } = THREE.MathUtils;
    if (this.stage === 'pinning') {
      const back = new THREE.Vector3(person.position.x - eye.x, 0, person.position.z - eye.z).normalize();
      const before = (out: number, down: number) => eye.clone().addScaledVector(back, out).setY(eye.y - down);
      medal.position.copy(hand).lerp(before(0.36, 0.22), smoothstep(this.t, 0.1, SHOWN[0])).lerp(before(0.27, 0.27), smoothstep(this.t, SHOWN[1], SHOWN[2]));
      medal.quaternion.copy(facing);
      return;
    }
    const lifted = this.stage === 'taking' ? smoothstep(this.t, TAKES * 0.5, TAKES) : 1;
    medal.position.set(MEDAL_AT.x, MEDAL_AT.y, MEDAL_AT.z).add(this.floor).lerp(hand, lifted);
    medal.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2).slerp(facing, lifted);
  }

  /** Where to look, in the camp's frame: at his face, then down at what he's doing. */
  get watching(): THREE.Vector3 {
    const { x, y, z } = this.him.person.position;
    return new THREE.Vector3(x, y + (this.stage === 'pinning' ? 1.2 : 1.55), z);
  }
}
