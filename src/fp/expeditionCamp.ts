// The Royal Survey Expedition's camp, where a new game starts (landing.ts says
// where that is): the Commodore's tent, soldiers, sailors and workers, and
// the ships off the shore. `ExpeditionCamp` lays it out in metres, its middle
// at the origin and the sea to -z, as village.ts does villages; `CampInWorld`
// puts it in the world. It's gone once you've come to the first waypoint. The
// same class lays out the smaller camp outside the City at the end of the first
// chapter (cityCamp.ts says where), inland, where the Commodore gives you a
// medal (pinning.ts); that one stays.

import * as THREE from 'three';
import { barrel, bellTent, buildShip, cookFire, crate, flagpole, logSeat, longboat, ridgeTent, sawhorse, stackOfArms, stakes, theodolite, wagon } from './campShapes';
import { PITCH_REACH } from './cityCamp';
import { ADMIRING, COMMODORE_AT, GEAR, GIFTS, MEDAL_AT, THINGS, THINGS_LATER, WAY_IN, YOU, buildGear, buildMedal, buildTent, isInTent, type Box, type Gear, type GearId, type Thing } from './commodoresTent';
import { createModelMaterial } from './environment';
import { createModelObject } from './landmarkModels';
import { CAMP_REACH, type Landing, type Pitch } from './landing';
import { COMMODORE, CREAM } from './meridianShapes';
import { Builder } from './modelBuilder';
import type { Speaker } from './murmur';
import { Person } from './peopleModels';
import { musket } from './peopleShapes';
import { Pinning } from './pinning';
import { castVillage, type Land } from './settlementModels';
import type { Casters } from './shade';
import { turn, type Solids } from './solids';
import { METRES_PER_TILE } from './terrain';
import { Village, fromPath, turnToward, type Villager } from './village';
import { hitchingLine } from './villageProps';

const TENT_Z = 9, TENT_Y = 0.08; // the commodore's tent's middle, and its floor, over the worn ground
const GROUND = CAMP_REACH * METRES_PER_TILE - 1, INLAND_GROUND = PITCH_REACH * METRES_PER_TILE - 1; // metres its worn ground goes out to
const TAKING = 0.5; // seconds for a piece of gear to come to you
const soft = THREE.MathUtils.smoothstep;

/** Where things on the water are, in the camp's own frame: how far off the shore is, how far down the sea, and the ships. */
export interface Offing { shore: number; sea: number; ships: { x: number; z: number }[] }
const GALLERY: Offing = { shore: 62, sea: -1.6, ships: [{ x: -90, z: -190 }, { x: 15, z: -160 }, { x: 120, z: -210 }] };

export class ExpeditionCamp extends Village<'meridian'> {
  readonly commodore: Villager;
  private ships: { mesh: THREE.Object3D; phase: number }[] = [];
  private gear = new Map<GearId, THREE.Object3D>();
  private taking = new Map<GearId, number>(); // on its way from the table to you, and for how many seconds

  private readonly offers: Gear[]; // what's on the table for you
  private medal: THREE.Object3D | null = null;
  private pinning: Pinning | null = null;

  /** Without an `offing`, it's the camp at the City. `north` is which way that is, turned from -z. */
  constructor(material: THREE.Material, private readonly offing: Offing | null = GALLERY, private readonly north = 0) {
    super(material, 'meridian');
    this.offers = offing ? GEAR : GIFTS;
    const person = new Person(COMMODORE, material, 3);
    person.position.set(COMMODORE_AT.x, TENT_Y + 0.05, TENT_Z + COMMODORE_AT.z);
    person.rotation.y = COMMODORE_AT.facing;
    this.group.add(person);
    this.commodore = { person, role: 'the Commodore', home: { x: COMMODORE_AT.x, z: TENT_Z + COMMODORE_AT.z, facing: COMMODORE_AT.facing }, next: 0, waiting: 0, heeding: 0 };
    this.people.push(this.commodore);
    this.begin(offing ? this.build(offing) : this.buildInland());
  }

