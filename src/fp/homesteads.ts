// Where one or two families of a nation live by themselves, for village.html.
// They're a fraction of a village's size, so they fit in far more places, and
// are meant to be met with far more often. Nobody here leads, trades or keeps
// anything sacred: for that you need the village. The way in is from +z.

import * as THREE from 'three';
import { buildHumbleHome } from './humbleHomes';
import { OLD_PALE, fallenStones, stack } from './masonry';
import { Builder } from './modelBuilder';
import { treeShape } from './trees';
import { Village, fromPath } from './village';
import { feltLine, hitchingLine, pen, vines } from './villageProps';

export type Families = 1 | 2;

const soft = THREE.MathUtils.smoothstep, REACH = 34; // metres the worn ground goes out to
const TRACK = [{ x: 0, z: 3 }, { x: 0.6, z: 12 }, { x: -1.2, z: 22 }, { x: 0.8, z: 36 }];
const uneven = (x: number, z: number) => Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 1.1 - x * 0.4) * 0.5 + Math.sin(x * 3.1) * Math.sin(z * 2.7) * 0.25;
const fading = (x: number, z: number) => soft(REACH - Math.max(Math.abs(x), Math.abs(z)), 0, 8);

// In the corner of one old ruin: a garden, a few goats, and the well that's the reason anyone stayed.
export class AurenniHomestead extends Village {
  constructor(material: THREE.Material, families: Families) {
    super(material, 'aurenni');
    this.turf(-REACH, -REACH, REACH, REACH, 0.03, 0.5, (x, z) => {
      const rough = uneven(x, z), yard = 1 - soft(Math.hypot(x + 0.5, (z - 2.5) * 0.9) + rough, 2.5, 6.5), well = 1 - soft(Math.hypot(x - 4.5, z - 7) + rough, 1.8, 3.4);
      return Math.max(yard * 0.85, well, 1 - soft(fromPath(x, z, TRACK) + rough * 0.4, 0.4, 1.4)) * fading(x, z);
    });
    const first = [-5.5, -5, 0.5, false] as const, home = buildHumbleHome('aurenni', { seed: 'lone', tallest: 6.2, column: false });
    this.house(home, ...first);
    this.ruin('well', 'old', 4.5, 7, 0.4);

    const b = new Builder('aurenni-homestead');
    // What's left of a gateway, the track going through it.
    for (const [x, z, drums] of [[-3.4, 13.4, 3], [4, 13, 1]]) {
      stack(b, { x, z, w: 1.2, d: 1.2, y0: -0.3, y1: 0.35, stone: 1.2 });
      for (let k = 0; k < drums; k++) b.drum(x + b.random(-0.04, 0.04), 0.35 + k * 0.9, z, 0.44 - k * 0.012, 0.43 - k * 0.012, 0.88, k === 1 ? '#c9b59a' : OLD_PALE, 14);
      b.wall(x, z, 1.1, 1.1, 0.35 + drums * 0.9);
    }
    b.posed([6.4, 0.4, 14], [0, 0.5, Math.PI / 2], () => b.drum(0, -0.45, 0, 0.42, 0.42, 0.88, OLD_PALE, 14));
    fallenStones(b, -5.6, 14.2, 7, 1, 1.2);
    pen(b, [[-17.5, -1], [-13, -2.5], [-11.5, 1.5], [-14, 5], [-18, 4]]);
    for (const [x, z, s, kind] of [[-10.5, -13, 1.35, 'oak'], [14.5, -10, 1, 'birch']] as const) {
      b.posed([x, -0.1, z], [0, x, 0], () => b.addColored(treeShape(kind).scale(s, s, s)));
      b.solid.push({ x, z, w: 0.9 * s, d: 0.9 * s, y0: 0, y1: 4 });
    }
    if (families === 2) vines(b, 12.5, 7, 2, 4);
    this.put(b.build(), 0, 0, 0);

    // Three generations of one family.
    this.sitOutside(home, ...first, { woman: true, dye: 0 });
    this.add('the mother', -2, 0.6, Math.PI + 0.3, 'work', { woman: true });
    this.add('the father', -8, 3, 0, 'walk', { route: [{ x: -10.6, z: 2.8, wait: 7, act: 'stand', facing: -1.7 }, { x: -4, z: 5 }, { x: 2.4, z: 6.2, wait: 7, act: 'work', facing: 1.2 }, { x: -4, z: 5 }] });
    for (let i = 0; i < 2; i++) this.add('a child', -1 - i, 4, 0, 'walk', { child: true, woman: i === 1, route: [{ x: 0.2, z: 3 + i * 0.5 }, { x: -5, z: 6.5 + i * 0.5 }, { x: -2, z: 11 - i * 0.6, wait: 1 + i }, { x: 1.6, z: 9.8 - i * 0.6 }] });
    for (let i = 0; i < 3; i++) this.beast('goat', -16 + i * 1.7, -0.2 + i * 1.1, this.rand() * 6);
    if (families === 1) return;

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
    this.turf(-REACH, -REACH, REACH, REACH, 0.03, 0.5, (x, z) => {
      const rough = uneven(x, z), fires = 1 - soft(Math.hypot((x - (families - 1.5) * 1.5) * 0.8, z - 1.5) + rough, 1.8, 5);
      const round = 1 - soft(fromPath(x, z, ROUND, true) + rough * 0.4, 0.3, 1.2), line = 1 - soft(Math.hypot(Math.max(0, Math.abs(x + 10) - 2.5), z - 7.8) + rough, 0.8, 2.6);
      const ruts = 1 - soft(Math.abs(fromPath(x, z, TRACK) - 1.05), 0.15, 0.5);
      return Math.max(fires * 0.9, round * 0.6, line, z > 5 ? ruts * 0.9 : 0) * fading(x, z);
    });
    const first = [-5.5, -3, 0.55, true] as const, home = buildHumbleHome('hargan', { seed: 'lone', felt: ['#a59a82', '#8f7a60', '#b0a58d', '#8b8c88'], cloth: ['#c08a3a', '#e2d7bd', '#3c5878'] });
    this.house(home, ...first);
    const b = new Builder('hargan-homestead');
    hitchingLine(b, -13.2, -6.8, 9);
    if (families === 2) feltLine(b, 14, 8, ['#8e3b2c', '#3c5878']);
    this.put(b.build(), 0, 0, 0);

    this.sitOutside(home, ...first, { dye: 2 });
    this.add('the mother', -2, 1.85, Math.PI, 'work', { woman: true });
    this.add('the father', -11, 7.1, Math.PI / 2, 'work', { dye: 0 });
    [-12.1, -10, -8].forEach((x, i) => this.beast('horse', x, 7.2, (i - 1) * 0.12, { saddle: i === 1 ? undefined : ['#c08a3a', , '#8e3b2c'][i] }));
    this.add('a child', 1, 5, 0, 'walk', { child: true, route: [{ x: 0.5, z: 4 }, { x: 5.5, z: 6.5 }, { x: 1, z: 10.5, wait: 2 }, { x: -3.5, z: 6 }] });
    this.ride(ROUND, -10, 14, 2.8, { child: true, woman: true, size: 0.72, saddle: '#3c5878' });
    for (const [x, z, facing, size] of [[6, -20, 1.1, 1], [8, -18.4, 1.5, 0.6]]) this.beast('horse', x, z, facing, { size });
    if (families === 1) return;

    const second = [6.5, -3, -0.55, false] as const, other = buildHumbleHome('hargan', { seed: 'lone2', felt: ['#8b8c88', '#7f807c', '#989993', '#73746f'], cloth: ['#8e3b2c', '#d8cdb4', '#4d6b62'] });
    this.house(other, ...second);
    this.sitOutside(other, ...second, { woman: true, dye: 1 });
    this.add('someone hanging felt', 11.2, 9, Math.PI, 'work', { woman: true });
    this.add('a neighbour', 0.2, 3.1, 1.5, 'talk'); this.add('a neighbour', 1.4, 3.1, -1.5, 'stand', { woman: true });
  }
}
