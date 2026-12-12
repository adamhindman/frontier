// Placeholder trees. They exist mainly to give the terrain a sense of scale;
// swap TREE_GEOMETRY for real models later.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Biome } from '../biomes';
import { type Terrain } from './terrain';
import { createModelMaterial } from './environment';

const CELL = 16;         // tiles
const RADIUS = 7;        // cells in each direction
const PER_TILE: Partial<Record<Biome, number>> = {
  forest: 0.4, swamp: 0.15, hills: 0.03, plains: 0.012, mountains: 0.02,
};

function tinted(geo: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const c = new THREE.Color(hex), n = geo.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

// A conifer about 9 m tall, base at the origin.
const TREE_GEOMETRY = mergeGeometries([
  tinted(new THREE.CylinderGeometry(0.15, 0.28, 2.4, 5).translate(0, 0.9, 0), '#6b5238'),
  tinted(new THREE.ConeGeometry(2.1, 4.2, 7).translate(0, 3.8, 0), '#46703a'),
  tinted(new THREE.ConeGeometry(1.6, 3.6, 7).translate(0, 5.8, 0), '#4f7c41'),
  tinted(new THREE.ConeGeometry(1.0, 2.8, 7).translate(0, 7.8, 0), '#5a8a4a'),
])!;

function rng(cx: number, cy: number) {
  let s = (Math.imul(cx, 374761393) ^ Math.imul(cy, 668265263)) | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Trees {
  readonly group = new THREE.Group();
  private cells = new Map<string, THREE.InstancedMesh | null>();
  private material = createModelMaterial();

  // scale is the parent group's scale, undone per instance so trees keep their
  // real-world size whatever the terrain scale is.
  // isCleared marks ground to keep free of trees.
  constructor(private terrain: Terrain, private scale: THREE.Vector3, private isCleared: (x: number, y: number) => boolean) {}

  update(px: number, py: number, budgetMs: number) {
    const deadline = performance.now() + budgetMs;
    const pcx = Math.floor(px / CELL), pcy = Math.floor(py / CELL);
    for (const [key, mesh] of this.cells) {
      const [cx, cy] = key.split(',').map(Number);
      if (Math.hypot(cx - pcx, cy - pcy) > RADIUS + 1.5) {
        this.remove(mesh);
        this.cells.delete(key);
      }
    }
    for (let r = 0; r <= RADIUS; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || Math.hypot(dx, dy) > RADIUS) continue;
        const key = `${pcx + dx},${pcy + dy}`;
        if (this.cells.has(key)) continue;
        this.cells.set(key, this.build(pcx + dx, pcy + dy));
        if (performance.now() > deadline) return;
      }
    }
  }

  clear() {
    for (const mesh of this.cells.values()) this.remove(mesh);
    this.cells.clear();
  }

  private remove(mesh: THREE.InstancedMesh | null) {
    if (!mesh) return;
    this.group.remove(mesh);
    mesh.dispose();
  }

  private build(cx: number, cy: number): THREE.InstancedMesh | null {
    const rand = rng(cx, cy);
    const matrices: THREE.Matrix4[] = [];
    const inverse = new THREE.Matrix4().makeScale(1 / this.scale.x, 1 / this.scale.y, 1 / this.scale.z);
    for (let n = 0; n < CELL * CELL * 0.4; n++) {
      const x = rand() * CELL, y = rand() * CELL, keep = rand() * 0.4, size = 0.6 + rand() * 0.8, turn = rand() * 6.283;
      const s = this.terrain.sample(cx * CELL + x, cy * CELL + y);
      if (s.wet > -0.2 || s.elev > 0.75) continue;
      if (keep > (PER_TILE[this.terrain.biomeOf(s)] ?? 0)) continue;
      if (this.isCleared(cx * CELL + x, cy * CELL + y)) continue;
      matrices.push(new THREE.Matrix4().makeTranslation(x, s.height, y).multiply(inverse)
        .multiply(new THREE.Matrix4().makeRotationY(turn))
        .multiply(new THREE.Matrix4().makeScale(size, size, size)));
    }
    if (!matrices.length) return null;
    const mesh = new THREE.InstancedMesh(TREE_GEOMETRY, this.material, matrices.length);
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.position.set(cx * CELL, 0, cy * CELL);
    this.group.add(mesh);
    return mesh;
  }
}