  // The ground, worn along the paths and by the fire, out to `reach`.
  private wear(reach: number, paths: { x: number; z: number }[][], at: { x: number; z: number }) {
    this.turf(-reach, -reach, reach, reach, 0.03, 0.7, (x, z) => {
      const rough = Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 1.1 - x * 0.4) * 0.5, d = Math.hypot(x, z);
      const trodden = 1 - soft(Math.min(...paths.map(p => fromPath(x, z, p))) + rough * 0.5, 0.7, 2.2);
      const parade = 1 - soft(Math.hypot(x * 0.7, z + 5) + rough, 4, 9), fire = 1 - soft(Math.hypot(x - at.x, z - at.z) + rough, 2, 4.5);
      return Math.max(trodden * 0.9, parade * 0.7, fire * 0.9) * (1 - soft(d, reach - 9, reach - 2));
    });
  }

  private pitchTent() {
    this.put(buildTent(!this.offing), 0, TENT_Z, 0, false, TENT_Y);
    for (const gear of this.offers) {
      const mesh = createModelObject(buildGear(gear, this.north), this.material);
      mesh.position.set(0, TENT_Y, TENT_Z);
      this.group.add(mesh);
      this.gear.set(gear.id, mesh);
    }
  }

  // The camp at the City: what they could carry this far, with no sea to face.
  private *buildInland() {
    this.wear(INLAND_GROUND, [
      [{ x: 0.7, z: 4 }, { x: 0, z: -8 }, { x: -1, z: -24 }],
      [{ x: 0, z: -4 }, { x: 9, z: -4 }, { x: 17, z: -1 }],
      [{ x: 0, z: -2 }, { x: -10, z: 0 }, { x: -16, z: 6 }, { x: -16, z: 14 }],
    ], { x: 10, z: -7 });
    yield;
    this.pitchTent();
    this.medal = createModelObject(buildMedal(), this.material);
    this.medal.position.set(MEDAL_AT.x, TENT_Y + MEDAL_AT.y, TENT_Z + MEDAL_AT.z);
    this.medal.rotation.x = -Math.PI / 2;
    this.group.add(this.medal);
    yield;

    const b = new Builder('city-camp');
    for (const [x, z, f] of [[-12, 7.5, 1.4], [-12.5, 13, 1.55], [-20, 6, -1.6]]) ridgeTent(b, x, z, f, x < -18 ? '#d3c7a8' : undefined);
    bellTent(b, 12, 13.5, Math.PI + 0.3); bellTent(b, -4.5, 19.5, 0.4, '#8c2433');
    flagpole(b, -6.5, -4, 17); // to be seen over the City's wall, like the smoke
    stackOfArms(b, -10, 2.5, musket);
    cookFire(b, 10, -7);
    for (const [x, z, f] of [[10, -4.6, 0], [12.6, -7, Math.PI / 2], [9.8, -9.5, 0.1]]) logSeat(b, x, z, f);
    this.smokeAt(10, 1, -7, 26);
    wagon(b, 18, 4.5, -0.6); wagon(b, 19.5, 11, -0.9);
    hitchingLine(b, 7, 21, -1.5);
    const stores: [number, number, number, number, number][] = [[-11, -13, 0, 1.1, 0.1], [-12.3, -13.2, 0, 1.0, -0.2], [-11.6, -13, 0.86, 0.9, 0.4], [-10.6, -14.6, 0, 1.0, 0.05]];
    for (const [x, z, y, s, f] of stores) crate(b, x, z, y, s, f);
    for (const [x, z] of [[-13.6, -14], [-14.2, -13.2], [13.4, -10.4]]) barrel(b, x, z);
    theodolite(b, 5, -17, 2.4);
    this.put(b.build(), 0, 0, 0);
    yield;

    this.add('a sentry', -1.7, 3.3, Math.PI, 'stand', { post: 'soldier', holds: 'musket' });
    this.add('a sentry', 3.1, 3.3, Math.PI, 'stand', { post: 'soldier', holds: 'musket', woman: true });
    this.add('a soldier', 9.6, -4.6, Math.PI, 'sit', { post: 'soldier' });
    this.add('a soldier', 10.6, -4.6, Math.PI + 0.2, 'sit', { post: 'soldier', woman: true });
    this.add('the cook', 11.1, -8, -0.8, 'work', { post: 'worker', dye: 1 });
    this.add('the surveyor', 5.6, -16.4, Math.PI + 0.7, 'work', { post: 'explorer', woman: true, dye: 1 });
    this.add('the naturalist', -4.6, -9.5, 2.3, 'talk', { post: 'explorer', dye: 0 });
    this.add('the mapmaker', -3.2, -10.6, -0.8, 'stand', { post: 'explorer', dye: 2, skin: '#d39c74', hair: '#7a4a2a' });
    this.add('a groom', 16.6, -2.2, Math.PI, 'work', { post: 'worker', dye: 2 });
    this.add('a soldier on patrol', -15.6, 0, 0, 'walk', { post: 'soldier', route: [{ x: -16, z: 17 }, { x: -9, z: 21 }, { x: 2, z: 17 }, { x: 8.2, z: 8 }, { x: 7, z: -1 }, { x: -8, z: -1, wait: 4 }, { x: -15.6, z: 0 }] });
    ['#27375c', undefined].forEach((saddle, i) => this.beast('horse', 15.4 + i * 2.7, -3.4, Math.PI + (i - 0.5) * 0.2, { saddle }));
  }

  private *build(offing: Offing) {
    const beach = -offing.shore;
    this.wear(GROUND, [
      [{ x: 0.7, z: 4 }, { x: 0, z: -8 }, { x: -2, z: -20 }, { x: -1, z: -36 }],
      [{ x: 0, z: -4 }, { x: 9, z: -5.5 }, { x: 19, z: -3 }, { x: 24, z: 6 }],
      [{ x: 0, z: -2 }, { x: -11, z: -1 }, { x: -18, z: 5 }, { x: -20, z: 16 }],
    ], { x: 11, z: -7 });
    yield;
    this.pitchTent();
    yield;

    const b = new Builder('expedition-camp');
    for (const [x, z, f] of [[-13, 7, 1.4], [-13.5, 12, 1.5], [-14, 17, 1.6], [-22, 9, -1.6], [-22.5, 14, -1.5], [-23, 19, -1.4], [-22, 1, 1.2], [-25, -4, 1.1]]) ridgeTent(b, x, z, f, x < -20 ? '#d3c7a8' : undefined);
    bellTent(b, 11.5, 14, Math.PI + 0.3); bellTent(b, 18.5, 16.5, Math.PI + 0.7, '#8c2433'); bellTent(b, -6, 22, 0.4);
    flagpole(b, -6.5, -4, 11);
    stackOfArms(b, -10.5, 3, musket); stackOfArms(b, -10.8, 9.6, musket);
    cookFire(b, 11, -7);
    for (const [x, z, f] of [[11, -4.6, 0], [13.6, -7, Math.PI / 2], [10.8, -9.5, 0.1]]) logSeat(b, x, z, f);
    this.smokeAt(11, 1, -7, 13);
    wagon(b, 21, 5, -0.6); wagon(b, 25.5, 9.5, -0.9);
    hitchingLine(b, 16.5, 25, -1.5);
    sawhorse(b, 20.5, -12, 0.3);
    // Stores landed from the ships, and flags enough for a continent.
    const stores: [number, number, number, number, number][] = [[-11, -17, 0, 1.1, 0.1], [-12.3, -17.2, 0, 1.0, -0.2], [-11.6, -17, 0.86, 0.9, 0.4], [-10.8, -18.6, 0, 1.2, 0.05], [-13.6, -15.6, 0, 0.9, 0.6], [-9.2, -17.6, 0, 0.8, 0.3], [-9.25, -17.6, 0.64, 0.6, -0.1]];
    for (const [x, z, y, s, f] of stores) crate(b, x, z, y, s, f);
    for (const [x, z] of [[-13.8, -18], [-14.5, -17.4], [-14.4, -18.4], [-8, -16.4], [14.2, -10.6], [15, -10.9]]) barrel(b, x, z);
    b.posed([-9.2, 0.66, -16.1], [0.35, 0, 0], () => { for (let i = 0; i < 7; i++) b.limb([[-0.3 + i * 0.1, 0, 0], [-0.32 + i * 0.105, 1.5, 0.03 * (i % 3)]], [0.05, 0.035], ['#27375c', '#8c2433', '#e8dfc8'][i % 3], 6); });
    crate(b, -9.2, -16.2, 0, 0.9, 0);
    // A town, so far in string.
    theodolite(b, 5.5, -19, 2.4);
    stakes(b, [[3, -23], [9, -23.5], [15, -24], [15.6, -18]]); stakes(b, [[7, -27], [13, -27.4], [18, -27.8]]);
    this.put(b.build(), 0, 0, 0);
    yield;

    // Boats drawn up on the beach, and one just afloat.
    for (const [x, off, f] of [[-9, 4, 0.12], [-4.5, 5, -0.05], [6.5, 4.4, 0.2]]) {
      const boat = new Builder('longboat'), z = beach + off;
      longboat(boat, 0, 0, 0, 0, x > 0 ? '#d9c08a' : CREAM);
      this.put(boat.build(), x, z, f + Math.PI, false, this.groundAt(x, z) - 0.05);
    }
    offing.ships.forEach(({ x, z }, i) => {
      const mesh = createModelObject(buildShip(i), this.material);
      mesh.position.set(x, offing.sea, z);
      mesh.rotation.y = [0.25, 3.0, -0.2][i % 3];
      this.group.add(mesh);
      this.ships.push({ mesh, phase: i * 2.1 });
      this.solids.add(`ship${i}`, x, z, [{ x, z, w: 34, d: 8, rot: mesh.rotation.y, y0: offing.sea - 3, y1: offing.sea + 5 }]);
    });
    yield;

    this.add('a sentry', -1.7, 3.3, Math.PI, 'stand', { post: 'soldier', holds: 'musket' });
    this.add('a sentry', 3.1, 3.3, Math.PI, 'stand', { post: 'soldier', holds: 'musket', woman: true });
    this.add('a soldier', 10.6, -4.6, Math.PI, 'sit', { post: 'soldier' });
    this.add('a soldier', 11.6, -4.6, Math.PI + 0.2, 'sit', { post: 'soldier', woman: true });
    this.add('the cook', 12.1, -8, -0.8, 'work', { post: 'worker', dye: 1 });
    this.add('a carpenter', 20.2, -11.2, Math.PI + 0.3, 'work', { post: 'worker' });
    this.add('a carpenter', 21.6, -13, 0.3, 'work', { post: 'worker', woman: true });
    this.add('the surveyor', 6.1, -18.4, Math.PI + 0.7, 'work', { post: 'explorer', woman: true, dye: 1 });
    this.add('the naturalist', -4.6, -9.5, 2.3, 'talk', { post: 'explorer', dye: 0 });
    this.add('the mapmaker', -3.2, -10.6, -0.8, 'stand', { post: 'explorer', dye: 2, skin: '#d39c74', hair: '#7a4a2a' });
    this.add('the quartermaster', -9.8, -14.6, 0.4, 'stand', { post: 'soldier', dye: 1 });
    this.add('a groom', 20.5, -0.4, Math.PI, 'work', { post: 'worker', dye: 2 });
    this.add('a sailor', -6.7, beach + 5, -1.2, 'talk', { post: 'sailor' });
    this.add('a sailor', -7.8, beach + 5.6, 1.7, 'stand', { post: 'sailor', dye: 1 });
    // Those fetching and carrying, and a patrol.
    this.add('a sailor', -2, -30, 0, 'walk', { post: 'sailor', woman: true, route: [{ x: -4.5, z: beach + 9, wait: 6, act: 'work', facing: Math.PI }, { x: -2, z: -26 }, { x: -7, z: -19, wait: 5, act: 'stand', facing: -1.6 }, { x: -2, z: -26 }] });
    this.add('a porter', 2, -12, 0, 'walk', { post: 'worker', route: [{ x: -7, z: -18.6, wait: 4, act: 'work', facing: -1.7 }, { x: 0, z: -10 }, { x: 13, z: -2 }, { x: 18.4, z: 5.4, wait: 6, act: 'work', facing: 1.6 }, { x: 13, z: -2 }, { x: 0, z: -10 }] });
    this.add('a soldier on patrol', -17.5, 0, 0, 'walk', { post: 'soldier', route: [{ x: -17.6, z: 21 }, { x: -9, z: 26 }, { x: 8, z: 21 }, { x: 14.5, z: 7 }, { x: 7, z: -1 }, { x: -9.6, z: -1.5, wait: 4 }, { x: -17.6, z: -1 }] });
    ['#27375c', undefined, '#8c2433'].forEach((saddle, i) => this.beast('horse', 17.6 + i * 2.9, -1.3, Math.PI + (i - 1) * 0.15, { saddle }));
  }

  /** Has the Commodore look at the King's portrait till you've come in. */
  turnAway() { this.commodore.person.rotation.y = ADMIRING; }
  /** Turns him a little further towards where you stand to be briefed, and says whether he's facing you yet. */
  turnToYou(dt: number): boolean {
    turnToward(this.commodore.person, COMMODORE_AT.facing, dt, 3);
    return Math.abs(this.commodore.person.rotation.y - COMMODORE_AT.facing) < 0.1;
  }

  /** Leaves in the tent what you haven't taken, or nothing. What's on its way to you still gets there. */
  showGear(taken: ReadonlySet<GearId> | null) { for (const [id, mesh] of this.gear) if (!this.taking.has(id)) mesh.visible = !!taken && !taken.has(id); }

  /** Has a piece of gear come from the table to you, after `delay` seconds, and then it's gone. */
  handOver(id: GearId, delay = 0) { if (this.gear.get(id)?.visible && !this.taking.has(id)) this.taking.set(id, -delay); }

  // Each speeds up towards your chest, shrinking a little, as if into your hands or pack.
  private moveGear(dt: number, eye: THREE.Vector3 | null) {
    for (const [id, was] of this.taking) {
      const mesh = this.gear.get(id)!, [x, y, z] = this.offers.find(g => g.id === id)!.box, now = was + dt;
      if (now >= TAKING || !eye) { mesh.visible = false; this.taking.delete(id); continue; }
      this.taking.set(id, now);
      const t = Math.max(0, now / TAKING) ** 2, size = 1 - 0.6 * t, middle = new THREE.Vector3(x, y, z);
      const at = middle.clone().add(new THREE.Vector3(0, TENT_Y, TENT_Z)).lerp(eye.clone().setY(eye.y - 0.4), t);
      mesh.scale.setScalar(size);
      mesh.position.copy(at).addScaledVector(middle, -size); // it's modelled where it lies, so shrink it about its own middle
    }
  }

  /** The thing in the tent, or piece of gear still on the table, that a ray in the camp's frame strikes within `far`. */
  thingOn(origin: THREE.Vector3, dir: THREE.Vector3, far: number): { gear?: Gear; thing?: Thing; distance: number } | null {
    let best: ReturnType<ExpeditionCamp['thingOn']> = null;
    const from = origin.clone().sub(new THREE.Vector3(0, TENT_Y, TENT_Z));
    const nearest = (box: Box) => strike(box, from, dir, best?.distance ?? far);
    for (const gear of this.offers) { const d = this.gear.get(gear.id)?.visible && !this.taking.has(gear.id) ? nearest(gear.box) : null; if (d !== null) best = { gear, distance: d }; }
    for (const thing of THINGS) { const d = nearest(thing.box); if (d !== null) best = { thing: this.offing ? thing : { ...thing, lines: THINGS_LATER[thing.id] ?? thing.lines }, distance: d }; }
    return best;
  }

  /** The medal lies on the table till you've been given it. */
  showMedal(on: boolean) { if (this.medal) this.medal.visible = on; }
  /** The Commodore takes it and pins it on you, `eye` being where you are, in the camp's frame. */
  pinMedal(eye: THREE.Vector3) { if (this.medal) this.pinning = new Pinning(this.commodore, this.medal, new THREE.Vector3(0, TENT_Y, TENT_Z), eye, (x, z) => !this.solids.blocked(x, z + TENT_Z, TENT_Y)); }
  /** Where to look while you stand still for it, in the camp's frame, or null once you needn't. */
  get watching(): THREE.Vector3 | null { return this.pinning?.holdsYou ? this.pinning.watching : null; }

  override update(dt: number, time: number, daylight: number, eye: THREE.Vector3 | null) {
    if (eye) this.pinning?.move(dt, eye);
    super.update(dt, time, daylight, eye);
    if (eye) this.pinning?.carry(eye);
    if (this.pinning?.isDone) this.pinning = null;
    this.moveGear(dt, eye);
    this.rock(time);
  }

  get shipsAt(): THREE.Vector3[] { return this.ships.map(s => s.mesh.position); }

  /** The ships riding at anchor. */
  rock(time: number) {
    for (const { mesh, phase } of this.ships) {
      mesh.rotation.x = Math.sin(time * 0.5 + phase) * 0.022;
      mesh.rotation.z = Math.sin(time * 0.37 + phase * 1.7) * 0.01;
      mesh.position.y = this.offing!.sea +Math.sin(time * 0.43 + phase) * 0.16;
    }
  }
}

