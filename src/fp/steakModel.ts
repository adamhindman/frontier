// A steak, and the flat-topped stone in a campfire's ring that steaks cook on.
// Visuals only; the rules are in cooking.ts.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BURN_DAYS, COOK_DAYS, STEAKS } from './cooking';
import { outOfDoors } from './environment';

// In metres from the middle of the fire, with the stone towards +x.
const STONE = { out: 0.69, top: 0.17, depth: 0.4, width: 0.76 };

export const FLAT_STONE = (() => {
  // Its outline, roughly squared, as shares of half its depth and width.
  const outline: [number, number][] = [[-0.9, -0.8], [-0.35, -1], [0.55, -0.94], [0.95, -0.55], [1, 0.3], [0.8, 0.86], [0.1, 1], [-0.75, 0.9], [-1, 0.35], [-0.96, -0.3]];
  const at = (i: number, y: number, size: number) => {
    const [u, v] = outline[i % outline.length];
    return [STONE.out + u * size * STONE.depth / 2, y, v * size * STONE.width / 2];
  };
  const points: number[] = [], rings = [[-0.2, 0.95], [0.05, 1.06], [STONE.top - 0.025, 1.02], [STONE.top, 0.95], [STONE.top, 0.75], [STONE.top, 0.45]]; // the top in small faces, for the soot
  for (let i = 0; i < outline.length; i++) {
    for (let r = 0; r < rings.length - 1; r++) {
      const [y0, s0] = rings[r], [y1, s1] = rings[r + 1];
      const a = at(i, y0, s0), b = at(i + 1, y0, s0), c = at(i + 1, y1, s1), d = at(i, y1, s1);
      points.push(...a, ...c, ...b, ...a, ...d, ...c);
    }
    points.push(STONE.out, STONE.top, 0, ...at(i + 1, STONE.top, 0.45), ...at(i, STONE.top, 0.45));
  }
  // The stones it's merged with are unindexed, with normals and uvs.
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(points.length / 3 * 2), 2));
  g.computeVertexNormals();
  return g;
})();

// Where a click takes hold of the stone: a little past its edges, so a near
// miss doesn't put the fire out.
const PAST = 0.04;
export const STONE_BOX = new THREE.Box3(
  new THREE.Vector3(STONE.out - STONE.depth / 2 - PAST, 0, -STONE.width / 2 - PAST),
  new THREE.Vector3(STONE.out + STONE.depth / 2 + PAST, STONE.top, STONE.width / 2 + PAST));

// The places for steaks lie in a row along z.
const SPACING = 0.225;
const placeZ = (place: number) => (place - (STEAKS - 1) / 2) * SPACING;
export const placeNearest = (z: number) => THREE.MathUtils.clamp(Math.round(z / SPACING + (STEAKS - 1) / 2), 0, STEAKS - 1);

// A slab of meat lying flat, its long way along x, its underside at y = 0.
function slab(outline: [number, number][], thick: number, bevel: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(outline.map(([x, y]) => new THREE.Vector3(x, y, 0)), true);
  const shape = new THREE.Shape(curve.getPoints(28).slice(0, -1).map(p => new THREE.Vector2(p.x, p.y)));
  return new THREE.ExtrudeGeometry(shape, { depth: thick - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, steps: 1 })
    .translate(0, 0, bevel).rotateX(-Math.PI / 2);
}
const LEAN = slab([[-0.105, 0.005], [-0.08, 0.05], [-0.02, 0.058], [0.05, 0.052], [0.1, 0.02], [0.095, -0.025], [0.04, -0.045], [-0.03, -0.038], [-0.085, -0.036]], 0.034, 0.009);
// The fat shows as a rim along one side, with a round of bone at the thick end.
const FAT = slab([[-0.11, 0.012], [-0.085, 0.066], [-0.02, 0.074], [0.055, 0.067], [0.112, 0.028], [0.09, 0], [0, 0.005], [-0.08, 0]], 0.029, 0.008);
const BONE = new THREE.CylinderGeometry(0.014, 0.014, 0.037, 9).translate(0.066, 0.0185, -0.012);

