// What every village has in common: houses and ruins set down in it, what you
// bump into, smoke, and the people and animals who live there and what they do
// all day. Each nation's village (aurenniVillage.ts and so on) and the homes of
// one or two families (homesteads.ts) lay themselves out with these, and those
// on the water with waterside.ts too. Metres, its middle at the origin, the way
// in from +z.

import * as THREE from 'three';
import { AnimalMesh } from './animalModels';
import { coatFor, PART } from './animalShapes';
import { POSE_SIZE, advance, motionAt, pose, type Motion } from './animalMotion';
import { createGroundMaterial } from './environment';
import type { Home } from './homeShapes';
import { createModelObject } from './landmarkModels';
import { randomFrom, type KindId } from './landmarks';
import { buildModel } from './landmarkShapes';
import { Builder, type Model, type Point } from './modelBuilder';
import type { Act } from './peopleMotion';
import { Person } from './peopleModels';
import { HAIRS, lookFor, type Look, type NationId, type Role } from './peoples';
import { Smoke } from './smoke';
import { Solids, turn } from './solids';

export const TURF = '#6f8a45';

// Someone who lives here. With a route, they walk round it, stopping for
// `wait` seconds where it says to.
export interface Stop { x: number; z: number; wait?: number; act?: Act; facing?: number }
export interface Villager { person: Person; role: string; home: { x: number; z: number; facing: number }; route?: Stop[]; next: number; waiting: number }
export interface Who { woman?: boolean; as?: Role; child?: boolean; dye?: number; holds?: Look['holds']; route?: Stop[] }

// An animal, and what's on its back, which moves with its body.
interface Beast { group: THREE.Group; mesh: AnimalMesh; m: Motion; until: number; grazes: boolean; tack: THREE.Group }
interface Rider { beast: Beast; person: Person; route: { x: number; z: number }[]; next: number; speed: number }
interface Schooling { beast: Beast; trainer: Person; x: number; z: number; r: number; at: number; speed: number; rein: THREE.Mesh }

const WALKING = 1.25;   // metres a second, to suit their stride
const NOTICE = 7;       // metres within which they look at you
const REIN_IN = 5;      // metres short of you that a rider stops
const SADDLE = 1.6;     // how high a rider's hips are on a full-grown horse, metres
const HIPS_RIDING = 0.75; // and above their own origin, in the pose for riding
const HAND: Point = [-0.2, 1.3, 0.55]; // the hand holding a rein out, for `lead`
const TURNING = 1.25;   // radians a second a ridden horse comes round

// How far a point is from a path through points, in metres.
export function fromPath(x: number, z: number, path: { x: number; z: number }[], closed = false) {
  let best = Infinity;
  for (let i = 0; i < path.length - (closed ? 0 : 1); i++) {
    const a = path[i], c = path[(i + 1) % path.length], dx = c.x - a.x, dz = c.z - a.z;
    const t = THREE.MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
  }
  return best;
}

// Where a village is built out in the world rather than in village.html: the
// land's height from the village's floor, and its colour, in its own frame.
// Set `Village.laying` while one is built; it keeps what it was given.
export interface Lay {
  groundAt(x: number, z: number): number;
  colorAt(x: number, z: number, into: THREE.Color): THREE.Color;
}

export abstract class Village {
  static laying: Lay | null = null;
  protected readonly lay = Village.laying;
  readonly group = new THREE.Group();
  readonly solids = new Solids();
  readonly people: Villager[] = [];
  readonly riders: Rider[] = [];
  protected readonly rand: () => number;
  private smoke: Smoke[] = [];
  private beasts: Beast[] = [];
  private schooling: Schooling[] = [];
  private scratch = new Float32Array(POSE_SIZE);
  private placed = 0;

  // `seed` tells one village of a nation from another.
  constructor(protected readonly material: THREE.Material, readonly nation: NationId, readonly seed = '') {
    this.rand = randomFrom(`${nation} village${seed}`);
  }

