// The City, in the world: built a little each frame once it's within sight, with
// what you bump into. Where everything in it is comes from cityPlan.ts.

import * as THREE from 'three';
import { building } from './cityHouses';
import { CityBuilder } from './cityKit';
import { INSCRIPTIONS, MESSAGE, inscriptionOn, type Inscription } from './cityInscriptions';
import { rails } from './cityMachines';
import { AVENUE, DOORWAY, ENGINE, FORUM, GARDEN, GROUNDS, MAP_HALL, NICHES, NORTH, PODIUM, SHIP, SIDES, STREETS, THEATRE, into, outOf, planCity, type Box, type CityPlan } from './cityPlan';
import * as wonders from './cityWonders';
import { createModelMaterial } from './environment';
import { createModelObject } from './landmarkModels';
import { randomFrom } from './landmarks';
import { oldStone } from './masonry';
import { SEASON, type Model } from './modelBuilder';
import { neverSnowed, shelter } from './shelter';
import type { Block, Solids } from './solids';
import type { SpeciesId } from './trees';

const BUILD_MS = 4;  // a frame's time for building it: it takes a second or two in all
const CELL = 24;     // metres: what you bump into is split up this fine, so that little is looked through at each step

const standing = createModelMaterial(2.2, true, false, 0, false, { from: 0.35, full: 0.7, most: 0.95 });
// Paving and what's burned into the ground lie all but flush with it, and are drawn over it.
const flat = createModelMaterial(2.2, true, false, 0, false, { from: 0.35, full: 0.7, most: 0.8 });
Object.assign(flat, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });

export interface CityLand { warm: boolean; species: SpeciesId[] } // whether snow never lies here, and what trees grow

export class City {
  readonly group = new THREE.Group();
  readonly plan: CityPlan;
  private steps: Generator<void> | null = null;
  private blocks: Block[] = [];
  private keys: string[] = [];
  private shedding: CityBuilder['shedding'] = [];
  isBuilt = false;

  // (x, z) is its middle and y its ground, in metres; facing, which way its south gate looks;
  // hasMessage, whether anything's painted by the north gate.
  constructor(private seed: string, readonly x: number, readonly y: number, readonly z: number, readonly facing: number, private land: CityLand, private solids: Solids, private hasMessage = true) {
    this.plan = planCity(seed);
    this.group.position.set(x, y, z);
    this.group.rotation.y = facing;
  }

  // Builds more of it for up to budgetMs, if you're within `sight` metres. It's shown once it's whole.
  update(px: number, pz: number, sight: number, budgetMs = BUILD_MS) {
    if (this.isBuilt || Math.hypot(px - this.x, pz - this.z) > sight + GROUNDS) return;
    this.steps ??= this.build();
    for (const deadline = performance.now() + budgetMs; !this.isBuilt && performance.now() < deadline;) if (this.steps.next().done) this.finish();
  }

  // Lets go of it, to be built again where it's wanted.
  clear() {
    for (const o of [...this.group.children]) { this.group.remove(o); o.traverse(m => { if (m instanceof THREE.Mesh && m.material !== undefined && (m.material === standing || m.material === flat)) m.geometry.dispose(); }); }
    for (const k of this.keys) this.solids.remove(k);
    this.keys = []; this.blocks = []; this.shedding = []; this.steps = null; this.isBuilt = false;
  }

  // From its own frame to the world's, metres.
  place(x: number, z: number) { return outOf(this.x, this.z, this.facing, x, z); }

  // The top of it, for labels and sight lines, once it's there to be seen.
  get peak(): THREE.Vector3 | null { return this.isBuilt ? new THREE.Vector3(this.x, this.y + wonders.TOP, this.z) : null; }

  covers(x: number, z: number, margin = 0) { return Math.hypot(x - this.x, z - this.z) < GROUNDS + margin; }

  // The trees in it that shed their leaves, within `radius` metres of a spot in the world, for what lies under them.
  sheddingNear(x: number, z: number, radius: number) {
    return this.isBuilt && this.covers(x, z, radius) ? this.shedding.filter(t => Math.hypot(t.x - x, t.z - z) < radius) : [];
  }

