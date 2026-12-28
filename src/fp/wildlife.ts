// Small life you notice rather than meet. Looks and sounds only; never saved.
//   Fireflies on dry summer nights over meadows, woods and swamps, each
//     flashing now and then as it drifts.
//   Fish rising on lakes and rivers short of white water, by day, most at
//     dawn and dusk: mostly a trout leaping out in an arc and falling back
//     in a spray, rings spreading where it lands; sometimes only a sip at the
//     surface. A plop either way.
//   Hawks over open country and eagles over the mountains and coasts,
//     circling high on fair days, now and then flapping, now and then crying.

import * as THREE from 'three';
import type { Biome } from '../biomes';
import type { WeatherType } from '../weather';
import { createModelMaterial } from './environment';
import { holdsFish, RISE } from './fishing';
import { randomFrom } from './landmarks';
import { Builder, type Point } from './modelBuilder';
import type { Sound } from './sound';
import type { TerrainSample } from './terrain';

export interface WildTerrain {
  sample(x: number, y: number): TerrainSample;
  biomeOf(s: TerrainSample): Biome;
  flow(x: number, y: number): { x: number; y: number; fall: number };
}

// What it needs to know each frame. Positions are metres.
export interface Around {
  x: number; z: number;  // you
  yaw: number;           // which way you face, for stereo: forward is (-sin, -cos)
  m: number;             // metres a tile
  vs: number;            // vertical scale
  hour: number;
  season: string;        // as getSeasonLabel gives it: 'Late Spring'
  weather: WeatherType;
}
// Fireflies are out from late spring to early fall.
const FIREFLY_SEASONS = ['Late Spring', 'Early Summer', 'Mid Summer', 'Late Summer', 'Early Fall'];

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wet = (w: WeatherType) => w === 'rain' || w === 'thunderstorm' || w === 'snow' || w === 'blizzard';

export class Wildlife {
  readonly group = new THREE.Group();
  private fireflies: Fireflies;
  private rises: Rises;
  private raptors: Raptors;

  constructor(terrain: WildTerrain, seed: string, sound: Sound) {
    this.fireflies = new Fireflies(terrain, seed);
    this.rises = new Rises(terrain, sound);
    this.raptors = new Raptors(terrain, seed, sound);
    this.group.add(this.fireflies.points, this.rises.group, this.raptors.group);
  }

  update(dt: number, clock: number, a: Around) {
    this.fireflies.update(clock, a);
    this.rises.update(dt, a);
    this.raptors.update(dt, a);
  }

  // Whether a fish has risen near a spot (in metres) not long since.
  hasRisen(x: number, z: number): boolean { return this.rises.hasRisen(x, z); }

  clear() { this.fireflies.clear(); this.raptors.clear(); this.rises.clear(); }
}

// Left and right of you, -1 to 1, and how loud at this distance.
function heard(a: Around, x: number, z: number, far: number) {
  const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz) || 1;
  return { pan: (dx * Math.cos(a.yaw) - dz * Math.sin(a.yaw)) / d * 0.8, level: Math.max(0, 1 - d / far) ** 1.5 };
}

// --- Fireflies ---

const FLY_CELL = 12;   // metres
const FLY_REACH = 48;  // metres around you
const FLY_HOME: Partial<Record<Biome, number>> = { swamp: 1, plains: 0.6, forest: 0.7, hills: 0.3 };

class Fireflies {
  readonly points: THREE.Points;
  private material: THREE.ShaderMaterial;
  private cells = new Set<string>();
  private key = '';

