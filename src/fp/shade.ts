// The soft shadows of trees, boulders, animals and people. They're drawn from
// above into maps of the ground round you, which the ground, the grass and the
// old roads look up (environment.ts `takeCast`), so they lie on any slope and
// cost nothing for each thing seen through them. Everything is one shape: a
// capsule, thicker at one end if need be, between two points above the ground.
// A trunk is one, and so are a crown, a log, and a deer's body.
//
// There are two maps, as drawing one costs far more than looking it up: a big one
// of what stays put, seldom drawn again, and a small one of what moves.
//
// A map's red is what keeps the sun off, stretching away from it. Green is what
// lies close under a thing, shaded even from the sky, whatever the weather.

import * as THREE from 'three';
import { PART, type Rig } from './animalShapes';
import type { Motion } from './animalMotion';
import { castMaps } from './environment';

const REACH = { still: 128, moving: 64 }; // metres from each map's middle to its edge
const FINE = 4;      // pixels to the metre
const STEP = 8;      // metres you go before their middles move with you
const PAST = 45;     // metres past the edge from which a tree's shadow may still reach in
const TURNED = 0.008; // how far the light turns before still things' are drawn again: 8 cm at the top of a tall tree
const LONGEST = 4.5; // metres a shadow stretches for each metre up, however low the sun
const FINEST = 0.16; // metres: anything narrower is drawn this wide, but fainter

/** Which way shadows fall, in metres along the ground for each metre up, for light coming from `dir`. */
export function castBy(dir: { x: number; y: number; z: number }): { x: number; z: number } {
  const flat = Math.hypot(dir.x, dir.z), long = Math.min(LONGEST, flat / Math.max(dir.y, 1e-3)) / Math.max(flat, 1e-6);
  return { x: -dir.x * long, z: -dir.z * long };
}

/** One end of a shape: where it is in the world, how far above the ground at the thing's foot, and how thick, in metres. */
export interface End { x: number; y: number; z: number; r: number }

const NUMBERS = 12;
// The shapes to draw, measured from the map's middle so that they're as fine far out as anywhere.
export class Casters {
  count = 0;
  numbers = new Float32Array(NUMBERS * 256);
  constructor(readonly middle: { x: number; z: number } = { x: 0, z: 0 }) {}

  begin(x: number, z: number) { this.middle.x = x; this.middle.z = z; this.count = 0; }

  // `slope` is how far the ground rises for each metre along x and z. `dark` is how much of the light it stops, `soft` how blurred its edge, in metres.
  add(a: End, b: End, slope: { x: number; z: number }, dark = 1, soft = 0.12) {
    if (this.numbers.length < (this.count + 1) * NUMBERS) {
      const more = new Float32Array(this.numbers.length * 2);
      more.set(this.numbers);
      this.numbers = more;
    }
    const { x, z } = this.middle;
    this.numbers.set([a.x - x, a.y, a.z - z, a.r, b.x - x, b.y, b.z - z, b.r, slope.x, slope.z, dark, soft], this.count++ * NUMBERS);
  }
}

const LEVEL = { x: 0, z: 0 };

/** An animal's, by its joints: its body, and its neck and head, down when it grazes. `down` if it's lying dead. */
export function castAnimal(out: Casters, x: number, z: number, heading: number, rig: Rig, m: Pick<Motion, 'graze' | 'rest'>, down = false, size = 1) {
  const s = Math.sin(heading), c = Math.cos(heading), low = down || m.rest > 0.5;
  const end = (ahead: number, y: number, r: number): End => ({ x: x + s * ahead * size, y: Math.max(r, y) * size, z: z + c * ahead * size, r: r * size });
  const fore = rig.joints[PART.leg], hind = rig.joints[PART.leg + 4], neck = rig.joints[PART.neck], r = Math.max(rig.width * 0.55, rig.shoulder * 0.27);
  const middle = low ? r : rig.shoulder - r;
  out.add(end(hind[2], middle, r), end(fore[2], middle, r), LEVEL, 0.95);
  if (!low) for (const [, , ahead] of [hind, fore]) out.add(end(ahead, 0, rig.width * 0.3), end(ahead, middle, rig.width * 0.3), LEVEL, 0.7);
  const long = rig.bend * 1.3, graze = rig.grazes ? m.graze : 0, up = low ? r * 0.5 : neck[1] + rig.reach[1] * long * (1 - graze) - neck[1] * 0.8 * graze;
  out.add(end(neck[2], low ? r : neck[1], r * 0.6), end(neck[2] + long * Math.max(0.5, rig.reach[2]), up, r * 0.4), LEVEL, 0.9);
}

/** A person's, `height` times full-grown. */
export function castPerson(out: Casters, x: number, z: number, height: number, sitting = false) {
  out.add({ x, y: 0.15, z, r: 0.24 * height }, { x, y: (sitting ? 1 : 1.55) * height, z, r: 0.17 * height }, LEVEL, 0.95);
}

