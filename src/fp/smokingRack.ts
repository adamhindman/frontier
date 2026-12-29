// Smoking racks as you see them: two pairs of crossed poles with rails between,
// strips of meat hung over a ring of smouldering embers, and the smoke. Also
// what you bump into, and picking them. The rules are in smoking.ts.

import * as THREE from 'three';
import { raidTracks } from './bearSigns';
import { createModelMaterial } from './environment';
import { Builder } from './modelBuilder';
import { RACK_HOLDS, rackState, SMOKE_DAYS, TRACKS_LAST, type Rack } from './smoking';
import { Smoke } from './smoke';
import { turn, type Solids } from './solids';

// Metres. The rack's long side lies along x.
const LONG = 2.1, SPREAD = 0.5, HIGH = 1.55;
const RAILS = [{ z: -0.2, y: 1.18 }, { z: 0.2, y: 1.18 }];
const WOOD = '#6b5138', CUT = '#8d6e4a', CORD = '#a08a62';
const RAW = new THREE.Color('#8a443c'), SMOKED = new THREE.Color('#43261c');
const RAW_FISH = new THREE.Color('#a3aaa0'), SMOKED_FISH = new THREE.Color('#7d5523');
const SHADES = 5; // from raw to smoked, so it's only redrawn now and then
const SMOKE_TALL = 6;

function build(rack: Rack, shade: number): THREE.BufferGeometry {
  const b = new Builder('smoking-rack'), done = rack.built >= 1;
  // Crossed poles at each end, their feet sunk in for sloping ground.
  for (const x of [-LONG / 2, LONG / 2]) {
    for (const s of [-1, 1]) b.limb([[x + s * 0.03, -0.35, s * SPREAD * 1.25], [x + s * 0.03, HIGH, -s * 0.14]], [0.042, 0.03], WOOD, 7, 0.1);
    b.drum(x, HIGH - 0.26, 0, 0.06, 0.06, 0.07, CORD, 8);
  }
  const rail = (y: number, z: number, r: number) => b.posed([0, y, z], [0, 0, Math.PI / 2], () => b.limb([[0, -LONG / 2 - 0.18, 0], [0, LONG / 2 + 0.18, 0]], [r, r * 0.8], WOOD, 7, 0.1));
  rail(HIGH - 0.17, 0, 0.032);
  if (!done) {
    // The rest of the poles, cut and lying ready.
    for (let i = 0; i < 4; i++) b.posed([0.1 * i, 0.04, -0.15 + i * 0.1], [0, 0.1 * i, Math.PI / 2], () => b.limb([[0, -0.9, 0], [0, 0.9, 0]], [0.03, 0.025], i % 2 ? CUT : WOOD, 6));
    return b.build().geometry;
  }
  for (const { y, z } of RAILS) {
    rail(y, z, 0.024);
    for (const x of [-LONG / 2, LONG / 2]) b.box(x, y - 0.035, z - 0.035, 0.05, 0.07, 0.07, CORD, false);
  }
  // Stones round the embers.
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    b.rock(Math.cos(a) * 0.46, 0.05, Math.sin(a) * 0.36, b.random(0.09, 0.13), 0.09, b.random(0.08, 0.12), ['#77736b', '#6a665f', '#827d73'][i % 3], 0.2, 0);
  }
  b.drum(0, -0.05, 0, 0.38, 0.32, 0.08, '#2a2521', 12);
  const lit = rack.hung.length > 0 && shade < SHADES;
  for (let i = 0; i < 5; i++) b.posed([b.random(-0.12, 0.12), 0.06, b.random(-0.1, 0.1)], [0, i * 1.3, Math.PI / 2], () => b.limb([[0, -0.24, 0], [0, 0.24, 0]], [0.04, 0.03], '#2f2722', 6, 0.2));
  if (lit) for (let i = 0; i < 9; i++) b.blob(b.random(-0.2, 0.2), 0.07, b.random(-0.15, 0.15), 0.035, 0.025, i % 2 ? '#d9531e' : '#a8330f', 0.8);
  // The meat: each piece cut in two strips, folded over a rail.
  rack.hung.forEach((_, i) => {
    const { y, z } = RAILS[i % 2], x = (Math.floor(i / 2) + 0.5) / (RACK_HOLDS / 2) * (LONG - 0.3) - (LONG - 0.3) / 2;
    if (i >= rack.hung.length - (rack.fish ?? 0)) {
      // A fish, split and hung by its tail.
      const color = `#${RAW_FISH.clone().lerp(SMOKED_FISH, shade / SHADES).multiplyScalar(b.random(0.88, 1.1)).getHexString()}`, long = b.random(0.34, 0.42);
      const cut = (dy: number, half: number, t: number): [number, number, number][] => [[-half, -t], [half, -t], [half, t], [-half, t], [-half, -t]].map(([dx, dz]) => [x + dx, y + 0.07 - dy, z + dz]);
      b.loft([cut(0, 0.055, 0.004), cut(0.07, 0.014, 0.01), cut(long * 0.45, 0.05, 0.022), cut(long * 0.75, 0.056, 0.024), cut(long * 0.94, 0.034, 0.018), cut(long, 0.006, 0.006)], color, 0.12);
      return;
    }
    for (const dx of [-0.085, 0.085]) {
      const color = `#${RAW.clone().lerp(SMOKED, shade / SHADES).multiplyScalar(b.random(0.85, 1.12)).getHexString()}`;
      const w = b.random(0.05, 0.068), thin = 1 - 0.25 * shade / SHADES, front = b.random(0.3, 0.44), back = b.random(0.26, 0.4);
      for (const [side, long] of [[1, front], [-1, back]] as const) {
        const outline = (dy: number, half: number): [number, number, number][] => {
          const cy = y + 0.03 - dy, cz = z + side * (0.03 + dy * 0.03), t = 0.012 * thin;
          return [[x + dx - half, cy, cz - t], [x + dx + half, cy, cz - t], [x + dx + half, cy, cz + t], [x + dx - half, cy, cz + t], [x + dx - half, cy, cz - t]];
        };
        b.loft([outline(0, w), outline(long * 0.5, w * 0.95 * thin), outline(long * 0.9, w * 0.7 * thin), outline(long, 0.005)], color, 0.1);
      }
      b.box(x + dx, y + 0.02, z - 0.035, w * 2, 0.018, 0.07, color, false);
    }
  });
  return b.build().geometry;
}

