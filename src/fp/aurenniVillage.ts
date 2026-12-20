// A whole Aurenni village, for village.html: a hill town of the ancients, long
// broken, with people living in what's left of it. Metres, the square at the
// origin, the old road coming in from +z. Laid out by hand for now.

import * as THREE from 'three';
import { AnimalMesh } from './animalModels';
import { POSE_SIZE, advance, motionAt, pose, type Motion } from './animalMotion';
import { createGroundMaterial } from './environment';
import { beam, buildHome, jar, type Home } from './homeShapes';
import { buildHumbleHome, hearth } from './humbleHomes';
import { createModelObject } from './landmarkModels';
import { randomFrom, type KindId } from './landmarks';
import { buildModel } from './landmarkShapes';
import { OLD_PALE, OLD_STONES, fallenStones, masonry, stack } from './masonry';
import { Builder, type Model, type Point } from './modelBuilder';
import type { Act } from './peopleMotion';
import { Person } from './peopleModels';
import { HAIRS, lookFor, type Role } from './peoples';
import { Smoke } from './smoke';
import { Solids, turn } from './solids';
import { treeShape } from './trees';

// The terrace the chief's house stands on: its height, its front edge, and the steps up to it.
const TERRACE = 1.3, EDGE = -13, STEPS = { half: 2.6, foot: -10.2 };

export function groundAt(x: number, z: number): number {
  if (z < EDGE) return TERRACE;
  if (z < STEPS.foot && Math.abs(x) < STEPS.half) return TERRACE * (STEPS.foot - z) / (STEPS.foot - EDGE);
  return 0;
}

// Someone who lives here. With a route, they walk round it, stopping for
// `wait` seconds where it says to.
interface Stop { x: number; z: number; wait?: number; act?: Act; facing?: number }
export interface Villager { person: Person; role: string; home: { x: number; z: number; facing: number }; route?: Stop[]; next: number; waiting: number }

const WALKING = 1.25; // metres a second, to suit their stride
const NOTICE = 7;     // metres within which they look at you

export class AurenniVillage {
  readonly group = new THREE.Group();
  readonly solids = new Solids();
  readonly people: Villager[] = [];
  private smoke: Smoke[] = [];
  private goats: { mesh: AnimalMesh; m: Motion; until: number }[] = [];
  private scratch = new Float32Array(POSE_SIZE);
  private placed = 0;
  private rand = randomFrom('aurenni village');

  constructor(private material: THREE.Material) {
    this.ground();
    // Houses face the square. No two are quite alike.
    this.house(buildHome('aurenni'), 0, -20.5, 0);
    const homes: [x: number, z: number, facing: number, plan: Parameters<typeof buildHumbleHome>[1], mirror?: boolean][] = [
      [-18, -4.5, 1.35, {}],
      [18.5, -3, -1.3, { seed: 'b', tallest: 4.2, column: false, cloth: ['#b98a54', '#d8c9a8', '#6f7f5a'] }, true],
      [-17, 10.5, 1.95, { seed: 'c', tallest: 6.6, tiles: 0.1, garden: false, cloth: ['#4d6b62', '#d8c9a8', '#b98a54'] }, true],
      [17.5, 12, -2.0, { seed: 'd', tallest: 5, tiles: 0.6, face: false, cloth: ['#a3302a', '#b98a54', '#a3302a'] }],
      [-16, -22, 0.55, { seed: 'e', tallest: 3.6, column: false, tiles: 0, garden: false, face: false, cloth: ['#d8c9a8', '#8e7a58', '#b98a54'] }],
    ];
    for (const [x, z, facing, plan, mirror] of homes) this.house(buildHumbleHome('aurenni', plan), x, z, facing, mirror);
    // What the village was built among.
    this.ruin('aqueduct', 'gap', 14, -44, 0.12);
    this.ruin('tower', 'broken', -33, -31, 0.7);
    this.ruin('shrine', 'peaked', 14.5, -19.5, -0.5);
    this.ruin('arch', 'single', 0, 31, 0);
    this.ruin('milestone', 'ball', 5.4, 40, 0);
    this.ruin('house', 'roofless', 32, -16, -0.6);
    this.settle();
  }

  // ── Building it ─────────────────────────────────────────────────────────────

