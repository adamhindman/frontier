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
import { createGroundMaterial, createModelMaterial } from './environment';
import type { Home } from './homeShapes';
import { createModelObject } from './landmarkModels';
import { randomFrom, type KindId } from './landmarks';
import { buildModel } from './landmarkShapes';
import { Builder, type Model, type Point } from './modelBuilder';
import type { Act } from './peopleMotion';
import { Person } from './peopleModels';
import { buildPerson } from './peopleShapes';
import { HAIRS, isHead, lookFor, type Look, type NationId, type PeopleId, type Post, type Role } from './peoples';
import type { Item } from './inventory';
import { neverSnowed, shelter, type Roof } from './shelter';
import { Smoke } from './smoke';
import { WARES, type Ware } from './villageProps';
import { Solids, turn } from './solids';

export const TURF = '#6f8a45';
const TRODDEN = 0.72; // how far bare of snow a well-worn path is kept in winter, 0 to 1
const ROOFED = 1.5;  // metres above the ground that something keeps the snow off it

// For what stands outdoors, which snow lies on in winter, and for paving, which
// is trodden half clear. People, animals and what they use take none.
const outdoors = createModelMaterial(2.2, true, false, 0, false, { from: 0.35, full: 0.7, most: 0.95 });
const paved = createModelMaterial(2.2, true, false, 0, false, { from: 0.35, full: 0.7, most: 0.45 });
// Out in the world the turf is drawn over the land with a depth offset (turf()),
// which from far off would hide the paving, so it's drawn with a stronger one.
const pavedOver = createModelMaterial(2.2, true, false, 0, false, { from: 0.35, full: 0.7, most: 0.45 });
Object.assign(pavedOver, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 });

// Someone who lives here. With a route, they walk round it, stopping for
// `wait` seconds where it says to.
export interface Stop { x: number; z: number; wait?: number; act?: Act; facing?: number }
// While `heeding` (seconds), they've stopped to attend to you, and go back to `was` after.
// Once `hurt`, you've shot them, and they stay down.
export interface Villager { person: Person; role: string; home: { x: number; z: number; facing: number }; route?: Stop[]; next: number; waiting: number; heeding: number; was?: Act; hurt?: boolean }
export interface Who { woman?: boolean; as?: Role; child?: boolean; dye?: number; skin?: string; hair?: string; holds?: Look['holds']; post?: Post; route?: Stop[] }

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
const HEEDING = 30;     // seconds someone you've spoken to waits on you
const LET_GO = 6;       // metres off at which they give up and go back to what they were doing
const TURN_TO = new Set<Act>(['stand', 'walk', 'talk', 'work']); // and those doing these turn to face you; others only look

