// Shows the villages and homesteads of settlements.ts near you, built on their
// terraces or out over their water, with what you bump into and everyone going
// about their day; and the smoke of their fires, which is seen from much
// farther off, and is how you know there's someone there.

import * as THREE from 'three';
import type { ArtifactId } from './artifacts';
import { AurenniVillage } from './aurenniVillage';
import { BrennoiVillage } from './brennoiVillage';
import { createModelMaterial, createPlumeMaterial } from './environment';
import { HarganVillage } from './harganVillage';
import { AurenniHomestead, BrennoiHomestead, HarganHomestead, LethmariHomestead } from './homesteads';
import { plumeGeometry } from './landmarkModels';
import { RIVER, planLethmari } from './lethmariPlan';
import { LethmariVillage } from './lethmariVillage';
import type { Speaker } from './murmur';
import type { PeopleId } from './peoples';
import type { Settlements, Site } from './settlements';
import { castAnimal, castPerson, type Casters } from './shade';
import { turn, type Solids } from './solids';
import { Village, type Clock, type Villager } from './village';
import type { Ware } from './villageProps';

const BUILT = { village: 160, homestead: 90 }; // tiles off within which one is built
const DROPPED = 1.3;    // and how many times as far off it's let go
const SMOKE = 520;      // tiles off from which its smoke is seen
const REFRESH = 4;      // tiles you walk before looking again at what's about
const SETTLE_MS = 4;    // a frame's time for working out where they are, beyond where they're built
const BUILD_MS = 3;     // a frame's time for building one (village.ts `work`): a village takes 0.1 to 0.3 s in all
const INSIDE = 2.5;     // times its reach, in metres, within which one is built at once, as you may be in it already (a Lethmari village's decks reach far out)
const PLUME = { village: 0.8, homestead: 0.5 }; // how high its smoke rises beside a landmark's, which is all that's seen of its fires from afar
const SHORE = 8.1;      // metres from a Lethmari homestead's middle to its shore (homesteads.ts)

// The height of the ground as drawn, in metres, its colour, how far it is from holding snow, and whether
// water freezes there in winter or it's too warm for either (snowfall.ts), at (x, z) in metres.
export interface Land { height(x: number, z: number): number; snowless(x: number, z: number): number; freezes(x: number, z: number): boolean; warm(x: number, z: number): boolean; color(x: number, z: number, into: THREE.Color): THREE.Color }

// Where a village's own frame is in the world: its middle and floor in metres, and how it's turned.
interface Frame { x: number; y: number; z: number; rot: number }
interface Shown { site: Site; village: Village; frame: Frame; ids: string[] }
type Building = Omit<Shown, 'ids'>;

export class SettlementModels {
  readonly group = new THREE.Group();
  private shown = new Map<string, Shown>();
  private building: Building | null = null; // being built a little each frame, not yet shown
  private plumes = new Map<string, THREE.Object3D>();
  private material = createModelMaterial(2.2, true);
  private plumeMaterial = createPlumeMaterial('hearth');
  private near: Site[] = [];
  private at: { x: number; y: number } | null = null;
  private eye = new THREE.Vector3();
  probe: { lap(name: string): void } = { lap() {} }; // perfProbe.ts, to time its parts

  // The artifact a village's trader has, if any (artifacts.ts), asked as it's built.
  artifactFor: (site: Site) => ArtifactId | null = () => null;

  constructor(private settlements: Settlements, private solids: Solids, private land: Land) {}

  // Takes an artifact you now have off every trader's blanket.
  withdraw(id: ArtifactId) {
    for (const { village } of this.shown.values()) village.withdraw(id);
    this.building?.village.withdraw(id);
  }

