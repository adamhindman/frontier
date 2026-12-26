// What every place built over water has, on top of village.ts: a lake with its
// bed and banks, decks and walkways to live on, and boats and ducks going about
// between them. The water's surface is at y = 0, and the near shore is at +z.

import * as THREE from 'three';
import { BirdMesh } from './birdModels';
import { createGroundMaterial, createWaterMaterial, snowUniform } from './environment';
import { CANOE_FLOOR, CANOE_SEAT, beam, floatLamp, canoe, type Home } from './homeShapes';
import { createModelObject } from './landmarkModels';
import { Builder, type Point } from './modelBuilder';
import type { Act } from './peopleMotion';
import type { Person } from './peopleModels';
import type { NationId } from './peoples';
import { turn } from './solids';
import { drawTree } from './trees';
import { TURF, Village, type Clock, type Who } from './village';
import { ashore, landAt, type Lake } from './villagePlan';

export type { Lake };

const DRIFT = ['#8d8478', '#7d7468', '#9a9184', '#857a68'], REED = ['#7f8f4a', '#8f9a52', '#a39a5c', '#6f8244'];
const SEAT = 0.5; // how far a grown sitter's feet are below what they sit on

// Something to walk on, sloping from y0 at its -z end to y1 at its +z end.
interface Deck { x: number; z: number; rot: number; w: number; d: number; y0: number; y1: number }

interface Boat { group: THREE.Group; crew: Person[]; course: THREE.CatmullRomCurve3 | null; long: number; at: number; speed: number; phase: number; freezes: boolean; gone?: boolean }
interface Ducks { drakes: BirdMesh; hens: BirdMesh; course: THREE.CatmullRomCurve3; long: number; many: number; freezes: boolean }

// Someone aboard, at (x, z) from the boat's middle, facing the bow unless told otherwise.
export interface Aboard extends Omit<Who, 'route'> { x?: number; z: number; facing?: number; act: Act }

const soft = THREE.MathUtils.smoothstep;
const loop = (points: [number, number][]) => new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');

export abstract class Waterside extends Village {
  readonly boats: Boat[] = [];
  private decks: Deck[] = [];
  private ducks: Ducks[] = [];

  constructor(material: THREE.Material, nation: NationId, private readonly lake: Lake, seed = '') { super(material, nation, seed); }

  // ── The lake ────────────────────────────────────────────────────────────────

  // How far a point is outside the water's edge, in metres, or inside for less than 0.
  protected ashore(x: number, z: number): number { return ashore(this.lake, x, z); }

  // Out in the world, the real lake or river's bed and banks.
  private land(x: number, z: number): number { return this.lay?.groundAt(x, z) ?? landAt(this.lake, x, z); }

  override groundAt(x: number, z: number): number {
    let y = this.land(x, z);
    for (const d of this.decks) {
      const [u, v] = turn(x - d.x, z - d.z, -d.rot);
      if (Math.abs(u) <= d.w / 2 + 1e-6 && Math.abs(v) <= d.d / 2 + 1e-6) y =Math.max(y, d.y0 + (d.y1 - d.y0) * (v / d.d + 0.5));
    }
    return y;
  }