// How far a point is from a path through points, in metres. NaN if two points
// in a row are the same. Squared distances, as it's called for every vertex of the ground.
export function fromPath(x: number, z: number, path: { x: number; z: number }[], closed = false) {
  let best = Infinity;
  for (let i = 0, n = path.length - (closed ? 0 : 1); i < n; i++) {
    const a = path[i], c = path[(i + 1) % path.length], dx = c.x - a.x, dz = c.z - a.z, long = dx * dx + dz * dz;
    if (long === 0) return NaN;
    let t = ((x - a.x) * dx + (z - a.z) * dz) / long;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = x - a.x - dx * t, ez = z - a.z - dz * t, d = ex * ex + ez * ez;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

// Where a village is built out in the world rather than in village.html: the
// land's height from the village's floor, its colour, and how far it is from
// holding snow (snowfall.ts), in its own frame.
// Set `Village.laying` while one is built; it keeps what it was given.
export interface Lay {
  groundAt(x: number, z: number): number;
  snowless(x: number, z: number): number;
  freezes(x: number, z: number): boolean; // whether the water there does, in winter
  warm: boolean;                          // whether it's in the desert, where no snow lies on anything
  colorAt(x: number, z: number, into: THREE.Color): THREE.Color;
}

// Building one takes a tenth of a second or more, so out in the world
// (settlementModels.ts) it's built a little each frame: with `Village.deferring`
// set while it's made, nothing is built until work() is called, and it's whole
// once that says so. Otherwise it's built at once, as in village.html.
//
// Each nation's class builds itself in a generator that yields wherever it may
// stop for a while, and ends its constructor with begin() on it. What's slow
// in itself (the ground, people, the woods) goes through later(), and yields too.
export abstract class Village<N extends PeopleId = NationId> {
  static laying: Lay | null = null;
  static deferring = false;
  protected readonly lay = Village.laying;
  private readonly deferred = Village.deferring;
  private todo: Iterator<unknown>[] = [];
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
  constructor(protected readonly material: THREE.Material, readonly nation: N, readonly seed = '') {
    this.rand = randomFrom(`${nation} village${seed}`);
  }

  // Level, except out in the world beyond its terrace (settlements.ts).
  groundAt(x: number, z: number): number { return this.lay?.groundAt(x, z) ?? 0; }

  // ── Building it ─────────────────────────────────────────────────────────────

  // Builds for up to budgetMs, at least one step; whether it's whole.
  work(budgetMs: number): boolean {
    const deadline = performance.now() + budgetMs;
    while (this.todo.length) {
      if (this.todo[0].next().done) this.todo.shift();
      if (performance.now() > deadline) break;
    }
    return this.todo.length === 0;
  }

  // The last thing each nation's constructor does, with the generator that builds it.
  protected begin(steps: Iterator<unknown>) { this.later(steps); }

  // Work done now, or, if it's being built a little at a time, after what's already waiting.
  protected later(job: Iterator<unknown>) {
    if (this.deferred) this.todo.push(job);
    else while (!job.next().done);
  }

  protected put(model: Model, x: number, z: number, facing: number, mirror = false, y = this.groundAt(x, z), material = outdoors) {
    const flip = mirror ? -1 : 1;
    if (this.lay?.warm) neverSnowed(model.geometry);
    else this.roofs.push({ x, y, z, facing, flip, ...shelter(model) });
    const o = createModelObject(model, material);
    o.position.set(x, y, z);
    o.rotation.y = facing;
    o.scale.x = flip;
    this.group.add(o);
    this.solids.add(String(this.placed++), x, z, model.solid.map(b => {
      const [ox, oz] = turn(b.x * flip, b.z, facing);
      return { ...b, x: x + ox, z: z + oz, rot: (b.rot ?? 0) * flip + facing, y0: y + b.y0, y1: y + b.y1 };
    }));
  }

  // What's been put down, for whether there's a roof over a spot.
  private roofs: (Roof & { x: number; y: number; z: number; facing: number; flip: number })[] = [];
  private roofed(x: number, y: number, z: number): boolean {
    return this.roofs.some(r => {
      if (Math.hypot(x - r.x, z - r.z) > r.reach) return false;
      const [ox, oz] = turn(x - r.x, z - r.z, -r.facing);
      return r.y + r.top(ox * r.flip, oz) > y + ROOFED;
    });
  }

  // For what lies all but flush with the turf, such as paving.
  protected flatMaterial(): THREE.Material { return this.lay ? pavedOver : paved; }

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
    this.later(this.laid(g, y, worn, at));
    const mesh = new THREE.Mesh(g, createGroundMaterial());
    // Drawn over the land it lies on, which would show through from far off.
    if (this.lay) Object.assign(mesh.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    if (at) { mesh.position.set(at.x, 0, at.z); mesh.rotation.y = at.facing; }
    this.group.add(mesh);
  }

  // Lays turf's ground over the land and colours it, a few thousand points at a time.
  private *laid(g: THREE.BufferGeometry, y: number, worn?: (x: number, z: number) => number, at?: { x: number; z: number; facing: number }) {
    const points = g.getAttribute('position'), colors = new Float32Array(points.count * 3), c = new THREE.Color(), grass = new THREE.Color(TURF), earth = new THREE.Color('#8a7350');
    const bare = new Float32Array(points.count); // of snow, in winter: paths are trodden half clear of it
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('snowless', new THREE.BufferAttribute(bare, 1));
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i), z = points.getZ(i), trodden = worn?.(x, z) ?? 0;
      bare[i] = trodden * TRODDEN;
      if (this.lay) {
        const [ox, oz] = at ? turn(x, z, at.facing) : [x, z], vx = (at?.x ?? 0) + ox, vz = (at?.z ?? 0) + oz;
        points.setY(i, y + this.lay.groundAt(vx, vz));
        this.lay.colorAt(vx, vz, grass);
        bare[i] = this.roofed(vx, points.getY(i), vz) ? 4 : Math.max(bare[i], this.lay.snowless(vx, vz)); // so far over 1 that its edge is sharp
      }
      c.copy(grass).lerp(earth, trodden).toArray(colors, i * 3);
      if (i % 3000 === 2999) yield;
    }
    if (this.lay) g.computeVertexNormals();
  }

  // ── Those who live there ────────────────────────────────────────────────────

  // Someone new, not yet put anywhere, already in the pose for `act`.
  protected someone(act: Act, who: Who): Person {
    const look = this.look(who), offset = this.rand() * 20;
    const person = new Person(look, this.material, offset, this.deferred ? new THREE.BufferGeometry() : undefined);
    if (this.deferred) this.later((function* () { person.geometry = buildPerson(look); })());
    person.act = act;
    person.settle();
    return person;
  }

  private look({ woman = false, as, child = false, dye, skin, hair, holds, post }: Who): Look {
    const look = lookFor(this.nation, woman, this.rand);
    if (child) { look.height = 0.64 + this.rand() * 0.1; look.breadth = 1.12; look.child = true; if (look.hair === HAIRS[5]) look.hair = HAIRS[2]; } // not grey
    if (as === 'elder') look.hair = HAIRS[5]; // grey
    if (dye !== undefined) look.dye = dye;
    if (skin) look.skin = skin;
    if (hair) look.hair = hair;
    look.role = as;
    look.holds = holds;
    look.post = post;
    return look;
  }

  protected add(role: string, x: number, z: number, facing: number, act: Act, who: Who = {}): Person {
    const person = this.someone(act, who);
    person.position.set(x, this.groundAt(x, z), z);
    person.rotation.y = facing;
    this.group.add(person);
    this.people.push({ person, role, home: { x, z, facing }, route: who.route, next: 0, waiting: 0, heeding: 0 });
    return person;
  }

  // Someone sitting on the seat outside a house that was set down with the same arguments.
  protected sitOutside(home: Home, x: number, z: number, facing: number, mirror: boolean, who: Who = {}) {
    const flip = mirror ? -1 : 1, [ox, oz] = turn(home.seat.at[0] * flip, home.seat.at[2], facing);
    this.add(who.as === 'elder' ? 'the elder' : 'a householder', x + ox, z + oz, facing + home.seat.facing * flip, 'sit', who);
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
      if (v.hurt) v.person.act = 'hurt';
      else if (v.heeding > 0) this.attending(v, dt, eye);
      else if (v.route) this.follow(v, v.route, dt);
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

  // ── Being spoken to ─────────────────────────────────────────────────────────

  // Whoever a ray strikes within `far` metres, and how far along it, all in the village's own frame. `dir` is a unit vector.
  villagerOn(origin: THREE.Vector3, dir: THREE.Vector3, far: number): { villager: Villager; distance: number } | null {
    let best: { villager: Villager; distance: number } | null = null;
    const flat = dir.x * dir.x + dir.z * dir.z;
    if (flat < 1e-6) return null; // straight down or up
    for (const villager of this.people) {
      const { position: p, who } = villager.person, sitting = villager.person.act === 'sit' || villager.person.act === 'hurt';
      // Where the ray comes nearest their upright middle, seen from above.
      const t = ((p.x - origin.x) * dir.x + (p.z - origin.z) * dir.z) / flat;
      if (t < 0 || t > far || (best && t > best.distance)) continue;
      const x = origin.x + dir.x * t - p.x, z = origin.z + dir.z * t - p.z, y = origin.y + dir.y * t - p.y;
      if (Math.hypot(x, z) > 0.4 * who.height * who.breadth || y < 0 || y > (sitting ? 1.35 : 1.8) * who.height) continue;
      best = { villager, distance: t };
    }
    return best;
  }

  // Those the ray passes within `near` metres of, before `far`, and how far along it that is: the nearest
  // it comes to their upright middle, from foot to crown.
  passedBy(origin: THREE.Vector3, dir: THREE.Vector3, far: number, near: number): { villager: Villager; along: number }[] {
    const unit = dir.clone().normalize(), point = new THREE.Vector3(), closest = new THREE.Vector3();
    return this.people.flatMap(villager => {
      const { position: p, who } = villager.person, along = Math.max(0, Math.min(far, point.copy(p).sub(origin).dot(unit)));
      closest.copy(origin).addScaledVector(unit, along);
      const y = Math.max(p.y, Math.min(p.y + 1.7 * who.height, closest.y));
      return Math.hypot(closest.x - p.x, closest.y - y, closest.z - p.z) < near ? [{ villager, along }] : [];
    });
  }

  // Someone you've shot: they go down, and stay there.
  wound(v: Villager) {
    v.hurt = true;
    v.heeding = 0;
    v.person.act = 'hurt';
  }

  get chief(): Villager | undefined { return this.people.find(v => v.person.who.role === 'chief'); }
  // Whoever takes gifts here and speaks for everyone: a village's chief, or a homestead's elder.
  get head(): Villager | undefined { return this.people.find(v => isHead(v.person.who.role)); }

  // ── Barter ──────────────────────────────────────────────────────────────────

  // Lays out what the trader has on a blanket drawn in spot `s` at (x, z) in
  // it, at height y: most of WARES, which lots differing from village to village.
  protected spread(s: { x: number; z: number; facing: number; mirror?: boolean }, [x, z]: [number, number] = [0, 0], y?: number) {
    const flip = s.mirror ? -1 : 1, [ox, oz] = turn(x * flip, z, s.facing), at = { x: s.x + ox, z: s.z + oz };
    const rand = randomFrom(`${this.nation} wares${this.seed}`), lots = WARES.filter(() => rand() < 0.8);
    const mesh = createModelObject(this.wares(lots), this.material) as THREE.Mesh;
    mesh.position.set(at.x, y ?? this.groundAt(at.x, at.z), at.z);
    mesh.rotation.y = s.facing;
    mesh.scale.x = flip;
    this.group.add(mesh);
    this.stall = { mesh, lots };
  }
  private stall: { mesh: THREE.Mesh; lots: Ware[] } | null = null;

  private wares(lots: Ware[]): Model {
    const b = new Builder(`${this.nation} wares${this.seed}`);
    b.box(0, -1, 0, 0.01, 0.01, 0.01, '#000000', false); // never empty
    for (const lot of lots) lot.draw(b);
    return b.build();
  }

  // Whoever sits behind the blanket, if anyone does.
  get trader(): Villager | undefined { return this.stall ? this.people.find(v => v.person.who.role === 'trader') : undefined; }

  // Each lot left, and the middle of the foot of its box, in the village's frame.
  get laidOut(): { ware: Ware; at: THREE.Vector3 }[] {
    if (!this.stall) return [];
    const { mesh, lots } = this.stall;
    mesh.updateMatrix();
    return lots.map(ware => ({ ware, at: new THREE.Vector3(ware.box[0], ware.box[1] - ware.box[4] / 2, ware.box[2]).applyMatrix4(mesh.matrix) }));
  }

  // How many lots of `item` are left.
  left(item: Item): number { return this.stall?.lots.filter(l => l.item === item).length ?? 0; }

  // The lot a ray in the village's frame strikes within `far`, and how far along.
  wareOn(origin: THREE.Vector3, dir: THREE.Vector3, far: number): { ware: Ware; distance: number } | null {
    if (!this.stall) return null;
    const { mesh, lots } = this.stall, flip = mesh.scale.x;
    const [ox, oz] = turn(origin.x - mesh.position.x, origin.z - mesh.position.z, -mesh.rotation.y), [dx, dz] = turn(dir.x, dir.z, -mesh.rotation.y);
    const o = [ox * flip, origin.y - mesh.position.y, oz], d = [dx * flip, dir.y, dz];
    let best: { ware: Ware; distance: number } | null = null;
    for (const ware of lots) {
      // Where the ray is inside the box on all three axes at once.
      let near = 0, away = best?.distance ?? far;
      for (let k = 0; k < 3; k++) {
        const c = ware.box[k], half = ware.box[k + 3] / 2;
        if (Math.abs(d[k]) < 1e-9) { if (Math.abs(o[k] - c) > half) { away = -1; break; } continue; }
        const t0 = (c - half - o[k]) / d[k], t1 = (c + half - o[k]) / d[k];
        near = Math.max(near, Math.min(t0, t1)); away = Math.min(away, Math.max(t0, t1));
      }
      if (near <= away) best = { ware, distance: near };
    }
    return best;
  }

  // Takes away a lot of `item`, the last laid out; whether there was one.
  sell(item: Item): boolean {
    if (!this.stall) return false;
    const { lots, mesh } = this.stall, i = lots.map(l => l.item).lastIndexOf(item);
    if (i < 0) return false;
    lots.splice(i, 1);
    mesh.geometry.dispose();
    mesh.geometry = this.wares(lots).geometry;
    return true;
  }

  // They stop what they're doing and attend to you, for a while or until you go.
  attend(v: Villager) {
    if (v.hurt) return;
    if (v.heeding <= 0) v.was = v.person.act;
    v.heeding = HEEDING;
  }

  private attending(v: Villager, dt: number, eye: THREE.Vector3 | null) {
    const { person } = v;
    v.heeding -= dt;
    if (!eye || Math.hypot(eye.x - person.position.x, eye.z - person.position.z) > LET_GO) v.heeding = 0;
    if (v.heeding <= 0) {
      if (v.was) person.act = v.was; // and someone going about takes up their way again
      return;
    }
    if (!v.was || !TURN_TO.has(v.was)) return; // seated, or leading a horse: they only look
    person.act = 'talk';
    turnToward(person, Math.atan2(eye!.x - person.position.x, eye!.z - person.position.z), dt);
  }

  private follow(v: Villager, route: Stop[], dt: number) {
    const { person } = v, to = route[v.next], turnTo = (want: number) => turnToward(person, want, dt);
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

// Turns someone a little further towards facing `want`, as they do on foot.
export function turnToward(person: Person, want: number, dt: number, haste = 5) {
  const off = Math.atan2(Math.sin(want - person.rotation.y), Math.cos(want - person.rotation.y));
  person.rotation.y += off * (1 - Math.exp(-dt * haste));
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