  // Level, except out in the world beyond its terrace (settlements.ts).
  groundAt(x: number, z: number): number { return this.lay?.groundAt(x, z) ?? 0; }

  // ── Building it ─────────────────────────────────────────────────────────────

  protected put(model: Model, x: number, z: number, facing: number, mirror = false, y = this.groundAt(x, z)) {
    const o = createModelObject(model, this.material), flip = mirror ? -1 : 1;
    o.position.set(x, y, z);
    o.rotation.y = facing;
    o.scale.x = flip;
    this.group.add(o);
    this.solids.add(String(this.placed++), x, z, model.solid.map(b => {
      const [ox, oz] = turn(b.x * flip, b.z, facing);
      return { ...b, x: x + ox, z: z + oz, rot: (b.rot ?? 0) * flip + facing, y0: y + b.y0, y1: y + b.y1 };
    }));
  }

  protected house(home: Home, x: number, z: number, facing: number, mirror = false) {
    const y = home.water ? 0 : this.groundAt(x, z); // the water's surface is always at 0
    this.put(home.model, x, z, facing, mirror, y);
    for (const [cx, cy, cz] of home.chimneys) {
      const [ox, oz] = turn(cx * (mirror ? -1 : 1), cz, facing);
      this.smokeAt(x + ox, y + cy, z + oz, 13);
    }
  }

  protected ruin(kind: KindId, variant: string, x: number, z: number, facing: number) { this.put(buildModel(kind, variant), x, z, facing); }

  protected smokeAt(x: number, y: number, z: number, tall: number) {
    const s = new Smoke(tall);
    s.position.set(x, y, z);
    this.smoke.push(s); this.group.add(s);
  }

  // Ground of the same kind as the land about, worn to bare earth where
  // `worn` (0 to 1) says. Its edges should be unworn, or they'd show. With
  // `at`, all of it is moved there and turned, and `worn` is asked in its own
  // frame. Out in the world it lies over the land, and is coloured like it.
  protected turf(x0: number, z0: number, x1: number, z1: number, y: number, step: number, worn?: (x: number, z: number) => number, at?: { x: number; z: number; facing: number }) {
    const w = x1 - x0, d = z1 - z0;
    const g = new THREE.PlaneGeometry(w, d, Math.ceil(w / step), Math.ceil(d / step)).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    const points = g.getAttribute('position'), colors = new Float32Array(points.count * 3), c = new THREE.Color(), grass = new THREE.Color(TURF), earth = new THREE.Color('#8a7350');
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i), z = points.getZ(i);
      if (this.lay) {
        const [ox, oz] = at ? turn(x, z, at.facing) : [x, z], vx = (at?.x ?? 0) + ox, vz = (at?.z ?? 0) + oz;
        points.setY(i, y + this.lay.groundAt(vx, vz));
        this.lay.colorAt(vx, vz, grass);
      }
      c.copy(grass).lerp(earth, worn?.(x, z) ?? 0).toArray(colors, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (this.lay) g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, createGroundMaterial());
    // Drawn over the land it lies on, which would show through from far off.
    if (this.lay) Object.assign(mesh.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    if (at) { mesh.position.set(at.x, 0, at.z); mesh.rotation.y = at.facing; }
    this.group.add(mesh);
  }

  // ── Those who live there ────────────────────────────────────────────────────

  // Someone new, not yet put anywhere, already in the pose for `act`.
  protected someone(act: Act, who: Who): Person {
    const person = new Person(this.look(who), this.material, this.rand() * 20);
    person.act = act;
    person.settle();
    return person;
  }

  private look({ woman = false, as, child = false, dye, holds }: Who): Look {
    const look = lookFor(this.nation, woman, this.rand);
    if (child) { look.height = 0.64 + this.rand() * 0.1; look.breadth = 1.12; look.child = true; if (look.hair === HAIRS[5]) look.hair = HAIRS[2]; } // not grey
    if (dye !== undefined) look.dye = dye;
    look.role = as;
    look.holds = holds;
    return look;
  }