  // The inscription on a statue's plinth, or the message on the wall (MESSAGE), that a ray in the world meets within `far` metres.
  inscriptionUnder({ origin: o, direction: d }: THREE.Ray, far: number): Inscription | null {
    if (!this.isBuilt || !this.covers(o.x, o.z)) return null;
    const [x, z] = into(this.x, this.z, this.facing, o.x, o.z), [dx, dz] = into(0, 0, this.facing, d.x, d.z);
    return inscriptionOn({ x, y: o.y - this.y, z }, { x: dx, y: d.y, z: dz }, far, this.hasMessage ? [MESSAGE, ...INSCRIPTIONS] : INSCRIPTIONS);
  }

  private builder(name: string) { return new CityBuilder(`${this.seed}:city:${name}`, this.land.species); }

  private *build(): Generator<void> {
    const { plan } = this, roll = randomFrom(`${this.seed}:city:wall`);
    // The wall, a third of it to a mesh, down in one other place.
    const breach = 10 + Math.floor(roll() * 5);
    for (let part = 0; part < 4; part++) {
      const b = this.builder(`wall ${part}`);
      for (let i = part * 4; i < (part + 1) * 4 && i < SIDES; i++) { wonders.stretch(b, i, i === breach); yield; }
      yield* this.put(b);
    }
    // The wonders, each a mesh of its own.
    const WONDERS: [string, (b: CityBuilder) => void][] = [
      ['south gate', wonders.southGate], ['avenue', wonders.avenue], ['doorway', wonders.doorway], ['forum', wonders.forum], ['observatory', wonders.observatory],
      ['map hall', wonders.mapHall], ['garden', wonders.garden], ['twelve', wonders.twelve], ['theatre', wonders.theatre],
      ['engine yard', wonders.engineYard], ['ship', wonders.ship], ['north gate', b => wonders.northGate(b, this.hasMessage)],
      ['aqueduct', b => wonders.aqueduct(b, 0, 5)], ['aqueduct end', b => wonders.aqueduct(b, 5, wonders.SPANS)],
    ];
    for (const [name, draw] of WONDERS) { const b = this.builder(name); draw(b); yield; yield* this.put(b); }
    // Houses, trees and heaps, by the quarter they're in.
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const mine = (p: { x: number; z: number }) => (p.x >= 0) === (sx > 0) && (p.z >= 0) === (sz > 0), lots = plan.lots.filter(mine);
      for (let from = 0; from < lots.length; from += 7) {
        const b = this.builder(`houses ${sx} ${sz} ${from}`);
        for (const l of lots.slice(from, from + 7)) { b.set(l.x, 0, l.z, l.facing, () => building(b, l)); yield; }
        yield* this.put(b);
      }
      const b = this.builder(`green ${sx} ${sz}`);
      for (const t of plan.trees.filter(mine)) { b.tree(t.x, t.z, t.size, t.kind); yield; }
      for (const h of plan.heaps.filter(mine)) b.heap(h.x, h.z, h.r, h.r * 0.45);
      yield* this.put(b);
    }
    // The ground: paving, the rails and what was burned.
    const ground = this.builder('ground');
    for (const s of [FORUM, ...STREETS, { x: 0, z: GROUNDS - 9, w: 10, d: 18 }, { x: 0, z: 9 - GROUNDS, w: 10, d: 14 }]) { yield* pave(ground, s); yield; }
    rails(ground, 2.2, AVENUE.z0 + 2, AVENUE.z1 + 8);
    // Snow never lies on it, so that it still shows in winter.
    ground.during(SEASON.swept, () => wonders.burnt(ground));
    yield* this.put(ground, flat);
  }

  // Makes a mesh of what a builder has, and keeps what you bump into for the end.
  private *put(b: CityBuilder, material: THREE.Material = standing): Generator<void> {
    const model = b.build();
    if (!this.land.warm) for (const t of b.shedding) { const [x, z] = this.place(t.x, t.z); this.shedding.push({ ...t, x, z }); }
    yield;
    if (this.land.warm) neverSnowed(model.geometry); else shelter(model);
    yield;
    pack(model);
    this.group.add(createModelObject(model, material));
    for (const s of model.solid) {
      const [x, z] = this.place(s.x, s.z);
      this.blocks.push({ ...s, x, z, rot: (s.rot ?? 0) + this.facing, y0: this.y + s.y0, y1: this.y + s.y1 });
    }
    yield;
  }

  private finish() {
    this.isBuilt = true;
    this.steps = null;
    const cells = new Map<string, Block[]>();
    for (const b of this.blocks) {
      const key = `${Math.floor(b.x / CELL)},${Math.floor(b.z / CELL)}`, cell = cells.get(key);
      if (cell) cell.push(b); else cells.set(key, [b]);
    }
    this.blocks = [];
    for (const [key, blocks] of cells) {
      const x = blocks.reduce((t, b) => t + b.x, 0) / blocks.length, z = blocks.reduce((t, b) => t + b.z, 0) / blocks.length;
      this.solids.add(`city:${key}`, x, z, blocks);
      this.keys.push(`city:${key}`);
    }
  }

  // Where to stand to see one of its scenes, for testing: in its own frame, and what to look towards.
  static readonly VIEWS: Record<string, [x: number, z: number, atX: number, atZ: number]> = {
    gate: [0, 124, 0, 90], wreck: [-1, 93.5, -8, 88], avenue: [0, 88, 0, 40], doorway: [-3.5, 59, DOORWAY.x, DOORWAY.z], forum: [-6, 33, 6, 0], colossus: [-5, 30, 12, 24], founder: [0, 24, 0, 17], statue: [-1.4, 80, -4.5, 80],
    ship: [40, 56, 62, 60], maps: [MAP_HALL.x + 7, MAP_HALL.z, MAP_HALL.x, MAP_HALL.z], orrery: [GARDEN.x, GARDEN.z + 11, GARDEN.x, GARDEN.z], steps: [0, -8, 0, PODIUM.z],
    observatory: [2.5, PODIUM.z + 13, 0, PODIUM.z], twelve: [NICHES.x, NICHES.z - 9, NICHES.x, NICHES.z], coil: [ENGINE.x - 15, ENGINE.z + 14, ENGINE.x, ENGINE.z],
    theatre: [THEATRE.x - 1, THEATRE.z + 3, THEATRE.x + 14, THEATRE.z - 6], north: [1, -73, 0, NORTH.z], message: [MESSAGE.x, MESSAGE.z + 6.5, MESSAGE.x, MESSAGE.z], beyond: [-2, -122, 0, NORTH.z], street: [-36, 47, -80, 44], breach: [SHIP.to.x + 14, SHIP.to.z + 10, SHIP.from.x, SHIP.from.z],
  };
}