// How far along a ray meets a box, if within `far`.
function strike([x, y, z, w, h, d]: Box, from: THREE.Vector3, dir: THREE.Vector3, far: number): number | null {
  const at = new THREE.Box3(new THREE.Vector3(x - w / 2, y - h / 2, z - d / 2), new THREE.Vector3(x + w / 2, y + h / 2, z + d / 2)).containsPoint(from)
    ? from.clone() : new THREE.Ray(from, dir).intersectBox(new THREE.Box3(new THREE.Vector3(x - w / 2, y - h / 2, z - d / 2), new THREE.Vector3(x + w / 2, y + h / 2, z + d / 2)), new THREE.Vector3());
  const distance = at?.distanceTo(from);
  return distance !== undefined && distance <= far ? distance : null;
}

// ── In the world ──────────────────────────────────────────────────────────────

const LIVELY = 350;   // metres off within which people go about their work

export class CampInWorld {
  readonly camp: ExpeditionCamp;
  readonly group: THREE.Group;
  private readonly x: number;
  private readonly z: number;
  private readonly ids: string[];

  /** Where there are ships it's the camp by the sea, and otherwise the one at the City. `m` is metres to a tile, and `level` the height the camp stands at, in metres. */
  constructor(landing: Landing | Pitch, m: number, private readonly level: number, land: Land, private readonly solids: Solids) {
    this.x = landing.x * m; this.z = landing.y * m; this.rot = landing.rot;
    const local = (x: number, z: number) => { const [lx, lz] = turn(x - this.x, z - this.z, -this.rot); return { x: lx, z: lz }; };
    const world = (x: number, z: number) => this.placeOf(x, z);
    Village.laying = {
      groundAt: (x, z) => land.height(...world(x, z)) - level,
      colorAt: (x, z, into) => land.color(...world(x, z), into),
      snowless: (x, z) => land.snowless(...world(x, z)),
      freezes: () => false,
      warm: land.warm(this.x, this.z),
    };
    try {
      this.camp = new ExpeditionCamp(createModelMaterial(2.2, true), 'ships' in landing ? { shore: landing.shore * m, sea: -level, ships: landing.ships.map(s => local(s.x * m, s.y * m)) } : null, -landing.rot);
    } finally { Village.laying = null; }
    this.group = this.camp.group;
    this.group.position.set(this.x, level, this.z);
    this.group.rotation.y = this.rot;
    this.ids = this.camp.solids.all().map(({ id, blocks }) => {
      const placed = blocks.map(b => { const [x, z] = world(b.x, b.z); return { ...b, x, z, rot: b.rot + this.rot, y0: b.y0 + level, y1: b.y1 + level }; });
      const n = Math.max(1, placed.length), key = `expedition:${id}`;
      solids.add(key, placed.reduce((t, b) => t + b.x, 0) / n, placed.reduce((t, b) => t + b.z, 0) / n, placed);
      return key;
    });
  }
  private readonly rot: number;

