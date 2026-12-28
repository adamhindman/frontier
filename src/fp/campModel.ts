// Your camp: a bedroll spread on the ground, your pack set down by it, and
// something to sit on. The fur bedroll is in furBedroll.ts, the fire in campfires.ts. Visuals, and picking the
// bed and seat; campSite.ts chooses where they go.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Builder } from './modelBuilder';
import { spotOn } from './campSite';
import { outOfDoors } from './environment';
import { buildFurBedroll } from './furBedroll';
import type { Camp } from './expedition';

const soft = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 3, r);

const WOOL = '#64443a', STRIPE = '#a89c80'; // your blanket

// The head end is towards -z.
const BEDROLL = (() => {
  const b = new Builder('bedroll'), COAT = '#5f5a4a';
  b.add(soft(0.82, 0.03, 2.05, 0.012).translate(0, 0.012, 0), '#57523f', 0.04);          // a waxed groundsheet
  b.add(soft(0.68, 0.08, 1.88, 0.035).translate(0, 0.06, 0), '#b9a883', 0.04);           // a pad
  b.add(soft(0.76, 0.11, 1.28, 0.05).translate(0, 0.075, 0.32), WOOL, 0.04);             // a blanket
  for (const z of [0.68, 0.78]) b.add(soft(0.765, 0.114, 0.045, 0.02).translate(0, 0.075, z), STRIPE, 0.04);
  b.add(soft(0.765, 0.06, 0.24, 0.028).translate(0, 0.125, -0.24), STRIPE, 0.04);        // turned back at the top
  b.add(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 14).rotateZ(Math.PI / 2).scale(1, 0.75, 1.15).translate(0, 0.16, -0.78), COAT, 0.05); // a rolled coat for a pillow
  return b.build().geometry;
})();

const FUR_BEDROLL = buildFurBedroll();

/** Your pack, standing at the origin, its front towards +z. */
export function drawPack(b: Builder) {
  const HIDE = '#85522e', LEATHER = '#4c3828', BRASS = '#b89545';
  b.posed([0, 0, 0], [-0.13, 0, 0.04], () => {
    b.add(soft(0.42, 0.52, 0.25, 0.08).translate(0, 0.26, 0), HIDE, 0.06);
    b.add(soft(0.45, 0.13, 0.31, 0.055).translate(0, 0.52, 0.015), LEATHER, 0.05);       // the flap
    b.add(soft(0.43, 0.2, 0.03, 0.013).translate(0, 0.43, 0.145), LEATHER, 0.05);
    b.add(soft(0.28, 0.2, 0.1, 0.04).translate(0, 0.17, 0.15), HIDE, 0.06);            // pockets
    for (const s of [-1, 1]) {
      b.add(soft(0.09, 0.25, 0.17, 0.035).translate(0.235 * s, 0.19, 0), HIDE, 0.06);
      b.add(soft(0.032, 0.34, 0.012, 0.005).translate(0.11 * s, 0.36, 0.167), '#3d2615', 0.05); // straps, buckled
      b.add(soft(0.05, 0.04, 0.016, 0.006).translate(0.11 * s, 0.31, 0.172), BRASS, 0.05);
      b.add(new THREE.TorusGeometry(0.17, 0.018, 6, 12, Math.PI).rotateZ(-Math.PI / 2).rotateY(Math.PI / 2).scale(1, 1.1, 0.7).translate(0.11 * s, 0.28, -0.12), LEATHER, 0.05); // for the shoulders
    }
  });
  // A tin cup hung at its side.
  b.add(new THREE.CylinderGeometry(0.04, 0.035, 0.07, 12).translate(0.3, 0.2, 0.1), '#a9acae', 0.05);
}
const PACK = (() => { const b = new Builder('pack'); drawPack(b); return b.build().geometry; })();

/** Your pack with the bedroll rolled up and strapped beneath it, standing on that. */
export function drawPackWithBedroll(b: Builder) {
  const r = 0.09;
  b.posed([0, r * 1.75, 0], [0, 0, 0], () => drawPack(b));
  b.posed([0, r, 0.01], [0, 0, Math.PI / 2], () => {
    b.limb([[0, -0.31, 0], [0, 0.31, 0]], [r, r], WOOL, 14, 0, { cap: 0 });
    for (const s of [-1, 1]) {
      b.limb([[0, s * 0.255, 0], [0, s * 0.28, 0]], [r + 0.002, r + 0.002], STRIPE, 14);
      b.limb([[0, s * 0.31, 0], [0, s * 0.313, 0]], [r * 0.72, r * 0.72], STRIPE, 14, 0, { cap: 0 }).limb([[0, s * 0.313, 0], [0, s * 0.316, 0]], [r * 0.45, r * 0.45], WOOL, 14, 0, { cap: 0 }); // the coil, at its ends
      b.limb([[0, s * 0.11 - 0.016, 0], [0, s * 0.11 + 0.016, 0]], [r + 0.007, r + 0.007], '#3d2615', 14); // in line with the pack's own straps
    }
  });
}

