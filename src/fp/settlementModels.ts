// Shows the villages and homesteads of settlements.ts near you, built on their
// terraces or out over their water, with what you bump into and everyone going
// about their day; and the smoke of their fires, which is seen from much
// farther off, and is how you know there's someone there.

import * as THREE from 'three';
import { AurenniVillage } from './aurenniVillage';
import { BrennoiVillage } from './brennoiVillage';
import { createModelMaterial, createPlumeMaterial } from './environment';
import { HarganVillage } from './harganVillage';
import { AurenniHomestead, BrennoiHomestead, HarganHomestead, LethmariHomestead } from './homesteads';
import { plumeGeometry } from './landmarkModels';
import { RIVER, planLethmari } from './lethmariPlan';
import { LethmariVillage } from './lethmariVillage';
import type { Settlements, Site } from './settlements';
import { turn, type Solids } from './solids';
import { Village } from './village';

const BUILT = { village: 160, homestead: 90 }; // tiles off within which one is built
const DROPPED = 1.3;    // and how many times as far off it's let go
const SMOKE = 520;      // tiles off from which its smoke is seen
const REFRESH = 4;      // tiles you walk before looking again at what's about
const SETTLE_MS = 4;    // a frame's time for working out where they are, beyond where they're built
const PLUME = { village: 0.8, homestead: 0.5 }; // how high its smoke rises beside a landmark's, which is all that's seen of its fires from afar
const SHORE = 8.1;      // metres from a Lethmari homestead's middle to its shore (homesteads.ts)

// The height of the ground as drawn, in metres, and its colour, at (x, z) in metres.
export interface Land { height(x: number, z: number): number; color(x: number, z: number, into: THREE.Color): THREE.Color }

// Where a village's own frame is in the world: its middle and floor in metres, and how it's turned.
interface Frame { x: number; y: number; z: number; rot: number }
interface Shown { site: Site; village: Village; frame: Frame; ids: string[] }

export class SettlementModels {
  readonly group = new THREE.Group();
  private shown = new Map<string, Shown>();
  private plumes = new Map<string, THREE.Object3D>();
  private material = createModelMaterial(2.2, true);
  private plumeMaterial = createPlumeMaterial('hearth');
  private near: Site[] = [];
  private at: { x: number; y: number } | null = null;
  private eye = new THREE.Vector3();

  constructor(private settlements: Settlements, private solids: Solids, private land: Land) {}

  // Builds what's near (x, y), in tiles, one at a time, lets go of what's far, and moves everyone on. eye is where you are, in metres, if you're on foot.
  update(x: number, y: number, m: number, dt: number, time: number, daylight: number, eye: THREE.Vector3 | null) {
    // Those whose smoke is all that's seen are worked out a few a frame.
    const settled = this.prepare(x, y) + this.settlements.settleNear(x, y, SMOKE, SETTLE_MS);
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
    const next = this.near.find(s => !this.shown.has(s.id) && Math.hypot(s.x - x, s.y - y) < BUILT[s.size]);
    if (next) this.build(next, m);
    // Once it's built, its own fires' smoke is seen instead.
    for (const [id, plume] of this.plumes) plume.visible = !this.shown.has(id);
    for (const { village, frame } of this.shown.values()) {
      if (eye) {
        const [lx, lz] = turn(eye.x - frame.x, eye.z - frame.z, -frame.rot);
        this.eye.set(lx, eye.y - frame.y, lz);
      }
      village.update(dt, time, daylight, eye ? this.eye : null);
    }
  }

  // Works out at once where those near enough to (x, y) to be built are, so that the ground under
  // them is levelled even where it's drawn coarsely (terrainMesh.ts `far`); how many cells that took.
  prepare(x: number, y: number): number {
    return this.settlements.settleNear(x, y, BUILT.village * DROPPED, Infinity);
  }

  // What's built, for finding the nearest.
  get built(): Site[] { return [...this.shown.values()].map(s => s.site); }

  clear() {
    for (const id of [...this.shown.keys()]) this.drop(id);
    for (const plume of this.plumes.values()) this.group.remove(plume);
    this.plumes.clear();
    this.at = null;
  }

  private build(site: Site, m: number) {
    const frame = this.frameOf(site, m), { land } = this;
    const world = (x: number, z: number) => { const [ox, oz] = turn(x, z, frame.rot); return [frame.x + ox, frame.z + oz] as const; };
    Village.laying = {
      groundAt: (x, z) => land.height(...world(x, z)) - frame.y,
      colorAt: (x, z, into) => land.color(...world(x, z), into),
    };
    let village: Village;
    try { village = this.make(site); } finally { Village.laying = null; }
    village.group.position.set(frame.x, frame.y, frame.z);
    village.group.rotation.y = frame.rot;
    this.group.add(village.group);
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

  // On land, its middle on its terrace. Over water, turned so that its plan's
  // shore lies along the real one, at the water's level: on a lake, where the
  // street meets it; on a river, the middle of the stretch of bank it's along.
  private frameOf(site: Site, m: number): Frame {
    const x = site.x * m, z = site.y * m;
    if (site.nation !== 'lethmari') return { x, y: site.level, z, rot: site.facing };
    if (site.size === 'homestead' || site.river) {
      const [ox, oz] = turn(0, site.river ? RIVER.bank : SHORE, site.facing);
      return { x: x - ox, y: site.level, z: z - oz, rot: site.facing };
    }
    const { landing, gate } = planLethmari(site.seed), rot = site.facing - gate.facing, [ox, oz] = turn(landing.x, landing.z, rot);
    return { x: x - ox, y: site.level, z: z - oz, rot };
  }

  private drop(id: string) {
    const shown = this.shown.get(id);
    if (!shown) return;
    this.group.remove(shown.village.group);
    shown.village.group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    for (const key of shown.ids) this.solids.remove(key);
    this.shown.delete(id);
  }
}