  // From the camp's frame to the world's, in metres.
  private placeOf(x: number, z: number): [number, number] { const [ox, oz] = turn(x, z, this.rot); return [this.x + ox, this.z + oz]; }
  private within(p: THREE.Vector3): THREE.Vector3 { const [x, z] = turn(p.x - this.x, p.z - this.z, -this.rot); return new THREE.Vector3(x, p.y - this.level, z); }
  private along(d: THREE.Vector3): THREE.Vector3 { const [x, z] = turn(d.x, d.z, -this.rot); return new THREE.Vector3(x, d.y, z); }

  /** Where you stand in the commodore's tent to be briefed, or outside its door, and which way you look: the commodore, or the sea. */
  get briefingSpot(): { x: number; z: number; yaw: number; pitch: number } {
    const [x, z] = this.placeOf(YOU.x, TENT_Z + YOU.z);
    return { x, z, yaw: this.rot + Math.PI + (Math.atan2(YOU.x - COMMODORE_AT.x, YOU.z - COMMODORE_AT.z) - Math.PI) * 0.6, pitch: -0.08 };
  }
  /** The way you walk in to be briefed, in the world's metres, from where a new game starts: facing the tent. */
  get wayIn(): { x: number; z: number }[] { return WAY_IN.map(p => { const [x, z] = this.placeOf(p.x, TENT_Z + p.z); return { x, z }; }); }
  get start(): { x: number; z: number; yaw: number; pitch: number } { return { ...this.wayIn[0], yaw: this.rot + Math.PI, pitch: 0 }; }
  get outside(): { x: number; z: number; yaw: number; pitch: number } { const [x, z] = this.placeOf(0.7, 1); return { x, z, yaw: this.rot, pitch: 0 }; }