// Something to sit on: a length of log lying across the way you face (-z), or
// a flat stone where there's no wood. Both sunk in a little, for sloping ground.
export const SEAT_HEIGHT = 0.38; // metres
const SEATS = {
  log: (() => {
    const b = new Builder('seat-log'), r = 0.21, y = SEAT_HEIGHT - r;
    b.add(new THREE.CylinderGeometry(r, r * 0.94, 0.86, 11, 3, true).rotateZ(Math.PI / 2).translate(0, y, 0), '#5a4632', 0.16);
    for (const s of [-1, 1]) {
      const end = r * (s > 0 ? 0.94 : 1);
      b.add(new THREE.CircleGeometry(end, 11).rotateY(s * Math.PI / 2).translate(0.43 * s, y, 0), '#6b543b', 0.04);        // the bark's edge
      b.add(new THREE.CircleGeometry(end * 0.87, 11).rotateY(s * Math.PI / 2).translate(0.432 * s, y, 0), '#c29a68', 0.05); // and the cut wood
      b.add(new THREE.RingGeometry(end * 0.42, end * 0.5, 11).rotateY(s * Math.PI / 2).translate(0.434 * s, y, 0), '#a67f50', 0.05);
    }
    b.limb([[0.2, y, -0.12], [0.25, y + 0.1, -0.29]], [0.05, 0.035], '#5a4632', 6); // a lopped branch
    return b.build().geometry;
  })(),
  stone: (() => {
    const b = new Builder('seat-stone');
    b.rock(0, 0.1, 0, 0.5, 0.3, 0.36, '#85817a', 0.1, 2);
    return b.build().geometry;
  })(),
};
const SEAT_CLICK = 0.42; // metres from its middle

const UP = new THREE.Vector3(0, 1, 0);

export class CampModel {
  readonly group = new THREE.Group();
  private material = outOfDoors(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  private bed = new THREE.Mesh(BEDROLL, this.material);
  private pack = new THREE.Mesh(PACK, this.material);
  private seat = new THREE.Mesh(SEATS.log, this.material);

  constructor() { this.group.add(this.bed, this.pack, this.seat); }

  // Which of the seat, the bed and the pack a ray meets first within its
  // reach, if any, and how many metres away.
  pick(ray: THREE.Raycaster): { what: 'seat' | 'bed' | 'pack'; distance: number } | null {
    if (!this.group.visible) return null;
    const onBed = this.bed.visible ? ray.intersectObject(this.bed)[0]?.distance ?? Infinity : Infinity;
    const onPack = this.bed.visible ? ray.intersectObject(this.pack)[0]?.distance ?? Infinity : Infinity; // not while you're still laying things out
    let onSeat = Infinity;
    if (this.seat.visible) {
      const middle = this.seat.position.clone().addScaledVector(UP, SEAT_HEIGHT / 2);
      const at = ray.ray.intersectSphere(new THREE.Sphere(middle, SEAT_CLICK), new THREE.Vector3());
      if (at) onSeat = at.distanceTo(ray.ray.origin);
    }
    const distance = Math.min(onBed, onSeat, onPack);
    return distance > ray.far ? null : { what: distance === onSeat ? 'seat' : distance === onBed ? 'bed' : 'pack', distance };
  }

  // height is the ground's, in metres at a spot in metres. fur: your bedroll is
  // the fur one.
  update(camp: Camp | null, metresPerTile: number, height: (x: number, z: number) => number, fur: boolean) {
    this.group.visible = camp !== null;
    if (!camp) return;
    this.bed.geometry = fur ? FUR_BEDROLL : BEDROLL;
    this.bed.visible = camp.made; // the pack goes down first; the bed is spread last
    const x = camp.x * metresPerTile, z = camp.y * metresPerTile;
    const lie = (across: number, along: number) => { const p = spotOn(x, z, camp.heading, across, along); return new THREE.Vector3(p.x, height(p.x, p.z), p.z); };
    // Tilted to the ground, at the mean height of its ends and sides.
    const head = lie(0, 0.85), foot = lie(0, -0.85), right = lie(0.35, 0), left = lie(-0.35, 0);
    const back = foot.clone().sub(head).normalize();
    const normal = back.clone().cross(right.clone().sub(left)).normalize();
    const side = normal.clone().cross(back).normalize();
    this.bed.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, normal, back));
    this.bed.position.set(x, Math.max((head.y + foot.y) / 2, (head.y + foot.y + right.y + left.y) / 4, height(x, z) - 0.03), z);

    const px = camp.packX * metresPerTile, pz = camp.packY * metresPerTile;
    this.pack.position.set(px, height(px, pz) - 0.02, pz);
    this.pack.quaternion.setFromAxisAngle(UP, camp.packFacing);

    const { seat } = camp;
    this.seat.visible = camp.made && !!seat;
    if (!seat) return;
    const sx = seat.x * metresPerTile, sz = seat.y * metresPerTile;
    this.seat.geometry = SEATS[seat.kind];
    this.seat.position.set(sx, height(sx, sz) - 0.02, sz);
    this.seat.quaternion.setFromAxisAngle(UP, seat.facing);
  }
}
