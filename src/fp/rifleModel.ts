// The rifle as you see it: a long flintlock stocked to the muzzle in maple,
// with brass fittings. Metres, pointing along -z, the bore on the axis, and
// the origin under your eye when you look along the sights.
//
// It's nearer than the world's camera can draw, so it's on a layer of its own
// and drawn over the finished view by a second camera (draw()).

import * as THREE from 'three';
import { Builder, type Point } from './modelBuilder';
import type { Rifle } from './rifle';

const LAYER = 1;
const SIGHT = 0.027;          // the line of the sights above the bore
const MUZZLE = -1.2, BREECH = -0.2, LOCK = -0.21;
const WOOD = '#8a5228', IRON = '#5c5f64', DARK = '#33353a', BRASS = '#c39a48', FLINT = '#8d8578';

// A tube or rod along z, from z0 back to z1, with the radius at each.
const rod = (z0: number, z1: number, r0: number, r1: number, sides: number, x = 0, y = 0) =>
  new THREE.CylinderGeometry(r0, r1, z1 - z0, sides).rotateY(Math.PI / sides).rotateX(-Math.PI / 2).translate(x, y, (z0 + z1) / 2);
const slab = (x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0) =>
  new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z);

export function buildRifle(): { wood: THREE.BufferGeometry; metal: THREE.BufferGeometry } {
  const wood = new Builder('rifle'), metal = new Builder('rifle-metal');

  // The stock, as outlines along its length: z, half its width, its top and its underside.
  const outline = [
    [-1.12, 0.004, -0.008, -0.016], [-1.115, 0.014, -0.004, -0.024], [-0.8, 0.0155, -0.003, -0.027], [-0.45, 0.018, -0.002, -0.032],
    [-0.3, 0.021, 0, -0.04], [-0.2, 0.0225, 0.001, -0.043], [-0.14, 0.019, 0.003, -0.041], [-0.07, 0.016, -0.004, -0.04],
    [0, 0.0165, -0.011, -0.049], [0.06, 0.02, -0.012, -0.066], [0.16, 0.0225, -0.022, -0.1], [0.3, 0.024, -0.036, -0.142], [0.305, 0.02, -0.042, -0.136],
  ];
  wood.loft(outline.map(([z, w, top, under]) => Array.from({ length: 15 }, (_, k): Point => {
    const a = k / 14 * Math.PI * 2, middle = (top + under) / 2, half = (top - under) / 2;
    const square = (v: number) => Math.sign(v) * Math.abs(v) ** 0.8; // a little slab-sided
    return [square(Math.cos(a)) * w, middle + square(Math.sin(a)) * half, z];
  })), WOOD, 0.07);
  wood.add(rod(-1.17, -0.46, 0.0038, 0.0038, 6, 0, -0.03), '#b08a5a', 0.08); // the ramrod

  // The barrel, eight-sided, and its sights: a notch, and a blade to set in it.
  metal.add(rod(MUZZLE, BREECH, 0.0125, 0.0165, 8), IRON, 0.05);
  metal.add(rod(MUZZLE - 0.001, MUZZLE, 0.007, 0.007, 8), '#0c0c0d', 0);
  metal.add(slab(0, 0.0125, -1.165, 0.008, 0.004, 0.026), BRASS);
  // Dark, to show against sand and snow, with a bright tip for the woods and dusk.
  metal.add(slab(0, (0.013 + SIGHT - 0.0025) / 2, -1.165, 0.0042, SIGHT - 0.0155, 0.016), '#17181a', 0);
  metal.add(slab(0, SIGHT - 0.00125, -1.165, 0.0042, 0.0025, 0.016), '#fff6d8', 0);
  metal.add(slab(0, 0.005, BREECH + 0.025, 0.011, 0.004, 0.07, 0.04), IRON, 0.05); // the tang
  const rear = -0.47;
  // The notch stands a little below the blade's tip, so it hides less of what you aim at.
  metal.add(slab(0, 0.0165, rear, 0.022, 0.005, 0.02), DARK, 0.04);
  for (const side of [-1, 1]) metal.add(slab(side * 0.0078, 0.0218, rear, 0.0064, 0.0062, 0.005), DARK, 0.04);

  // The lock, on the right: plate, pan, the steel standing over it, and the
  // cock drawn back with its flint.
  const side = 0.0235;
  metal.add(slab(side, -0.013, LOCK + 0.005, 0.004, 0.024, 0.125), IRON, 0.05);
  // (All kept below the line of the sights, or they'd hide what's beside your target.)
  metal.add(slab(side + 0.005, -0.006, LOCK - 0.015, 0.012, 0.005, 0.026), BRASS);
  metal.add(slab(side + 0.005, 0.006, LOCK - 0.034, 0.01, 0.022, 0.004, -0.3), DARK, 0.05);
  metal.add(slab(side + 0.005, -0.004, LOCK + 0.034, 0.006, 0.026, 0.01, 0.4), IRON, 0.05);
  metal.add(slab(side + 0.005, 0.009, LOCK + 0.03, 0.008, 0.006, 0.02, 0.2), IRON, 0.05);
  metal.add(slab(side + 0.005, 0.011, LOCK + 0.016, 0.006, 0.004, 0.012, 0.2), FLINT, 0.1);

  // Brass: ramrod thimbles, trigger guard, butt plate, patch box.
  for (const z of [-1.05, -0.76, -0.48]) metal.add(rod(z - 0.018, z + 0.018, 0.0062, 0.0062, 8, 0, -0.03), BRASS, 0.06);
  metal.add(rod(-1.128, -1.1, 0.0165, 0.0165, 10, 0, -0.012), BRASS, 0.06);
  metal.add(new THREE.TorusGeometry(0.028, 0.0026, 5, 12, Math.PI).scale(1.35, 1, 1).rotateZ(Math.PI).rotateY(Math.PI / 2).translate(0, -0.042, -0.09), BRASS, 0.06);
  metal.add(slab(0, -0.052, -0.095, 0.004, 0.022, 0.005, 0.2), DARK, 0.05);
  metal.add(slab(0, -0.089, 0.307, 0.042, 0.106, 0.006), BRASS, 0.05);
  metal.add(slab(0.0225, -0.072, 0.2, 0.004, 0.034, 0.1, 0.27), BRASS, 0.05);
  return { wood: wood.build().geometry, metal: metal.build().geometry };
}

