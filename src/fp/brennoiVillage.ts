// A Brennoi village, for village.html. Their forebears were soldiers of both
// the armies that met when the empire fell, who hung up their arms in the trees
// the night before the battle and walked into the forest together. There are
// many such villages, and each is built round a great oak of its own, hung with
// arms handed down from the war, to stand for that night. It can't be seen from
// outside: the way in is through a fallen trunk, and turf roofs look like the
// forest floor. What arms can be spared are melted into bells, rung so that
// anyone still on the way home from the war can find a village. The way in is
// from +z. Laid out by hand for now.

import * as THREE from 'three';
import { beam, buildHome, jar, roof } from './homeShapes';
import { buildHumbleHome, hearth, type Variation } from './humbleHomes';
import { Builder, type Point } from './modelBuilder';
import { turn } from './solids';
import { fromPath } from './village';
import { bell, blanket, charcoalMound, helmet, helmetLamp, logHive, peltRack, shield, type Army } from './villageProps';
import { Woodland, bough } from './woodland';

const LOG = ['#6b4f36', '#5f4630', '#755a3e'], BARK = '#5f4a35', DARK = '#3f2f22', CARVED = '#a0713f', PALE = '#c69a63', IRON = '#34302d', ROPE = '#c9b98f', GREY = '#857a68';
const REACH = 64;                                     // metres the forest goes out to
const OAK = { x: 7, z: -6 }, FIRE = { x: 1, z: 7 };
const STAIR = { from: 1, step: 0.21, treads: 24, rise: 0.3 }, LOFT = { y: 7.4, from: 5.93, to: 8.3 }; // round the oak: angles from +z, towards +x
const ENGINE = { x: -8.5, z: 1.5, facing: 0.9 };      // the siege engine the great bell hangs from
const TRUNK = { x: 3, z0: 29, z1: 39, y: 1.1, r: 1.6 }; // the fallen one you come in through
const CHIEF = { x: -7, z: -21, facing: 0.2 }, FOUNDRY = { x: 12, z: 11 }, CARVER = { x: 10, z: -15.5 }, BEES = { x: -33, z: -1 }, MOUND = { x: 34, z: 12 };

const HOUSES: { x: number; z: number; facing: number; plan: Variation; mirror?: boolean; sitter?: boolean }[] = [
  { x: -19, z: -8.5, facing: 1.09, plan: { army: 'riders', bloom: '#d9c9ea' } },
  { x: -22.5, z: 6, facing: 1.65, plan: { seed: 'b', hives: false, turf: ['#6f7f3c', '#7d8a45', '#647538', '#8a8f4c'] }, sitter: true },
  { x: -16.5, z: 19.5, facing: 2.36, plan: { seed: 'c', army: 'riders', bloom: '#e8b14a', hives: false }, mirror: true },
  { x: 19, z: 20, facing: -2.3, plan: { seed: 'd', bloom: '#e8e4d6' }, sitter: true },
  { x: 24.5, z: 4, facing: -1.6, plan: { seed: 'e', army: 'riders', turf: ['#5b7540', '#527040', '#688048', '#4b6638'], bloom: '#d98a94', hives: false }, mirror: true },
  { x: 21.5, z: -12.5, facing: -0.96, plan: { seed: 'f', bloom: '#e8b14a' } },
  { x: 8.5, z: -25.5, facing: -0.2, plan: { seed: 'g', army: 'riders', turf: ['#6f7f3c', '#5f7a38', '#7a8a48'] }, mirror: true, sitter: true },
];

// A step from each door, and the ways trodden between everything.
const doors = HOUSES.map(({ x, z, facing }) => { const [dx, dz] = turn(0, 5.2, facing); return { x: x + dx, z: z + dz }; });
const PATHS = [
  [{ x: 2, z: 74 }, { x: 4, z: 50 }, { x: 3, z: 40 }, { x: 3, z: 28 }, { x: 2, z: 15 }, FIRE],
  [FIRE, { x: -2.5, z: -1 }, { x: -4.5, z: -9 }, { x: -5.6, z: -14 }],
  [{ x: -4.5, z: -9 }, doors[0], { x: -16, z: -2 }, { x: -24, z: -1 }, BEES],
  [FIRE, { x: -8, z: 9.5 }, doors[1]], [{ x: -8, z: 9.5 }, doors[2]],
  [FIRE, { x: 5, z: 15 }, doors[3]], [FIRE, { x: 10, z: 4 }, doors[4], { x: 24, z: 11.5 }, MOUND],
  [doors[4], doors[5], { x: 12, z: -18.4 }, doors[6], { x: 1, z: -15.5 }, { x: -4.5, z: -9 }],
];

// The old oak's girth at each height.
const GIRTH: [number, number][] = [[-0.6, 3.3], [0.4, 2.55], [1.8, 2.1], [5, 1.92], [8.5, 1.85], [11.5, 1.45]];
const girth = (y: number) => { const i = Math.max(1, GIRTH.findIndex(([h]) => h >= y)), [a, ra] = GIRTH[i - 1], [c, rc] = GIRTH[i]; return ra + (rc - ra) * (y - a) / (c - a); };
const round = (a: number, r: number) => [OAK.x + Math.sin(a) * r, OAK.z + Math.cos(a) * r] as const;

export class BrennoiVillage extends Woodland {
  constructor(material: THREE.Material) {
    super(material, 'brennoi');
    this.floor();
    this.house(buildHome('brennoi'), CHIEF.x, CHIEF.z, CHIEF.facing);
    for (const { x, z, facing, plan, mirror = false, sitter } of HOUSES) {
      const home = buildHumbleHome('brennoi', plan);
      this.house(home, x, z, facing, mirror);
      if (sitter) this.sitOutside(home, x, z, facing, mirror, { woman: x < 0 });
    }
    this.oak();
    this.engine();
    this.furnish();
    this.wood(REACH, (x, z) => this.cleared(x, z));
    this.thicket(44, 32, -2, (x, z) => Math.abs(x - TRUNK.x) < 3.6 && z > 0);
    this.thicket(59, 59, 0, (x, z) => fromPath(x, z, PATHS[0]) < 4);
    this.settle();
  }

