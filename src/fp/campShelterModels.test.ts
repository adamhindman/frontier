import * as THREE from 'three';
import { describe, it, expect } from 'vitest';
import { eyesUnder, SIZE, swingOut, type ShelterKind } from './campShelter';
import { drawLeanTo, drawTent } from './campShelterModels';
import { Builder } from './modelBuilder';
import { Repose } from './repose';

// Metres: how near anything can be to your eyes before a corner of the view is cut away, with
// NEAR_ROOF and the field of view in main.ts, on a wide screen.
const CUT = 0.1 * Math.hypot(1, Math.tan(35 * Math.PI / 180), Math.tan(35 * Math.PI / 180) * 16 / 9);
const STANDING = 1.7, LYING = { x: 0, y: 0.42 }, HEAD = 0.72, SEATED = { x: 0.72, y: 1.1, z: 0.55 }, MOUTH = 0.9; // as in main.ts and campSite.ts

const trianglesOf = (draw: (b: Builder) => void) => {
  const b = new Builder('clearance');
  draw(b);
  const g = b.build().geometry, flat = g.index ? g.toNonIndexed() : g, p = flat.getAttribute('position');
  return Array.from({ length: p.count / 3 }, (_, i) => new THREE.Triangle(...[0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(p, i * 3 + k)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]));
};
const MODELS: Record<ShelterKind, THREE.Triangle[]> = { leanTo: trianglesOf(b => drawLeanTo(b)), tent: trianglesOf(drawTent) };
const nearest = (kind: ShelterKind, at: THREE.Vector3) => {
  const on = new THREE.Vector3();
  let least = Infinity;
  for (const t of MODELS[kind]) least = Math.min(least, t.closestPointToPoint(at, on).distanceTo(at));
  return least;
};
// Where your eyes are, stooping if you must, and how near the shelter is to them.
const clearance = (kind: ShelterKind, at: THREE.Vector3) => nearest(kind, at.clone().setY(Math.min(at.y, eyesUnder(kind, at.x, at.z))));

// From the front, from round either end, and as close by a corner post and its guy as your body goes.
const STARTS = [[2.2, 0], [1.4, 0.4], [1.8, 1.8], [0.9, 2], [1.3, 1.6],[1.8, -1.8], [0.9, -2]].map(([x, z]) => new THREE.Vector3(x, STANDING, z));

describe.each(['leanTo', 'tent'] as const)('your eyes, by a %s', kind => {
  it('never go into it on your way to bed, lying there or getting up', () => {
    for (const from of STARTS) for (const end of [1, -1]) {
      const bedside = new THREE.Vector3(MOUTH, STANDING, 0), bed = new THREE.Vector3(LYING.x, LYING.y, end * HEAD), r = new Repose();
      const aside = swingOut({ across: from.x, along: from.z }, { across: MOUTH });
      const look = () => {
        const at = bedside.clone().addScaledVector(from.clone().sub(bedside), r.away);
        at.x += aside * 2 * r.away * (1 - r.away);
        expect(clearance(kind, at.lerp(bed, r.down)), `${at.toArray().map(n => n.toFixed(2))}`).toBeGreaterThan(CUT);
      };
      r.start(true, 1);
      for (let t = 0; t < 6; t += 0.1) { r.update(0.1, true, false); look(); }
      expect([r.down, r.away]).toEqual([1, 0]);
      for (let t = 0; t < 4; t += 0.1) { r.update(0.1, false, false); look(); }
      expect(r.down).toBe(0);
    }
  });

  it('never go into it as you sit down at its mouth and get up again', () => {
    for (const from of STARTS) for (const end of [1, -1]) {
      const seat = new THREE.Vector3(SEATED.x, SEATED.y, end * SEATED.z), aside = swingOut({ across: from.x, along: from.z }, { across: seat.x });
      for (let share = 0; share <= 1; share += 0.05) {
        const at = from.clone().lerp(seat, share);
        at.x += aside * 2 * share * (1 - share);
        expect(clearance(kind, at), `${at.toArray().map(n => n.toFixed(2))}`).toBeGreaterThan(CUT);
      }
    }
  });

  it('never go into its roof as you walk in under it, and are at full height again outside', () => {
    for (let x = 0.72; x < 2; x += 0.05) for (const z of [-0.8, -0.4, 0, 0.4, 0.8]) expect(clearance(kind, new THREE.Vector3(x, STANDING + 0.03, z)), `${x}, ${z}`).toBeGreaterThan(CUT);
    expect(eyesUnder(kind, SIZE.front + 0.4, 0)).toBeGreaterThan(STANDING);
    expect(eyesUnder(kind, 0.9, SIZE.long / 2 + 0.31)).toBe(Infinity);
    expect(eyesUnder(kind, -1.2, 0)).toBe(Infinity);
  });
});