  // Builds what's near (x, y), in tiles, one at a time, lets go of what's far, and moves everyone on. eye is where you are, in metres, if you're on foot.
  update(x: number, y: number, m: number, dt: number, time: number, daylight: number, eye: THREE.Vector3 | null, clock: Clock) {
    // Those whose smoke is all that's seen are worked out a few a frame.
    const prepared = this.prepare(x, y);
    this.probe.lap('settle near');
    const settled = prepared + this.settlements.settleNear(x, y, SMOKE, SETTLE_MS);
    this.probe.lap('settle far');
    if (settled || !this.at || Math.hypot(x - this.at.x, y - this.at.y) > REFRESH) {
      this.at = { x, y };
      this.near = this.settlements.near(x, y, SMOKE, undefined, false).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
      const ids = new Set(this.near.map(s => s.id));
      for (const [id, plume] of this.plumes) if (!ids.has(id)) { this.group.remove(plume); this.plumes.delete(id); }
      for (const s of this.near) if (!this.plumes.has(s.id)) {
        const plume = new THREE.Mesh(plumeGeometry, this.plumeMaterial);
        plume.position.set(s.x * m, s.level, s.y * m);
        plume.scale.setScalar(PLUME[s.size]);
        plume.frustumCulled = false;
        this.group.add(plume);
        this.plumes.set(s.id, plume);
      }
      for (const [id, { site }] of this.shown) if (Math.hypot(site.x - x, site.y - y) > BUILT[site.size] * DROPPED) this.drop(id);
    }
    this.probe.lap('settlements');
    const far = (s: Site) => Math.hypot(s.x - x, s.y - y);
    // Any you may be standing in, at once; then the nearest, a little each frame.
    for (const s of this.near) if (!this.shown.has(s.id) && far(s) * m < s.reach * INSIDE) this.build(s, m, Infinity);
    if (this.building && far(this.building.site) > BUILT[this.building.site.size] * DROPPED) this.abandon();
    const next = this.building?.site ?? this.near.find(s => !this.shown.has(s.id) && far(s) < BUILT[s.size]);
    if (next) this.build(next, m, BUILD_MS);
    this.probe.lap('build village');
    // Once it's built, its own fires' smoke is seen instead.
    for (const [id, plume] of this.plumes) plume.visible = !this.shown.has(id);
    for (const { village, frame } of this.shown.values()) {
      if (eye) {
        const [lx, lz] = turn(eye.x - frame.x, eye.z - frame.z, -frame.rot);
        this.eye.set(lx, eye.y - frame.y, lz);
      }
      village.update(dt, time, daylight, eye ? this.eye : null, clock);
    }
  }

  // Works out at once where those near enough to (x, y) to be built are, so that the ground under
  // them is levelled even where it's drawn coarsely (terrainMesh.ts `far`); how many cells that took.
  prepare(x: number, y: number): number {
    return this.settlements.settleNear(x, y, BUILT.village * DROPPED, Infinity);
  }

  // Whoever in a village a ray in the world (metres) strikes within `far`, the village they're in, and how far along.
  villagerOn(ray: THREE.Ray, far: number): { village: Village; site: Site; villager: Villager; distance: number } | null {
    let best: { village: Village; site: Site; villager: Villager; distance: number } | null = null;
    for (const { village, site, frame } of this.shown.values()) {
      const [ox, oz] = turn(ray.origin.x - frame.x, ray.origin.z - frame.z, -frame.rot), [dx, dz] = turn(ray.direction.x, ray.direction.z, -frame.rot);
      const hit = village.villagerOn(new THREE.Vector3(ox, ray.origin.y - frame.y, oz), new THREE.Vector3(dx, ray.direction.y, dz), best?.distance ?? far);
      if (hit) best = { village, site, ...hit };
    }
    return best;
  }

  // Everyone a ray in the world (metres) passes within `near` metres of before `far`, and the village they're in.
  passedBy(ray: THREE.Ray, far: number, near: number): { village: Village; site: Site; villager: Villager; along: number }[] {
    return [...this.shown.values()].flatMap(({ village, site, frame }) => {
      const [ox, oz] = turn(ray.origin.x - frame.x, ray.origin.z - frame.z, -frame.rot), [dx, dz] = turn(ray.direction.x, ray.direction.z, -frame.rot);
      return village.passedBy(new THREE.Vector3(ox, ray.origin.y - frame.y, oz), new THREE.Vector3(dx, ray.direction.y, dz), far, near).map(p => ({ village, site, ...p }));
    });
  }

  // Those built whose edge is within `reach` metres of (x, z), in metres.
  within(x: number, z: number, reach: number): Site[] {
    return [...this.shown.values()].filter(({ site, frame }) => Math.hypot(frame.x - x, frame.z - z) - site.reach < reach).map(s => s.site);
  }

  // Whether one of their fires burns within `reach` metres of (x, z), in metres.
  isByFire(x: number, z: number, reach: number): boolean {
    return [...this.shown.values()].some(({ village, frame }) => {
      const [lx, lz] = turn(x - frame.x, z - frame.z, -frame.rot);
      return village.hearths.some(f => Math.hypot(f.x - lx, f.z - lz) <= reach);
    });
  }