  /** Right in front of the tent, facing its door. */
  get atDoor(): { x: number; z: number; yaw: number; pitch: number } { const [x, z] = this.placeOf(0.7, -0.5); return { x, z, yaw: this.rot + Math.PI, pitch: 0 }; }

  /** The Commodore pins a medal on you; `eye` is where you are. */
  pinMedal(eye: THREE.Vector3) { this.camp.pinMedal(this.within(eye)); }
  /** Where to look while you stand still for it, or null once you needn't. */
  get watching(): THREE.Vector3 | null { return this.camp.watching && this.group.localToWorld(this.camp.watching); }

  /** eye is where you are, in metres, if you're on foot. */
  update(dt: number, time: number, daylight: number, eye: THREE.Vector3 | null, x: number, z: number) {
    if (Math.hypot(x - this.x, z - this.z) < LIVELY) this.camp.update(dt, time, daylight, eye && this.within(eye));
    else this.camp.rock(time);
  }

  /** The shadows of everyone in it, and its horses, if any of it is within `reach` metres of (x, z). */
  cast(out: Casters, x: number, z: number, reach: number) {
    if (Math.hypot(this.x - x, this.z - z) < reach + GROUND) castVillage(out, this.camp, { x: this.x, z: this.z, rot: this.rot });
  }