  constructor(private terrain: WildTerrain, private seed: string) {
    this.material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uShow: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float phase;
        uniform float uTime, uShow;
        varying float vGlow;
        void main() {
          // Drifting about its spot, and a brief flash every few seconds.
          float t = uTime * (0.6 + 0.4 * fract(phase * 7.3));
          vec3 p = position + vec3(sin(t * 0.7 + phase * 6.0), 0.35 * sin(t * 0.9 + phase * 3.0), cos(t * 0.6 + phase * 9.0)) * 0.9;
          float cycle = fract(uTime / (2.5 + 3.5 * fract(phase * 3.1)) + phase);
          vGlow = smoothstep(0.0, 0.05, cycle) * (1.0 - smoothstep(0.08, 0.24, cycle)) * uShow;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vGlow *= 1.0 - smoothstep(${(FLY_REACH * 0.6).toFixed(1)}, ${FLY_REACH.toFixed(1)}, -mv.z);
          gl_PointSize = clamp(220.0 / -mv.z, 3.0, 22.0) * step(0.001, vGlow);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vGlow;
        void main() {
          // A bright core in a soft halo.
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float glow = (1.0 - smoothstep(0.0, 0.25, r) * 0.85 - 0.15 * smoothstep(0.25, 1.0, r)) * pow(max(0.0, 1.0 - r), 1.5) * vGlow;
          gl_FragColor = vec4(vec3(0.8, 1.0, 0.4) * glow * 4.0, 1.0);
        }`,
    });
    this.points = new THREE.Points(new THREE.BufferGeometry(), this.material);
    this.points.frustumCulled = false;
  }

  clear() { this.key = ''; this.cells.clear(); }

  update(clock: number, a: Around) {
    // Out on dry summer nights, from dusk until the small hours.
    const dark = Math.max(smooth(20, 21.3, a.hour), 1 - smooth(2.5, 4, a.hour));
    const show = dark * (FIREFLY_SEASONS.includes(a.season) ? 1 : 0) * (wet(a.weather) ? 0 : 1);
    this.material.uniforms.uShow.value = show;
    this.material.uniforms.uTime.value = clock;
    this.points.visible = show > 0;
    if (!show) return;
    const cx = Math.floor(a.x / FLY_CELL), cz = Math.floor(a.z / FLY_CELL), key = `${cx},${cz},${a.m}`;
    if (key === this.key) return;
    this.key = key;
    // Placed from your cell's corner, not the world's middle, or far from there they'd shake.
    const home = this.points.position.set(cx * FLY_CELL, 0, cz * FLY_CELL);
    const span = Math.ceil(FLY_REACH / FLY_CELL), at: number[] = [], phases: number[] = [];
    for (let j = cz - span; j <= cz + span; j++) for (let i = cx - span; i <= cx + span; i++) {
      const rand = randomFrom(`fireflies:${this.seed}:${i},${j}`);
      const s = this.terrain.sample((i + 0.5) * FLY_CELL / a.m, (j + 0.5) * FLY_CELL / a.m);
      if (s.wet > -0.1) continue;
      const n = Math.floor((FLY_HOME[this.terrain.biomeOf(s)] ?? 0) * 14 * rand() + rand() * 0.5);
      for (let k = 0; k < n; k++) {
        const x = (i + rand()) * FLY_CELL, z = (j + rand()) * FLY_CELL, ground = this.terrain.sample(x / a.m, z / a.m);
        if (ground.wet > 0) continue;
        at.push(x - home.x, ground.height * a.vs + 0.4 + rand() * 1.8, z - home.z);
        phases.push(rand());
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setAttribute('phase', new THREE.Float32BufferAttribute(phases, 1));
    this.points.geometry.dispose();
    this.points.geometry = g;
  }
}

// --- Fish rising ---

const RING_LIFE = 3;   // seconds
const RINGS = 8;

const DROPS = 14;      // droplets in a splash
const BURSTS = 6;      // splashes at once
const LEAPERS = 3;     // fish in the air at once

// A trout about `length` metres long, nose along +z: a body, and a tail half on
// a pivot so it can flex. Olive above, silver below.
export function fishModel(length: number, material: THREE.Material): { object: THREE.Group; tail: THREE.Object3D } {
  const L = length, back = '#4c5636', flank = '#b9bcae', belly = '#e4e0d0', fin = '#6b6a4e';
  // Half-height and half-width along the fish, nose (1) to tail root (0).
  const profile: [number, number, number][] = [[1, 0.004, 0.003], [0.93, 0.04, 0.026], [0.8, 0.085, 0.05], [0.62, 0.105, 0.058], [0.45, 0.095, 0.05], [0.28, 0.065, 0.034], [0.12, 0.036, 0.018], [0, 0.03, 0.012]];
  const cut = 0.45; // where the tail half hinges
  const ring = (f: number, h: number, w: number, from: number, to: number): Point[] =>
    Array.from({ length: 7 }, (_, k) => {
      const t = from + (to - from) * k / 6;
      return [Math.cos(t) * w * L, Math.sin(t) * h * L, (f - cut) * L];
    });
  const half = (b: Builder, part: [number, number, number][]) => {
    b.loft(part.map(([f, h, w]) => ring(f, h, w, 0, Math.PI)), back, 0.06);              // back
    b.loft(part.map(([f, h, w]) => ring(f, h, w, Math.PI, Math.PI * 1.55)), flank, 0.04); // flanks and belly
    b.loft(part.map(([f, h, w]) => ring(f, h, w, Math.PI * 1.45, Math.PI * 2)), belly, 0.04);
  };
  const fins = (b: Builder, z0: number, z1: number, y0: number, y1: number, hex: string) =>
    b.loft([[[0, y0, z0], [0, y0, z1]], [[0, y1, z0 - 0.04 * L], [0, y1 * 0.9, z1 - 0.02 * L]]], hex, 0.05);
  const front = new Builder('fish-front');
  half(front, profile.filter(([f]) => f >= cut - 0.001));
  front.blob(0.032 * L, 0.03 * L, 0.38 * L, 0.012 * L, 0.012 * L, '#151510');           // eyes
  front.blob(-0.032 * L, 0.03 * L, 0.38 * L, 0.012 * L, 0.012 * L, '#151510');
  fins(front, 0.12 * L, -0.02 * L, 0.09 * L, 0.17 * L, fin);                           // dorsal fin
  fins(front, 0.2 * L, 0.1 * L, -0.07 * L, -0.12 * L, fin);                           // belly fins
  const rear = new Builder('fish-rear');
  half(rear, profile.filter(([f]) => f <= cut + 0.001));
  // The tail fin: a broad, shallow fork.
  const z = -cut * L;
  rear.loft([[[0, 0.025 * L, z], [0, 0, z + 0.02 * L], [0, -0.025 * L, z]],
    [[0, 0.13 * L, z - 0.16 * L], [0, 0, z - 0.11 * L], [0, -0.13 * L, z - 0.16 * L]]], fin, 0.05);
  fins(rear, -0.2 * L, -0.3 * L, -0.05 * L, -0.09 * L, fin);                           // anal fin
  const object = new THREE.Group(), tail = new THREE.Object3D();
  object.add(new THREE.Mesh(front.build().geometry, material));
  tail.add(new THREE.Mesh(rear.build().geometry, material));
  object.add(tail);
  object.rotation.order = 'YXZ';
  return { object, tail };
}

interface Leap { fish: { object: THREE.Group; tail: THREE.Object3D }; age: number; time: number; x: number; z: number; y: number; heading: number; reach: number; high: number; landed: boolean }

class Rises {
  readonly group = new THREE.Group();
  private rings: { mesh: THREE.Mesh; age: number; delay: number }[] = [];
  private bursts: { age: number; x: number; y: number; z: number; v: THREE.Vector3[]; size: number }[] = [];
  private drops: THREE.InstancedMesh;
  private leaps: Leap[] = [];
  private next = 2;
  private plops: { at: number; x: number; z: number; level: number }[] = [];
  private risen: { at: number; x: number; z: number }[] = []; // of late, for fishing
  private clock = 0;

  constructor(private terrain: WildTerrain, private sound: Sound) {
    const shape = new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2);
    for (let i = 0; i < RINGS; i++) {
      const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color: 0xf2f6f4, transparent: true, depthWrite: false, opacity: 0 }));
      mesh.visible = false;
      this.group.add(mesh);
      this.rings.push({ mesh, age: Infinity, delay: 0 });
    }
    // Spray: droplets flung up and falling back.
    this.drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshBasicMaterial({ color: 0xeef3f2, transparent: true, opacity: 0.85 }), DROPS * BURSTS);
    this.drops.frustumCulled = false;
    for (let i = 0; i < BURSTS; i++) this.bursts.push({ age: Infinity, x: 0, y: 0, z: 0, v: Array.from({ length: DROPS }, () => new THREE.Vector3()), size: 1 });
    this.group.add(this.drops);
    const material = createModelMaterial(2.2, true);
    for (let i = 0; i < LEAPERS; i++) {
      const fish = fishModel(0.42, material);
      fish.object.visible = false;
      this.group.add(fish.object);
      this.leaps.push({ fish, age: Infinity, time: 1, x: 0, z: 0, y: 0, heading: 0, reach: 0, high: 0, landed: true });
    }
  }

  clear() {
    for (const r of this.rings) { r.age = Infinity; r.mesh.visible = false; }
    for (const b of this.bursts) b.age = Infinity;
    for (const l of this.leaps) { l.age = Infinity; l.fish.object.visible = false; }
    this.plops = [];
    this.risen = [];
  }

  hasRisen(x: number, z: number) { return this.risen.some(r => this.clock - r.at < RISE.lasts && Math.hypot(r.x - x, r.z - z) < RISE.reach); }

  private ripple(x: number, y: number, z: number, delay: number) {
    const free = this.rings.filter(r => r.age === Infinity);
    for (const [k, r] of free.slice(0, 2).entries()) {
      r.age = 0;
      r.delay = delay + k * 0.45;
      r.mesh.position.set(x, y + 0.07, z); // clear of the ripples
    }
  }

  private splash(x: number, y: number, z: number, size: number) {
    const b = this.bursts.find(p => p.age === Infinity);
    if (!b) return;
    Object.assign(b, { age: 0, x, y, z, size });
    for (const v of b.v) {
      const turn = Math.random() * Math.PI * 2, out = (0.3 + Math.random() * 0.9) * size;
      v.set(Math.cos(turn) * out, (1.2 + Math.random() * 1.6) * Math.sqrt(size), Math.sin(turn) * out);
    }
  }

  update(dt: number, a: Around) {
    this.clock += dt;
    for (const r of this.rings) {
      if (r.age === Infinity) continue;
      r.age += dt;
      const t = (r.age - r.delay) / RING_LIFE;
      if (t >= 1) { r.age = Infinity; r.mesh.visible = false; continue; }
      r.mesh.visible = t > 0;
      r.mesh.scale.setScalar(0.12 + 2.4 * Math.sqrt(Math.max(0, t)));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - t) ** 1.3;
    }
    // Leaping fish: out in an arc, nose following the way it's going, tail beating; back in.
    for (const l of this.leaps) {
      if (l.age === Infinity) continue;
      l.age += dt;
      const u = l.age / l.time;
      if (u >= 1) { l.age = Infinity; l.fish.object.visible = false; continue; }
      const sink = 0.25, rise = (l.high + sink) * 4;
      const along = l.reach * (u - 0.5);
      l.fish.object.visible = true;
      l.fish.object.position.set(l.x + Math.sin(l.heading) * along, l.y - sink + rise * u * (1 - u), l.z + Math.cos(l.heading) * along);
      const climb = Math.atan2(rise * (1 - 2 * u), l.reach);
      l.fish.object.rotation.set(-climb, l.heading, 0.25 * Math.sin(u * Math.PI));
      l.fish.tail.rotation.y = 0.5 * Math.sin(l.age * 26) * (1 - u * 0.6);
      if (!l.landed && u > 0.86) {
        l.landed = true;
        const fx = l.x + Math.sin(l.heading) * l.reach * 0.36, fz = l.z + Math.cos(l.heading) * l.reach * 0.36;
        this.splash(fx, l.y, fz, 1);
        this.ripple(fx, l.y, fz, 0);
      }
    }
    // Spray falls back under gravity and is gone when it meets the water.
    // Placed from where you are, as animals are (animalModels.ts).
    this.drops.position.set(a.x, 0, a.z);
    const m = new THREE.Matrix4(), hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    this.bursts.forEach((b, i) => {
      if (b.age !== Infinity) b.age += dt;
      if (b.age > 1.2) b.age = Infinity;
      b.v.forEach((v, k) => {
        const t = b.age, y = v.y * t - 4.9 * t * t;
        if (b.age === Infinity || y < -0.02) { this.drops.setMatrixAt(i * DROPS + k, hidden); return; }
        const r = (0.012 + 0.014 * ((k * 7) % 5) / 4) * b.size;
        m.makeScale(r, r, r).setPosition(b.x - a.x + v.x * t, b.y + y, b.z - a.z + v.z * t);
        this.drops.setMatrixAt(i * DROPS + k, m);
      });
    });
    this.drops.instanceMatrix.needsUpdate = true;
    this.plops = this.plops.filter(p => {
      if (p.at > this.clock) return true;
      const { pan, level } = heard(a, p.x, p.z, 70);
      this.sound.plop(pan, level * p.level);
      return false;
    });
    // By day, more at dawn and dusk; not in a storm.
    const day = smooth(4.5, 6, a.hour) * (1 - smooth(20.5, 21.5, a.hour));
    const rush = 1 + 2.5 * (Math.exp(-(((a.hour - 6.5) / 1.3) ** 2)) + Math.exp(-(((a.hour - 19.5) / 1.3) ** 2)));
    const rate = 0.12 * day * rush * (a.weather === 'thunderstorm' || a.weather === 'blizzard' ? 0 : 1);
    this.next -= dt * rate;
    if (this.next > 0 || !rate) return;
    this.next = -Math.log(1 - Math.random()) * 1; // seconds of `rate`: a Poisson clock
    for (let tries = 0; tries < 8; tries++) {
      // Mostly somewhere in front of you, where you'd notice.
      const ahead = Math.atan2(-Math.sin(a.yaw), -Math.cos(a.yaw));
      const turn = Math.random() < 0.75 ? ahead + (Math.random() - 0.5) * 2 : Math.random() * Math.PI * 2;
      const d = 5 + Math.random() ** 1.5 * 20;
      const x = a.x + Math.sin(turn) * d, z = a.z + Math.cos(turn) * d, s = this.terrain.sample(x / a.m, z / a.m);
      // Where you could catch one, away from the edge.
      if (s.wet < 0.4 || !holdsFish(this.terrain, x / a.m, z / a.m, a.m, a.vs)) continue;
      const y = s.waterLevel * a.vs;
      this.risen = [...this.risen.filter(r => this.clock - r.at < RISE.lasts), { at: this.clock, x, z }];
      const leap = Math.random() < 0.7 ? this.leaps.find(l => l.age === Infinity) : undefined;
      if (leap) {
        // Clear of the water, a fish's length or two along, side-on to you more often than not.
        const across = Math.atan2(x - a.x, z - a.z) + Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1);
        const high = 0.2 + Math.random() * 0.35;
        Object.assign(leap, {
          age: 0, x, y, z, high, landed: false, heading: across + (Math.random() - 0.5) * 1.4,
          reach: 0.5 + Math.random() * 0.5, time: 2 * Math.sqrt(2 * (high + 0.25) / 9.8),
        });
        leap.fish.object.scale.setScalar(0.75 + Math.random() * 0.6);
        const out = -leap.reach * 0.38;
        this.splash(x + Math.sin(leap.heading) * out, y, z + Math.cos(leap.heading) * out, 0.6);
        this.plops.push({ at: this.clock + leap.time * 0.86, x, z, level: 1 });
        this.plops.push({ at: this.clock, x, z, level: 0.35 });
      } else {
        // A sip at the surface: only the rings and a little spray.
        this.splash(x, y, z, 0.4);
        this.ripple(x, y, z, 0);
        const { pan, level } = heard(a, x, z, 70);
        this.sound.plop(pan, level * 0.7);
      }
      return;
    }
  }
}

// --- Hawks and eagles ---

const SKY_CELL = 45;    // tiles
const SKY_REACH = 800;  // metres within which they're about
interface Raptor { eagle: boolean; cx: number; cz: number; alt: number; radius: number; speed: number; turn: number; angle: number; flap: number; nextFlap: number; nextCry: number; object: THREE.Group; wings: THREE.Object3D[] }
const SKY_HOME: Partial<Record<Biome, { eagle: number; hawk: number }>> = {
  plains: { eagle: 0, hawk: 0.45 }, hills: { eagle: 0.25, hawk: 0.35 }, desert: { eagle: 0.05, hawk: 0.3 },
  forest: { eagle: 0.05, hawk: 0.15 }, swamp: { eagle: 0.1, hawk: 0.2 }, beach: { eagle: 0.35, hawk: 0.05 },
  mountains: { eagle: 0.5, hawk: 0.05 }, snow: { eagle: 0.3, hawk: 0 },
};

// A soaring bird, `span` metres wingtip to wingtip: a body and two wings that
// hinge at the shoulder, facing +z. Brown above, paler below.
export function raptorModel(eagle: boolean, material: THREE.Material): { object: THREE.Group; wings: THREE.Object3D[] } {
  const span = eagle ? 2.1 : 1.25, chord = span * (eagle ? 0.24 : 0.27);
  const dark = eagle ? '#3d2c20' : '#5e4330', tail = eagle ? '#ece8dc' : '#a0522d';
  const body = new Builder('raptor-body');
  const L = span * 0.42;
  body.limb([[0, 0, -L * 0.45], [0, 0, 0], [0, 0.01, L * 0.35]], [span * 0.035, span * 0.06, span * 0.045], dark, 6);
  body.blob(0, 0.02, L * 0.42, span * 0.04, span * 0.04, eagle ? '#eeeae0' : dark);  // head
  body.limb([[0, 0.01, L * 0.5], [0, -0.01, L * 0.58]], [span * 0.015, span * 0.004], '#d6a83a', 4); // beak
  // The tail, fanned: narrow at the root, broad and square at the end.
  const fan = (z: number, half: number): Point[] => [[-half, 0, z], [0, 0.008, z], [half, 0, z], [0, -0.008, z], [-half, 0, z]];
  body.loft([fan(-L * 0.35, span * 0.03), fan(-L * 0.6, span * 0.07), fan(-L * 0.82, span * (eagle ? 0.08 : 0.1))], tail, 0);
  // A wing from the shoulder out along +x, `H` long. The arm and the base of
  // the hand are one surface: the leading edge runs forward to the wrist and
  // sweeps back after it, the trailing edge bulges at the secondaries. Beyond
  // it the primaries spread like fingers, curling up at their ends: a hawk's
  // few and short, an eagle's many and long, the slots between them deep.
  const wing = new Builder('raptor-wing');
  const H = span * 0.49, thick = chord * 0.07;
  // [out along H, leading edge, trailing edge], in chords forward of the shoulder.
  const plan = eagle
    ? [[0, 0.3, -0.64], [0.2, 0.36, -0.74], [0.4, 0.42, -0.76], [0.56, 0.43, -0.68], [0.66, 0.34, -0.56]]
    : [[0, 0.3, -0.6], [0.15, 0.36, -0.7], [0.35, 0.44, -0.74], [0.5, 0.48, -0.62], [0.62, 0.38, -0.5], [0.68, 0.3, -0.42]];
  const wrist = 3; // the plan's station at the wrist
  // A strip of the surface, from t0 to t1 of the way back across it, over the
  // top or beneath, across plan[from..to].
  const strip = (t0: number, t1: number, top: boolean, from = 0, to = plan.length - 1) => plan.slice(from, to + 1).map(([s, lead, trail]): Point[] =>
    Array.from({ length: 5 }, (_, k) => {
      const t = t0 + (t1 - t0) * k / 4;
      // Thickest a quarter of the way back, thinning towards the tip.
      const y = (top ? 1 : -1) * Math.sin(Math.PI * Math.sqrt(t)) * thick * (1 - s * 0.7) + s * s * H * 0.04;
      return [s * H, y, chord * (lead + (trail - lead) * t)];
    }));
  wing.loft(strip(0, 1, true), dark, 0.05);
  // Beneath: a hawk is pale, with a dark bar along the leading edge of the arm,
  // a dark mark at the wrist and a thin dusky trailing edge; an eagle is dark.
  const [bar, under, band] = eagle ? ['#33261c', '#45342a', '#2c221b'] : ['#5a3f2c', '#e6dcc8', '#8a7766'];
  wing.loft(strip(0, 0.1, false, 0, wrist), bar, 0.05);
  wing.loft(strip(0, 0.1, false, wrist), under, 0.05);
  wing.loft(strip(0.1, 0.9, false), under, 0.05);
  wing.loft(strip(0.9, 1, false), band, 0.05);
  if (!eagle) wing.blob(H * 0.55, -thick * 0.45, chord * 0.15, chord * 0.07, chord * 0.012, '#3a2a1f'); // dark wrist
  // The primaries, rooted across the end of the hand and fanned out: the
  // front one short, the next longest, the rear ones shorter and swept back,
  // so the tip is rounded and slotted.
  const [hand, lead, trail] = plan[plan.length - 1];
  const fingers = eagle ? 7 : 5, reach = (1 - hand) * H;
  for (let f = 0; f < fingers; f++) {
    const u = (f + 0.5) / fingers;                         // front to back
    const angle = (eagle ? 0.2 : 0.25) - u * (eagle ? 0.8 : 1.0);
    const length = reach * (eagle ? 0.62 + 0.45 * Math.sin(Math.PI * (u * 0.85 + 0.12)) ** 1.2 : 0.5 + 0.55 * Math.sin(Math.PI * (u * 0.9 + 0.15)) ** 1.5);
    // Broad enough to overlap their neighbours, so they part only towards the tips.
    const width = chord * (lead - trail) / fingers * 1.6;
    const root: Point = [hand * H - chord * 0.15, hand * hand * H * 0.04 + (u - 0.5) * thick * 0.3, chord * (lead + (trail - lead) * u)];
    const out = [Math.cos(angle), Math.sin(angle)], side = [-Math.sin(angle), Math.cos(angle)];
    // Each feather a thin vane: dark above; beneath, the underwing's colour with a dark tip.
    const vane = (stations: number[][], lift: number): Point[][] => stations.map(([along, w]) => {
      const x = root[0] + out[0] * length * along, z = root[2] + out[1] * length * along;
      const y = root[1] + along * along * length * 0.12 + lift; // curling up
      const half = width * w / 2;
      return [[x - side[0] * half, y, z - side[1] * half], [x, y + lift * 0.5, z], [x + side[0] * half, y, z + side[1] * half]];
    });
    const shaft = [[0, 1], [0.45, 0.95], [0.75, 0.7], [0.92, 0.45], [1, 0.12]];
    wing.loft(vane(shaft, thick * 0.08), '#2b221c', 0.06);
    wing.loft(vane(shaft.slice(0, 3), -thick * 0.08), eagle ? '#3a2b21' : '#d8ccb6', 0.06);
    wing.loft(vane(shaft.slice(2), -thick * 0.08), '#2b221c', 0.06);
  }
  const object = new THREE.Group();
  object.add(new THREE.Mesh(body.build().geometry, material));
  const shape = wing.build().geometry;
  const wings = [1, -1].map(side => {
    const pivot = new THREE.Object3D(), mesh = new THREE.Mesh(shape, material);
    mesh.scale.x = side;
    pivot.position.set(side * span * 0.03, 0.01, chord * 0.1);
    pivot.add(mesh);
    object.add(pivot);
    return pivot;
  });
  object.rotation.order = 'YXZ';
  return { object, wings };
}

class Raptors {
  readonly group = new THREE.Group();
  private live = new Map<string, Raptor>();
  private material = createModelMaterial(2.2, true); // both sides: the left wing is the right one mirrored

  constructor(private terrain: WildTerrain, private seed: string, private sound: Sound) {}

  clear() { for (const r of this.live.values()) this.group.remove(r.object); this.live.clear(); }

  update(dt: number, a: Around) {
    // Up on fair days: from mid-morning, when the air starts to rise, until evening.
    const up = smooth(8, 9.5, a.hour) * (1 - smooth(18, 19.5, a.hour)) > 0.5 && !wet(a.weather) && a.weather !== 'fog';
    const span = Math.ceil(SKY_REACH / a.m / SKY_CELL), pcx = Math.floor(a.x / a.m / SKY_CELL), pcy = Math.floor(a.z / a.m / SKY_CELL);
    const near = new Set<string>();
    if (up) for (let cy = pcy - span; cy <= pcy + span; cy++) for (let cx = pcx - span; cx <= pcx + span; cx++) {
      const key = `${cx},${cy}`;
      const rand = randomFrom(`raptor:${this.seed}:${key}`);
      const x = (cx + rand()) * SKY_CELL * a.m, z = (cy + rand()) * SKY_CELL * a.m;
      if (Math.hypot(x - a.x, z - a.z) > SKY_REACH) continue;
      near.add(key);
      if (this.live.has(key)) continue;
      const s = this.terrain.sample(x / a.m, z / a.m), home = SKY_HOME[this.terrain.biomeOf(s)];
      const roll = rand() * 2; // half as likely as the table says, cells being small
      const eagle = roll < (home?.eagle ?? 0), hawk = !eagle && roll < (home?.eagle ?? 0) + (home?.hawk ?? 0);
      if (!eagle && !hawk) { this.live.set(key, null as unknown as Raptor); continue; } // none here: remembered as such
      const model = raptorModel(eagle, this.material);
      const r: Raptor = {
        eagle, cx: x, cz: z, alt: Math.max(0, s.height) * a.vs + (eagle ? 90 + rand() * 80 : 45 + rand() * 50),
        radius: eagle ? 60 + rand() * 60 : 30 + rand() * 35, speed: eagle ? 11 : 8.5, turn: rand() < 0.5 ? 1 : -1,
        angle: rand() * Math.PI * 2, flap: 0, nextFlap: rand() * 20, nextCry: 5 + rand() * 60, ...model,
      };
      this.group.add(r.object);
      this.live.set(key, r);
    }
    for (const [key, r] of this.live) {
      if (!near.has(key)) { if (r) this.group.remove(r.object); this.live.delete(key); continue; }
      if (r) this.fly(r, dt, a);
    }
  }

  private fly(r: Raptor, dt: number, a: Around) {
    // Round and round, the circle drifting slowly downwind, swinging wider and back.
    r.angle += r.turn * r.speed / r.radius * dt;
    r.cx += 0.6 * dt; r.cz += 0.25 * dt;
    const radius = r.radius * (1 + 0.15 * Math.sin(r.angle * 0.3));
    const x = r.cx + Math.cos(r.angle) * radius, z = r.cz + Math.sin(r.angle) * radius;
    const vx = -Math.sin(r.angle) * r.turn, vz = Math.cos(r.angle) * r.turn;
    const heading = Math.atan2(vx, vz);
    // Banked into the turn: the inside wing down.
    const bank = Math.atan(r.speed * r.speed / (radius * 9.8)) * 1.3;
    r.object.position.set(x, r.alt + 3 * Math.sin(r.angle * 0.5), z);
    r.object.rotation.set(0.04, heading, r.turn * bank);

    // Gliding, wings a little raised; now and then a few deep beats.
    r.nextFlap -= dt;
    if (r.nextFlap < 0) { r.flap = r.eagle ? 1.5 : 2.2; r.nextFlap = (r.eagle ? 25 : 12) + Math.random() * 25; }
    r.flap = Math.max(0, r.flap - dt);
    const beat = r.flap > 0 ? Math.sin(r.flap * Math.PI * 2 * (r.eagle ? 1.8 : 2.8)) * 0.55 : 0;
    const set = (r.eagle ? 0.04 : 0.12) + beat;
    r.wings[0].rotation.z = set;
    r.wings[1].rotation.z = -set;

    r.nextCry -= dt;
    if (r.nextCry < 0) {
      r.nextCry = 25 + Math.random() * 70;
      const { pan, level } = heard(a, x, z, 450);
      this.sound.cry(r.eagle, pan, level);
    }
  }
}
