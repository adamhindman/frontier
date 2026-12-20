// A whole Aurenni village, for village.html: a hill town of the ancients, long
// broken, with people living in what's left of it. Metres, the square at the
// origin, the old road coming in from +z. Laid out by hand for now.

import * as THREE from 'three';
import { beam, buildHome, jar } from './homeShapes';
import { buildHumbleHome, hearth } from './humbleHomes';
import { OLD_PALE, OLD_STONES, fallenStones, masonry, stack } from './masonry';
import { Builder } from './modelBuilder';
import { treeShape } from './trees';
import { Village } from './village';
import { blanket, peltRack, pen, vines } from './villageProps';

// The terrace the chief's house stands on: its height, its front edge, and the steps up to it.
const TERRACE = 1.3, EDGE = -13, STEPS = { half: 2.6, foot: -10.2 };

export class AurenniVillage extends Village {
  constructor(material: THREE.Material) {
    super(material, 'aurenni');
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

  override groundAt(x: number, z: number): number {
    if (z < EDGE) return TERRACE;
    if (z < STEPS.foot && Math.abs(x) < STEPS.half) return TERRACE * (STEPS.foot - z) / (STEPS.foot - EDGE);
    return 0;
  }

  private ground() {
    this.turf(-32, EDGE - 26, 32, EDGE, TERRACE, 8); // on the terrace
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

    // The trader's blanket, by the road, with a fallen drum to sit on; and the hunter's rack.
    blanket(b, 5.6, 7.4, ['#a3302a', '#d8c9a8']);
    b.posed([5.7, 0.24, 5.65], [0, 0.1, Math.PI / 2], () => b.drum(0, -0.6, 0, 0.36, 0.36, 1.2, OLD_PALE, 14));
    peltRack(b, -6.4, 6.8);

    // Vines below the terrace, and the goats' pen.
    vines(b, 28, -4, 4, 8);
    pen(b, [[-31, -6], [-24.5, -7], [-23.5, 0], [-26, 5], [-32, 4]]);
    // A wall half mended, and the builder's stones beside it.
    b.posed([21.5, 0, 3.9], [0, 1.2, 0], () => masonry(b, { long: 4.5, thick: 0.5, top: u => 1.5 - Math.max(0, u + 0.3) * 0.5, stone: [0.4, 0.8] }));
    fallenStones(b, 23.4, 6.2, 9, 0.8, 1.1);
    for (let i = 0; i < 5; i++) b.box(24.6 + i * 0.5, -0.1, -9, 0.34, 0.16, 5, EARTH, false);
    for (let i = 0; i < 5; i++) for (let k = 0; k < 10; k++) b.blob(24.6 + i * 0.5, 0.16, -11.2 + k * 0.5, 0.16, i % 2 ? 0.22 : 0.13, i % 2 ? '#6c8a3c' : '#4f7a3e');

    // Trees about the edges.
    for (const [x, z, s, kind] of [[-13, -32, 1.5, 'oak'], [24, -30, 1.35, 'oak'], [-29, 16, 1.25, 'oak'], [26, 24, 1.4, 'oak'], [-12, 25, 1.0, 'birch'], [9.5, 22, 1.1, 'birch'], [-38, -10, 1.5, 'oak'], [39, 6, 1.3, 'oak'], [7.5, -33, 1.1, 'birch'], [-24, 30, 1.4, 'oak']] as const) {
      b.posed([x, this.groundAt(x, z) - 0.1, z], [0, x, 0], () => b.addColored(treeShape(kind).scale(s, s, s)));
      b.solid.push({ x, z, w: 0.9 * s, d: 0.9 * s, y0: 0, y1: 4 });
    }
    this.put(b.build(), 0, 0, 0, false, 0);
    this.smokeAt(-3.2, 1.1, -2.2, 15);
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
    this.add('someone going about', 0, 20, 0, 'walk', { woman: true, route: [{ x: 0.8, z: 27, wait: 3 }, { x: 0.5, z: 12 }, { x: -0.8, z: -1 }, { x: -0.6, z: -9 }, { x: 0, z: -14 }, { x: 0.2, z: -14.2, wait: 8, act: 'talk', facing: 2.7 }, { x: -0.6, z: -9 }, { x: -0.9, z: 10 }] });
    for (let i = 0; i < 3; i++) this.add('a child', 2 + i, 2, 0, 'walk', { child: true, woman: i === 1, route: [{ x: 6 - i * 0.5, z: 1 + i * 0.7 }, { x: 1, z: 7 - i * 0.5 }, { x: -5 + i * 0.5, z: 3 }, { x: -1.5, z: 0.5 + i * 0.6, wait: 1 + i * 0.5 }] });
    // Goats, in the pen.
    for (let i = 0; i < 6; i++) this.beast('goat', -30 + (i % 3) * 2.2 + this.rand(), -4 + Math.floor(i / 3) * 4 + this.rand() * 2, this.rand() * 6);
  }
}
