// What's over your head, for keeping the rain off (playerStats.ts): a roof,
// be it a village's thatch, the tiles left on a ruin, a vault or a natural
// arch, or the leaves of a tree in a village, ruin or landmark, or of a giant.
// It goes by what's drawn, since many a roof has nothing to bump into.
// Ordinary trees out in the land aren't here: trees.ts sees to those.

import * as THREE from 'three';
import { SEASON } from './modelBuilder';
import { BARE_SHEDS } from './trees';

const ABOVE = 0.1;   // metres over your eyes that it must be
const ROUND = 0.6;   // and how far round you it's tried for, so that an edge covers only some of you
const SPOTS = [[0, 0], [0.9, 0.4], [-0.4, 0.9], [-0.9, -0.4], [0.4, -0.9]]; // askew, or they'd all fall in the gap along a ridge
const ENOUGH = 3;    // of those covered and you're under it, whatever smoke hole or missing tile is over you

const inverse = new THREE.Matrix4(), placed = new THREE.Matrix4(), at = new THREE.Vector3(), middle = new THREE.Vector3();

/**
 * How much of you is under a roof, and under leaves, each from 0 to 1, with
 * your eyes at `eye` in world metres, going by everything in `groups` that a
 * Builder made. `bare`: the broadleaved trees have lost theirs. A mesh of
 * trees with no seasons marked says how wide their trunks are in
 * `userData.trunk`, and all beyond that is leaves.
 */
export function overhead(groups: readonly THREE.Object3D[], eye: THREE.Vector3, bare = false): { roof: number; leaves: number } {
  const roofed = SPOTS.map(() => false), leafy = SPOTS.map(() => 0);
  const look = (geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, trunk?: number) => {
    const { center, radius } = geometry.boundingSphere!, reach = radius * matrix.getMaxScaleOnAxis();
    middle.copy(center).applyMatrix4(matrix);
    if (Math.hypot(middle.x - eye.x, middle.z - eye.z) > reach + ROUND || middle.y + reach < eye.y) return;
    inverse.copy(matrix).invert();
    SPOTS.forEach(([x, z], i) => {
      if (roofed[i]) return;
      at.set(eye.x + x * ROUND, eye.y + ABOVE, eye.z + z * ROUND).applyMatrix4(inverse);
      const over = above(geometry, at, bare);
      if (over === 'roof' && (trunk === undefined || Math.hypot(at.x, at.z) < trunk)) roofed[i] = true;
      else if (over) leafy[i] = Math.max(leafy[i], over === 'boughs' ? BARE_SHEDS : 1);
    });
  };
  for (const g of groups) g.traverseVisible(o => {
    const mesh = o as THREE.Mesh, { geometry } = mesh;
    // `glow` is what marks a Builder's shapes, unlike halos, smoke and the ground.
    if (!mesh.isMesh || !geometry.getAttribute('glow') || geometry.index) return;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const trunk = mesh.userData.trunk as number | undefined;
    if (!(mesh instanceof THREE.InstancedMesh)) { look(geometry, mesh.matrixWorld, trunk); return; }
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, placed);
      look(geometry, placed.premultiply(mesh.matrixWorld), trunk);
    }
  });
  const share = (spots: number[]) => Math.min(1, spots.reduce((t, s) => t + s, 0) / ENOUGH);
  return { roof: share(roofed.map(Number)), leaves: share(leafy) };
}

// What of a model lies straight above a spot in its own frame, a roof before leaves. Models only ever stand upright.
function above(geometry: THREE.BufferGeometry, { x, y, z }: THREE.Vector3, bare: boolean): 'roof' | 'leaves' | 'boughs' | null {
  const p = geometry.getAttribute('position').array, seasons = geometry.getAttribute('season')?.array;
  let found: 'leaves' | 'boughs' | null = null;
  for (let i = 0; i < p.length; i += 9) {
    const ax = p[i] - x, bx = p[i + 3] - x, cx = p[i + 6] - x;
    if ((ax > 0 && bx > 0 && cx > 0) || (ax < 0 && bx < 0 && cx < 0)) continue;
    const az = p[i + 2] - z, bz = p[i + 5] - z, cz = p[i + 8] - z;
    if ((az > 0 && bz > 0 && cz > 0) || (az < 0 && bz < 0 && cz < 0)) continue;
    if (p[i + 1] < y && p[i + 4] < y && p[i + 7] < y) continue;
    // Which side of each edge it's on, as seen from above.
    const a = bx * cz - bz * cx, b = cx * az - cz * ax, c = ax * bz - az * bx, whole = a + b + c;
    if (Math.abs(whole) < 1e-9 || (a < 0 || b < 0 || c < 0) && (a > 0 || b > 0 || c > 0)) continue;
    if ((a * p[i + 1] + b * p[i + 4] + c * p[i + 7]) / whole < y) continue;
    const season = seasons?.[i / 3] ?? 0;
    if (season === 0 || season === SEASON.swept) return 'roof';
    // Both its leaves and its bare boughs are in the model, whichever is shown.
    if (season === SEASON.always || (season === SEASON.leafy && !bare)) found = 'leaves';
    else if (season === SEASON.bare && bare) found ??= 'boughs';
  }
  return found;
}
