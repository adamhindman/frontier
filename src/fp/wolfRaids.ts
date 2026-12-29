// What you see of the wolves that raid a village (errands.ts `raidOn`): one of
// its animals lying dead outside, in its blood, with the bones of another, and
// the pack's tracks, a stretch here and there, from there to where they lie up.
// Laid out as you come near, and never saved. The pack itself is herds.ts's.

import * as THREE from 'three';
import { pawPrint } from './bearSigns';
import { createModelMaterial } from './environment';
import { STOCK, type Raid } from './errands';
import type { Animal, RaidingPack } from './herds';
import { randomFrom } from './landmarks';
import { Builder } from './modelBuilder';
import { createBloodMaterial, pool, type Lying } from './remains';
import type { Site } from './settlements';

export interface RaidGround {
  surface(x: number, z: number): number;     // the height of the ground as drawn, metres
  isDry(x: number, z: number): boolean;
  isClear(x: number, z: number): boolean;    // whether nothing stands there, such as a tree
  layDead(kind: string, x: number, z: number, heading: number): Animal;
  leaveBones(bones: Lying): void;            // remains.ts
}

const TRACKS_SEEN = 90;           // metres off that tracks are drawn
const EVERY = 22, STRETCH = 12;   // metres from one stretch of tracks to the next, and prints in each file
const STRIDE = 0.7, APART = 0.09; // metres

interface Laid { raid: Raid; pack: RaidingPack; blood: THREE.Mesh; trail: { x: number; z: number; heading: number; mesh: THREE.Mesh | null }[] }

export class WolfRaids {
  readonly group = new THREE.Group();
  /** The carcasses, for drawing with the herds: nobody harvests them. */
  readonly dead = { holes: [], animals: [], fallen: [] as Animal[] };
  private laid = new Map<string, Laid>(); // by village
  private prints = createModelMaterial(2.2);
  private blood = createBloodMaterial();

  /** The packs about, for herds.ts. */
  get packs(): RaidingPack[] { return [...this.laid.values()].map(l => l.pack); }

  /** `raids` are those of the villages near you whose wolves are still at it. You're at (px, pz) metres; m metres to a tile. */
  update(raids: { site: Site; raid: Raid }[], px: number, pz: number, m: number, day: number, ground: RaidGround) {
    for (const [id, l] of this.laid) if (!raids.some(r => r.site.id === id)) { this.clear(l); this.laid.delete(id); }
    for (const { site, raid } of raids) if (!this.laid.has(site.id)) this.laid.set(site.id, this.lay(site, raid, m, day, ground));
    this.dead.fallen = [...this.laid.values()].map(l => l.pack.bait);
    for (const l of this.laid.values()) for (const t of l.trail) {
      const isNear = Math.hypot(t.x - px, t.z - pz) < TRACKS_SEEN;
      if (isNear && !t.mesh) this.group.add(t.mesh = this.tracks(t, ground));
      else if (!isNear && t.mesh) { this.group.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh = null; }
    }
  }

  private lay(site: Site, raid: Raid, m: number, day: number, ground: RaidGround): Laid {
    const rand = randomFrom(`carcass:${site.id}`), { kind } = STOCK[site.nation];
    // Off the trees, if there are any about.
    const near = (x: number, z: number, from: number) => {
      for (let i = 0; i < 40; i++) {
        const a = rand() * Math.PI * 2, d = i ? from + i * 0.3 : from, at = { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d };
        if (ground.isClear(at.x, at.z) && ground.isDry(at.x, at.z)) return at;
      }
      return { x, z };
    };
    const at = near(raid.bait.x * m, raid.bait.y * m, 0), bait = ground.layDead(kind, at.x, at.z, rand() * Math.PI * 2);
    bait.died = day - 1; // long cold
    const y = ground.surface(at.x, at.z), size = bait.rig.shoulder;
    const blood = new THREE.Mesh(pool(0.2 + size * 0.8, rand, (dx, dz) => ground.surface(at.x + dx, at.z + dz) - y), this.blood);
    blood.position.set(at.x, y, at.z);
    this.group.add(blood);
    // The other was taken some nights ago.
    const old = near(at.x, at.z, 6);
    ground.leaveBones({ ...old, heading: rand() * Math.PI * 2, side: 1, size, kind, day: day - 3, picked: true });

    const lx = raid.lair.x * m - at.x, lz = raid.lair.y * m - at.z, far = Math.hypot(lx, lz), heading = Math.atan2(lx, lz), trail: Laid['trail'] = [];
    for (let d = 5; d < far - 8; d += EVERY) {
      const off = Math.sin(d * 0.05) * 2; // they don't go quite straight
      trail.push({ x: at.x + lx / far * d + lz / far * off, z: at.z + lz / far * d - lx / far * off, heading, mesh: null });
    }
    return { raid, pack: { plan: raid.plan, bait, village: { x: site.x * m, z: site.y * m, r: site.reach } }, blood, trail };
  }

  // Two wolves' prints side by side, one going out and the other coming back.
  private tracks({ x, z, heading }: { x: number; z: number; heading: number }, ground: RaidGround): THREE.Mesh {
    const b = new Builder(`raid-trail:${Math.round(x)},${Math.round(z)}`), base = ground.surface(x, z);
    const fx = Math.sin(heading), fz = Math.cos(heading);
    for (const file of [-1, 1]) for (let i = 0; i < STRETCH; i++) {
      const along = (i - STRETCH / 2) * STRIDE, across = file * 0.45 + (i % 2 ? APART : -APART);
      const px = x + fx * along + fz * across, pz = z + fz * along - fx * across;
      pawPrint(b, px, pz, file < 0 ? heading : heading + Math.PI, (qx, qz, lift) => [qx - x, ground.surface(qx, qz) - base + lift, qz - z]);
    }
    const mesh = new THREE.Mesh(b.build().geometry, this.prints);
    mesh.position.set(x, base, z);
    return mesh;
  }

  private clear({ blood, trail }: Laid) {
    this.group.remove(blood);
    blood.geometry.dispose();
    for (const { mesh } of trail) if (mesh) { this.group.remove(mesh); mesh.geometry.dispose(); }
  }
}