  // What lies on a trader's blanket that a ray in the world strikes within `far`, the village it's in, and how far along.
  wareOn(ray: THREE.Ray, far: number): { village: Village; site: Site; ware: Ware; distance: number } | null {
    let best: { village: Village; site: Site; ware: Ware; distance: number } | null = null;
    for (const { village, site, frame } of this.shown.values()) {
      const [ox, oz] = turn(ray.origin.x - frame.x, ray.origin.z - frame.z, -frame.rot), [dx, dz] = turn(ray.direction.x, ray.direction.z, -frame.rot);
      const hit = village.wareOn(new THREE.Vector3(ox, ray.origin.y - frame.y, oz), new THREE.Vector3(dx, ray.direction.y, dz), best?.distance ?? far);
      if (hit) best = { village, site, ...hit };
    }
    return best;
  }

  // For testing: where to stand to barter, `away` metres in front of the
  // nearest shown trader's blanket, in world metres, and the way to it.
  traderStand(x: number, z: number, away = 1.6): { x: number; z: number; towards: [number, number] } | null {
    let best: { x: number; z: number; towards: [number, number] } | null = null, bestD = Infinity;
    for (const { village, frame } of this.shown.values()) {
      const lots = village.laidOut, trader = village.trader;
      if (!lots.length || !trader) continue;
      const mx = lots.reduce((s, l) => s + l.at.x, 0) / lots.length, mz = lots.reduce((s, l) => s + l.at.z, 0) / lots.length;
      const p = trader.person.position, u = Math.hypot(mx - p.x, mz - p.z), [sx, sz] = worldOf(frame, mx + (mx - p.x) / u * away, mz + (mz - p.z) / u * away), [tx, tz] = worldOf(frame, mx, mz);
      const d = Math.hypot(sx - x, sz - z);
      if (d < bestD) { bestD = d; best = { x: sx, z: sz, towards: [tx, tz] }; }
    }
    return best;
  }

  // For testing: where to stand to speak to the nearest shown chief or elder (or hunter), `away` metres in front of them, and the way to them.
  headStand(x: number, z: number, hunter = false, away = 1.8): { x: number; z: number; towards: [number, number] } | null {
    let best: { x: number; z: number; towards: [number, number] } | null = null, bestD = Infinity;
    for (const { village, frame } of this.shown.values()) {
      const chief = hunter ? village.people.find(v => v.person.who.role === 'hunter') : village.head;
      if (!chief) continue;
      const p = chief.person.position, r = chief.person.rotation.y;
      const [sx, sz] = worldOf(frame, p.x + Math.sin(r) * away, p.z + Math.cos(r) * away), [tx, tz] = worldOf(frame, p.x, p.z);
      const d = Math.hypot(sx - x, sz - z);
      if (d < bestD) { bestD = d; best = { x: sx, z: sz, towards: [tx, tz] }; }
    }
    return best;
  }

  // Everyone up and about in those within `reach` metres of (x, z), and where they are in the world, for murmur.ts.
  speakers(x: number, z: number, reach: number): Speaker[] {
    return [...this.shown.values()].filter(({ site, frame }) => Math.hypot(frame.x - x, frame.z - z) < site.reach * INSIDE + reach)
      .flatMap(({ village, frame }) => village.people.filter(v => !v.abed).map(villager => {
        const [sx, sz] = worldOf(frame, villager.person.position.x, villager.person.position.z);
        return { villager, x: sx, z: sz };
      }));
  }

  // The shadows of people and animals in those within `reach` metres of (x, z).
  cast(out: Casters, x: number, z: number, reach: number) {
    for (const { site, village, frame } of this.shown.values()) if (Math.hypot(frame.x - x, frame.z - z) < site.reach * INSIDE + reach) castVillage(out, village, frame);
  }

  // What's built, for finding the nearest.
  get built(): Site[] { return [...this.shown.values()].map(s => s.site); }

  clear() {
    for (const id of [...this.shown.keys()]) this.drop(id);
    this.abandon();
    for (const plume of this.plumes.values()) this.group.remove(plume);
    this.plumes.clear();
    this.at = null;
  }