  /** Everyone whose talk makes up the camp's murmur, and where they are in the world: not the Commodore, whose words you're given. */
  get speakers(): Speaker[] {
    return this.camp.people.filter(v => v !== this.camp.commodore).map(villager => {
      const [x, z] = this.placeOf(villager.person.position.x, villager.person.position.z);
      return { villager, x, z };
    });
  }

  villagerOn(ray: THREE.Ray, far: number) { return this.camp.villagerOn(this.within(ray.origin), this.along(ray.direction), far); }
  thingOn(ray: THREE.Ray, far: number) { return this.camp.thingOn(this.within(ray.origin), this.along(ray.direction), far); }
  isInTent(x: number, z: number): boolean { const p = this.within(new THREE.Vector3(x, 0, z)); return isInTent(p.x, p.z - TENT_Z); }
  distanceTo(x: number, z: number): number { return Math.hypot(x - this.x, z - this.z); }

  /** Whether any of it, or of its ships, is on screen. */
  isInView(camera: THREE.Camera): boolean {
    const seen = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const spots = [new THREE.Vector3(this.x, this.level, this.z), ...this.camp.shipsAt.map(p => this.group.localToWorld(p.clone()))];
    return spots.some((p, i) => seen.intersectsSphere(new THREE.Sphere(p, i ? 25 : 70)));
  }

