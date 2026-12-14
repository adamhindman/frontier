// Pins the player drops while surveying: a narrow column of light in the pin's
// colour, with its name floating near its foot. They're objects in the world,
// so they shrink with distance, hide behind hills, and fade out before the
// haze. Clicking one (see pick) lets the player rename or delete it.

import * as THREE from 'three';
import { PIN_COLORS, type Place } from './journey';

const BEAM_HEIGHT = 150;   // metres
const BEAM_WIDTH = 2.4;   // metres, soft edge to soft edge
const LABEL_HEIGHT = 5;    // metres, the height of the label
const LABEL_ABOVE = 9;     // metres above the ground
const LABEL_FONT = 64;     // pixels, in the label's texture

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

function labelTexture(text: string, color: string): { texture: THREE.CanvasTexture; aspect: number } {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!;
  const font = `600 ${LABEL_FONT}px system-ui, sans-serif`;
  ctx.font = font;
  const pad = LABEL_FONT * 0.35;
  canvas.width = Math.ceil(ctx.measureText(text).width + pad * 2);
  canvas.height = Math.ceil(LABEL_FONT * 1.4);
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = LABEL_FONT * 0.16;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
  ctx.strokeText(text, canvas.width / 2, canvas.height / 2);
  ctx.fillStyle = '#' + new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.55).getHexString(); // light enough to read
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, aspect: canvas.width / canvas.height };
}

interface Shown {
  name: string;
  color: string;
  root: THREE.Group;
  beam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  label: THREE.Sprite;
}

export class Pins {
  readonly group = new THREE.Group();
  private shown = new Map<string, Shown>();

  /**
   * Keeps one beam per pin, at `foot` (metres; the ground or the water under
   * it). Fades each out towards `sightRange` metres from `eye`. Names hide
   * while `namesHidden`, when the spyglass labels them instead.
   */
  update(places: Place[], foot: (p: Place) => THREE.Vector3, eye: THREE.Vector3, sightRange: number, namesHidden: boolean) {
    const pins = places.filter(isPin);
    for (const [id, s] of this.shown) if (!pins.some(p => p.id === id)) this.remove(id, s);
    for (const p of pins) {
      let s = this.shown.get(p.id);
      const color = pinColor(p, pins);
      if (s && (s.name !== p.name || s.color !== color)) { this.remove(p.id, s); s = undefined; }
      if (!s) s = this.add(p, color, foot(p));
      // Fade over the last part of the way to the haze, so pins dwindle and go.
      const fade = 1 - THREE.MathUtils.smoothstep(s.root.position.distanceTo(eye), sightRange * 0.55, sightRange);
      s.root.visible = fade > 0.01;
      s.beam.rotation.y = Math.atan2(eye.x - s.root.position.x, eye.z - s.root.position.z);
      s.beam.material.opacity = fade;
      s.label.material.opacity = fade;
      s.label.visible = !namesHidden;
    }
  }

  /**
   * The pin under a screen point (pixels), nearest first: within a few pixels
   * of its column's lower, brighter part, or on its name. Doesn't check
   * whether anything stands in the way; `point` is where to test that from.
   */
  pick(screenX: number, screenY: number, camera: THREE.PerspectiveCamera, width: number, height: number): { id: string; point: THREE.Vector3 } | null {
    const toScreen = (v: THREE.Vector3) => {
      const s = v.clone().project(camera);
      return s.z > 1 ? null : new THREE.Vector2((s.x + 1) / 2 * width, (1 - s.y) / 2 * height);
    };
    const click = new THREE.Vector2(screenX, screenY);
    const pxPerMetre = (d: number) => height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * d);
    let best: { id: string; point: THREE.Vector3; distance: number } | null = null;
    for (const [id, s] of this.shown) {
      if (!s.root.visible || s.beam.material.opacity < 0.2) continue;
      const base = s.root.position, distance = base.distanceTo(camera.position);
      if (best && distance > best.distance) continue;
      let point: THREE.Vector3 | null = null;
      // The name: a box around its middle.
      const middle = base.clone().setY(base.y + LABEL_ABOVE), m = toScreen(middle);
      if (s.label.visible && m) {
        const ppm = pxPerMetre(middle.distanceTo(camera.position));
        if (Math.abs(click.x - m.x) < s.label.scale.x / 2 * ppm && Math.abs(click.y - m.y) < s.label.scale.y / 2 * ppm) point = middle;
      }
      // The column: near the line up its middle.
      const top = base.clone().setY(base.y + BEAM_HEIGHT * 0.6), a = toScreen(base), b = toScreen(top);
      if (!point && a && b) {
        const ab = b.clone().sub(a), t = THREE.MathUtils.clamp(click.clone().sub(a).dot(ab) / Math.max(ab.lengthSq(), 1e-6), 0, 1);
        if (a.clone().addScaledVector(ab, t).distanceTo(click) < PICK_PIXELS) point = base.clone().lerp(top, t);
      }
      if (point) best = { id, point, distance };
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
    const { texture, aspect } = labelTexture(p.name, color);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, fog: false }));
    label.scale.set(LABEL_HEIGHT * aspect, LABEL_HEIGHT, 1);
    label.position.y = LABEL_ABOVE;
    label.renderOrder = 1; // over the beam it stands in front of
    const root = new THREE.Group();
    root.position.copy(at);
    root.add(beam, label);
    this.group.add(root);
    const s = { name: p.name, color, root, beam, label };
    this.shown.set(p.id, s);
    return s;
  }

  private remove(id: string, s: Shown) {
    this.group.remove(s.root);
    s.beam.material.dispose();
    s.label.material.map?.dispose();
    s.label.material.dispose();
    this.shown.delete(id);
  }
}