  // The bed, the banks and the land about, worn to earth where `worn` (0 to 1)
  // says, and the water. Fine in the middle and coarser towards the horizon.
  protected country(worn: (x: number, z: number) => number) {
    if (this.lay) return; // the world has its own
    const lines = (near: number, step: number) => {
      const at: number[] = [];
      for (let v = 0; v < near; v += step) at.push(v);
      for (let v = near, s = step; v < 1500; s *= 1.22, v += s) at.push(v);
      return [...at.slice(1).reverse().map(v => -v), ...at];
    };
    const xs = lines(46, 0.8), zs = lines(64, 0.8), n = xs.length;
    const positions: number[] = [], colors: number[] = [], index: number[] = [];
    const c = new THREE.Color(), grass = new THREE.Color(TURF), sand = new THREE.Color('#b09a6c'), bed = new THREE.Color('#5d563f'), earth = new THREE.Color('#8a7350');
    zs.forEach((z, k) => xs.forEach((x, i) => {
      const d = this.ashore(x, z) + Math.sin(x * 1.7) * Math.sin(z * 1.3) * 0.4;
      positions.push(x, this.land(x, z), z);
      c.copy(bed).lerp(sand, soft(d, -3, 0.2)).lerp(grass, soft(d, 1.2, 3.8)).lerp(earth, d > 0.5 ? worn(x, z) : 0).toArray(colors, colors.length);
      if (i + 1 < n && k + 1 < zs.length) { const a = k * n + i; index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    this.group.add(new THREE.Mesh(g, createGroundMaterial()));

    const lake = this.lake, b = new Builder('far shore'), tree = (i: number, x: number, z: number, s: number) =>
      b.posed([x, this.land(x, z) - 0.2, z], [0, i, 0], () => drawTree(b, (['willow', 'oak', 'birch', 'willow'] as const)[i % 4], s));
    const water = lake.kind === 'river'
      ? new THREE.PlaneGeometry(3000, lake.width + 30).rotateX(-Math.PI / 2).translate(0, 0, lake.bank - lake.width / 2)
      : new THREE.PlaneGeometry(lake.rx * 2 + 30, lake.rz * 2 + 30).rotateX(-Math.PI / 2).translate(0, 0, lake.z);
    water.setAttribute('flow', new THREE.BufferAttribute(new Float32Array(water.getAttribute('position').count * 3), 3));
    water.setAttribute('ice', new THREE.BufferAttribute(new Float32Array(water.getAttribute('position').count).fill(lake.kind === 'river' ? -1 : 1), 1));
    this.group.add(new THREE.Mesh(water, createWaterMaterial()));

    // Trees along the far bank, or round the far side.
    if (lake.kind === 'river') for (let i = 0; i < 30; i++) tree(i, -140 + i * 9.5 + b.random(-3, 3), lake.bank - lake.width - b.random(5, 26), b.random(1.1, 1.9));
    else for (let i = 0; i < 34; i++) {
      const { z: mid, rx, rz } = lake, a = Math.PI * (0.32 + i / 33 * 1.36) + b.random(-0.03, 0.03), out = 1 + b.random(6, 30) / rz, s = b.random(1.1, 1.9);
      tree(i, Math.sin(a) * rx * out, mid + Math.cos(a) * rz * out, s);
    }
    this.put(b.build(), 0, 0, 0, false, 0);
  }

  // Reeds standing in the shallows about (x, z), wherever nothing's built.
  protected reeds(b: Builder, x: number, z: number, spread: number, count: number) {
    for (let i = 0; i < count; i++) {
      const px = x + b.random(-1, 1) * spread, pz = z + b.random(-1, 1) * spread * 0.6, low = this.land(px, pz);
      if (low > 0.1 || low < -1.5 || this.groundAt(px, pz) !== low) continue;
      const h = b.random(1.1, 2.1), lean = b.random(-0.2, 0.2);
      b.limb([[px, low, pz], [px + lean * 0.3, h * 0.6, pz], [px + lean, h, pz + lean * 0.5]], [0.025, 0.02, 0.004], REED[i % 4], 3);
      if (i % 4 === 0) b.limb([[px + lean, h - 0.05, pz + lean * 0.5], [px + lean * 1.1, h + 0.22, pz + lean * 0.5]], [0.035, 0.035], '#6b4a30', 5);
    }
  }

  // ── Decks ───────────────────────────────────────────────────────────────────

  protected override isDry(y: number): boolean { return y > 0.05; }

  // Makes a strip from (x0, z0) to (x1, z1) something to stand on. For looks, draw it too.
  protected deck(x0: number, z0: number, x1: number, z1: number, w: number, y0: number, y1 = y0) {
    const d = Math.hypot(x1 - x0, z1 - z0), rot = Math.atan2(x1 - x0, z1 - z0), steps = y0 === y1 ? 1 : Math.ceil(d / 0.4);
    this.decks.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, rot, w, d, y0, y1 });
    this.solids.add(`deck${this.decks.length}`, (x0 + x1) / 2, (z0 + z1) / 2, Array.from({ length: steps }, (_, i) => {
      const t = (i + 0.5) / steps, y = y0 + (y1 - y0) * t;
      return { x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, rot, w, d: d / steps, y0: y - 0.15, y1: y };
    }));
  }

  // Planks on posts along points. With `lamps`, some posts stand taller and carry one.
  protected walkway(b: Builder, points: [number, number][], w: number, y0 = 1, y1 = y0, lamps = false) {
    const long = points.slice(1).map(([x, z], i) => Math.hypot(x - points[i][0], z - points[i][1])), all = long.reduce((a, c) => a + c, 0);
    let gone = 0, posts = 0;
    for (let i = 0; i + 1 < points.length; i++) {
      const [ax, az] = points[i], [bx, bz] = points[i + 1], rot = Math.atan2(bx - ax, bz - az), bend = i + 2 < points.length ? w * 0.35 : 0, len = long[i] + bend;
      const y = (v: number) => y0 + (y1 - y0) * Math.min(1, (gone + v) / all);
      this.deck(ax, az, ax + Math.sin(rot) * len, az + Math.cos(rot) * len, w, y(0), y(len));
      b.posed([ax, 0, az], [0, rot, 0], () => {
        const n = Math.round(len / 0.29);
        for (let k = 0; k < n; k++) b.box(b.random(-0.06, 0.06), y((k + 0.5) / n * len) - 0.09 + b.random(0, 0.025), (k + 0.5) / n * len, w + b.random(-0.08, 0.14), 0.075, len / n * 0.9, DRIFT[Math.floor(b.random(0, 4))], false);
        for (const s of [1, -1]) beam(b, [s * w * 0.38, y(0) - 0.15, 0], [s * w * 0.38, y(len) - 0.15, len], 0.06, '#5d4c3a');
        const pairs = Math.max(1, Math.round(len / 2.8));
        for (let k = 0; k < pairs; k++) for (const s of [1, -1]) {
          const v = (k + 0.5) / pairs * len, lit = lamps && s === (k % 2 ? 1 : -1) && posts++ % 2 === 0, x = s * (w / 2 + 0.06), top = y(v) + (lit ? 2.1 : b.random() < 0.3 ? 0.55 : 0.06);
          b.limb([[x + b.random(-0.15, 0.15), -3.6, v], [x, 0.2, v], [x + b.random(-0.03, 0.03), top, v]], [0.12, 0.1, 0.075], DRIFT[k % 4], 7, 0.12);
          if (!lit) continue;
          beam(b, [x, top - 0.08, v], [x - s * 0.35, top + 0.06, v], 0.03, DRIFT[0]);
          beam(b, [x - s * 0.33, top + 0.05, v], [x - s * 0.33, top - 0.15, v], 0.01, '#c9bd9a', 3);
          floatLamp(b, x - s * 0.33, top - 0.29, v, 0.12);
          const [lx, lz] = turn(x - s * 0.33, v, rot);
          b.light([ax + lx, top - 0.3, az + lz], 2.2, '#ffb35a');
        }
      });
      gone += long[i];
    }
  }

  protected override house(home: Home, x: number, z: number, facing: number, mirror = false) {
    super.house(home, x, z, facing, mirror);
    if (!home.deck) return;
    const { z: mid, w, d, y } = home.deck, [ax, az] = turn(0, mid - d / 2, facing), [bx, bz] = turn(0, mid + d / 2, facing);
    this.deck(x + ax, z + az, x + bx, z + bz, w, y);
  }

  // Someone sitting on the edge of a deck, with their feet over the water.
  protected dangle(role: string, x: number, z: number, facing: number, who: Who = {}) {
    const y = this.groundAt(x, z), p = this.add(role, x + Math.sin(facing) * 0.12, z + Math.cos(facing) * 0.12, facing, 'sit', who);
    p.position.y = y - SEAT * p.who.height;
  }

  // ── Boats and ducks ─────────────────────────────────────────────────────────

  // A boat and whoever's in it, tied up at (x, z), or going round a course of
  // points. `start` is how far round it begins, 0 to 1, and `load` draws its cargo.
  protected boat({ long = 5.4, hex, trim = '#eadfc0', x = 0, z = 0, facing = 0, course, start = 0, speed = 1, crew = [], load }: {
    long?: number; hex: string; trim?: string; x?: number; z?: number; facing?: number; course?: [number, number][]; start?: number; speed?: number; crew?: Aboard[]; load?: (b: Builder) => void;
  }) {
    const b = new Builder(`boat-${this.boats.length}-${hex}`), group = new THREE.Group();
    canoe(b, 0, 0, long, hex, trim);
    load?.(b);
    group.add(createModelObject(b.build(), this.material));
    group.position.set(x, 0, z);
    group.rotation.y = facing;
    const people = crew.map(({ x = 0, z, facing = 0, act, ...who }) => {
      const p = this.someone(act, who);
      p.position.set(x, act === 'sit' ? CANOE_SEAT - SEAT * p.who.height : CANOE_FLOOR, z);
      p.rotation.y = facing;
      group.add(p);
      return p;
    });
    this.group.add(group);
    const path = course ? loop(course) : null, all = path?.getLength() ?? 1;
    this.boats.push({ group, crew: people, course: path, long: all, at: start * all, speed, phase: this.rand() * 9, freezes: this.freezes(course ?? [[x, z]]) });
  }

  // Whether the water freezes in winter anywhere on a course.
  private freezes(points: [number, number][]): boolean {
    return points.some(([x, z]) => this.lay ? this.lay.freezes(x, z) : this.lake.kind !== 'river');
  }

  // Ducks paddling round a course, in ones and twos.
  protected flock(points: [number, number][], many: number) {
    const drakes = new BirdMesh('drake', many), hens = new BirdMesh('hen', many), course = loop(points);
    this.group.add(drakes, hens);
    this.ducks.push({ drakes, hens, course, long: course.getLength(), many, freezes: this.freezes(points) });
  }

  override update(dt: number, time: number, daylight: number, eye: THREE.Vector3 | null, clock: Clock | null = null) {
    super.update(dt, time, daylight, eye, clock);
    const winter = snowUniform.value > 0.5; // boats on a frozen lake lie where they are, with nobody aboard
    for (const o of this.boats) {
      const { group, phase } = o, stuck = winter && o.freezes;
      if (clock && o.crew.length) { o.gone = this.goneIn(!!o.gone, clock.hour, group.position, eye); group.visible = !o.gone; }
      if (o.gone) continue;
      for (const p of o.crew) p.visible = !stuck;
      if (o.course) {
        if (!stuck) o.at +=o.speed * (1 + Math.sin(time * 1.85 + phase) * 0.25) * dt; // a little surge with each push
        const u = ((o.at / o.long) % 1 + 1) % 1, p = o.course.getPointAt(u), t = o.course.getTangentAt(u);
        group.position.set(p.x, 0, p.z);
        group.rotation.y = Math.atan2(t.x, t.z);
      }
      if (stuck) { group.position.y = 0; group.rotation.z = 0; continue; }
      group.position.y = Math.sin(time * 1.1 + phase) * 0.025;
      group.rotation.z = Math.sin(time * 0.9 + phase * 2) * 0.018;
      for (const p of o.crew) {
        const [cx, cz] = turn(p.position.x, p.position.z, group.rotation.y);
        this.notice(p, group.position.x + cx, p.position.y, group.position.z + cz, group.rotation.y + p.rotation.y, eye);
        p.update(dt);
      }
    }
    for (const { drakes, hens, course, long, many, freezes } of this.ducks) {
      drakes.visible = hens.visible = !(winter && freezes); // gone to find open water
      if (!drakes.visible) continue;
      let d = 0, h = 0;
      for (let i = 0; i < many; i++) {
        const u = ((time * 0.22 + i * 1.1 + Math.sin(time * 0.13 + i * 2.1) * 0.8) / long + Math.floor(i / 2) * 0.29) % 1;
        const p = course.getPointAt(u), t = course.getTangentAt(u), aside = Math.sin(i * 5.3 + time * 0.07) * 0.5, heading = Math.atan2(t.x, t.z) + Math.sin(time * 0.4 + i) * 0.25;
        const at: Point = [p.x + t.z * aside, Math.sin(time * 1.6 + i) * 0.01, p.z - t.x * aside];
        if (i % 2) hens.place(h++, ...at, heading, 0, 0, 0, 1); else drakes.place(d++, ...at, heading, 0, 0, 0, 1);
      }
      drakes.count = d; hens.count = h;
    }
  }
}
