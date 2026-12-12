// Models for the features in landmarks.ts, and their collision. Geometry is
// built once per variant, in metres with the base at the origin. Hillsides have
// no model: the ground material paints them (see setHillsides).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createModelMaterial, setHillsides } from './environment';
import { HILLSIDE_RADIUS, kindOf, randomFrom, type Landmark, type Landmarks, type Reach } from './landmarks';
import { turn, type Block, type Solids } from './solids';

type Ground = (x: number, z: number) => number;
type Local = Omit<Block, 'rot'> & { rot?: number };
interface Model { geometry: THREE.BufferGeometry; solid: Local[] }

const ROCK = '#8d7f6c', STONE = '#a3977c', PALE = '#cfc8b8', DARK = '#6d6250';

// Collects coloured parts into one mesh.
class Builder {
  private parts: THREE.BufferGeometry[] = [];
  readonly solid: Local[] = [];
  private rand: () => number;
  constructor(seed: string) { this.rand = randomFrom(seed); }

  add(geo: THREE.BufferGeometry, hex: string, varied = 0.12): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    const base = new THREE.Color(hex), c = new THREE.Color(), n = g.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    // Shade each face a little differently, so large shapes don't look like plastic.
    for (let i = 0; i < n; i += 3) {
      c.copy(base).multiplyScalar(1 + (this.rand() - 0.5) * 2 * varied);
      for (let k = 0; k < 3; k++) c.toArray(colors, (i + k) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }

  // A tapering, irregular trunk or pillar following points, with a radius at each.
  limb(points: [number, number, number][], radii: number[], hex: string, sides = 7, rough = 0): this {
    const positions: number[] = [];
    const rings = points.map(([x, y, z], i) => Array.from({ length: sides }, (_, k) => {
      const a = k / sides * Math.PI * 2, r = radii[i] * (1 + (this.rand() - 0.5) * rough);
      return [x + Math.cos(a) * r, y + (this.rand() - 0.5) * rough * radii[i] * 0.6, z + Math.sin(a) * r];
    }));
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) {
      const a = rings[i][k], b = rings[i][(k + 1) % sides], c = rings[i + 1][k], d = rings[i + 1][(k + 1) % sides];
      positions.push(...a, ...c, ...b, ...b, ...c, ...d);
    }
    const top = rings[rings.length - 1], tip = points[points.length - 1];
    for (let k = 0; k < sides; k++) positions.push(...top[k], tip[0], tip[1] + radii[radii.length - 1] * 0.5, tip[2], ...top[(k + 1) % sides]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.computeVertexNormals();
    return this.add(g, hex);
  }

  box(x: number, y0: number, z: number, w: number, h: number, d: number, hex: string, solid = true): this {
    if (solid) this.solid.push({ x, z, w, d, y0, y1: y0 + h });
    return this.add(new THREE.BoxGeometry(w, h, d).translate(x, y0 + h / 2, z), hex);
  }

  blob(x: number, y: number, z: number, rx: number, ry: number, hex: string): this {
    return this.add(new THREE.IcosahedronGeometry(1, 1).scale(rx, ry, rx).translate(x, y, z), hex, 0.18);
  }

  wall(x: number, z: number, w: number, d: number, y1: number) { this.solid.push({ x, z, w, d, y0: -8, y1 }); return this; }

  build(): Model { return { geometry: mergeGeometries(this.parts)!, solid: this.solid }; }
}

const MODELS: Record<string, Record<string, (b: Builder) => void>> = {
  spire: {
    split(b) {
      b.limb([[0, -12, 0], [0, 12, 0], [0, 26, 0]], [21, 15, 12], ROCK, 10, 0.25);
      b.limb([[-6, 22, 0], [-10, 48, 0], [-13, 74, 1], [-15, 95, 2]], [8, 7, 4.5, 1.2], ROCK, 8, 0.3);
      b.limb([[6, 22, 0], [10, 44, 0], [14, 64, -1], [17, 80, -2]], [8, 6.5, 4, 1], ROCK, 8, 0.3);
      b.wall(0, 0, 30, 30, 26);
    },
    leaning(b) {
      b.limb([[0, -12, 0], [2, 12, 0], [9, 36, 0], [20, 62, 0], [34, 84, 0], [42, 94, 0]], [19, 15, 11.5, 9, 5, 1.2], ROCK, 10, 0.28);
      b.wall(0, 0, 27, 27, 30);
    },
    pierced(b) {
      b.limb([[0, -12, 0], [0, 14, 0], [0, 40, 0]], [20, 16, 14], ROCK, 10, 0.22);
      b.limb([[-9, 36, 0], [-13, 50, 0], [-11, 64, 0]], [6, 4.5, 5.5], ROCK, 8, 0.2);
      b.limb([[9, 36, 0], [13, 50, 0], [11, 64, 0]], [6, 4.5, 5.5], ROCK, 8, 0.2);
      b.limb([[0, 60, 0], [0, 72, 0], [1, 84, 0], [2, 95, 0]], [17, 11, 6, 1.2], ROCK, 10, 0.22);
      b.wall(0, 0, 29, 29, 40);
    },
  },
  giant_tree: {
    dead(b) {
      const W = '#d9d3c6';
      b.limb([[0, -6, 0], [0, 6, 0], [1, 30, 0], [-1, 52, 1], [2, 74, 0]], [8, 5, 3.6, 2.4, 0.4], W, 9, 0.15);
      const arms: [number, number, number, number][] = [[0.3, 26, 24, 20], [2.4, 32, 26, 18], [4.3, 38, 22, 20], [1.3, 46, 18, 18], [3.5, 52, 15, 14], [5.5, 44, 20, 12]];
      for (const [a, y, reach, rise] of arms) {
        const x = Math.cos(a), z = Math.sin(a);
        b.limb([[0, y, 0], [x * reach * 0.5, y + rise * 0.3, z * reach * 0.5], [x * reach, y + rise, z * reach]], [1.8, 1.2, 0.25], W, 6, 0.15);
        b.limb([[x * reach * 0.5, y + rise * 0.3, z * reach * 0.5], [x * reach * 0.9 - z * 5, y + rise * 0.5, z * reach * 0.9 + x * 5]], [0.9, 0.2], W, 5, 0.1);
      }
      b.wall(0, 0, 9, 9, 40);
    },
    flat(b) {
      b.limb([[0, -6, 0], [0, 5, 0], [2, 30, 1], [0, 58, 0]], [8, 4.5, 3.2, 2.6], '#6b5238', 9, 0.15);
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
        b.limb([[0, 44 + i % 3 * 3, 0], [x * 14, 58, z * 14], [x * 25, 65, z * 25]], [1.8, 1.2, 0.6], '#6b5238', 6, 0.1);
        b.blob(x * 24, 68, z * 24, 17, 4.5, '#4d7437');
      }
      b.blob(0, 70, 0, 25, 5.5, '#587f3d');
      b.wall(0, 0, 8, 8, 40);
    },
    twin(b) {
      for (const s of [-1, 1]) {
        b.limb([[s * 2, -6, 0], [s * 5, 8, 0], [s * 13, 30, s], [s * 19, 54, s * 2]], [6, 4.2, 3, 2], '#5e4a35', 9, 0.15);
        b.blob(s * 20, 60, s * 2, 13, 14, '#3f6b33');
        b.blob(s * 25, 50, s * 8, 8, 7, '#4a7a3c');
        b.blob(s * 18, 49, s * -8, 8, 7, '#376030');
      }
      b.wall(0, 0, 16, 9, 12);
    },
  },
  tower: {
    leaning(b) {
      const lean = 0.2;
      const body = new THREE.CylinderGeometry(2.7, 3.4, 24, 12).translate(0, 8, 0).rotateZ(-lean);
      b.add(body, STONE, 0.16);
      b.add(new THREE.CylinderGeometry(3.4, 3.2, 1.6, 12).translate(0, 19, 0).rotateZ(-lean), STONE, 0.16);
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2;
        b.add(new THREE.BoxGeometry(1.3, 1.5, 1.1).translate(0, 20.5, 2.8).rotateY(a).rotateZ(-lean), STONE);
      }
      b.add(new THREE.BoxGeometry(1.4, 2.6, 1).translate(0, 1.4, 3), '#1b1814', 0);
      b.wall(0.5, 0, 5.6, 5.6, 14);
    },
    broken(b) {
      const N = 12;
      // A round wall, standing full height on one side and fallen on the other.
      for (let i = 0; i < N; i++) {
        const a = i / N * Math.PI * 2, h = 4 + 15 * Math.max(0, Math.sin(a / 2)) ** 1.6;
        if (i === 0) continue;
        const g = new THREE.BoxGeometry(2.1, h + 6, 0.9).translate(0, (h - 6) / 2, 3.6).rotateY(a);
        b.add(g, STONE, 0.14);
        const [x, z] = turn(0, 3.6, a);
        b.solid.push({ x, z, w: 2.1, d: 0.9, rot: a, y0: -6, y1: h });
      }
      for (const [x, z, s] of [[1, 7, 1.6], [-2, 8.5, 1.2], [3, 10, 0.9], [-0.5, 5.5, 1.1], [4.5, 7, 0.8]]) {
        b.box(x, -1.5, z, s, 1.5 + s * 0.6, s * 1.2, STONE);
      }
    },
    twin(b) {
      for (const s of [-1, 1]) {
        const h = s < 0 ? 18 : 15;
        b.box(s * 4.6, -6, 0, 4.6, h + 6, 4.6, STONE).box(s * 4.6, h, 0, 5.4, 1, 5.4, STONE);
        b.add(new THREE.ConeGeometry(3.6, 4.5, 4).rotateY(Math.PI / 4).translate(s * 4.6, h + 3.2, 0), DARK);
        b.box(s * 4.6, 0, 2.2, 1.3, 2.5, 0.3, '#1b1814', false);
      }
    },
  },
  dome: {
    whole(b) {
      b.add(new THREE.CylinderGeometry(8.4, 8.8, 9, 16).translate(0, -1.5, 0), STONE, 0.12);
      b.add(new THREE.SphereGeometry(8, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 3, 0), PALE, 0.1);
      b.add(new THREE.ConeGeometry(0.7, 2.6, 6).translate(0, 12, 0), STONE);
      b.box(0, -1, 8.2, 3, 4, 1.6, STONE, false).box(0, -1, 8.95, 1.6, 3.1, 0.2, '#1b1814', false);
      b.wall(0, 0, 15, 15, 9);
    },
    broken(b) {
      b.add(new THREE.CylinderGeometry(8.4, 8.8, 7.6, 16).translate(0, -2.2, 0), STONE, 0.12);
      // A cracked eggshell: every side has lost a different amount, so it looks
      // broken from all round.
      const lost = [0.95, 1.25, 1.35, 1.15, 0.6, 0.25, 0.1, 0.3, 0.2, 0.7, 1.1, 0.75];
      lost.forEach((from, i) => {
        const slice = Math.PI * 2 / lost.length;
        const shell = (r: number) => new THREE.SphereGeometry(r, 2, 5, i * slice, slice, from, Math.PI / 2 - from).translate(0, 1.5, 0);
        b.add(shell(8), PALE, 0.1).add(insideOut(shell(7.3)), DARK, 0.1);
      });
      for (const [x, z, s] of [[2, -4, 2.2], [-3, -5, 1.7], [0, -10.5, 2], [5, -9.5, 1.4], [-5, -10, 1.2]]) b.box(x, -2, z, s, 3.5 + s * 0.5, s * 1.3, PALE, false);
      b.wall(0, 0, 15, 15, 6);
    },
  },
  arch: {
    single(b) { archway(b, 0, 16, 11); },
    triple(b) { for (const x of [-11, 0, 11]) archway(b, x, 11, 8); },
  },
  shrine: {
    roofless(b) {
      b.box(0, -3, 0, 6, 3.4, 6, STONE);
      for (const [x, h] of [[-2.2, 3.6], [2.2, 3.2]]) for (const z of [-2.2, 2.2]) b.box(x, 0.4, z, 0.8, z > 0 ? h : h - 0.9, 0.8, STONE);
      b.box(0, 0.4, -2.3, 3.6, 2.2, 0.6, STONE).box(0, 0.4, -0.3, 1.5, 1.1, 1, PALE);
    },
    peaked(b) {
      b.box(0, -3, 0, 6, 3.4, 6, STONE);
      for (const x of [-2, 2]) for (const z of [-2, 2]) b.box(x, 0.4, z, 0.7, 2.6, 0.7, STONE);
      b.box(0, 0.4, 0, 1.5, 1.1, 1.5, PALE);
      b.add(new THREE.ConeGeometry(4.3, 5.2, 4).rotateY(Math.PI / 4).translate(0, 5.6, 0), '#7a4636');
    },
  },
  stones: {
    row(b) { [4.2, 5.4, 4.6].forEach((h, i) => menhir(b, (i - 1) * 4.2, 0, h, i)); },
    ring(b) {
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2;
        menhir(b, Math.cos(a) * 7, Math.sin(a) * 7, 2.6 + (i * 7 % 5) * 0.35, -a);
      }
    },
  },
  strange_tree: {
    blue(b) {
      b.limb([[0, -2, 0], [0, 2, 0], [0.3, 5, 0]], [0.7, 0.5, 0.35], '#4d4038', 7, 0.1);
      b.blob(0.3, 7.6, 0, 4.2, 3.9, '#2f6fd6');
      b.wall(0, 0, 0.9, 0.9, 5);
    },
    coiled(b) {
      const n = 30, at = (i: number): [number, number, number] => {
        const t = i / n, r = 1.5 * (1 - t * 0.5);
        return [Math.cos(t * 15) * r, -1 + t * 12, Math.sin(t * 15) * r];
      };
      b.limb(Array.from({ length: n + 1 }, (_, i) => at(i)), Array.from({ length: n + 1 }, (_, i) => 0.62 - i / n * 0.5), '#b9ab94', 6, 0.05);
      b.wall(0, 0, 2.4, 2.4, 6);
    },
  },
};

