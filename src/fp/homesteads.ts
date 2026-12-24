// Where one or two families of a nation live by themselves, for village.html.
// They're a fraction of a village's size, so they fit in far more places, and
// are meant to be met with far more often. Nobody here trades or keeps anything
// sacred: for that you need the village. The elder, sitting outside the first
// house, heads the household as a chief does a village. The way in is from +z.

import * as THREE from 'three';
import { beam } from './homeShapes';
import { buildHumbleHome, hearth } from './humbleHomes';
import { OLD_BUFF, OLD_PALE, fallenStones, stack } from './masonry';
import { Builder, type Point } from './modelBuilder';
import { drawTree } from './trees';
import { Village, fromPath } from './village';
import { bell, charcoalMound, eels, feltLine, helmetLamp, hitchingLine, logHive, pen, traps, vines } from './villageProps';
import { Waterside } from './waterside';
import { Woodland, bough } from './woodland';

export type Families = 1 | 2;

const soft = THREE.MathUtils.smoothstep, REACH = 34; // metres the worn ground goes out to
const TRACK = [{ x: 0, z: 3 }, { x: 0.6, z: 12 }, { x: -1.2, z: 22 }, { x: 0.8, z: 36 }];
const uneven = (x: number, z: number) => Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 1.1 - x * 0.4) * 0.5 + Math.sin(x * 3.1) * Math.sin(z * 2.7) * 0.25;
const fading = (x: number, z: number) => soft(REACH - Math.max(Math.abs(x), Math.abs(z)), 0, 8);

// In the corner of one old ruin: a garden, a few goats, and the well that's the reason anyone stayed.
export class AurenniHomestead extends Village {
  constructor(material: THREE.Material, families: Families) {
    super(material, 'aurenni');
    this.begin(this.build(families));
  }

  private *build(families: Families) {
    this.turf(-REACH, -REACH, REACH, REACH, 0.03, 0.5, (x, z) => {
      const rough = uneven(x, z), yard = 1 - soft(Math.hypot(x + 0.5, (z - 2.5) * 0.9) + rough, 2.5, 6.5), well = 1 - soft(Math.hypot(x - 4.5, z - 7) + rough, 1.8, 3.4);
      return Math.max(yard * 0.85, well, 1 - soft(fromPath(x, z, TRACK) + rough * 0.4, 0.4, 1.4)) * fading(x, z);
    });
    const first = [-5.5, -5, 0.5, false] as const, home = buildHumbleHome('aurenni', { seed: 'lone', tallest: 6.2, column: false });
    this.house(home, ...first);
    this.ruin('well', 'old', 4.5, 7, 0.4);
    yield;

    const b = new Builder('aurenni-homestead');
    // What's left of a gateway, the track going through it.
    for (const [x, z, drums] of [[-3.4, 13.4, 3], [4, 13, 1]]) {
      stack(b, { x, z, w: 1.2, d: 1.2, y0: -0.3, y1: 0.35, stone: 1.2 });
      for (let k = 0; k < drums; k++) b.drum(x + b.random(-0.04, 0.04), 0.35 + k * 0.9, z, 0.44 - k * 0.012, 0.43 - k * 0.012, 0.88, k === 1 ? OLD_BUFF : OLD_PALE, 14);
      b.wall(x, z, 1.1, 1.1, 0.35 + drums * 0.9);
    }
    b.posed([6.4, 0.4, 14], [0, 0.5, Math.PI / 2], () => b.drum(0, -0.45, 0, 0.42, 0.42, 0.88, OLD_PALE, 14));
    fallenStones(b, -5.6, 14.2, 7, 1, 1.2);
    pen(b, [[-17.5, -1], [-13, -2.5], [-11.5, 1.5], [-14, 5], [-18, 4]]);
    for (const [x, z, s, kind] of [[-10.5, -13, 1.35, 'oak'], [14.5, -10, 1, 'birch']] as const) {
      b.posed([x, -0.1, z], [0, x, 0], () => drawTree(b, kind, s));
      b.solid.push({ x, z, w: 0.9 * s, d: 0.9 * s, y0: 0, y1: 4 });
    }
    if (families === 2) vines(b, 12.5, 7, 2, 4);
    this.put(b.build(), 0, 0, 0);
    yield;

    // Three generations of one family.
    this.sitOutside(home, ...first, { woman: true, dye: 0, as: 'elder' });
    this.add('the mother', -2, 0.6, Math.PI + 0.3, 'work', { woman: true });
    this.add('the father', -8, 3, 0, 'walk', { route: [{ x: -10.6, z: 2.8, wait: 7, act: 'stand', facing: -1.7 }, { x: -4, z: 5 }, { x: 2.4, z: 6.2, wait: 7, act: 'work', facing: 1.2 }, { x: -4, z: 5 }] });
    for (let i = 0; i < 2; i++) this.add('a child', -1 - i, 4, 0, 'walk', { child: true, woman: i === 1, route: [{ x: 0.2, z: 3 + i * 0.5 }, { x: -5, z: 6.5 + i * 0.5 }, { x: -2, z: 11 - i * 0.6, wait: 1 + i }, { x: 1.6, z: 9.8 - i * 0.6 }] });
    for (let i = 0; i < 3; i++) this.beast('goat', -16 + i * 1.7, -0.2 + i * 1.1, this.rand() * 6);
    if (families === 1) return;
    yield;

    // And another across the yard.
    const second = [8.5, -1.5, -1.2, true] as const, other = buildHumbleHome('aurenni', { seed: 'lone2', tallest: 4, tiles: 0.1, garden: false, face: false, cloth: ['#4d6b62', '#d8c9a8', '#b98a54'] });
    this.house(other, ...second);
    this.sitOutside(other, ...second, { dye: 1 });
    this.add('a vine-dresser', 11.8, 9.6, Math.PI / 2, 'work', { woman: true });
    this.add('a gardener', 0.5, -7.7, -1.07, 'work', { woman: true });
    this.add('someone leaning on the pen', -10.7, 0.6, -1.6, 'talk');
  }
}