  protected add(role: string, x: number, z: number, facing: number, act: Act, who: Who = {}): Person {
    const person = this.someone(act, who);
    person.position.set(x, this.groundAt(x, z), z);
    person.rotation.y = facing;
    this.group.add(person);
    this.people.push({ person, role, home: { x, z, facing }, route: who.route, next: 0, waiting: 0 });
    return person;
  }

  // Someone sitting on the seat outside a house that was set down with the same arguments.
  protected sitOutside(home: Home, x: number, z: number, facing: number, mirror: boolean, who: Who = {}) {
    const flip = mirror ? -1 : 1, [ox, oz] = turn(home.seat.at[0] * flip, home.seat.at[2], facing);
    this.add('a householder', x + ox, z + oz, facing + home.seat.facing * flip, 'sit', who);
  }

  // `size` is a share of full-grown, and `saddle` the colour of its cloth, if it has one.
  protected beast(kind: string, x: number, z: number, facing: number, { size = 1, grazes = true, saddle }: { size?: number; grazes?: boolean; saddle?: string } = {}): Beast {
    const mesh = new AnimalMesh(kind, 1), group = new THREE.Group(), tack = new THREE.Group();
    mesh.coatAt(0, coatFor(kind, this.rand(), this.rand()));
    if (saddle) tack.add(createModelObject(buildSaddle(saddle), this.material));
    group.add(mesh, tack);
    group.position.set(x, this.groundAt(x, z), z);
    group.rotation.y = facing;
    group.scale.setScalar(size);
    this.group.add(group);
    const beast: Beast = { group, mesh, m: motionAt(this.rand()), until: this.rand() * 8, grazes, tack };
    this.beasts.push(beast);
    return beast;
  }

  // Someone riding round and round a route, making first for stop `next`.
  protected ride(route: Rider['route'], x: number, z: number, speed: number, { size = 1, saddle = '#8e3b2c', next = 0, ...who }: Omit<Who, 'route'> & { size?: number; saddle?: string; next?: number } = {}) {
    const beast = this.beast('horse', x, z, Math.atan2(route[next].x - x, route[next].z - z), { size, grazes: false, saddle });
    const person = this.someone('ride', who);
    // They sit in the horse's own frame, so a pony's smallness mustn't shrink them twice.
    person.scale.divideScalar(size);
    person.position.set(0, SADDLE - HIPS_RIDING * person.scale.y, -0.02);
    beast.tack.add(person);
    this.riders.push({ beast, person, route, next, speed });
  }

  // A horse kept going round in a ring on a long rein, by someone in the middle.
  protected school(x: number, z: number, r: number, speed: number, who: Who = {}) {
    const trainer = this.add('the trainer', x, z, 0, 'lead', who), beast = this.beast('horse', x, z + r, Math.PI / 2, { grazes: false });
    const rein = new THREE.Mesh(new Builder('rein').box(0, -0.5, 0, 1, 1, 1, '#d8cba6', false).build().geometry, this.material);
    rein.frustumCulled = false;
    this.group.add(rein);
    this.schooling.push({ beast, trainer, x, z, r, at: 0, speed, rein });
  }

  // ── Their day ───────────────────────────────────────────────────────────────