// Flips each face, so a hollow shape shows its inner side.
function insideOut(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.toNonIndexed(), p = g.getAttribute('position'), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1);
    p.setXYZ(i, b.x, b.y, b.z); p.setXYZ(i + 1, a.x, a.y, a.z);
  }
  return g;
}

function archway(b: Builder, cx: number, height: number, width: number) {
  const r = width / 2, spring = height - r, N = 9, t = r * 0.34;
  for (const s of [-1, 1]) b.box(cx + s * r, -5, 0, t * 1.35, spring + 5, t * 1.5, STONE);
  for (let i = 0; i < N; i++) {
    const a = (i + 0.5) / N * Math.PI;
    b.add(new THREE.BoxGeometry(Math.PI * r / N * 1.22, t, t * 1.4).rotateZ(a + Math.PI / 2).translate(cx + Math.cos(a) * r, spring + Math.sin(a) * r, 0), STONE);
  }
}

function menhir(b: Builder, x: number, z: number, h: number, rot: number) {
  b.add(new THREE.CylinderGeometry(0.55, 0.95, h + 2, 5).scale(1, 1, 0.55).rotateY(rot).translate(x, (h - 2) / 2, z), '#8b8b86', 0.14);
  b.wall(x, z, 1.2, 1.2, h);
}