// A cart or two drawn up by themselves, with a few horses and one fire each, gone by next month.
const ROUND = [{ x: 0, z: 15 }, { x: 13, z: 13 }, { x: 18, z: 1 }, { x: 12, z: -12 }, { x: 0, z: -14.5 }, { x: -13, z: -12 }, { x: -18, z: 0 }, { x: -15, z: 12.5 }];

export class HarganHomestead extends Village {
  constructor(material: THREE.Material, families: Families) {
    super(material, 'hargan');
    this.begin(this.build(families));
  }

  private *build(families: Families) {
    this.turf(-REACH, -REACH, REACH, REACH, 0.03, 0.5, (x, z) => {
      const rough = uneven(x, z), fires = 1 - soft(Math.hypot((x - (families - 1.5) * 1.5) * 0.8, z - 1.5) + rough, 1.8, 5);
      const round = 1 - soft(fromPath(x, z, ROUND, true) + rough * 0.4, 0.3, 1.2), line = 1 - soft(Math.hypot(Math.max(0, Math.abs(x + 10) - 2.5), z - 7.8) + rough, 0.8, 2.6);
      const ruts = 1 - soft(Math.abs(fromPath(x, z, TRACK) - 1.05), 0.15, 0.5);
      return Math.max(fires * 0.9, round * 0.6, line, z > 5 ? ruts * 0.9 : 0) * fading(x, z);
    });
    const first = [-5.5, -3, 0.55, true] as const, home = buildHumbleHome('hargan', { seed: 'lone', felt: ['#a59a82', '#8f7a60', '#b0a58d', '#8b8c88'], cloth: ['#c08a3a', '#e2d7bd', '#3c5878'] });
    this.house(home, ...first);
    yield;
    const b = new Builder('hargan-homestead');
    hitchingLine(b, -13.2, -6.8, 9);
    if (families === 2) feltLine(b, 14, 8, ['#8e3b2c', '#3c5878']);
    this.put(b.build(), 0, 0, 0);
    yield;

    this.sitOutside(home, ...first, { dye: 2, as: 'elder' });
    this.add('the mother', -2, 1.85, Math.PI, 'work', { woman: true });
    this.add('the father', -11, 7.1, Math.PI / 2, 'work', { dye: 0 });
    [-12.1, -10, -8].forEach((x, i) => this.beast('horse', x, 7.2, (i - 1) * 0.12, { saddle: i === 1 ? undefined : ['#c08a3a', , '#8e3b2c'][i] }));
    this.add('a child', 1, 5, 0, 'walk', { child: true, route: [{ x: 0.5, z: 4 }, { x: 5.5, z: 6.5 }, { x: 1, z: 10.5, wait: 2 }, { x: -3.5, z: 6 }] });
    this.ride(ROUND, -10, 14, 2.8, { child: true, woman: true, size: 0.72, saddle: '#3c5878' });
    for (const [x, z, facing, size] of [[6, -20, 1.1, 1], [8, -18.4, 1.5, 0.6]]) this.beast('horse', x, z, facing, { size });
    if (families === 1) return;
    yield;

    const second = [6.5, -3, -0.55, false] as const, other = buildHumbleHome('hargan', { seed: 'lone2', felt: ['#8b8c88', '#7f807c', '#989993', '#73746f'], cloth: ['#8e3b2c', '#d8cdb4', '#4d6b62'] });
    this.house(other, ...second);
    this.sitOutside(other, ...second, { woman: true, dye: 1 });
    this.add('someone hanging felt', 11.2, 9, Math.PI, 'work', { woman: true });
    this.add('a neighbour', 0.2, 3.1, 1.5, 'talk'); this.add('a neighbour', 1.4, 3.1, -1.5, 'stand', { woman: true });
  }
}

