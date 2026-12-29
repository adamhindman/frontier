// Pins the player drops while surveying, or on the map (mapView.ts): a narrow column of light in the pin's
// colour, unnamed. They're objects in the world, so they shrink with distance,
// hide behind hills, and fade out before the haze. Clicking one (see pick)
// lets the player delete it.

import * as THREE from 'three';
import { PIN_COLORS, type Place } from './journey';

const BEAM_HEIGHT = 150;   // metres
const BEAM_WIDTH = 2.4;   // metres, soft edge to soft edge

const PICK_PIXELS = 10;     // how near a click must be to a column

export const isPin = (p: Place) => p.id.startsWith('pin_');

// Pins keep the colour they were given; any without one take turns by age.
function pinColor(p: Place, pins: Place[]): string {
  return PIN_COLORS.includes(p.color) ? p.color : PIN_COLORS[pins.indexOf(p) % PIN_COLORS.length];
}

// A flat strip turned to face the viewer: bright down the middle, soft at the
// edges, fading to nothing at the top. White here; each pin's material tints
// it. Additive, so black is clear.
const beamGeometry = (() => {
  const g = new THREE.PlaneGeometry(BEAM_WIDTH, BEAM_HEIGHT, 4, 12).translate(0, BEAM_HEIGHT / 2, 0);
  const pos = g.getAttribute('position'), colors = new Float32Array(pos.count * 3);
  const base = new THREE.Color('#ffffff');
  for (let i = 0; i < pos.count; i++) {
    const across = 1 - Math.abs(pos.getX(i)) / (BEAM_WIDTH / 2);  // 1 in the middle, 0 at the edges
    const up = Math.pow(1 - pos.getY(i) / BEAM_HEIGHT, 1.4);
    base.clone().multiplyScalar(across * across * up).toArray(colors, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
})();

interface Shown {
  color: string;
  root: THREE.Group;
  beam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
}

export class Pins {
  readonly group = new THREE.Group();
  private shown = new Map<string, Shown>();

  /**
   * Keeps one beam per pin, at `foot` (metres; the ground or the water under
   * it). Fades each out towards `sightRange` metres from `eye`.
   */
  update(places: Place[], foot: (p: Place) => THREE.Vector3, eye: THREE.Vector3, sightRange: number) {
    const pins = places.filter(isPin);
    for (const [id, s] of this.shown) if (!pins.some(p => p.id === id)) this.remove(id, s);
    for (const p of pins) {
      let s = this.shown.get(p.id);
      const color = pinColor(p, pins);
      if (s && s.color !== color) { this.remove(p.id, s); s = undefined; }
      if (!s) s = this.add(p, color, foot(p));
      // Fade over the last part of the way to the haze, so pins dwindle and go.
      const fade = 1 - THREE.MathUtils.smoothstep(s.root.position.distanceTo(eye), sightRange * 0.55, sightRange);
      s.root.visible = fade > 0.01;
      s.beam.rotation.y = Math.atan2(eye.x - s.root.position.x, eye.z - s.root.position.z);
      s.beam.material.opacity = fade;
    }
  }

  /**
   * The pin under a screen point (pixels), nearest first: within a few pixels
   * of its column's lower, brighter part. Doesn't check
   * whether anything stands in the way; `point` is where to test that from.
   */
  pick(screenX: number, screenY: number, camera: THREE.PerspectiveCamera, width: number, height: number): { id: string; point: THREE.Vector3 } | null {
    const toScreen = (v: THREE.Vector3) => {
      const s = v.clone().project(camera);
      return new THREE.Vector2((s.x + 1) / 2 * width, (1 - s.y) / 2 * height);
    };
    const ahead = (v: THREE.Vector3) => -v.clone().applyMatrix4(camera.matrixWorldInverse).z - camera.near * 1.01; // under 0 if it's behind you
    const click = new THREE.Vector2(screenX, screenY);
    let best: { id: string; point: THREE.Vector3; distance: number } | null = null;
    for (const [id, s] of this.shown) {
      if (!s.root.visible || s.beam.material.opacity < 0.2) continue;
      const base = s.root.position, distance = base.distanceTo(camera.position);
      if (best && distance > best.distance) continue;
      // Near the line up the column's middle, or as much of it as is before you: close to, its top or its foot may not be.
      const foot = base.clone(), top = base.clone().setY(base.y + BEAM_HEIGHT * 0.6), f = ahead(foot), t = ahead(top);
      if (f <= 0 && t <= 0) continue;
      if (t < 0) top.lerpVectors(foot, top, f / (f - t)); else if (f < 0) foot.lerp(top, f / (f - t));
      const a = toScreen(foot), ab = toScreen(top).sub(a), along = THREE.MathUtils.clamp(click.clone().sub(a).dot(ab) / Math.max(ab.lengthSq(), 1e-6), 0, 1);
      if (a.addScaledVector(ab, along).distanceTo(click) < PICK_PIXELS) best = { id, point: foot.lerp(top, along), distance };
    }
    return best && { id: best.id, point: best.point };
  }

  /** Forget where pins stand, after the world's scale changes. */
  clear() { for (const [id, s] of this.shown) this.remove(id, s); }

  private add(p: Place, color: string, at: THREE.Vector3): Shown {
    const beam = new THREE.Mesh(beamGeometry, new THREE.MeshBasicMaterial({
      color, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      side: THREE.DoubleSide,
    }));
    beam.position.y = -2; // into the ground, so slopes don't show a gap
    const root = new THREE.Group();
    root.position.copy(at);
    root.add(beam);
    this.group.add(root);
    const s = { color, root, beam };
    this.shown.set(p.id, s);
    return s;
  }

  private remove(id: string, s: Shown) {
    this.group.remove(s.root);
    s.beam.material.dispose();
    this.shown.delete(id);
  }
}
