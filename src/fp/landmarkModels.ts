// Shows the features in landmarks.ts that are in view, with their collision.
// Their shapes are in landmarkShapes.ts.

import * as THREE from 'three';
import { createHaloMaterial, createModelMaterial, createPlumeMaterial } from './environment';
import { buildModel } from './landmarkShapes';
import { kindOf, type KindId, type Landmark, type Landmarks, type Reach } from './landmarks';
import { settled, type Model } from './modelBuilder';
import { turn, type Solids } from './solids';

// Height in metres of the ground, or of the water lying on it.
type Surface = (x: number, z: number, onWater: boolean) => number;

const QUAD = new THREE.PlaneGeometry(2, 2);
const PUFFS = 46;

// Smoke or steam: a fixed set of puffs that the shader sends up again and again.
export const plumeGeometry = (() => {
  const g = new THREE.InstancedBufferGeometry();
  g.index = QUAD.index;
  g.setAttribute('position', QUAD.getAttribute('position'));
  g.setAttribute('puff', new THREE.InstancedBufferAttribute(Float32Array.from({ length: PUFFS }, (_, i) => i / PUFFS), 1));
  g.instanceCount = PUFFS;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 35, 0), 60);
  return g;
})();

export function createModelObject(model: Model, material: THREE.Material): THREE.Object3D {
  const mesh = new THREE.Mesh(model.geometry, material);
  for (const { at, size, color } of model.lights) {
    const halo = new THREE.Mesh(QUAD, createHaloMaterial(color, size, at[1]));
    halo.position.set(...at);
    halo.frustumCulled = false; // the shader keeps it from shrinking away with distance
    mesh.add(halo);
  }
  if (model.plume) mesh.add(new THREE.Mesh(plumeGeometry, createPlumeMaterial(model.plume)));
  return mesh;
}

const VISIBLE_TILES: Record<Reach, number> = { far: Infinity, mid: 400, near: 220 };
const REFRESH_TILES = 4; // how far you walk before checking what's around

export class LandmarkModels {
  readonly group = new THREE.Group();
  private models = new Map<string, Model>();
  private shown = new Map<string, THREE.Object3D | null>();
  private material = createModelMaterial(2.2, true, false, 0, false, null, true);
  private at: { x: number; y: number; viewTiles: number } | null = null;
  shownNow: Landmark[] = []; // what's on show, for sighting through the spyglass

  constructor(private landmarks: Landmarks, private solids: Solids) {}

  // Shows everything in view of (x, y), in tiles, and drops the rest.
  update(x: number, y: number, viewTiles: number, metresPerTile: number, surface: Surface) {
    if (this.at && this.at.viewTiles === viewTiles && Math.hypot(x - this.at.x, y - this.at.y) < REFRESH_TILES) return;
    this.at = { x, y, viewTiles };
    const visible = this.landmarks.near(x, y, viewTiles)
      .filter(l => Math.hypot(l.x - x, l.y - y) < VISIBLE_TILES[kindOf(l.kind).reach]);
    const ids = new Set(visible.map(l => l.id));
    for (const id of this.shown.keys()) if (!ids.has(id)) this.hide(id);
    for (const l of visible) if (!this.shown.has(l.id)) this.show(l, metresPerTile, surface);
    this.shownNow = visible;
  }

  // The landmark a ray meets first, if any, and how far along.
  pick(ray: THREE.Raycaster): { id: string; distance: number } | null {
    const hit = ray.intersectObjects(this.group.children, true)[0];
    let o: THREE.Object3D | null = hit?.object ?? null;
    while (o && !o.userData.landmarkId) o = o.parent;
    return o ? { id: o.userData.landmarkId as string, distance: hit.distance } : null;
  }

  clear() {
    for (const id of [...this.shown.keys()]) this.hide(id);
    this.at = null;
    this.shownNow = [];
  }

  private hide(id: string) {
    const mesh = this.shown.get(id);
    if (mesh) this.group.remove(mesh);
    (mesh?.userData.own as THREE.BufferGeometry | undefined)?.dispose();
    this.shown.delete(id);
    this.solids.remove(id);
  }

  private show(l: Landmark, metresPerTile: number, surface: Surface) {
    const x = l.x * metresPerTile, z = l.y * metresPerTile, onWater = !!kindOf(l.kind).water, y = surface(x, z, onWater);
    const model = settled(this.model(l.kind, l.variant), (lx, lz) => {
      const [ox, oz] = turn(lx, lz, l.rot);
      return surface(x + ox, z + oz, onWater) - y;
    });
    const mesh = createModelObject(model, this.material);
    if (model.loose) mesh.userData.own = model.geometry; // shaped to the ground it's on
    mesh.position.set(x, y, z);
    mesh.rotation.y = l.rot;
    mesh.userData.landmarkId = l.id;
    this.group.add(mesh);
    this.shown.set(l.id, mesh);
    this.solids.add(l.id, x, z, model.solid.map(b => {
      const [ox, oz] = turn(b.x, b.z, l.rot);
      return { ...b, x: x + ox, z: z + oz, rot: (b.rot ?? 0) + l.rot, y0: y + b.y0, y1: y + b.y1 };
    }));
  }

  private model(kind: KindId, variant: string): Model {
    const key = `${kind}:${variant}`;
    let m = this.models.get(key);
    if (!m) this.models.set(key, m = buildModel(kind, variant));
    return m;
  }
}