const VISIBLE_TILES: Record<Reach, number> = { far: Infinity, mid: 400, near: 220 };
const REFRESH_TILES = 4; // how far you walk before checking what's around
const MAX_HILLSIDES = 8; // as many as the ground material holds

export class LandmarkModels {
  readonly group = new THREE.Group();
  private models = new Map<string, Model>();
  private shown = new Map<string, THREE.Mesh | null>();
  private material = createModelMaterial(2.2);
  private at: { x: number; y: number; viewTiles: number } | null = null;

  constructor(private landmarks: Landmarks, private solids: Solids) {}

  // Shows everything in view of (x, y), in tiles, and drops the rest.
  update(x: number, y: number, viewTiles: number, metresPerTile: number, ground: Ground) {
    if (this.at && this.at.viewTiles === viewTiles && Math.hypot(x - this.at.x, y - this.at.y) < REFRESH_TILES) return;
    this.at = { x, y, viewTiles };
    const visible = this.landmarks.near(x, y, viewTiles)
      .filter(l => Math.hypot(l.x - x, l.y - y) < VISIBLE_TILES[kindOf(l.kind).reach]);
    const ids = new Set(visible.map(l => l.id));
    for (const id of this.shown.keys()) if (!ids.has(id)) this.hide(id);
    for (const l of visible) if (!this.shown.has(l.id)) this.show(l, metresPerTile, ground);

    setHillsides(visible.filter(l => l.kind === 'hillside')
      .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).slice(0, MAX_HILLSIDES)
      .map(l => ({
        x: l.x * metresPerTile, z: l.y * metresPerTile, radius: HILLSIDE_RADIUS * metresPerTile,
        pattern: ['red', 'ring', 'stripe'].indexOf(l.variant),
      })));
  }

  clear() {
    for (const id of [...this.shown.keys()]) this.hide(id);
    this.at = null;
  }

  private hide(id: string) {
    const mesh = this.shown.get(id);
    if (mesh) this.group.remove(mesh);
    this.shown.delete(id);
    this.solids.remove(id);
  }

  private show(l: Landmark, metresPerTile: number, ground: Ground) {
    if (l.kind === 'hillside') { this.shown.set(l.id, null); return; }
    const model = this.model(l.kind, l.variant);
    const x = l.x * metresPerTile, z = l.y * metresPerTile, y = ground(x, z);
    const mesh = new THREE.Mesh(model.geometry, this.material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = l.rot;
    this.group.add(mesh);
    this.shown.set(l.id, mesh);
    this.solids.add(l.id, x, z, model.solid.map(b => {
      const [ox, oz] = turn(b.x, b.z, l.rot);
      return { ...b, x: x + ox, z: z + oz, rot: (b.rot ?? 0) + l.rot, y0: y + b.y0, y1: y + b.y1 };
    }));
  }

  private model(kind: string, variant: string): Model {
    const key = `${kind}:${variant}`;
    let m = this.models.get(key);
    if (!m) {
      const b = new Builder(key);
      MODELS[kind][variant](b);
      this.models.set(key, m = b.build());
    }
    return m;
  }
}