// A hut or two off the end of a jetty, with the eels hung out to dry, and a boat each.
const LANDING = [{ x: 0.4, z: 13 }, { x: 1.2, z: 22 }, { x: -1, z: 36 }];

export class LethmariHomestead extends Waterside {
  constructor(material: THREE.Material, families: Families) {
    super(material, 'lethmari', { z: -62, rx: 112, rz: 71 });
    this.begin(this.build(families));
  }

  private *build(families: Families) {
    const b = new Builder('lethmari-homestead');
    // The jetty starts from a stone the ancients tied their own boats to.
    this.walkway(b, [[0.4, 12.6], [0, 3], [-0.2, -5]], 1.7, 1, 1, true);
    this.deck(0.7, -9, 0.7, -4.8, 4.4, 1);
    for (let i = 0; i < 14; i++) b.box(0.7 + b.random(-0.08, 0.08), 0.92 + b.random(0, 0.02), -8.85 + i * 0.3, 4.4, 0.075, 0.27, ['#8d8478', '#7d7468', '#9a9184'][i % 3], false);
    for (const x of [-1.3, 2.7]) for (const z of [-8.6, -5.2]) b.limb([[x * 1.1, -3.4, z], [x, 1.15, z]], [0.14, 0.1], '#7d7468', 7, 0.1);
    b.box(1.4, 1, -7.2, 1.3, 0.1, 1.3, '#a5765a');
    hearth(b, 1.4, -7.2, 1.1);
    for (const z of [-8.7, -5.6]) b.limb([[-1.2, 1, z], [-1.2, 2.75, z]], [0.055, 0.045], '#5d4c3a', 6);
    eels(b, [-1.2, 2.65, -8.6], [-1.2, 2.65, -5.7], 12);
    b.wall(-1.2, -7.15, 0.2, 3, 2.6);
    traps(b, 3.6, this.groundAt(3.6, 13.5), 13.6);
    stack(b, { x: -2.4, z: 12.4, w: 1.5, d: 1.5, y0: -0.4, y1: 0.95, stone: 1.5 });
    b.drum(-2.4, 0.95, 12.4, 0.42, 0.38, 0.75, OLD_PALE, 14).drum(-2.4, 1.7, 12.4, 0.55, 0.5, 0.25, OLD_PALE, 14).wall(-2.4, 12.4, 1.5, 1.5, 1.9);
    fallenStones(b, -4.2, 12.2, 7, 1.1, 1.2);
    yield;
    for (const [x, z, s] of [[-12, 15.5, 1.4], [15, 18, 1.2]]) {
      b.posed([x, this.groundAt(x, z) - 0.1, z], [0, x, 0], () => drawTree(b, 'willow', s));
      b.solid.push({ x, z, w: 0.9 * s, d: 0.9 * s, y0: 0, y1: 4 });
    }
    // Their decks overlap the jetty's edge, or you'd step down between them.
    const first = [-3.45, -0.6, Math.PI / 2 - 0.06, false] as const, home = buildHumbleHome('lethmari', { seed: 'lone', steep: 1.9 });
    const second = [3.33, 1.2, -Math.PI / 2 - 0.05, false] as const, other = buildHumbleHome('lethmari', { seed: 'lone2', paint: ['#d9a441', '#8f4a5c'], reed: ['#a39a86', '#968d78', '#b0a792', '#877e6a'], steep: 1.5, net: false });
    this.house(home, ...first);
    if (families === 2) this.house(other, ...second);
    yield;
    for (const [x, z, spread, many] of [[-11, 7, 4, 110], [11, 8, 4, 110], [4.5, 9.5, 2, 30]]) this.reeds(b, x, z, spread, many);
    this.country((x, z) => {
      const rough = uneven(x, z);
      return Math.max(1 - soft(fromPath(x, z, LANDING) + rough * 0.4, 0.5, 1.6), 1 - soft(Math.hypot(x - 1.5, z - 14) + rough, 1.5, 4)) * 0.9;
    });
    this.put(b.build(), 0, 0, 0, false, 0);
    yield;

    this.sitOutside(home, ...first, { dye: 2, as: 'elder' });
    this.add('the mother', 1.4, -5.9, Math.PI, 'work', { woman: true });
    this.add('the father', 0, 8, 0, 'walk', { dye: 0, route: [{ x: 0.1, z: 8 }, { x: -0.2, z: -4 }, { x: -0.6, z: -6.4, wait: 8, act: 'work', facing: -Math.PI / 2 }, { x: -0.2, z: -4 }, { x: 0.2, z: 8 }, { x: 0.5, z: 12.9 }, { x: 3.5, z: 15, wait: 7, act: 'work', facing: Math.PI }, { x: 0.5, z: 12.9 }] });
    this.dangle('a child fishing', 1.2, -8.9, Math.PI, { child: true, holds: 'rod' });
    this.boat({ hex: '#d9694a', long: 4.4, course: [[-8, -13], [2, -15], [12, -12], [14, -6], [8, -10], [-2, -12]], speed: 0.8, crew: [{ act: 'pole', holds: 'pole', z: -1.5, woman: true, child: true }, { act: 'sit', z: 0.72, child: true }] });
    this.flock([[-7.5, 6], [-3, 6.5], [-2.5, 4.5], [-7, 4]], 5);
    if (families === 1) return;

    this.sitOutside(other, ...second, { woman: true, dye: 1 });
    this.add('a neighbour', 2.1, -5.5, -2.6, 'talk');
    this.boat({ hex: '#2f8a8c', x: -13, z: -9, facing: 2.2, crew: [{ act: 'sit', z: 0.86, holds: 'rod', woman: true }] });
  }
}