// Each shape is drawn twice over: where it keeps the sun off, and close under it.
function material(reach: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uBy: { value: new THREE.Vector2() } },
    depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    // The darkest of what falls on a spot, so shadows that cross don't add up.
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: /* glsl */`
      attribute vec4 a, b, how; // each end (x, y, z and radius); the slope, how dark, how soft
      uniform vec2 uBy; varying vec2 vAt; varying float vLong, vSoft, vR0, vR1, vClose; varying vec2 vDark;
      void main() {
        float close = position.z;
        vec2 by = uBy * (1.0 - close) / max(1.0 + dot(uBy, how.xy), 0.35); // further downhill, less far up it
        vec2 from = a.xz + by * a.y, to = b.xz + by * b.y, along = to - from;
        float r0 = max(a.w, ${FINEST}), r1 = max(b.w, ${FINEST});
        vSoft = close > 0.5 ? 0.15 + 0.45 * max(r0, r1) : how.w;
        r0 *= 1.0 + close * 0.1; r1 *= 1.0 + close * 0.1;
        vLong = length(along); vR0 = r0; vR1 = r1; vClose = close;
        vec2 u = vLong > 1e-3 ? along / vLong : vec2(1.0, 0.0);
        float wide = max(r0, r1) + vSoft;
        vAt = vec2(position.x < 0.0 ? -r0 - vSoft : vLong + r1 + vSoft, position.y * wide);
        // Too thin to be drawn as thin as it is, or too high to shade the ground from much of the sky.
        vDark = close > 0.5 ? how.z * vec2(min(1.0, a.w / max(a.y, 0.01)), min(1.0, b.w / max(b.y, 0.01)))
          : how.z * vec2(min(1.0, a.w / ${FINEST}), min(1.0, b.w / ${FINEST}));
        gl_Position = vec4((from + u * vAt.x + vec2(-u.y, u.x) * vAt.y) / ${reach.toFixed(1)}, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vAt; varying float vLong, vSoft, vR0, vR1, vClose; varying vec2 vDark;
      void main() {
        float along = vLong > 1e-3 ? clamp(vAt.x / vLong, 0.0, 1.0) : 0.0, r = mix(vR0, vR1, along);
        float dark = mix(vDark.x, vDark.y, along) * (1.0 - smoothstep(r - vSoft, r + vSoft, length(vAt - vec2(along * vLong, 0.0))));
        gl_FragColor = vec4(dark * (1.0 - vClose), dark * vClose, 0.0, 1.0);
      }`,
  });
}

class Batch {
  readonly casters = new Casters();
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>;
  private buffer: THREE.InstancedInterleavedBuffer | null = null;
  constructor(mat: THREE.Material) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1].flatMap(close => [-1, -1, close, 1, -1, close, 1, 1, close, -1, 1, close]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false; // till there's something in it
  }
  // Sends the shapes as they are now to the graphics card.
  send() {
    const { mesh: { geometry: g }, casters } = this;
    if (this.buffer?.array !== casters.numbers) {
      if (this.buffer) g.dispose();
      this.buffer = new THREE.InstancedInterleavedBuffer(casters.numbers, NUMBERS);
      this.buffer.setUsage(THREE.DynamicDrawUsage);
      ['a', 'b', 'how'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer!, 4, i * 4)));
    }
    this.buffer!.clearUpdateRanges();
    this.buffer!.addUpdateRange(0, casters.count * NUMBERS);
    this.buffer!.needsUpdate = true;
    g.instanceCount = casters.count;
    this.mesh.visible = casters.count > 0;
  }
}

/** Adds the shapes of what's within `reach` metres of (x, z), in metres. */
export type Cast = (out: Casters, x: number, z: number, reach: number) => void;

// One of the maps, which reaches `reach` metres each way from its middle.
class Layer {
  readonly batch: Batch;
  private readonly mat: THREE.ShaderMaterial;
  private readonly target: THREE.WebGLRenderTarget;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  constructor(readonly reach: number, private readonly map: typeof castMaps.still) {
    this.mat = material(reach);
    this.batch = new Batch(this.mat);
    this.scene.add(this.batch.mesh);
    const size = 2 * reach * FINE;
    this.target = new THREE.WebGLRenderTarget(size, size, { format: THREE.RGFormat, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
  }

  // How far the light has turned since it was drawn, in metres along the ground for each metre up.
  turned(by: { x: number; z: number }) { const { x, y } = this.mat.uniforms.uBy.value as THREE.Vector2; return Math.hypot(by.x - x, by.z - y); }

  draw(renderer: THREE.WebGLRenderer, by: { x: number; z: number }) {
    const { x, z } = this.batch.casters.middle, before = renderer.getRenderTarget(), color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    (this.mat.uniforms.uBy.value as THREE.Vector2).set(by.x, by.z);
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0, 0);
    renderer.clear(true, false, false);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(before);
    renderer.setClearColor(color, alpha);
    this.map.show(this.target.texture, x, z, this.reach);
  }
}

export class Shade {
  private still = new Layer(REACH.still, castMaps.still);
  private moving = new Layer(REACH.moving, castMaps.moving);
  private laid = '';     // what stays put, as last drawn
  private moved = false; // whether anything that moves was drawn last time
  private turn = 0;

  // Draws afresh what has changed. (x, z) is where you are, in metres, and `dir` where the light's from.
  // `still` is asked for what stays put again only once you've gone some way or `version` changes, and
  // `moving` for what moves every other frame, which is as good as every one and half the cost.
  update(renderer: THREE.WebGLRenderer, x: number, z: number, dir: THREE.Vector3, version: string, still: Cast, moving: Cast) {
    const mx = Math.round(x / STEP) * STEP, mz = Math.round(z / STEP) * STEP, laid = `${mx},${mz},${version}`, by = castBy(dir);
    if (laid !== this.laid || this.still.turned(by) > TURNED) {
      if (laid !== this.laid) {
        const { casters } = this.still.batch;
        casters.begin(mx, mz);
        still(casters, mx, mz, REACH.still + PAST);
        this.still.batch.send();
        this.laid = laid;
      }
      this.still.draw(renderer, by);
    }
    if (this.turn++ % 2) return;
    const { casters } = this.moving.batch;
    casters.begin(mx, mz);
    moving(casters, mx, mz, REACH.moving);
    const moves = casters.count > 0;
    if (moves || this.moved) { this.moving.batch.send(); this.moving.draw(renderer, by); }
    this.moved = moves;
  }
}