  // Moves everyone on. eye is where you are, if you're there on foot.
  update(dt: number, time: number, daylight: number, eye: THREE.Vector3 | null) {
    for (const s of this.smoke) s.update(time + 30, daylight);
    for (const r of this.riders) this.riding(r, dt, eye);
    for (const s of this.schooling) this.schoolOn(s, dt);
    for (const v of this.people) {
      if (v.route) this.follow(v, v.route, dt);
      const { x, y, z } = v.person.position;
      this.notice(v.person, x, y, z, v.person.rotation.y, eye);
      v.person.update(dt);
    }
    for (const b of this.beasts) {
      if ((b.until -= dt) < 0) b.until = 4 + this.rand() * 10;
      b.m.graze += ((b.grazes && b.until > 2.5 ? 1 : 0) - b.m.graze) * (1 - Math.exp(-dt * 3));
      advance(b.m, b.mesh.rig, dt);
      const posed = pose(b.mesh.rig, b.m, this.scratch), [jx, jy, jz] = b.mesh.rig.joints[PART.body];
      b.mesh.poseAt(0, posed);
      // The saddle rises and rocks with the body, about the same joint.
      b.tack.rotation.x = posed[13];
      b.tack.position.set(jx, jy, jz).sub(new THREE.Vector3(jx, jy, jz).applyEuler(b.tack.rotation));
      b.tack.position.y += posed[12];
    }
    for (const s of this.schooling) this.drawRein(s);
  }

  protected notice(person: Person, x: number, y: number, z: number, facing: number, eye: THREE.Vector3 | null) {
    person.gaze = null;
    if (!eye) return;
    const dx = eye.x - x, dz = eye.z - z, far = Math.hypot(dx, dz);
    if (far > NOTICE) return;
    const a = Math.atan2(dx, dz) - facing, yaw = Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(yaw) < 2) person.gaze = { yaw, pitch: Math.atan2(eye.y - y - 1.6 * person.who.height, far) };
  }

  private follow(v: Villager, route: Stop[], dt: number) {
    const { person } = v, to = route[v.next], turnTo = (want: number) => {
      const off = Math.atan2(Math.sin(want - person.rotation.y), Math.cos(want - person.rotation.y));
      person.rotation.y += off * (1 - Math.exp(-dt * 5));
    };
    if (v.waiting > 0) {
      v.waiting -= dt;
      person.act = to.act ?? 'stand';
      if (to.facing !== undefined) turnTo(to.facing);
      if (v.waiting <= 0) v.next = (v.next + 1) % route.length;
      return;
    }
    const dx = to.x - person.position.x, dz = to.z - person.position.z, far = Math.hypot(dx, dz);
    if (far < 0.25) {
      if (to.wait) v.waiting = to.wait; else v.next = (v.next + 1) % route.length;
      return;
    }
    person.act = 'walk';
    turnTo(Math.atan2(dx, dz));
    const step = Math.min(far, WALKING * person.who.height * dt);
    person.position.x += dx / far * step; person.position.z += dz / far * step;
    person.position.y = this.groundAt(person.position.x, person.position.z);
  }

  // A horse can't turn on the spot, so it steers for each stop in a curve. It
  // pulls up for you, and for another rider in front going the same way (two
  // meeting head on would both wait for ever).
  private riding(r: Rider, dt: number, eye: THREE.Vector3 | null) {
    const { group, m } = r.beast, at = group.position;
    if (Math.hypot(r.route[r.next].x - at.x, r.route[r.next].z - at.z) < 3) r.next = (r.next + 1) % r.route.length;
    const to = r.route[r.next], off = (x: number, z: number) => { const a = Math.atan2(x - at.x, z - at.z) - group.rotation.y; return Math.atan2(Math.sin(a), Math.cos(a)); };
    const inWay = (x: number, z: number, near: number) => Math.hypot(x - at.x, z - at.z) < near && Math.abs(off(x, z)) < 0.7;
    const stop = (eye && inWay(eye.x, eye.z, REIN_IN)) || this.riders.some(o => o !== r && Math.cos(o.beast.group.rotation.y - group.rotation.y) > 0 && inWay(o.beast.group.position.x, o.beast.group.position.z, 4));
    m.speed += ((stop ? 0 : r.speed) - m.speed) * (1 - Math.exp(-dt * (stop ? 4 : 1.2)));
    if (stop && m.speed < 0.05) m.speed = 0;
    const turning = THREE.MathUtils.clamp(off(to.x, to.z) * 2, -TURNING, TURNING) * m.speed / r.speed;
    group.rotation.y += turning * dt;
    m.look += (turning * 0.25 - m.look) * (1 - Math.exp(-dt * 3));
    at.x += Math.sin(group.rotation.y) * m.speed * dt; at.z += Math.cos(group.rotation.y) * m.speed * dt;
    at.y = this.groundAt(at.x, at.z);
    this.notice(r.person, at.x, at.y + SADDLE - HIPS_RIDING, at.z, group.rotation.y, eye);
    r.person.update(dt);
  }

  private schoolOn(s: Schooling, dt: number) {
    const { group, m } = s.beast;
    m.speed = s.speed;
    m.look = 0.2; // bent a little to the middle
    s.at += s.speed / s.r * dt;
    group.position.set(s.x + Math.sin(s.at) * s.r, this.groundAt(s.x, s.z), s.z + Math.cos(s.at) * s.r);
    group.rotation.y = s.at + Math.PI / 2;
    s.trainer.rotation.y = s.at;
  }

  private drawRein({ beast, trainer, rein }: Schooling) {
    const from = new THREE.Vector3(...HAND).applyAxisAngle(THREE.Object3D.DEFAULT_UP, trainer.rotation.y).add(trainer.position);
    const to = new THREE.Vector3(-0.08, 1.72, 1.62).applyAxisAngle(THREE.Object3D.DEFAULT_UP, beast.group.rotation.y).add(beast.group.position);
    rein.position.copy(from).add(to).multiplyScalar(0.5);
    rein.scale.set(0.02, 0.02, 1);
    rein.lookAt(this.group.localToWorld(to.clone()));
    rein.scale.z = from.distanceTo(to);
  }
}