  private put(model: Model, x: number, z: number, facing: number, mirror = false, y = groundAt(x, z)) {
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

  private house(home: Home, x: number, z: number, facing: number, mirror = false) {
    this.put(home.model, x, z, facing, mirror);
    for (const [cx, cy, cz] of home.chimneys) {
      const s = new Smoke(13), [ox, oz] = turn(cx * (mirror ? -1 : 1), cz, facing);
      s.position.set(x + ox, groundAt(x, z) + cy, z + oz);
      this.smoke.push(s); this.group.add(s);
    }
  }

  private ruin(kind: KindId, variant: string, x: number, z: number, facing: number) { this.put(buildModel(kind, variant), x, z, facing); }

  private ground() {
    // The terrace's turf, the same as the land about.
    const g = new THREE.PlaneGeometry(64, 26, 8, 4).rotateX(-Math.PI / 2).translate(0, TERRACE, EDGE - 13), n = g.getAttribute('position').count;
    const colors = new Float32Array(n * 3), c = new THREE.Color('#6f8a45');
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.group.add(new THREE.Mesh(g, createGroundMaterial()));

    const b = new Builder('aurenni-village'), WOOD = '#6f563c', EARTH = '#5b4632';
    const stone = () => OLD_STONES[Math.floor(b.random(0, 6))];
    // Its walls, mended here and there, and the steps.
    for (const s of [1, -1]) {
      b.posed([s * (STEPS.half + 14.7), 0, EDGE], [0, 0, 0], () => masonry(b, { long: 29.4, thick: 0.6, top: u => TERRACE + 0.32 + 0.3 * Math.sin(u * 0.9 + s), mossy: 0.35, stone: [0.6, 1.4] }));
      b.wall(s * (STEPS.half + 14.7), EDGE, 29.4, 0.6, TERRACE + 0.75);
      b.posed([s * 32, 0, EDGE - 13], [0, Math.PI / 2, 0], () => masonry(b, { long: 26, thick: 0.6, top: TERRACE - 0.03, stone: [0.6, 1.4] }));
      stack(b, { x: s * (STEPS.half + 0.45), z: EDGE + 0.9, w: 0.9, d: 2.6, y0: -0.3, y1: 1.7, stone: 0.9 });
      b.wall(s * (STEPS.half + 0.45), EDGE + 0.9, 0.9, 2.6, 1.7);
    }
    b.posed([0, 0, EDGE - 26], [0, 0, 0], () => masonry(b, { long: 64, thick: 0.6, top: TERRACE - 0.03, stone: [0.8, 1.6] }));
    const steps = 6;
    for (let i = 0; i < steps; i++) for (let k = 0; k < 4; k++) {
      const deep = (STEPS.foot - EDGE) / steps, top = TERRACE * (i + 1) / steps;
      b.box((k - 1.5) * 1.3, top - 0.5, STEPS.foot - deep * (i + 0.5), 1.28, 0.5 + b.random(-0.02, 0.015), deep + 0.06, stone(), false);
    }
    // The square's paving, worn and gappy towards the edges, and the old road in.
    const slab = (x: number, z: number, w: number, d: number) => b.add(new THREE.BoxGeometry(w - 0.05, 0.2, d - 0.05).translate(x, -0.07 + b.random(-0.02, 0.02), z), stone(), 0.08);
    for (let z = -9.6; z < 10; z += 1.15) for (let x = -10; x < 10;) {
      const w = b.random(0.9, 1.7), gone = (Math.hypot(x / 10.5, z / 10.5) - 0.55) * 1.5;
      if (b.random() > gone) slab(x + w / 2, z + 0.57, w, 1.15);
      x += w;
    }
    for (let z = 10; z < 46; z += 1.2) for (let x = -2.2; x < 2.2;) { const w = b.random(1, 1.7); if (b.random() > 0.2 + (z - 10) * 0.012) slab(x + w / 2, z + 0.6, w, 1.2); x += w; }
    // A colonnade once ran down both sides.
    for (const s of [1, -1]) for (let i = 0; i < 5; i++) {
      const x = s * 10.9, z = -8 + i * 4, whole = s > 0 ? i < 2 : i === 3 || i === 4, h = whole ? 5 : [0.9, 3.4, 0, 1.5, 2.4][(i + (s > 0 ? 0 : 2)) % 5];
      stack(b, { x, z, w: 1.2, d: 1.2, y0: -0.3, y1: 0.35, stone: 1.2 });
      for (let k = 0; k * 0.9 < h - 0.1; k++) b.drum(x + b.random(-0.03, 0.03), 0.35 + k * 0.9, z, 0.44 - k * 0.012, 0.43 - k * 0.012, Math.min(0.88, h - k * 0.9), k % 3 === 1 ? '#c9b59a' : OLD_PALE, 14);
      if (h) b.wall(x, z, 0.9, 0.9, h + 0.35);
      if (whole) b.box(x, 5.35, z, 1.15, 0.3, 1.15, OLD_PALE, false);
    }
    for (const [x, z] of [[10.9, -6], [-10.9, 6]]) b.box(x, 5.65, z, 1.0, 0.7, 5.2, OLD_PALE, false).box(x, 6.35, z, 1.2, 0.2, 5.4, '#c9b59a', false);
    for (const [x, z, t] of [[9.2, 4.6, 0.4], [-9.4, -2.6, 1.2]]) for (let k = 0; k < 3; k++) b.posed([x + Math.cos(t) * k * 1.1, 0.4, z - Math.sin(t) * k * 1.1], [0, t, Math.PI / 2], () => b.drum(0, -0.45, 0, 0.42, 0.42, 0.88, OLD_PALE, 14));
    fallenStones(b, 12.6, 5.5, 14, 2, 1.3); fallenStones(b, -12.4, -6, 12, 1.8, 1.3); fallenStones(b, 24, -11.5, 12, 2.4, 1.4);

    // The long table where everyone eats: an old architrave laid on drums, benches either side.
    for (const x of [-2.4, 0, 2.4]) b.drum(x + 3.6, 0, -4.2, 0.36, 0.36, 0.66, OLD_PALE, 12);
    b.box(3.6, 0.66, -4.2, 6.6, 0.16, 1.0, OLD_PALE);
    for (const s of [1, -1]) b.box(3.6, 0.36, -4.2 + s * 1.15, 6.0, 0.1, 0.4, WOOD).box(1.3, 0, -4.2 + s * 1.15, 0.2, 0.36, 0.36, WOOD, false).box(5.9, 0, -4.2 + s * 1.15, 0.2, 0.36, 0.36, WOOD, false);
    for (let i = 0; i < 8; i++) b.drum(0.9 + i * 0.75, 0.82, -4.2 + (i % 2 ? 0.28 : -0.28), 0.07, 0.12, 0.07, '#b86b45', 9);
    b.drum(2.6, 0.82, -4.2, 0.2, 0.3, 0.12, '#a08450', 10);
    for (let i = 0; i < 6; i++) b.blob(2.6 + Math.cos(i) * 0.13, 0.96, -4.2 + Math.sin(i) * 0.13, 0.08, 0.07, i % 2 ? '#b85c3a' : '#8a9a3c');
    jar(b, 4.7, 0.82, -4.15, 0.45, '#b86b45');

    // The common fire, with a pot over it.
    hearth(b, -3.2, -2.2);
    for (let i = 0; i < 3; i++) { const a = i * 2.09 + 0.4; beam(b, [-3.2 + Math.cos(a) * 0.75, 0, -2.2 + Math.sin(a) * 0.75], [-3.2, 1.75, -2.2], 0.03, WOOD); }
    beam(b, [-3.2, 1.7, -2.2], [-3.2, 0.95, -2.2], 0.012, '#2f2a26', 3);
    b.limb([[-3.2, 0.58, -2.2], [-3.2, 0.7, -2.2], [-3.2, 0.95, -2.2]], [0.14, 0.27, 0.25], '#34302d', 10, 0, { cap: 0 });

    // The trader's blanket, by the road, with what there is to barter for.
    const tx = 5.6, tz = 7.4;
    for (const [w, d, hex, y] of [[2.6, 1.8, '#a3302a', 0.04], [2.2, 1.4, '#d8c9a8', 0.055], [2.0, 1.2, '#a3302a', 0.07]] as const) b.box(tx, y, tz, w, 0.02, d, hex, false);
    for (const [dx, dz, s] of [[-0.8, -0.35, 0.42], [-0.5, -0.4, 0.36]]) jar(b, tx + dx, 0.08, tz + dz, s, '#c98a5c');
    for (let i = 0; i < 4; i++) b.posed([tx + 0.75, 0.13 + (i > 2 ? 0.1 : 0), tz - 0.35 + (i % 3) * 0.14], [0, 0, Math.PI / 2], () => b.drum(0, -0.12, 0, 0.05, 0.05, 0.24, '#e0d5b8', 7)); // cartridges
    b.rock(tx - 0.1, 0.16, tz - 0.3, 0.2, 0.08, 0.14, '#8f4a3c', 0.15, 1).rock(tx + 0.22, 0.15, tz - 0.28, 0.16, 0.07, 0.12, '#9c5544', 0.15, 1); // meat
    for (const dx of [-0.75, -0.5]) b.limb([[tx + dx, 0.08, tz + 0.3], [tx + dx, 0.36, tz + 0.3]], [0.07, 0.08], '#5f4129', 7).rock(tx + dx, 0.12, tz + 0.38, 0.06, 0.05, 0.12, '#5f4129', 0, 0); // boots
    b.limb([[tx, 0.08, tz + 0.3], [tx, 0.2, tz + 0.3], [tx, 0.26, tz + 0.3]], [0.15, 0.14, 0.05], '#7d6047', 10); // a fur hat
    b.box(tx + 0.55, 0.08, tz + 0.3, 0.55, 0.12, 0.42, '#8a6a4a', false).box(tx + 0.55, 0.2, tz + 0.3, 0.5, 0.06, 0.4, '#a08562', false); // a folded coat
    b.posed([tx + 0.1, 0.24, tz - 1.75], [0, 0.1, Math.PI / 2], () => b.drum(0, -0.6, 0, 0.36, 0.36, 1.2, OLD_PALE, 14)); // to sit on

    // The hunter's rack: pelts stretched to dry, rabbits hung up.
    const hx = -6.4, hz = 6.8;
    for (const x of [-1.3, 0, 1.3]) b.limb([[hx + x, 0, hz], [hx + x, 2.0, hz]], [0.055, 0.045], WOOD, 6);
    beam(b, [hx - 1.5, 1.95, hz], [hx + 1.5, 1.95, hz], 0.045, WOOD);
    for (const [x, hex] of [[-0.95, '#8a6a4a'], [-0.35, '#a08562']] as const) b.loft([[0.2, 1.85], [0.24, 1.55], [0.17, 1.2], [0.25, 0.85], [0.08, 0.65]].map(([w, y]): Point[] => [[hx + x - w, y, hz + 0.04], [hx + x, y, hz + 0.08], [hx + x + w, y, hz + 0.04]]), hex, 0.12);
    for (const x of [0.4, 0.75, 1.05]) b.limb([[hx + x, 1.9, hz + 0.05], [hx + x, 1.6, hz + 0.07], [hx + x, 1.38, hz + 0.06]], [0.02, 0.07, 0.05], '#9a8468', 6);
    b.box(hx + 0.2, 0.62, hz + 1.55, 1.5, 0.1, 0.65, WOOD).box(hx - 0.4, 0, hz + 1.55, 0.14, 0.62, 0.5, WOOD, false).box(hx + 0.8, 0, hz + 1.55, 0.14, 0.62, 0.5, WOOD, false);
    b.rock(hx + 0.1, 0.8, hz + 1.55, 0.3, 0.1, 0.18, '#8f4a3c', 0.15, 1);

    // Vines on poles below the terrace, hives, and a pen of woven withies.
    for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) {
      const x = 28 + r * 2.1, z = -4 + i * 1.9;
      b.limb([[x, 0, z], [x, 1.5, z]], [0.04, 0.03], WOOD, 5);
      for (let k = 0; k < 3; k++) b.blob(x + b.random(-0.2, 0.2), 0.75 + k * 0.3, z + b.random(-0.3, 0.3), b.random(0.25, 0.4), 0.22, ['#5f7a3a', '#6f8a42', '#4f6a34'][k]);
      if (i % 2) b.blob(x + 0.25, 0.75, z, 0.07, 0.13, '#5a2f52');
      if (i < 7) beam(b, [x, 1.3, z], [x, 1.3, z + 1.9], 0.012, '#8a7350', 3);
    }
    const pen: [number, number][] = [[-31, -6], [-24.5, -7], [-23.5, 0], [-26, 5], [-32, 4]];
    pen.forEach(([x0, z0], i) => {
      const [x1, z1] = pen[(i + 1) % pen.length], long = Math.hypot(x1 - x0, z1 - z0), n = Math.round(long / 0.7);
      for (let k = 0; k < n; k++) b.limb([[x0 + (x1 - x0) * k / n, 0, z0 + (z1 - z0) * k / n], [x0 + (x1 - x0) * k / n, 1.15, z0 + (z1 - z0) * k / n]], [0.045, 0.035], WOOD, 5);
      for (let r = 0; r < 6; r++) beam(b, [x0, 0.15 + r * 0.16, z0], [x1, 0.15 + r * 0.16 + b.random(-0.03, 0.03), z1], 0.025, r % 2 ? '#8a7350' : '#7a6444', 4);
      const a = Math.atan2(-(z1 - z0), x1 - x0);
      b.solid.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: long, d: 0.2, rot: a, y0: -1, y1: 1.1 });
    });
    // A wall half mended, and the builder's stones beside it.
    b.posed([21.5, 0, 3.9], [0, 1.2, 0], () => masonry(b, { long: 4.5, thick: 0.5, top: u => 1.5 - Math.max(0, u + 0.3) * 0.5, stone: [0.4, 0.8] }));
    fallenStones(b, 23.4, 6.2, 9, 0.8, 1.1);
    for (let i = 0; i < 5; i++) b.box(24.6 + i * 0.5, -0.1, -9, 0.34, 0.16, 5, EARTH, false);
    for (let i = 0; i < 5; i++) for (let k = 0; k < 10; k++) b.blob(24.6 + i * 0.5, 0.16, -11.2 + k * 0.5, 0.16, i % 2 ? 0.22 : 0.13, i % 2 ? '#6c8a3c' : '#4f7a3e');

    // Trees about the edges.
    for (const [x, z, s, kind] of [[-13, -32, 1.5, 'oak'], [24, -30, 1.35, 'oak'], [-29, 16, 1.25, 'oak'], [26, 24, 1.4, 'oak'], [-12, 25, 1.0, 'birch'], [9.5, 22, 1.1, 'birch'], [-38, -10, 1.5, 'oak'], [39, 6, 1.3, 'oak'], [7.5, -33, 1.1, 'birch'], [-24, 30, 1.4, 'oak']] as const) {
      b.posed([x, groundAt(x, z) - 0.1, z], [0, x, 0], () => b.addColored(treeShape(kind).scale(s, s, s)));
      b.solid.push({ x, z, w: 0.9 * s, d: 0.9 * s, y0: 0, y1: 4 });
    }
    this.put(b.build(), 0, 0, 0, false, 0);
    const s = new Smoke(15);
    s.position.set(-3.2, 1.1, -2.2);
    this.smoke.push(s); this.group.add(s);
  }

  // ── Those who live there ────────────────────────────────────────────────────

  private add(role: string, x: number, z: number, facing: number, act: Act, { woman = false, as, child = false, dye, route }: { woman?: boolean; as?: Role; child?: boolean; dye?: number; route?: Stop[] } = {}) {
    const look = lookFor('aurenni', woman, this.rand);
    if (child) { look.height = 0.64 + this.rand() * 0.1; look.breadth = 1.12; look.child = true; if (look.hair === HAIRS[5]) look.hair = HAIRS[2]; } // not grey
    if (dye !== undefined) look.dye = dye;
    look.role = as;
    const person = new Person(look, this.material, this.rand() * 20);
    person.act = act;
    person.settle();
    person.position.set(x, groundAt(x, z), z);
    person.rotation.y = facing;
    this.group.add(person);
    this.people.push({ person, role, home: { x, z, facing }, route, next: 0, waiting: 0 });
  }

  private settle() {
    // Those you'd come to see.
    this.add('the chief', 0.9, -15.6, 0, 'stand', { as: 'chief', dye: 0 });
    this.add('the trader', 5.7, 5.7, 0, 'sit', { woman: true, as: 'trader', dye: 1 });
    this.add('the hunter', -6.2, 9.2, Math.PI, 'work', { as: 'hunter', dye: 1 });
    this.add('the lampkeeper', 12.9, -16.4, -0.5, 'stand', { woman: true, as: 'keeper', dye: 0 });
    // And everyone else.
    this.add('the cook', -3.1, -1.1, Math.PI, 'work', { woman: true });
    this.add('someone eating', 2.4, -5.4, 0, 'sit'); this.add('someone eating', 3.6, -5.4, 0, 'sit', { woman: true }); this.add('someone eating', 4.6, -3.0, Math.PI, 'sit', { woman: true });
    this.add('a neighbour', 8.2, -0.4, 2.2, 'talk', { woman: true }); this.add('a neighbour', 9.2, -1.2, -0.95, 'stand');
    this.add('the builder', 21.2, 5.6, 2.4, 'work');
    this.add('a gardener', 26.9, -9.4, -1.57, 'work', { woman: true });
    this.add('a goatherd', -25.2, 6.0, Math.PI + 0.5, 'stand');
    this.add('someone going about', -8, 2, 0, 'walk', { route: [{ x: -8, z: 2 }, { x: -1, z: 4 }, { x: 4.9, z: 8.9, wait: 9, act: 'talk', facing: 2.8 }, { x: 7.5, z: 3 }, { x: 0, z: 0 }, { x: -4.6, z: -2.4, wait: 6, act: 'stand', facing: 1.5 }] });
    this.add('someone going about', 0, 20, 0, 'walk', { woman: true, route: [{ x: 0.8, z: 27, wait: 3 }, { x: 0.5, z: 12 }, { x: 0.2, z: 0 }, { x: 0, z: -9 }, { x: 0, z: -14 }, { x: 0.2, z: -14.2, wait: 8, act: 'talk', facing: 2.7 }, { x: 0, z: -9 }, { x: -0.6, z: 10 }] });
    for (let i = 0; i < 3; i++) this.add('a child', 2 + i, 2, 0, 'walk', { child: true, woman: i === 1, route: [{ x: 6 - i * 0.5, z: 1 + i * 0.7 }, { x: 1, z: 7 - i * 0.5 }, { x: -5 + i * 0.5, z: 3 }, { x: -1.5, z: 0.5 + i * 0.6, wait: 1 + i * 0.5 }] });
    // Goats, in the pen.
    for (let i = 0; i < 6; i++) {
      const mesh = new AnimalMesh('goat', 1), m = motionAt(this.rand());
      mesh.position.set(-30 + (i % 3) * 2.2 + this.rand(), 0, -4 + Math.floor(i / 3) * 4 + this.rand() * 2);
      mesh.rotation.y = this.rand() * 6;
      this.group.add(mesh);
      this.goats.push({ mesh, m, until: this.rand() * 8 });
    }
  }

  // Moves everyone on. eye is where you are, if you're there on foot.
  update(dt: number, time: number, daylight: number, eye: THREE.Vector3 | null) {
    for (const s of this.smoke) s.update(time + 30, daylight);
    for (const v of this.people) {
      if (v.route) this.follow(v, v.route, dt);
      const { person } = v, dx = eye ? eye.x - person.position.x : 0, dz = eye ? eye.z - person.position.z : 0, far = Math.hypot(dx, dz);
      person.gaze = null;
      if (eye && far < NOTICE) {
        const a = Math.atan2(dx, dz) - person.rotation.y, yaw = Math.atan2(Math.sin(a), Math.cos(a));
        if (Math.abs(yaw) < 2) person.gaze = { yaw, pitch: Math.atan2(eye.y - person.position.y - 1.6 * person.who.height, far) };
      }
      person.update(dt);
    }
    for (const g of this.goats) {
      if ((g.until -= dt) < 0) g.until = 4 + this.rand() * 10;
      const grazing = g.until > 2.5 ? 1 : 0;
      g.m.graze += (grazing - g.m.graze) * (1 - Math.exp(-dt * 3));
      advance(g.m, g.mesh.rig, dt);
      g.mesh.poseAt(0, pose(g.mesh.rig, g.m, this.scratch));
    }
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
    person.position.y = groundAt(person.position.x, person.position.z);
  }
}