  /** Strikes camp for good. */
  remove() {
    this.group.removeFromParent();
    this.group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    for (const id of this.ids) this.solids.remove(id);
  }
}

// ── What they say ─────────────────────────────────────────────────────────────

const SAYS: Record<string, string[]> = {
  'the Commodore': ['“Still here? The interior is the other way.”', '“I’ve told His Majesty to expect great things. Do try to see that there are some.”', '“We’ll be right behind you. A week behind, perhaps. Ten days, with the bed.”'],
  'a sentry': ['“Can’t stop to talk. The Commodore’s very particular about sentries.”', '“Nothing to report. There’s a great deal of nothing out there.”'],
  'a soldier': ['“Four months at sea, and the first thing they gave me was a shovel.”', '“They say the people inland are friendly. Nobody says how they know.”'],
  'the cook': ['“Stew. It’s stew every day until somebody shoots something.”', '“Keep your fire in at night, and don’t sleep in wet clothes. That’s all the wisdom I’ve got.”'],
  'a carpenter': ['“That bed took two days to put together. Two days!”', '“First a jetty, then a storehouse, then a church. It’s always in that order.”'],
  'the surveyor': ['“This will be the high street. Imagine it with houses.”', '“The hills won’t keep still in this haze. Get up high if you want to know where you are.”'],
  'the naturalist': ['“If you meet a bear, don’t run. It’s the running that interests them.”', '“I’ve found eleven kinds of beetle since breakfast. Eleven!”'],
  'the mapmaker': ['“I’ve left the middle blank for you.”', '“The old books put roads all over the interior. If you find one, stay on it. They must have led somewhere.”'],
  'the quartermaster': ['“You’ve had your issue. Thirty cartridges, and I counted them.”', '“You wouldn’t believe how many flags we’ve brought.”'],
  'a groom': ['“They hated the crossing, poor things. So did I.”'],
  'a sailor': ['“We’re to wait for the Commodore’s word, then home for more. More of everything.”', '“Our charts had this down as open water.”'],
  'a porter': ['“This one’s all wine glasses, so mind out.”', '“Heavy? It’s the Commodore’s books.”'],
  'a soldier on patrol': ['“Round and round. I could draw you a map of this camp.”'],
};