  // Where no tree grows.
  private cleared(x: number, z: number) {
    const near = (p: { x: number; z: number }, r: number) => Math.hypot(x - p.x, z - p.z) < r;
    return near(FIRE, 14) || near(OAK, 10.5) || near(ENGINE, 8) || near(CHIEF, 9) || near(FOUNDRY, 7) || near(CARVER, 6) || near(BEES, 7.5) || near(MOUND, 7)
      || near({ x: 7.5, z: 22.5 }, 3.8) || near({ x: -5, z: 21.5 }, 4) || HOUSES.some(h => near(h, 6.4))
      || (Math.abs(x - TRUNK.x) < 4.6 && z > TRUNK.z0 - 4 && z < TRUNK.z1 + 6) || PATHS.some(p => fromPath(x, z, p) < 2.3);
  }

  // Leaf litter under the trees, grass in the glade, and bare earth where they walk.
  private floor() {
    const soft = THREE.MathUtils.smoothstep;
    this.turf(-72, -72, 72, 76, 0.03, 0.62, (x, z) => {
      const rough = Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 1.1 - x * 0.4) * 0.6 + Math.sin(x * 3.1) * Math.sin(z * 2.7) * 0.3;
      const path = 1 - soft(Math.min(...PATHS.map(p => fromPath(x, z, p))) + rough * 0.5, 0.5, 1.8);
      const trodden = Math.max(...([[FIRE, 5.5], [OAK, 5], [FOUNDRY, 4.5], [MOUND, 5], [CARVER, 4]] as const).map(([p, r]) => 1 - soft(Math.hypot(x - p.x, z - p.z) + rough, r * 0.5, r)));
      const litter = soft(Math.hypot(x, z + 1) + rough * 4, 15, 27) * 0.5 + 0.1 * rough;
      return Math.min(0.95, Math.max(path * 0.9, trodden * 0.85, litter, 0)) * soft(Math.min(72 - Math.abs(x), 72 + z, 76 - z), 0, 9);
    });
  }

  // ── The village's oak, hung with the arms of both armies ─────────────────────

  private oak() {
    const b = new Builder('brennoi-oak'), LEAVES = ['#567a35', '#64893e', '#4d7030', '#6f9145'];
    b.posed([OAK.x, 0, OAK.z], [0, 0, 0], () => {
      b.limb(GIRTH.map(([y, r]): Point => [Math.sin(y * 0.4) * 0.12, y, 0]), GIRTH.map(g => g[1]), BARK, 16, 0.1);
      for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; const low = (i * 7 % 11) * 0.22; bough(b, [0.2, 2 + low, 5 + low, 9].map((y): Point => { const t = a + Math.sin(y * 0.6 + i) * 0.07, r = girth(y); return [Math.sin(t) * r, y, Math.cos(t) * r]; }), [0.17, 0.13, 0.12, 0.1], i % 2 ? '#54412e' : '#69533c', 4); } // its furrowed bark
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * Math.PI * 2 + b.random(-0.15, 0.15), out = b.random(4.2, 5.8);
        bough(b, [[2.0, 0.75], [2.9, 0.32], [out * 0.8, 0.08], [out, -0.25]].map(([r, y]): Point => [Math.sin(a + r * 0.04) * r, y, Math.cos(a + r * 0.04) * r]), [0.75, 0.46, 0.27, 0.1], BARK, 7);
      }
      const crown = (x: number, y: number, z: number, r: number, h: number) => b.add(new THREE.IcosahedronGeometry(1, 1).rotateY(x + z).scale(r, h, r).translate(x, y, z), LEAVES[Math.floor(b.random(0, 4))], 0.16);
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + i / 9 * Math.PI * 2, out = i ? b.random(6.2, 8) : 8.6, up = i ? b.random(12.8, 14.5) : 11.4, [s, c] = [Math.sin(a), Math.cos(a)];
        bough(b, [[s, 9.4 + (i % 3) * 0.7, c], [s * out * 0.5, (9.4 + up) / 2 + 0.5, c * out * 0.5], [s * out, up, c * out]], [0.75, 0.48, 0.24], BARK, 7);
        crown(s * (out + 1.4), up + 1.3, c * (out + 1.4), b.random(2.9, 3.6), b.random(1.9, 2.4));
        crown(Math.sin(a + 0.35) * out * 0.75, up + 3, Math.cos(a + 0.35) * out * 0.75, b.random(3, 3.8), 2.4);
      }
      for (let i = 0; i < 5; i++) crown(Math.sin(i * 1.26) * 3, 18.6 + (i % 2), Math.cos(i * 1.26) * 3, 3.7, 2.8);
      crown(0, 20.6, 0, 3.4, 2.3);
    });
    b.solid.push({ x: OAK.x, z: OAK.z, w: 4.2, d: 4.2, round: true, y0: -1, y1: 12 });

    // The shields, reaching up round it above the stair, with swords between.
    const on = (a: number, y: number, out = 0.2): Point => { const [x, z] = round(a, girth(y) + out); return [x, y, z]; };
    const arms: [number, number, Army, number][] = [
      [-0.28, 2.3, 'empire', 1.1], [0.28, 2.0, 'riders', 1.05], [0.75, 2.5, 'empire', 0.95], [0.0, 3.6, 'riders', 1.05], [0.55, 3.7, 'empire', 1.1], [-0.5, 3.6, 'riders', 0.95], [0.28, 4.85, 'empire', 0.95], [0.85, 4.8, 'riders', 0.95],
      [-0.25, 4.95, 'empire', 0.9], [1.3, 3.6, 'empire', 1], [1.9, 4.6, 'riders', 1.1], [2.5, 5.3, 'empire', 1.05], [3.1, 6.2, 'riders', 1], [3.75, 7, 'empire', 1], [4.4, 7.9, 'riders', 1], [5, 8.7, 'empire', 0.9],
    ];
    for (const [a, y, army, s] of arms) shield(b, on(a, y), a, army, s, b.random(-0.25, 0.25));
    for (const [a, y] of [[-0.66, 2.6], [0.52, 2.6], [1.07, 3.4], [2.2, 6.4], [-0.02, 2.4]]) b.posed(on(a, y, 0.2), [0, a, b.random(-0.2, 0.2)], () => {
      b.box(0, -0.75, 0, 0.07, 0.8, 0.02, '#8d8f8c', false).box(0, 0.05, 0, 0.3, 0.05, 0.05, '#b39a5e', false).limb([[0, 0.1, 0], [0, 0.28, 0]], [0.022, 0.026], DARK, 5);
    });

    // A stair of split logs wound round it, with a rope to hold.
    const rail: Point[] = [];
    for (let i = 0; i < STAIR.treads; i++) {
      const a = STAIR.from + i * STAIR.step, y = 0.3 + i * STAIR.rise, [x, z] = round(a, 2.65), rot = a - Math.PI / 2;
      b.posed([x, y, z], [0, rot, 0], () => {
        b.box(0, -0.12, 0, 1.75, 0.12, 0.6, i % 3 ? '#8b6a48' : '#7a5a3c', false);
        beam(b, [-0.75, -0.75, 0], [0.5, -0.1, 0], 0.06, DARK);
      });
      b.solid.push({ x, z, w: 1.75, d: 0.76, rot, y0: y - 0.15, y1: y });
      const [px, pz] = round(a, 3.45);
      if (i % 3 === 0 || i === STAIR.treads - 1) { b.limb([[px, y - 0.1, pz], [px, y + 1, pz]], [0.045, 0.035], LOG[2], 5); rail.push([px, y + 0.95, pz]); }
    }
    for (let i = 0; i + 1 < rail.length; i++) { const p = rail[i], q = rail[i + 1], m = p.map((v, k) => (v + q[k]) / 2 - (k === 1 ? 0.12 : 0)) as Point; beam(b, p, m, 0.022, ROPE, 4); beam(b, m, q, 0.022, ROPE, 4); }

    // And the watch's loft at the top, hung with bells.
    const { y, from, to } = LOFT, n = Math.round((to - from) / 0.1);
    for (let i = 0; i <= n; i++) { const a = from + (to - from) * i / n, [x, z] = round(a, 3.2); b.posed([x, y, z], [0, a - Math.PI / 2, 0], () => b.box(0, -0.1 + b.random(0, 0.02), 0, 3 + b.random(-0.1, 0.1), 0.1, 0.45, i % 3 ? '#8b6a48' : '#7a5a3c', false)); }
    for (let a = from; a < to; a += 0.3) { const [x, z] = round(a + 0.15, 3.2); b.solid.push({ x, z, w: 3, d: 1.42, rot: a + 0.15 - Math.PI / 2, y0: y - 0.2, y1: y }); }
    const posts = Array.from({ length: 7 }, (_, i) => from + 0.08 + (to - from - 0.1) * i / 6);
    posts.forEach((a, i) => {
      const [x, z] = round(a, 4.55), [ix, iz] = round(a, 1.9);
      beam(b, [ix, y - 1.9, iz], [x, y - 0.1, z], 0.1, LOG[1]);
      b.limb([[x, y - 0.2, z], [x, y + 1.05, z]], [0.06, 0.05], LOG[0], 6);
      if (i === posts.length - 1) return;
      const [qx, qz] = round(posts[i + 1], 4.55);
      for (const h of [0.5, 1]) beam(b, [x, y + h, z], [qx, y + h, qz], 0.04, LOG[2]);
      const mid = (a + posts[i + 1]) / 2, [mx, mz] = round(mid, 4.45);
      b.solid.push({ x: mx, z: mz, w: 0.15, d: 1.8, rot: mid - Math.PI / 2, y0: y - 0.1, y1: y + 1 });
      bell(b, (x + qx) / 2, y - 0.1, (z + qz) / 2, 0.3 + (i % 2) * 0.35, 0.13 + (i % 3) * 0.03);
    });
    const [ex, ez] = round(to + 0.02, 3.2), [ox, oz] = round(to, 1.9), [qx, qz] = round(to, 4.55);
    for (const h of [0.5, 1]) beam(b, [ox, y + h, oz], [qx, y + h, qz], 0.04, LOG[2]);
    b.solid.push({ x: ex, z: ez, w: 3, d: 0.12, rot: to - Math.PI / 2, y0: y - 0.1, y1: y + 1 });
    this.put(b.build(), 0, 0, 0);
    this.swing([OAK.x - 7, 10.5, OAK.z], 9.8, 0.15, { child: true, woman: true });
  }

  // ── The great bell ──────────────────────────────────────────────────────────
  // The armies left siege engines rotting all over the country. Those that can
  // be dragged into the trees make good bell-frames, and it's a fitting end for one.
  private engine() {
    const b = new Builder('brennoi-engine'), OLD = GREY, AXLE = 5.2, tip: Point = [0, 10.6, 4.6], heel: Point = [0, 3.5, -1.45];
    for (const s of [1, -1]) {
      b.box(s * 1.5, 0, 0, 0.4, 0.42, 7.4, OLD, false);
      for (const t of [1, -1]) beam(b, [s * 1.5, 0.3, t * 2.5], [s * 1.5, AXLE + 0.25, t * 0.05], 0.17, OLD, 6);
      beam(b, [s * 1.5, 2.5, -1.4], [s * 1.5, 2.5, 1.4], 0.11, '#746a59', 5);
      beam(b, [s * 2.6, 0.25, 0], [s * 1.55, 3.4, 0], 0.11, '#746a59', 5);
      for (const z of [-2.7, 2.7]) b.posed([s * 1.95, 0.62, z], [0, 0, Math.PI / 2], () => b.drum(0, -0.11, 0, 0.72, 0.72, 0.22, '#746a59', 14).drum(0, -0.15, 0, 0.66, 0.66, 0.3, OLD, 14).drum(0, -0.22, 0, 0.17, 0.17, 0.44, IRON, 8));
    }
    for (const z of [-3.3, -1.2, 1.2, 3.3]) b.box(0, 0.15, z, 3.4, 0.28, 0.32, '#746a59', false);
    beam(b, [-1.85, AXLE, 0], [1.85, AXLE, 0], 0.16, IRON, 8);
    beam(b, heel, [0, AXLE, 0], 0.3, OLD, 7); bough(b, [[0, AXLE - 0.3, -0.25], [0, (AXLE + tip[1]) / 2, 2.2], tip], [0.28, 0.21, 0.14], OLD, 7);
    for (const t of [0.15, 0.3, 0.6, 0.8, 0.97]) b.rock(0, AXLE + (tip[1] - AXLE) * t, tip[2] * t, 0.27 - t * 0.1, 0.12, 0.27 - t * 0.1, ROPE, 0.05, 1);
    // Its counterweight, full of stones, and now of flowers.
    b.box(0, 1.5, -1.5, 1.9, 1.5, 1.3, '#746a59', false);
    for (const x of [-0.75, 0.75]) b.box(x, 1.45, -1.5, 0.12, 1.65, 1.4, IRON, false);
    for (const s of [1, -1]) beam(b, [s * 0.8, 2.9, -1.5], [s * 0.1, 3.6, -1.45], 0.06, IRON);
    for (let i = 0; i < 16; i++) { const x = b.random(-0.85, 0.85), z = -1.5 + b.random(-0.55, 0.55); b.blob(x, 3.02, z, 0.26, 0.2, i % 3 ? '#5f7a38' : '#6d8540'); if (i % 2) b.rock(x, 3.28, z, 0.07, 0.06, 0.07, ['#e8b14a', '#d98a94', '#e8e4d6'][i % 3], 0, 0); }
    for (let i = 0; i < 8; i++) b.limb([[-0.9 + i * 0.26, 3, -0.82], [-0.9 + i * 0.26, 2.2 - (i % 3) * 0.3, -0.78]], [0.05, 0.015], '#5f7a38', 4); // trailing down it
    for (const [x, z] of [[1.5, 1.8], [-1.5, -0.6], [1.5, -2.6], [-1.5, 2.9]]) b.blob(x, 0.42, z, 0.4, 0.1, '#5c7036');
    this.toadstools(b, 1.9, 1.2);
    b.wall(0, 0, 4, 7.4, 4.4);
    this.put(b.build(), ENGINE.x, ENGINE.z, ENGINE.facing);

    const [tx, tz] = turn(tip[0], tip[2], ENGINE.facing), at: Point = [ENGINE.x + tx, tip[1], ENGINE.z + tz];
    this.hang(b => {
      const top = -4.6, r = 0.62, BRONZE = '#94803f';
      for (let i = 0; i < 15; i++) b.posed([0, top + 0.1 + i * 0.3, 0], [0, i % 2 * Math.PI / 2, 0], () => b.add(new THREE.TorusGeometry(0.075, 0.022, 4, 8).scale(1, 2.1, 1), IRON, 0.1));
      b.limb([[0, top - 1.35, 0], [0, top - 1.2, 0], [0, top - 0.75, 0], [0, top - 0.25, 0], [0, top - 0.05, 0], [0, top, 0]], [r * 1.16, r, r * 0.74, r * 0.62, r * 0.42, 0.1], BRONZE, 16);
      for (const y of [-1.18, -0.42]) b.drum(0, top + y, 0, r * (y < -1 ? 1.02 : 0.69), r * (y < -1 ? 1 : 0.68), 0.05, '#b59e58', 16);
      b.limb([[0, top - 1.5, 0], [0, top - 0.6, 0]], [0.12, 0.05], IRON, 7);
      beam(b, [0, top - 1.45, 0], [0, -tip[1] + 1.15, 0], 0.02, ROPE, 4); b.rock(0, -tip[1] + 1.15, 0, 0.05, 0.1, 0.05, '#96382c', 0, 0);
    }, at, 9, 0.02, ENGINE.facing);
  }

  // ── What's round about ──────────────────────────────────────────────────────

  private get seats() { return [0.7, 1.75, 2.75, -0.75, -1.7, -2.7]; } // round the fire, as angles from +z

  private furnish() {
    const b = new Builder('brennoi-village');
    this.fallen(b);

    // The common fire: a cauldron on a tripod, and split logs to sit on.
    const { x: fx, z: fz } = FIRE;
    hearth(b, fx, fz); hearth(b, fx + 0.6, fz + 0.2);
    for (let i = 0; i < 3; i++) { const a = i * 2.09 + 0.5; beam(b, [fx + Math.sin(a) * 1.15, 0, fz + Math.cos(a) * 1.15], [fx - Math.sin(a) * 0.1, 2.35, fz - Math.cos(a) * 0.1], 0.05, LOG[1]); }
    beam(b, [fx, 2.2, fz], [fx, 1.15, fz], 0.014, IRON, 3);
    b.limb([[fx, 0.65, fz], [fx, 0.8, fz], [fx, 1.12, fz]], [0.18, 0.38, 0.33], IRON, 11, 0, { cap: 0 });
    for (const a of this.seats) {
      const x = fx + Math.sin(a) * 3.3, z = fz + Math.cos(a) * 3.3;
      b.posed([x, 0.27, z], [0, a, 0], () => b.posed([0, 0, 0], [0, 0, Math.PI / 2], () => b.drum(0, -0.95, 0, 0.25, 0.24, 1.9, LOG[0], 9)).box(0, 0.16, -0.02, 1.85, 0.05, 0.34, PALE, false));
      b.solid.push({ x, z, w: 1.9, d: 0.5, rot: a, y0: -1, y1: 0.5 });
    }
    for (const [x, z] of [[4.2, 10.6], [5.0, 10.2]]) { b.drum(x, 0, z, 0.3, 0.3, 0.8, '#8b6a48', 10); for (const y of [0.12, 0.6]) b.drum(x, y, z, 0.315, 0.315, 0.06, IRON, 10); b.wall(x, z, 0.5, 0.5, 0.8); } // mead

    // Helmets for lamps, along the ways.
    ([[0.4, 24, 'empire'], [5.4, 17.5, 'riders'], [-5.6, 12.4, 'empire'], [-1.1, -9.8, 'riders'], [13.4, 1.4, 'empire'], [-11, -8.6, 'empire'], [13.2, -12, 'riders'], [26.5, 14, 'riders'], [-25.6, 0.8, 'riders']] as const).forEach(([x, z, army], i) => {
      const s = i % 2 ? 1 : -1;
      b.limb([[x, -0.4, z], [x + s * 0.05, 1.5, z], [x - s * 0.04, 2.45, z]], [0.08, 0.065, 0.05], LOG[i % 3], 6, 0.1);
      beam(b, [x - s * 0.04, 2.35, z], [x + s * 0.5, 2.55, z], 0.035, LOG[1]);
      helmetLamp(b, x + s * 0.45, 2.52, z, army);
      b.wall(x, z, 0.15, 0.15, 2.4);
    });
    // Bells strung across between the trees and posts.
    for (const [p, q] of [[[-1.6, 4.1, 26.5], [7.6, 4.4, 26.8]], [[-11.5, 3.7, -13.5], [-1.5, 3.9, -12.4]], [[-25.5, 3.8, -5], [-26.5, 3.8, 2.6]]] as [Point, Point][]) {
      const at = (t: number): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - Math.sin(t * Math.PI) * 0.55, p[2] + (q[2] - p[2]) * t];
      for (const e of [p, q]) { b.limb([[e[0], -0.5, e[2]], [e[0], e[1] + 0.25, e[2]]], [0.13, 0.09], LOG[0], 7, 0.08); b.wall(e[0], e[2], 0.25, 0.25, 4); }
      for (let i = 0; i < 12; i++) beam(b, at(i / 12), at((i + 1) / 12), 0.015, ROPE, 4);
      for (let i = 1; i < 10; i++) bell(b, ...at(i / 10), 0.12 + (i * 7 % 4) * 0.12, 0.08 + (i * 5 % 4) * 0.025);
    }

    blanket(b, 7.6, 22.6, ['#4c5a34', '#c9b98f']);
    peltRack(b, -5.2, 21);
    this.foundry(b);
    this.carving(b);

    // The bee-yard, in its own gap in the trees.
    for (const [dx, dz, s] of this.hives) logHive(b, BEES.x + dx, BEES.z + dz, s);
    b.box(BEES.x + 2.6, 0.6, BEES.z + 4, 1.7, 0.1, 0.8, '#8b6a48');
    for (const s of [1, -1]) b.box(BEES.x + 2.6 + s * 0.65, 0, BEES.z + 4, 0.12, 0.6, 0.6, LOG[1], false);
    jar(b, BEES.x + 2.1, 0.7, BEES.z + 4, 0.5, '#c98a5c'); jar(b, BEES.x + 2.5, 0.7, BEES.z + 3.9, 0.42, '#b86b45');
    b.box(BEES.x + 3, 0.7, BEES.z + 4, 0.42, 0.12, 0.3, '#e0a93f', false);
    for (let i = 0; i < 70; i++) { const a = b.random(0, 6.28), r = b.random(1.5, 6.5), x = BEES.x + Math.cos(a) * r, z = BEES.z + Math.sin(a) * r, h = b.random(0.2, 0.45); b.limb([[x, 0, z], [x, h, z]], [0.015, 0.008], '#5f7a38', 3).rock(x, h, z, 0.06, 0.05, 0.06, ['#e8b14a', '#d9c9ea', '#e8e4d6', '#d98a94'][i % 4], 0, 0); }

    // The charcoal burners: one mound alight, and the next stacked ready.
    charcoalMound(b, MOUND.x, MOUND.z, 2.3);
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, r = i % 2 ? 1.25 : 0.95; beam(b, [MOUND.x - 1 + Math.sin(a) * r, 0, MOUND.z + 5 + Math.cos(a) * r], [MOUND.x - 1 + Math.sin(a) * 0.2, 1.75, MOUND.z + 5 + Math.cos(a) * 0.2], 0.085, LOG[i % 3], 6); }
    b.wall(MOUND.x - 1, MOUND.z + 5, 2, 2, 1.5);
    for (let i = 0; i < 22; i++) { const r = b.random(0, 0.9); b.rock(MOUND.x - 1.5 + Math.cos(i * 2.4) * r, 0.28 * (1 - r), MOUND.z - 4.2 + Math.sin(i * 2.4) * r, 0.2, 0.15, 0.18, '#26221e', 0.3, 0); }
    beam(b, [MOUND.x - 3, 0.02, MOUND.z - 3], [MOUND.x - 2.2, 1.6, MOUND.z - 1.4], 0.025, LOG[2]);
    this.put(b.build(), 0, 0, 0);

    this.hum(this.hives.map(([dx, dz, s]): Point => [BEES.x + dx, 0.6 * s, BEES.z + dz + 0.3]));
    this.smokeAt(fx, 1.4, fz, 18);
    this.smokeAt(MOUND.x, 2, MOUND.z, 11);
    this.smokeAt(FOUNDRY.x + 0.9, 3.4, FOUNDRY.z + 0.4, 9);
  }

  private get hives(): [number, number, number][] { return [[-4, -2.4, 1], [-2.4, -3.1, 1.1], [-0.7, -3.4, 0.95], [1, -3.2, 1.05], [-4.3, 0.2, 1.05], [-2.6, -0.5, 0.95], [-0.9, -0.8, 1.1], [0.7, -0.9, 1]]; }

  // The trunk you come in through: hollow, mossy, and wider than a cart.
  private fallen(b: Builder) {
    const { x, z0, z1, y, r } = TRUNK, n = 18, outer = 2.05;
    const shell = (radius: number, rough: number) => Array.from({ length: 9 }, (_, i) => {
      const z = z0 + (z1 - z0) * i / 8, ring = Array.from({ length: n }, (_, k): Point => { const a = k / n * Math.PI * 2, q = radius * (1 + Math.sin(k * 2.3) * rough + Math.sin(k * 1.1 + i * 0.5) * rough); return [x + Math.sin(a) * q, y + Math.cos(a) * q, z + (i === 0 ? Math.sin(k * 1.9) * 0.4 : 0)]; });
      return [...ring, ring[0]];
    });
    const out = shell(outer, 0.035), inside = shell(r, 0.02);
    b.loft(out, BARK, 0.2).loft(inside, '#7a5f44', 0.16);
    b.loft([out[0], inside[0]], PALE, 0.12).loft([out[8], inside[8]], '#8b6a48', 0.12);
    for (let i = 0; i < 24; i++) { const a = b.random(-0.9, 0.9), z = b.random(z0 + 0.4, z1 - 0.4); b.posed([x + Math.sin(a) * outer * 1.02, y + Math.cos(a) * outer * 1.02, z], [0, 0, -a], () => b.blob(0, 0, 0, b.random(0.4, 0.8), 0.12, i % 3 ? '#5c7036' : '#6d8540')); }
    for (const [dx, z] of [[0.3, 31.5], [-0.5, 35.4]]) this.toadstools(b, x + dx, z, y + outer * 0.98);
    for (const [dx, z] of [[0.5, 33.6], [-0.3, 37], [0.1, 30]]) b.posed([0, y + outer * 0.95, 0], [0, 0, 0], () => this.fern(b, x + dx, z, 0.7));
    // Its roots, torn up with the earth still in them, knotted and sagging every way.
    for (let i = 0; i < 17; i++) {
      const a = -1.9 + i / 16 * 3.8, s = Math.sin(a), c = Math.cos(a), big = b.random(0.55, 1);
      b.rock(x + s * 2.25, y + c * 2.2, z1 - b.random(0.1, 0.5), big * 0.75, big * 0.65, 0.5, i % 3 ? '#574635' : '#4a3b2c', 0.28, 1);
      if (i % 4 === 1) b.blob(x + s * 2.6, y + c * 2.6 + 0.25, z1 - 0.3, 0.5, 0.2, '#5c7036');
    }
    for (let i = 0; i < 46; i++) { // short and thin and crooked: a few long ones looked like a spider
      const a = b.random(-1.9, 1.9), long = b.random(0.35, i % 6 ? 1 : 1.5), thick = 0.07 + long * 0.09, from = b.random(2.1, 2.6);
      let r = from, t = a, out = b.random(-0.5, 0);
      const points: Point[] = [], radii: number[] = [];
      for (let k = 0; k < 4; k++) { points.push([x + Math.sin(t) * r, y + Math.cos(t) * r, z1 + out]); radii.push(thick * (1 - k * 0.29)); r += long / 3; t += b.random(-0.13, 0.13); out += b.random(-0.1, 0.35); }
      bough(b, points, radii, i % 2 ? '#54412e' : '#6b563f', 5);
    }
    // Bells hung inside, low enough for a hand to set going, and a lamp at each end.
    for (let i = 0; i < 7; i++) bell(b, x + (i % 2 ? 1.0 : -1.0), y + 1.18, z0 + 1.1 + i * 1.3, 0.1 + (i % 3) * 0.08, 0.075 + (i % 3) * 0.02);
    helmetLamp(b, x + 1.15, y + 1.05, z0 + 0.5, 'riders');
    // Banks and boulders, so there's no going round it but through the trees.
    for (const [dx, z, s] of [[-3.6, 36, 1.5], [-3.2, 32.5, 1.1], [3.9, 34.8, 1.6], [3.3, 31, 1.1], [-5.4, 34.2, 1.2], [5.8, 32.4, 1.2]]) { b.rock(x + dx, s * 0.3, z, s, s * 0.75, s * 0.95, '#7d7b6c', 0.22).blob(x + dx, s * 0.85, z, s * 0.7, s * 0.25, '#5c7036').wall(x + dx, z, s * 1.5, s * 1.5, s); this.fern(b, x + dx + s, z + s, 0.8); }
    for (const s of [1, -1]) b.solid.push({ x: x + s * (r + 0.2), z: (z0 + z1) / 2, w: 0.5, d: z1 - z0, y0: -1, y1: 2.8 });
    b.solid.push({ x, z: (z0 + z1) / 2, w: 3.4, d: z1 - z0, y0: 2.65, y1: 3.1 });
  }

  // Where what's on the oak goes in the end: swords and helmets one side, bells the other.
  private foundry(b: Builder) {
    const { x, z } = FOUNDRY;
    b.posed([x, 0, z], [0, 0, 0], () => {
      for (const px of [-2, 2]) for (const pz of [-1.5, 1.5]) b.limb([[px, -0.4, pz], [px, 2.5, pz]], [0.11, 0.09], LOG[0], 7, 0.08);
      for (const s of [1, -1]) beam(b, [s * 2, 2.45, -1.9], [s * 2, 2.45, 1.9], 0.09, LOG[1], 6);
      roof(b, { w: 4, d: 3.4, y: 2.35, rise: 1.15, over: 0.45, rows: 4, pieces: 7, hexes: ['#4d4034', '#443a30', '#574838', '#56693a'], thick: 0.1 });
      beam(b, [0, 3.5, -2], [0, 3.5, 2], 0.12, LOG[1], 6);
      // A pit of coals banked with stone, the bellows at its back, and a pot of bronze in it.
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; for (const h of [0.14, 0.42]) b.rock(0.9 + Math.cos(a + h) * 0.72, h, 0.4 + Math.sin(a + h) * 0.72, 0.21, 0.16, 0.19, '#7d786c', 0.2, 0); }
      b.drum(0.9, 0.05, 0.4, 0.62, 0.62, 0.4, '#ff7a2c', 12, 0.8);
      b.limb([[0.9, 0.4, 0.4], [0.9, 0.55, 0.4], [0.9, 0.82, 0.4]], [0.16, 0.24, 0.2], '#4a4038', 10, 0, { cap: 0 }).drum(0.9, 0.78, 0.4, 0.17, 0.17, 0.04, '#ffd27a', 10, 1);
      b.posed([0.9, 0.5, -0.85], [0.1, 0, 0], () => b.loft([[-0.5, 0.36, 0.22], [0.1, 0.3, 0.16], [0.5, 0.07, 0.05]].map(([t, w, h]): Point[] => [[-w, -h, t], [-w, h, t], [w, h, t], [w, -h, t], [-w, -h, t]]), '#5f4129', 0.1));
      // An anvil on a stump.
      b.drum(-0.8, 0, 0.5, 0.3, 0.27, 0.55, LOG[2], 9).box(-0.8, 0.55, 0.5, 0.24, 0.1, 0.2, IRON, false).box(-0.8, 0.65, 0.5, 0.62, 0.15, 0.22, '#55585a', false);
      // The heap waiting to be melted.
      for (let i = 0; i < 9; i++) helmet(b, -2.6 + b.random(-0.45, 0.45), 0.02 + (i % 3) * 0.13, -0.6 + b.random(-0.5, 0.5), i % 2 ? 'riders' : 'empire');
      for (let i = 0; i < 9; i++) b.posed([-2.6 + b.random(-0.4, 0.4), 0.4, 0.5 + b.random(-0.3, 0.3)], [1.2 + b.random(-0.25, 0.25), b.random(-0.7, 0.7), 0], () => b.box(0, -0.6, 0, 0.07, 1, 0.02, i % 2 ? '#8d8f8c' : '#7d6a55', false).box(0, 0.4, 0, 0.26, 0.05, 0.05, '#a58a4c', false));
      // And those just cast, in a row to be tried.
      for (const px of [-1.5, 1.5]) beam(b, [px, 0, 2.7], [px, 1.75, 2.7], 0.06, LOG[1]);
      beam(b, [-1.7, 1.7, 2.7], [1.7, 1.7, 2.7], 0.055, LOG[0]);
      for (let i = 0; i < 6; i++) bell(b, -1.2 + i * 0.48, 1.68, 2.7, 0.1, 0.1 + i * 0.024);
    });
    b.light([x + 0.9, 0.9, z + 0.4], 3, '#ff8a3a');
    for (const px of [-2, 2]) for (const pz of [-1.5, 1.5]) b.wall(x + px, z + pz, 0.2, 0.2, 2.4);
    b.wall(x + 0.9, z + 0.4, 1.6, 1.6, 0.7).wall(x - 0.8, z + 0.5, 0.5, 0.5, 0.8).wall(x - 2.6, z, 1.1, 1.8, 0.75).wall(x, z + 2.7, 3, 0.2, 1.7);
  }

  // A gable's beast, coming out of a trunk laid on trestles.
  private carving(b: Builder) {
    const { x, z } = CARVER;
    b.posed([x, 0, z], [0, 0, 0], () => {
      for (const px of [-2, 1.4]) for (const s of [1, -1]) beam(b, [px, 0, s * 0.45], [px, 0.85, -s * 0.18], 0.06, LOG[1]);
      bough(b, [[-3.2, 1, 0], [0.4, 1, 0], [1.6, 1.05, 0]], [0.32, 0.29, 0.27], BARK, 9);
      beast(b, [1.5, 1.05, 0], PALE);
      for (let i = 0; i < 45; i++) { const a = b.random(0, 6.28), r = b.random(0.3, 1.9); b.posed([1.7 + Math.cos(a) * r, 0.05, Math.sin(a) * r * 0.8], [b.random(-0.4, 0.4), a, 0], () => b.box(0, 0, 0, 0.14, 0.02, 0.06, i % 2 ? '#d9b27c' : PALE, false)); }
      // Small things on a bench: bowls, and birds and beasts for the trader.
      b.box(-1, 0.6, 2.5, 2.4, 0.09, 0.6, '#8b6a48', false);
      for (const px of [-2, 0]) b.box(px, 0, 2.5, 0.12, 0.6, 0.45, LOG[1], false);
      for (let i = 0; i < 6; i++) { const px = -2 + i * 0.4; if (i % 2) b.limb([[px, 0.69, 2.5], [px, 0.82, 2.5]], [0.06, 0.13], CARVED, 9, 0, { cap: -0.5 }); else b.rock(px, 0.8, 2.5, 0.12, 0.08, 0.07, PALE, 0, 1).rock(px + 0.12, 0.9, 2.5, 0.055, 0.05, 0.045, PALE, 0, 0); }
    });
    b.wall(x - 0.3, z, 5.6, 0.7, 1.4).wall(x - 1, z + 2.5, 2.4, 0.6, 0.7);
  }

  // ── Who lives here ──────────────────────────────────────────────────────────

  private settle() {
    this.add('the chief', -4.2, -14.2, 0.35, 'stand', { woman: true, as: 'chief', dye: 0 });
    this.add('the trader', 7.6, 21.2, 0, 'sit', { as: 'trader', dye: 1 });
    this.add('the hunter', -5, 23.4, Math.PI, 'work', { as: 'hunter', dye: 2, woman: true });
    const [tx, tz] = turn(0, 4.6, ENGINE.facing);
    this.add('the bell-keeper', ENGINE.x + tx + 0.45, ENGINE.z + tz + 0.25, -2.1, 'stand', { as: 'keeper', dye: 2 });
    const [wx, wz] = round(0.45, 3.7), watch = this.add('the watch', wx, wz, 0.35, 'stand', { dye: 0, woman: true });
    watch.position.y = LOFT.y;

    this.seats.forEach((a, i) => { if (i !== 1 && i !== 5) this.add('someone at the fire', FIRE.x + Math.sin(a) * 2.98, FIRE.z + Math.cos(a) * 2.98, a + Math.PI, 'sit', { woman: i % 2 === 0, child: i === 3 }); });
    this.add('the cook', FIRE.x + 0.2, FIRE.z - 1.5, 0, 'work');
    this.add('the bell-founder', FOUNDRY.x - 0.8, FOUNDRY.z - 0.35, 0, 'work', { dye: 1 });
    this.add('a bell-founder', FOUNDRY.x + 0.4, FOUNDRY.z + 3.4, Math.PI, 'talk', { woman: true });
    this.add('the carver', CARVER.x + 1.8, CARVER.z + 1, Math.PI, 'work', { woman: true, dye: 2 });
    this.add('a carver', CARVER.x - 1, CARVER.z + 3.3, Math.PI, 'work');
    this.add('the bee-keeper', BEES.x + 2.6, BEES.z + 4.9, Math.PI, 'work', { woman: true, dye: 0 });
    this.add('a bee-keeper', BEES.x - 0.9, BEES.z + 0.6, Math.PI, 'work');
    this.add('a charcoal burner', MOUND.x - 2.4, MOUND.z - 2.1, 0.85, 'work');
    this.add('a charcoal burner', MOUND.x - 3.4, MOUND.z + 2.6, 2, 'talk', { woman: true });
    this.add('a child', OAK.x - 8.6, OAK.z - 2.1, 0.9, 'talk', { child: true }); // waiting for a turn on the swing
    this.add('a neighbour', 15.4, 4.9, -0.6, 'talk', { woman: true }); this.add('a neighbour', 14.8, 5.9, 2.5, 'stand');
    this.add('someone going about', 3, 26, 0, 'walk', { route: [{ x: 5.8, z: 24.6, wait: 9, act: 'talk', facing: 2.6 }, { x: 2.6, z: 18 }, { x: 5.2, z: 14.2 }, { x: 12.4, z: 15.8, wait: 5 }, { x: 5.2, z: 14.2 }, { x: 2.6, z: 18 }] });
    this.add('someone going about', -4, -6, 0, 'walk', { woman: true, route: [{ x: -4.5, z: -9 }, { x: -2.8, z: -12.6, wait: 9, act: 'talk', facing: -2.4 }, { x: -4.5, z: -9 }, doors[0], { x: -16, z: -2 }, { x: -24, z: -1 }, { x: -29.5, z: 1, wait: 7, act: 'work', facing: -1.2 }, { x: -24, z: -1 }, { x: -16, z: -2 }, doors[0]] });
    this.add('someone carrying on', 19, 4, 0, 'walk', { woman: true, route: [doors[4], doors[5], { x: 13.6, z: -18.4, wait: 4 }, doors[6], { x: 13.6, z: -18.4 }, doors[5]] });
    for (let i = 0; i < 2; i++) this.add('a child', -8 + i, 10, 0, 'walk', { child: true, woman: i === 0, route: [{ x: -8, z: 9.6 + i * 0.5 }, { x: -3.6, z: 10.8 - i * 0.5 }, { x: -2, z: 16 - i, wait: 1 + i * 0.7 }, { x: -9, z: 13.4 - i * 0.6 }] });
    // Hinds so used to them that they come in to graze.
    for (const [x, z, facing] of [[-14, 11.5, 1.2], [-15.5, 13, 2.6], [15.5, -2.5, -2]]) this.beast('doe', x, z, facing);
  }
}

// The head of a beast for a gable's end, carved in the round, looking along +x from its neck at `at`.
function beast(b: Builder, [x, y, z]: Point, hex: string) {
  bough(b, [[x, y, z], [x + 0.55, y + 0.25, z], [x + 0.95, y + 0.55, z]], [0.27, 0.25, 0.22], hex, 8);
  b.rock(x + 1.1, y + 0.66, z, 0.32, 0.25, 0.22, hex, 0.04, 1).rock(x + 1.5, y + 0.58, z, 0.3, 0.14, 0.15, hex, 0.04, 1).rock(x + 1.42, y + 0.4, z, 0.24, 0.07, 0.12, hex, 0.04, 1);
  for (const s of [1, -1]) {
    bough(b, [[x + 1.0, y + 0.85, z + s * 0.12], [x + 0.72, y + 1.08, z + s * 0.2], [x + 0.4, y + 1.1, z + s * 0.24]], [0.07, 0.05, 0.015], hex, 6);
    b.rock(x + 1.24, y + 0.75, z + s * 0.17, 0.05, 0.05, 0.04, DARK, 0, 0);
  }
}