// Where it's held: metres from your eye, and radians [muzzle up, muzzle left, rolled left].
interface Hold { at: Point; turn: Point }
const AWAY: Hold = { at: [0.4, -1.2, -0.25], turn: [0.1, 0.8, 0.3] };
// Across your body, muzzle up to the left. It's meant to be in the way a little,
// so you put it away to travel. The trigger stays out of frame, as there's no hand to show.
const CARRIED: Hold = { at: [0.46, -0.38, -0.25], turn: [0.36, 1.13, 0.05] };
const AIMED: Hold = { at: [0, -SIGHT, 0], turn: [0, 0, 0] };
const smooth = (t: number) => t * t * (3 - 2 * t);

// How heavily it hangs in your hands while you carry it. None of it shows at
// your eye, where the sights must stay true.
const STRIDE = { right: 1.3, up: 1.1, tip: 0.8, swing: 0.7 }; // metres per metre your head moves; radians per metre
const TRAIL = { share: 0.6, most: 0.13, spring: 80, damping: 11 }; // how much of a turn it's left behind by, at most how far in radians, and how it catches up

// One direction of its trailing behind your gaze, swinging a little past as it catches up.
class Trail {
  private behind = 0;
  private speed = 0;
  private last: number | null = null;
  reset() { this.behind = this.speed = 0; this.last = null; }
  // Radians to turn it by, now that you look towards `gaze`.
  update(gaze: number, dt: number): number {
    const turned = this.last === null ? 0 : Math.atan2(Math.sin(gaze - this.last), Math.cos(gaze - this.last));
    this.last = gaze;
    this.behind = THREE.MathUtils.clamp(this.behind - turned * TRAIL.share, -TRAIL.most * 2, TRAIL.most * 2);
    this.speed = (this.speed - this.behind * TRAIL.spring * dt) / (1 + TRAIL.damping * dt);
    this.behind += this.speed * dt;
    return TRAIL.most * Math.tanh(this.behind / TRAIL.most);
  }
}