// In the camp at the City.
const SAYS_LATER: Record<string, string[]> = {
  'the Commodore': ['[Placeholder: something the Commodore says once you’ve reported.]'],
  'a sentry': ['“Can’t stop to talk. He’s even more particular about sentries here.”', '“Nothing to report. All those windows, and nobody in any of them.”'],
  'a soldier': ['“We followed your trail the whole way. You might have picked a flatter one.”', '“I thought it would be bigger. No, I didn’t. I thought it would be smaller.”'],
  'the cook': ['“Same stew. Different view.”', '“I’ll not draw water from in there till somebody else has tried it.”'],
  'the surveyor': ['“Whoever laid out those streets had better instruments than mine.”', '“I’ve measured that wall three times, and got three answers. It isn’t the wall that’s wrong.”'],
  'the naturalist': ['“Not one bird over the City. Have you noticed? Not one.”', '“Twenty-six kinds of beetle, since the coast. None of them will go in at the gate.”'],
  'the mapmaker': ['“The middle’s not so blank now. That’s your doing.”', '“He wants the route named after him. I’ve written it very small.”'],
  'a groom': ['“They won’t go near the gate. I’ve stopped asking them to.”'],
  'a soldier on patrol': ['“Round and round. It’s a smaller camp, at least.”'],
};

/** Something they say, by who they are, going round what they have to say; `isLater` in the camp at the City. */
export function campTalk(role: string, times: number, isLater = false): { title: string; lines: string[] } {
  const lines = (isLater ? SAYS_LATER : SAYS)[role] ?? ['“Good luck out there.”'];
  return { title: role[0].toUpperCase() + role.slice(1), lines: [lines[times % lines.length]] };
}