interface Shown { look: string; mesh: THREE.Mesh; smoke: Smoke; tracks: THREE.Mesh | null; solid: string | null }
let made = 0; // for the ids of what you bump into

export class Racks {
  readonly group = new THREE.Group();
  private material = createModelMaterial(2.2, true);
  private shown = new Map<Rack, Shown>();

  constructor(private solids: Solids) {}

  // The finished rack a ray meets within its reach, if any.
  pick(ray: THREE.Raycaster): Rack | null {
    let nearest = ray.far, found: Rack | null = null;
    const box = new THREE.Box3(new THREE.Vector3(-LONG / 2 - 0.1, 0, -0.45), new THREE.Vector3(LONG / 2 + 0.1, HIGH, 0.45));
    for (const [rack, { mesh }] of this.shown) {
      if (rack.built < 1) continue;
      const local = ray.ray.clone().applyMatrix4(mesh.matrixWorld.clone().invert());
      const at = box.containsPoint(local.origin) ? local.origin : local.intersectBox(box, new THREE.Vector3());
      const d = at ? at.distanceTo(local.origin) : Infinity;
      if (d < nearest) { nearest = d; found = rack; }
    }
    return found;
  }

  // height is the ground's, in metres at a spot in metres; today the time in days.
  update(racks: Rack[], metresPerTile: number, height: (x: number, z: number) => number, clock: number, daylight: number, today: number) {
    for (const [rack, s] of this.shown) if (!racks.includes(rack)) { this.remove(s); this.shown.delete(rack); }
    for (const rack of racks) {
      const state = rackState(rack), shade = Math.min(SHADES, Math.floor(rack.days / SMOKE_DAYS * SHADES + 1e-6));
      const tracked = rack.raided !== undefined && today - rack.raided < TRACKS_LAST;
      const look = `${state === 'unfinished'}|${rack.hung.length}|${rack.fish ?? 0}|${shade}|${tracked}`, x = rack.x * metresPerTile, z = rack.y * metresPerTile;
      let s = this.shown.get(rack);
      if (!s || s.look !== look) {
        if (s) this.remove(s);
        const y = height(x, z), mesh = new THREE.Mesh(build(rack, shade), this.material), smoke = new Smoke(SMOKE_TALL);
        mesh.position.set(x, y, z);
        mesh.rotation.y = rack.heading;
        mesh.updateMatrixWorld();
        smoke.position.set(x, y + 0.2, z);
        let tracks: THREE.Mesh | null = null, solid: string | null = null;
        if (tracked) {
          tracks = new THREE.Mesh(raidTracks(x, z, height, rack.raider), this.material);
          tracks.position.set(x, y, z);
          this.group.add(tracks);
        }
        if (rack.built >= 1) {
          solid = `rack-${made++}`;
          const block = (lx: number, w: number, d: number, y1: number) => {
            const [dx, dz] = turn(lx, 0, rack.heading);
            return { x: x + dx, z: z + dz, rot: rack.heading, w, d, y0: y - 0.5, y1: y + y1 };
          };
          this.solids.add(solid, x, z, [block(0, LONG + 0.1, 0.6, HIGH)]);
        }
        this.group.add(mesh, smoke);
        this.shown.set(rack, s = { look, mesh, smoke, tracks, solid });
      }
      s.smoke.visible = state === 'smoking';
      if (s.smoke.visible) s.smoke.update(clock, daylight);
    }
  }

  clear() {
    for (const s of this.shown.values()) this.remove(s);
    this.shown.clear();
  }

  private remove({ mesh, smoke, tracks, solid }: Shown) {
    this.group.remove(mesh, smoke);
    mesh.geometry.dispose();
    for (const o of smoke.children) (o as THREE.Sprite).material.dispose();
    if (tracks) { this.group.remove(tracks); tracks.geometry.dispose(); }
    if (solid) this.solids.remove(solid);
  }
}