export class RifleView {
  private across = new Trail();
  private upward = new Trail();
  readonly group = new THREE.Group(); // where your eye is
  private model = new THREE.Group();
  private camera = new THREE.PerspectiveCamera(70, 1, 0.02, 5);
  // Your lantern is far too near to light it truly, so this stands in for it.
  private lamp = new THREE.PointLight('#fff', 0, 6, 1);

  constructor() {
    const { wood, metal } = buildRifle();
    const material = (shininess: number, specular: string) =>
      new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, shininess, specular, fog: false });
    this.model.add(new THREE.Mesh(wood, material(12, '#1c1712')), new THREE.Mesh(metal, material(45, '#8a8a8a')));
    this.lamp.position.set(-0.3, 0.35, -0.2);
    this.group.add(this.model, this.lamp);
    this.group.traverse(o => { o.layers.set(LAYER); (o as THREE.Mesh).frustumCulled = false; });
    this.camera.layers.set(LAYER);
    this.camera.matrixAutoUpdate = false;
  }

  // The world's lights shine on it too, all but those you carry.
  lightWith(scene: THREE.Scene, ...carried: THREE.Light[]) {
    scene.traverse(o => { if ((o as THREE.Light).isLight && !carried.includes(o as THREE.Light)) o.layers.enable(LAYER); });
  }

  // Every frame, once the camera's in place. color and lit: the light of your
  // lantern or the flash, 1 for a lantern; sway: metres right and up your
  // stride moves your head.
  update(dt: number, camera: THREE.Camera, rifle: Rifle, color: THREE.Color, lit: number, sway: { right: number; up: number }) {
    this.group.visible = rifle.raised > 0;
    this.lamp.color.copy(color);
    this.lamp.intensity = lit * 1.2;
    if (!this.group.visible) { this.across.reset(); this.upward.reset(); return; }
    const up = smooth(rifle.raised), aim = smooth(rifle.aimed), loose = 1 - aim;
    const gaze = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
    this.group.position.copy(camera.position);
    this.group.quaternion.copy(camera.quaternion);
    this.group.rotateY(this.across.update(gaze.y, dt) * loose).rotateX(this.upward.update(gaze.x, dt) * loose);
    const mix = (pick: (h: Hold) => number) => THREE.MathUtils.lerp(THREE.MathUtils.lerp(pick(AWAY), pick(CARRIED), up), pick(AIMED), aim);
    const [x, y, z] = [0, 1, 2].map(i => mix(h => h.at[i])), [pitch, yaw, roll] = [0, 1, 2].map(i => mix(h => h.turn[i]));
    const { kick } = rifle;
    const right = sway.right * loose, rise = sway.up * loose;
    this.model.position.set(x - right * STRIDE.right, y - rise * STRIDE.up + kick * 0.008, z + kick * 0.07);
    this.model.rotation.set(pitch - rise * STRIDE.tip + kick * 0.05, yaw + right * STRIDE.swing, roll, 'YXZ');
    this.group.updateMatrixWorld();
  }

  private spot(x: number, y: number, z: number) { return this.model.localToWorld(new THREE.Vector3(x, y, z)); }
  get muzzle() { return this.spot(0, 0, MUZZLE - 0.02); }
  get pan() { return this.spot(0.03, 0.02, LOCK - 0.015); }

  // Draws it over what `camera` has just drawn of the scene.
  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    if (!this.group.visible) return;
    this.camera.fov = camera.fov; this.camera.aspect = camera.aspect;
    this.camera.updateProjectionMatrix();
    this.camera.matrix.copy(camera.matrixWorld);
    this.camera.updateMatrixWorld(true);
    const { background, matrixWorldAutoUpdate } = scene;
    scene.background = null;
    scene.matrixWorldAutoUpdate = false;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(scene, this.camera);
    renderer.autoClear = true;
    Object.assign(scene, { background, matrixWorldAutoUpdate });
  }
}
