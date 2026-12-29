// Wolves' eyes in the dark, throwing back the light of your fire: two points
// of it to each wolf that's facing the fire (and so you, beside it), never smaller than you could see,
// so that beyond the reach of the firelight they're all there is of it. They
// flicker with the fire, go out as it turns its head, howls or blinks, and
// aren't seen by day, nor unless you're near the fire yourself, as eyes throw
// light back only the way it came.

import * as THREE from 'three';
import { eyesOf } from './animalHits';
import { lensesUniform } from './environment';
import type { Animal, Herd } from './herds';

const SHINES = new Set(['wolf', 'alpha']);
const LIT = { full: 32, none: 60 };  // metres from the fire at which eyes shine in full, and not at all
const BESIDE = { full: 12, none: 30 }; // and the same for how far you are from it
const MOST = 64; // eyes at once
const ACROSS = 0.21, LEAST = 6; // of the glow round each eye: metres, and pixels at the least

const fade = (d: number, { full, none }: { full: number; none: number }) => 1 - THREE.MathUtils.smoothstep(d, full, none);
interface Spot { x: number; z: number }

// How squarely a head at `at` pointing along `way` faces `to`, 0 to 1, however high or low it's held:
// none of it from 60° off, and all of it within 30°.
function faces(at: Spot, way: Spot, to: Spot): number {
  const x = to.x - at.x, z = to.z - at.z;
  return THREE.MathUtils.smoothstep((x * way.x + z * way.z) / (Math.hypot(x, z) * Math.hypot(way.x, way.z) || 1), 0.5, 0.87);
}

// How brightly firelight comes back to you at (x, z) from eyes at `at`, 0 to 1, in a head pointing along
// `way`: only if it's facing the fire, and you.
export function firelit(at: Spot, way: Spot, you: Spot, fires: Spot[]): number {
  return faces(at, way, you) * fires.reduce((most, f) =>
    Math.max(most, faces(at, way, f) * fade(Math.hypot(at.x - f.x, at.z - f.z), LIT) * fade(Math.hypot(you.x - f.x, you.z - f.z), BESIDE)), 0);
}

// Whether it's in the middle of a blink: each has its own times for it.
const blinks = (a: Animal) => (a.m.time * 0.23 + a.lag * 7) % 1 < 0.035;

export class Eyeshine {
  readonly points: THREE.Points;
  private at = new THREE.BufferAttribute(new Float32Array(MOST * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private bright = new THREE.BufferAttribute(new Float32Array(MOST), 1).setUsage(THREE.DynamicDrawUsage);
  private scale = { value: 500 };
  private least = { value: LEAST };

  constructor() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.at);
    geometry.setAttribute('bright', this.bright);
    const uniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uScale: this.scale, uLeast: this.least, uLenses: lensesUniform };
    this.points = new THREE.Points(geometry, new THREE.ShaderMaterial({
      uniforms, fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute float bright; varying float vBright; uniform float uScale, uLeast, fogDensity;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float d = length(mv.xyz);
          vBright = bright * exp(-fogDensity * fogDensity * d * d);
          mv.xyz *= 1.0 - 0.05 / max(d, 0.1); // just clear of the socket
          gl_Position = projectionMatrix * mv;
          gl_PointSize = max(uLeast, ${ACROSS} * uScale / max(0.1, -mv.z));
        }`,
      fragmentShader: /* glsl */`
        varying float vBright; uniform float uLenses;
        void main() {
          if (uLenses > 0.5) discard; // the Night Lenses show warmth, not light
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float eye = 1.0 - smoothstep(0.25, 0.5, r), halo = max(0.0, 1.0 - r);
          gl_FragColor = vec4((vec3(1.0, 0.9, 0.45) * eye + vec3(0.9, 0.5, 0.1) * halo * halo * 0.6) * vBright, 1.0);
        }`,
    }));
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  // `eye` is where you look from and `fires` where fires burn, metres; `dark` 0 by day to 1 at night;
  // `scale` the pixels a metre spans, a metre off, and `ratio` the pixels to one of the page's.
  update(herds: Iterable<Pick<Herd, 'animals'>>, eye: THREE.Vector3, fires: Spot[], dark: number, clock: number, scale: number, ratio: number) {
    let n = 0;
    if (dark > 0 && fires.length) for (const { animals } of herds) for (const a of animals) {
      if (!SHINES.has(a.kind) || n + 2 > MOST) continue;
      const { eyes, way } = eyesOf(a), lit = firelit(a, way, eye, fires) * dark * (1 - a.m.howl);
      if (lit < 0.01 || blinks(a)) continue;
      const flicker = 0.85 + 0.15 * Math.sin(clock * 9 + a.lag * 20) * Math.sin(clock * 5.3);
      for (const at of eyes) {
        at.sub(eye); // from you, not the world's middle, or far from there they'd tremble
        this.at.setXYZ(n, at.x, at.y, at.z);
        this.bright.setX(n++, lit * flicker);
      }
    }
    this.points.visible = n > 0;
    if (!n) return;
    this.points.position.copy(eye);
    this.points.geometry.setDrawRange(0, n);
    this.at.needsUpdate = this.bright.needsUpdate = true;
    this.scale.value = scale;
    this.least.value = LEAST * ratio;
  }
}