// A saddle on a fringed cloth, for a horse's back, whose top is at 1.5 m.
function buildSaddle(hex: string): Model {
  const b = new Builder(`saddle-${hex}`), LEATHER = '#5f4129';
  const over = (z0: number, z1: number, low: number, out: number, color: string) => b.loft([z0, (z0 + z1) / 2, z1].map(z => Array.from({ length: 11 }, (_, k): Point => {
    const a = (k / 10 - 0.5) * 2, side = Math.sign(a), bend = Math.min(1, Math.abs(a) / 0.45), drop = Math.max(0, (Math.abs(a) - 0.45) / 0.55);
    return [side * (0.265 + out) * Math.sin(bend * Math.PI / 2), 1.5 + out - (1 - Math.cos(bend * Math.PI / 2)) * 0.26 - drop * (1.24 - low), z];
  })), color, 0.05);
  over(-0.5, 0.34, 0.82, 0.02, hex);
  over(-0.5, -0.42, 0.8, 0.03, '#e0b04a'); over(0.26, 0.34, 0.8, 0.03, '#e0b04a');
  over(-0.3, 0.16, 1.02, 0.045, LEATHER);
  b.rock(0, 1.53, -0.07, 0.18, 0.06, 0.29, LEATHER, 0, 1);
  b.limb([[0, 1.46, 0.16], [0, 1.65, 0.2]], [0.09, 0.045], '#4d3826', 7).limb([[0, 1.44, -0.29], [0, 1.62, -0.35]], [0.16, 0.11], '#4d3826', 8);
  // Stirrups, hung forward to where a rider's feet come.
  for (const s of [1, -1]) {
    b.limb([[s * 0.32, 1.3, 0.1], [s * 0.36, 0.98, 0.27]], [0.018, 0.018], LEATHER, 4);
    b.add(new THREE.TorusGeometry(0.075, 0.014, 4, 10).translate(s * 0.36, 0.91, 0.29), '#c3c7ca', 0.05);
  }
  return b.build();
}