// Paving stones, some gone, some heaved up, and none under the wonders' own floors.
function* pave(b: CityBuilder, s: Box): Generator<void> {
  let n = 0;
  for (let z = s.z - s.d / 2; z < s.z + s.d / 2 - 0.3; z += 1.3) for (let x = s.x - s.w / 2; x < s.x + s.w / 2 - 0.3;) {
    const w = Math.min(b.random(1.1, 2), s.x + s.w / 2 - x), cx = x + w / 2, cz = z + 0.65;
    x += w;
    if (b.random() < 0.1 + 0.3 * Math.max(0, Math.sin(cx * 0.31 + 1.7 * Math.sin(cz * 0.17)) * Math.cos(cz * 0.23 - cx * 0.07))) continue;
    if (s !== STREETS[0] && s !== FORUM && STREETS.some(o => o !== s && STREETS.indexOf(o) < STREETS.indexOf(s) && Math.abs(cx - o.x) < o.w / 2 && Math.abs(cz - o.z) < o.d / 2)) continue; // already laid
    const heaved = b.random() < 0.05;
    b.posed([cx, heaved ? 0.02 : -0.05, cz], heaved ? [b.random(-0.12, 0.12), b.random(-0.1, 0.1), b.random(-0.12, 0.12)] : [0, 0, 0], () =>
      b.add(new THREE.BoxGeometry(w - 0.05, 0.2, 1.24).translate(0, b.random(-0.012, 0.012), 0), oldStone(b, [cx, 0, cz]), 0.08));
    if (++n % 200 === 0) yield;
  }
}

// Drops what only animals need, and keeps the rest in as few bytes as it'll go in: there's a lot of it.
function pack({ geometry }: Model) {
  geometry.deleteAttribute('part');
  geometry.deleteAttribute('paint');
  const small = (name: string, scale: number, make: (n: number) => Int8Array | Uint8Array) => {
    const from = geometry.getAttribute(name), a = from.array, to = make(a.length);
    for (let i = 0; i < a.length; i++) to[i] = Math.round(Math.max(-1, Math.min(1, a[i])) * scale); // some colours are shaded past full
    geometry.setAttribute(name, new THREE.BufferAttribute(to, from.itemSize, true));
  };
  small('normal', 127, n => new Int8Array(n));
  small('color', 255, n => new Uint8Array(n));
  if (!geometry.getAttribute('season')) geometry.setAttribute('season', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count), 1));
  geometry.computeBoundingSphere();
}