// A roof or two of turf in a gap in the trees, with hives, and a mound of charcoal burning if there are hands enough.
const RIDE = [{ x: 0.5, z: 3 }, { x: 1, z: 12 }, { x: -1.5, z: 22 }, { x: 1.5, z: 30 }, { x: 1, z: 54 }];

export class BrennoiHomestead extends Woodland {
  constructor(material: THREE.Material, families: Families) {
    super(material, 'brennoi');
    this.begin(this.build(families));
  }

  private *build(families: Families) {
    const out = 46, MOUND = { x: -12, z: 8 }, two = families === 2;
    const near = (x: number, z: number, px: number, pz: number, r: number) => Math.hypot(x - px, z - pz) < r;
    this.turf(-out - 8, -out - 8, out + 8, out + 8, 0.03, 0.5, (x, z) => {
      const rough = uneven(x, z), yard = 1 - soft(Math.hypot(x, z - 1.5) + rough, 2, 5.5), litter = soft(Math.hypot(x, z) + rough * 4, 9, 17) * 0.5 + rough * 0.12;
      const way = 1 - soft(fromPath(x, z, RIDE) + rough * 0.4, 0.4, 1.5), mound = two ? 1 - soft(Math.hypot(x - MOUND.x, z - MOUND.z) + rough, 2.5, 4.5) : 0;
      return Math.max(yard * 0.85, litter, way * 0.85, mound, 0) * soft(out + 8 - Math.max(Math.abs(x), Math.abs(z)), 0, 7);
    });
    const first = [-5.5, -5, 0.6, false] as const, home = buildHumbleHome('brennoi', { seed: 'lone', army: 'riders', bloom: '#e8b14a', hives: false });
    const second = [7, -4.5, -0.75, true] as const, other = buildHumbleHome('brennoi', { seed: 'lone2', turf: ['#6f7f3c', '#7d8a45', '#647538'], bloom: '#e8e4d6', hives: false });
    this.house(home, ...first);
    yield;
    const b = new Builder('brennoi-homestead'), hives: [number, number][] = [[10.5, 5.5], [12, 4.5], [13.4, 5.8], [11.8, 7.2]];
    hearth(b, 0.6, 1.8);
    for (const [x, z] of hives) logHive(b, x, z);
    // Two trees at the way in, with bells on a line between them, and a soldier's helmet for a lamp.
    this.tree(b, 'oak', -5, 15.5, 1.6, 2.5); this.tree(b, 'oak', 5.4, 14.8, 1.5, 2.2);
    const line = (t: number): Point => [-4.7 + 9.8 * t, 3.5 - Math.sin(t * Math.PI) * 0.5, 15.4 - 0.6 * t];
    for (let i = 0; i < 12; i++) beam(b, line(i / 12), line((i + 1) / 12), 0.015, '#c9b98f', 4);
    for (let i = 1; i < 10; i++) if (i !== 5) bell(b, ...line(i / 10), 0.12 + (i * 7 % 4) * 0.11, 0.08 + (i * 5 % 4) * 0.02);
    b.limb([[-2.9, -0.4, 10], [-2.9, 2.4, 10]], [0.075, 0.05], '#5f4630', 6); beam(b, [-2.9, 2.3, 10], [-2.4, 2.5, 10], 0.035, '#5f4630');
    helmetLamp(b, -2.45, 2.48, 10, 'riders');
    b.wall(-2.9, 10, 0.15, 0.15, 2.3);
    // A great tree with a swing, and what firewood is left to split.
    this.tree(b, 'oak', -11.5, 1.5, 2.3, 4);
    bough(b, [[-11.5, 6.2, 1.5], [-9.4, 6.6, 3], [-7.6, 6.5, 4.3]], [0.3, 0.2, 0.12], '#5f4a35', 7);
    b.drum(3.8, 0, 2.6, 0.36, 0.33, 0.5, '#755a3e', 9).drum(3.8, 0.5, 2.6, 0.12, 0.12, 0.4, '#c69a63', 7).wall(3.8, 2.6, 0.6, 0.6, 0.8);
    for (let i = 0; i < 9; i++) b.posed([4.7 + b.random(-0.4, 0.5), 0.08, 2.8 + b.random(-0.6, 0.6)], [Math.PI / 2, 0, i], () => b.drum(0, -0.22, 0, 0.1, 0.1, 0.44, i % 2 ? '#c69a63' : '#8b6a48', 5));
    if (two) charcoalMound(b, MOUND.x, MOUND.z, 1.8);
    yield;
    this.wood(out, (x, z) => near(x, z, 0, 2, 10.5) || near(x, z, first[0], first[1], 6.2) || near(x, z, second[0], second[1], two ? 6.2 : 3) || near(x, z, 12, 5.8, 4.5)
      || near(x, z, -11.5, 1.5, 6) || (two && near(x, z, MOUND.x, MOUND.z, 5)) || near(x, z, -5, 15.5, 3.2) || near(x, z, 5.4, 14.8, 3.2) || fromPath(x, z, RIDE) < 2.6);
    this.thicket(() => out - 5, (x, z) => fromPath(x, z, RIDE) < 3.5);
    this.put(b.build(), 0, 0, 0);
    this.hum(hives.map(([x, z]): Point => [x, 0.6, z + 0.3]), 7);
    yield;

    this.sitOutside(home, ...first, { woman: true, dye: 1, as: 'elder' });
    this.add('the mother', 0.6, 0.55, 0, 'work', { woman: true });
    this.add('the father', 3.8, 1.75, 0, 'work', { dye: 0 });
    this.add('someone at the hives', 9.6, 8, 0, 'walk', { route: [{ x: 10.4, z: 6.8, wait: 8, act: 'work', facing: Math.PI }, { x: 5.5, z: 8 }, { x: 1.5, z: 4.5, wait: 4, act: 'talk', facing: -2.8 }, { x: 5.5, z: 8 }] });
    this.swing([-8, 6.45, 4], 5.8, 0.9, { child: true, woman: true });
    this.add('a child', -3, 6, 0, 'walk', { child: true, route: [{ x: -2.6, z: 5 }, { x: 3.4, z: 8.5 }, { x: 0.5, z: 12.5, wait: 2 }, { x: -1.8, z: 8 }] });
    this.beast('doe', 5.6, 11.4, -0.8);
    if (!two) return;
    yield;

    this.house(other, ...second);
    this.sitOutside(other, ...second, { dye: 2 });
    this.smokeAt(MOUND.x, 1.6, MOUND.z, 10);
    this.add('a charcoal burner', MOUND.x + 2.4, MOUND.z + 0.6, -1.9, 'work', { dye: 1 });
    this.add('a neighbour', 5, 5.6, -1.8, 'talk', { woman: true }); this.add('a neighbour', 3.9, 5.2, 1.3, 'stand');
  }
}