// How it looks, by how long it's been on: red until it's nearly done, brown
// while it's good to eat, and black once it's burnt. These are only ever seen
// right by a lit fire, whose strong orange light makes red about six times
// brighter and green twice, so they're dark and bluish to come out right.
const LOOKS = [0, 0.6, 1, 1.6, 2].map((at, i) => ({
  at: at * COOK_DAYS,
  lean: new THREE.Color(['#592836', '#4f2f36', '#2f3027', '#25271f', '#080908'][i]),
  fat: new THREE.Color(['#74857c', '#70806c', '#55624a', '#434a35', '#0b0c0b'][i]),
  bone: new THREE.Color(['#7a8f88', '#768a7c', '#5f7868', '#505f4e', '#141614'][i]),
}));

// A trout lying on its side: its body in place of the lean, its fins and tail
// of the fat, and its eye of the bone. Silver, then golden, then black.
const BODY = slab([[0.155, 0], [0.12, 0.028], [0.05, 0.045], [-0.03, 0.036], [-0.1, 0.012], [-0.1, -0.012], [-0.03, -0.034], [0.05, -0.042], [0.12, -0.026]], 0.036, 0.012);
const FINS = mergeGeometries([
  slab([[-0.095, 0.008], [-0.125, 0.03], [-0.158, 0.048], [-0.142, 0], [-0.158, -0.048], [-0.125, -0.03], [-0.095, -0.008]], 0.014, 0.004).translate(0, 0.01, 0),
  slab([[0.03, 0.035], [0, 0.066], [-0.035, 0.056], [-0.02, 0.03]], 0.012, 0.004).translate(0, 0.012, 0),
])!;
const EYE = new THREE.CylinderGeometry(0.0065, 0.0065, 0.004, 8).translate(0.122, 0.036, -0.006);
const FISH_LOOKS = LOOKS.map(({ at }, i) => ({
  at,
  lean: new THREE.Color(['#5a7078', '#566a68', '#4a4c34', '#33301f', '#080908'][i]),
  fat: new THREE.Color(['#3c4c48', '#3a4640', '#303222', '#221f15', '#060606'][i]),
  bone: new THREE.Color(['#0a0c0c', '#1a2020', '#5f7868', '#4a5648', '#101010'][i]),
}));

export class SteakModel {
  readonly group = new THREE.Group();
  private mats: THREE.MeshLambertMaterial[];
  private looks: typeof LOOKS;

  // On its place on the stone, each lying a little differently.
  constructor(place: number, fish = false) {
    this.looks = fish ? FISH_LOOKS : LOOKS;
    this.mats = (fish ? [BODY, FINS, EYE] : [LEAN, FAT, BONE]).map(g => {
      const mat = outOfDoors(new THREE.MeshLambertMaterial(), 0.8);
      this.group.add(new THREE.Mesh(g, mat));
      return mat;
    });
    this.group.position.set(STONE.out + [0.01, -0.015, 0.012][place % 3], STONE.top, placeZ(place));
    this.group.rotation.y = [0.14, -0.1, 0.2][place % 3];
  }

  update(days: number) {
    const { looks } = this, i = Math.max(1, looks.findIndex(l => l.at >= days)), past = days >= BURN_DAYS;
    const a = looks[past ? looks.length - 2 : i - 1], b = looks[past ? looks.length - 1 : i];
    const t = past ? 1 : (days - a.at) / (b.at - a.at);
    (['lean', 'fat', 'bone'] as const).forEach((part, k) => this.mats[k].color.copy(a[part]).lerp(b[part], t));
    // It draws in as it cooks.
    const shrunk = 1 - 0.14 * Math.min(1, days / BURN_DAYS);
    this.group.scale.set(shrunk, 1, shrunk);
  }

  dispose() { for (const m of this.mats) m.dispose(); }
}
