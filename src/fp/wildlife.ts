// Small life you notice rather than meet. Looks and sounds only; never saved.
//   Fireflies on dry summer nights over meadows, woods and swamps, each
//     flashing now and then as it drifts.
//   Fish rising on lakes and slow rivers by day, most at dawn and dusk: a
//     ring spreading on the water and a plop.
//   Hawks over open country and eagles over the mountains and coasts,
//     circling high on fair days, now and then flapping, now and then crying.

import * as THREE from 'three';
import type { Biome } from '../biomes';
import type { WeatherType } from '../weather';
import { createModelMaterial } from './environment';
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
const wet = (w: WeatherType) => w === 'rain' || w === 'thunderstorm' || w === 'blizzard';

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
    const span = Math.ceil(FLY_REACH / FLY_CELL), at: number[] = [], phases: number[] = [];
    for (let j = cz - span; j <= cz + span; j++) for (let i = cx - span; i <= cx + span; i++) {
      const rand = randomFrom(`fireflies:${this.seed}:${i},${j}`);
      const s = this.terrain.sample((i + 0.5) * FLY_CELL / a.m, (j + 0.5) * FLY_CELL / a.m);
      if (s.wet > -0.1) continue;
      const n = Math.floor((FLY_HOME[this.terrain.biomeOf(s)] ?? 0) * 14 * rand() + rand() * 0.5);
      for (let k = 0; k < n; k++) {
        const x = (i + rand()) * FLY_CELL, z = (j + rand()) * FLY_CELL, ground = this.terrain.sample(x / a.m, z / a.m);
        if (ground.wet > 0) continue;
        at.push(x, ground.height * a.vs + 0.4 + rand() * 1.8, z);
        phases.push(rand());
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setAttribute('phase', new THREE.Float32BufferAttribute(phases, 1));
    this.points.geometry.dispose();
    this.points.geometry = g;  }
}

// --- Fish rising ---

const RING_LIFE = 3;   // seconds
const RINGS = 8;

class Rises {
  readonly group = new THREE.Group();
  private rings: { mesh: THREE.Mesh; age: number; delay: number }[] = [];
  private splashes: { mesh: THREE.Mesh; age: number }[] = [];
  private next = 2;