  // Goes on building `site` for up to budgetMs, starting it if it isn't the one being built, and shows it once it's whole.
  private build(site: Site, m: number, budgetMs: number) {
    if (this.building?.site.id !== site.id) {
      // Only one at a time: one already begun is let go, to be started afresh later.
      this.abandon();
      const frame = frameOf(site, m), { land } = this, world = (x: number, z: number) => worldOf(frame, x, z);
      Village.laying = {
        groundAt: (x, z) => land.height(...world(x, z)) - frame.y,
        colorAt: (x, z, into) => land.color(...world(x, z), into),
        snowless: (x, z) => land.snowless(...world(x, z)),
        freezes: (x, z) => land.freezes(...world(x, z)),
        warm: land.warm(site.x * m, site.y * m),
      };
      Village.deferring = true;
      Village.selling = site.size === 'village' ? this.artifactFor(site) : null;
      try { this.building = { site, village: this.make(site), frame }; } finally { Village.laying = Village.selling = null; Village.deferring = false; }
    }
    if (this.building!.village.work(budgetMs)) this.show(this.building!);
  }

  // Lets go of what was being built.
  private abandon() {
    if (!this.building) return;
    dispose(this.building.village);
    this.building = null;
  }

  private show({ site, village, frame }: Building) {
    this.building = null;
    village.group.position.set(frame.x, frame.y, frame.z);
    village.group.rotation.y = frame.rot;
    this.group.add(village.group);
    const world = (x: number, z: number) => worldOf(frame, x, z);
    // What you bump into, from its frame into the world's.
    const ids = village.solids.all().map(({ id, blocks, footholds }) => {
      const place = (b: typeof blocks[number]) => {
        const [x, z] = world(b.x, b.z);
        return { ...b, x, z, rot: b.rot + frame.rot, y0: b.y0 + frame.y, y1: b.y1 + frame.y };
      };
      const placed = blocks.map(place), key = `${site.id}:${id}`;
      const cx = placed.reduce((t, b) => t + b.x, 0) / Math.max(1, placed.length), cz = placed.reduce((t, b) => t + b.z, 0) / Math.max(1, placed.length);
      this.solids.add(key, cx, cz, placed, footholds.map(place));
      return key;
    });
    this.shown.set(site.id, { site, village, frame, ids });
  }

  private make(site: Site): Village {
    const { material } = this, { seed, families } = site;
    if (site.size === 'homestead') {
      return site.nation === 'aurenni' ? new AurenniHomestead(material, families)
        : site.nation === 'hargan' ? new HarganHomestead(material, families)
        : site.nation === 'brennoi' ? new BrennoiHomestead(material, families)
        : new LethmariHomestead(material, families);
    }
    return site.nation === 'aurenni' ? new AurenniVillage(material, seed)
      : site.nation === 'hargan' ? new HarganVillage(material, seed)
      : site.nation === 'brennoi' ? new BrennoiVillage(material, seed)
      : new LethmariVillage(material, seed, site.river);
  }

  private drop(id: string) {
    const shown = this.shown.get(id);
    if (!shown) return;
    this.group.remove(shown.village.group);
    dispose(shown.village);
    for (const key of shown.ids) this.solids.remove(key);
    this.shown.delete(id);
  }
}

// On land, its middle on its terrace. Over water, turned so that its plan's
// shore lies along the real one, at the water's level: for a homestead, on a
// lake or a river, its own shore; for a village on a lake, where the street
// meets it; on a river, the middle of the stretch of bank it's along.
export function frameOf(site: Site, m: number): Frame {
  const x = site.x * m, z = site.y * m;
  if (site.nation !== 'lethmari') return { x, y: site.level, z, rot: site.facing };
  if (site.size === 'homestead' || site.river) {
    const [ox, oz] = turn(0, site.size === 'homestead' ? SHORE : RIVER.bank, site.facing);
    return { x: x - ox, y: site.level, z: z - oz, rot: site.facing };
  }
  const { landing, gate } = planLethmari(site.seed), rot = site.facing - gate.facing, [ox, oz] = turn(landing.x, landing.z, rot);
  return { x: x - ox, y: site.level, z: z - oz, rot };
}

// From a village's own frame to the world's, in metres.
export function worldOf(frame: Omit<Frame, 'y'>, x: number, z: number) {
  const [ox, oz] = turn(x, z, frame.rot);
  return [frame.x + ox, frame.z + oz] as const;
}

/** The shadows of everyone in a village, and its animals (shade.ts), from its own frame into the world's. */
export function castVillage(out: Casters, village: Village<PeopleId>, frame: Omit<Frame, 'y'>) {
  village.eachStanding(
    (x, z, height, sitting) => castPerson(out, ...worldOf(frame, x, z), height, sitting),
    (x, z, heading, rig, m, size) => castAnimal(out, ...worldOf(frame, x, z), heading + frame.rot, rig, m, false, size));
}

function dispose(village: Village) {
  village.group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
}