  constructor(private terrain: WildTerrain, private sound: Sound) {
    const shape = new THREE.RingGeometry(0.8, 1, 48).rotateX(-Math.PI / 2);
    for (let i = 0; i < RINGS; i++) {
      const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color: 0xf2f6f4, transparent: true, depthWrite: false, opacity: 0 }));
      mesh.visible = false;
      this.group.add(mesh);
      this.rings.push({ mesh, age: Infinity, delay: 0 });
    }
    // The splash: a little cone of white water that jumps and falls back.
    const cone = new THREE.ConeGeometry(0.16, 0.55, 7, 1, true).translate(0, 0.27, 0);
    for (let i = 0; i < RINGS / 2; i++) {
      const mesh = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: 0xf6f8f6, transparent: true, depthWrite: false, opacity: 0.8 }));
      mesh.visible = false;
      this.group.add(mesh);
      this.splashes.push({ mesh, age: Infinity });
    }
  }

  clear() {
    for (const r of [...this.rings, ...this.splashes]) { r.age = Infinity; r.mesh.visible = false; }
  }

  update(dt: number, a: Around) {
    for (const r of this.rings) {
      if (r.age === Infinity) continue;
      r.age += dt;
      const t = (r.age - r.delay) / RING_LIFE;
      if (t >= 1) { r.age = Infinity; r.mesh.visible = false; continue; }
      r.mesh.visible = t > 0;
      r.mesh.scale.setScalar(0.1 + 2.6 * Math.sqrt(Math.max(0, t)));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - t) ** 1.3;
    }
    for (const s of this.splashes) {
      if (s.age === Infinity) continue;
      s.age += dt;
      const t = s.age / 0.45;
      if (t >= 1) { s.age = Infinity; s.mesh.visible = false; continue; }
      s.mesh.scale.set(1 + t, Math.sin(Math.PI * t) + 0.01, 1 + t);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - t);
    }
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
      const d = 4 + Math.random() ** 2 * 30;
      const x = a.x + Math.sin(turn) * d, z = a.z + Math.cos(turn) * d, s = this.terrain.sample(x / a.m, z / a.m);
      // Out on still fresh water (not the sea: as main.ts hears it), away from the edge.
      if (s.wet < 0.4 || s.elev < 0.33 || s.waterLevel - s.height < 0.4 || this.terrain.flow(x / a.m, z / a.m).fall > 0.003) continue;
      const free = this.rings.filter(r => r.age === Infinity);
      if (free.length < 2) return;
      for (const [k, r] of free.slice(0, 2).entries()) {
        r.age = 0;
        r.delay = k * 0.45;
        r.mesh.position.set(x, s.waterLevel * a.vs + 0.07, z); // clear of the ripples
      }
      const splash = this.splashes.find(p => p.age === Infinity);
      if (splash) { splash.age = 0; splash.mesh.visible = true; splash.mesh.position.set(x, s.waterLevel * a.vs, z); }
      const { pan, level } = heard(a, x, z, 70);
      this.sound.plop(pan, level);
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
  const dark = eagle ? '#3d2c20' : '#5e4330', pale = eagle ? '#c9b58a' : '#c8b08c', tail = eagle ? '#4a3626' : '#a0522d';
  const body = new Builder('raptor-body');
  const L = span * 0.42;
  body.limb([[0, 0, -L * 0.45], [0, 0, 0], [0, 0.01, L * 0.35]], [span * 0.035, span * 0.06, span * 0.045], dark, 6);
  body.blob(0, 0.02, L * 0.42, span * 0.04, span * 0.04, eagle ? '#d8cdb4' : dark);  // head
  body.limb([[0, 0.01, L * 0.5], [0, -0.01, L * 0.58]], [span * 0.015, span * 0.004], '#d6a83a', 4); // beak
  // The tail, fanned: narrow at the root, broad and square at the end.
  const fan = (z: number, half: number): Point[] => [[-half, 0, z], [0, 0.008, z], [half, 0, z], [0, -0.008, z], [-half, 0, z]];
  body.loft([fan(-L * 0.35, span * 0.03), fan(-L * 0.6, span * 0.07), fan(-L * 0.82, span * (eagle ? 0.08 : 0.1))], tail, 0);
  // A wing from the shoulder out along +x: deep and straight-edged inboard,
  // tapering and swept back a little towards the tip, dark above and pale
  // beneath; then the spread primaries.
  const wing = new Builder('raptor-wing');
  const stations = [[0, 1, 0], [0.18, 1, 0], [0.32, 0.92, -0.04], [0.42, 0.75, -0.1], [0.48, 0.55, -0.16]];
  const ring = (top: boolean) => stations.map(([along, deep, back]): Point[] => {
    const c = chord * deep, z0 = chord * (0.45 + back);
    return Array.from({ length: 7 }, (_, k) => {
      const t = k / 6; // front to back, over the top or beneath
      return [span * along, (top ? 1 : -1) * Math.sin(Math.PI * t) * 0.012 * (1.4 - along), z0 - c * t];
    });
  });
  wing.loft(ring(true), dark, 0.05);
  wing.loft(ring(false), pale, 0.05);
  const tip = stations[stations.length - 1];
  for (let f = 0; f < 5; f++) {                                                         // fingered tip
    const z = chord * (0.45 + tip[2]) - chord * tip[1] * (0.1 + f * 0.2), x = span * tip[0];
    wing.limb([[x - 0.01, 0, z], [x + span * (0.05 + 0.015 * (2 - Math.abs(f - 2))), 0, z - f * chord * 0.06]], [chord * 0.06, chord * 0.02], dark, 4);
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
