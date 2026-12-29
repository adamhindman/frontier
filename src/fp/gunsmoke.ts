// Powder smoke: a bank of white puffs thrown out of the muzzle, which slow,
// swell, and hang in the air before they drift off and thin out. Also the
// flash, the dirt a ball kicks up, and the smoke off burnt meat. All are soft round sprites, drawn as
// instances of one quad facing the camera.

import * as THREE from 'three';

const MOST = 260;

interface Puff {
  at: THREE.Vector3; v: THREE.Vector3;
  age: number; life: number;  // seconds
  from: number; to: number;   // radius as it starts, and once it's spread, metres
  swell: number;              // how quickly it spreads, per second
  alpha: number;
  spin: number;
  drag: number;               // how quickly it loses its speed, per second
  weight: number;             // metres a second a second, downwards
  tint: [number, number, number];
  glow: number;               // 1 if it shines by itself
}

const SMOKE: Puff['tint'] = [0.8, 0.81, 0.83];
// What a miss throws up: how many puffs, the metres off at which it starts to grow and the most it grows by, and its dust's colours.
const PLUME = { puffs: 18, grows: 40, most: 5, pale: [0.78, 0.7, 0.57], dark: [0.27, 0.22, 0.17] };
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export class Gunsmoke {
  readonly mesh: THREE.Mesh;
  private puffs: Puff[] = [];
  private geometry = new THREE.InstancedBufferGeometry();
  private place = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); // where, from the mesh, and how big
  private look = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);  // tint and opacity
  private ways = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2);  // turn, and glow
  private light = { value: 1 };

  constructor() {
    const quad = new THREE.PlaneGeometry(2, 2);
    this.geometry.index = quad.index;
    this.geometry.setAttribute('position', quad.getAttribute('position'));
    for (const [name, a] of [['place', this.place], ['look', this.look], ['ways', this.ways]] as const) {
      a.setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(name, a);
    }
    this.geometry.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uLight: this.light },
      vertexShader: /* glsl */`
        attribute vec4 place, look; attribute vec2 ways;
        varying vec2 vAt; varying vec4 vLook; varying vec2 vWays;
        void main() {
          vAt = position.xy; vLook = look; vWays = ways;
          vec4 eye = modelViewMatrix * vec4(place.xyz, 1.0);
          eye.xy += position.xy * place.w;
          vLook.a *= smoothstep(0.3, 1.4, -eye.z); // so walking through it doesn't flicker
          gl_Position = projectionMatrix * eye;
        }`,
      fragmentShader: /* glsl */`
        uniform float uLight;
        varying vec2 vAt; varying vec4 vLook; varying vec2 vWays;
        float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float c = cos(vWays.x), s = sin(vWays.x);
          vec2 p = mat2(c, s, -s, c) * vAt;
          float billow = n(p * 2.2 + vWays.x * 7.0) * 0.65 + n(p * 5.0 + vWays.x * 3.0) * 0.35;
          float body = smoothstep(0.95, 0.3, length(vAt) + (billow - 0.45) * 0.9);
          vec3 shade = vLook.rgb * mix(uLight * (0.6 + 0.4 * clamp(vAt.y * 0.6 + billow, 0.0, 1.0)), 1.0, vWays.y);
          gl_FragColor = vec4(shade, vLook.a * body);
          if (gl_FragColor.a < 0.004) discard;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5; // over the water
    this.mesh.visible = false;
  }

  private add(p: Partial<Puff> & Pick<Puff, 'at' | 'v' | 'life' | 'from' | 'to'>) {
    if (this.puffs.length >= MOST) this.puffs.shift();
    this.puffs.push({ age: 0, swell: 1.6, alpha: 0.4, spin: rand(0, 6), drag: 3, weight: 0, tint: SMOKE, glow: 0, ...p });
  }

  // A shot: from the muzzle, along dir (a unit vector), with a lick of fire
  // and smoke from the pan beside your face.
  shot(muzzle: THREE.Vector3, pan: THREE.Vector3, dir: THREE.Vector3) {
    const out = (speed: number, spread: number) => dir.clone().multiplyScalar(speed)
      .add(new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(spread));
    // A jet that piles up a few metres ahead, the furthest first, and a bank left hanging at the muzzle.
    // It thins before a plume() does, so that you can see where you hit.
    const COUNT = 60;
    for (let i = COUNT; i > 0; i--) {
      const k = i / COUNT, grey = rand(0.62, 1);
      this.add({
        at: muzzle.clone(), v: out(1.5 + 15 * k, 1.1 + 2.4 * k), life: rand(2, 4.2), from: 0.08, to: rand(0.4, 0.95) + 0.5 * k, swell: rand(1.4, 3),
        alpha: rand(0.45, 0.8), drag: rand(2.4, 3.6), tint: [0.88 * grey, 0.89 * grey, 0.91 * grey],
      });
    }
    for (let i = 0; i < 8; i++) this.add({ at: pan.clone(), v: new THREE.Vector3(rand(-0.3, 0.3), rand(0.3, 1.1), rand(-0.3, 0.3)), life: rand(1, 2.2), from: 0.03, to: rand(0.15, 0.35), alpha: 0.4 });
    for (let i = 0; i < 8; i++) this.add({ at: muzzle.clone().addScaledVector(dir, i * 0.1), v: out(5, 0.4), life: rand(0.06, 0.12), from: 0.2 - i * 0.015, to: 0.36 - i * 0.03, swell: 20, alpha: 0.75, tint: [2.6, 0.75 + i * 0.02, 0.1], glow: 1 });
    this.add({ at: muzzle.clone(), v: out(4, 0), life: 0.07, from: 0.12, to: 0.18, swell: 20, alpha: 0.9, tint: [5, 3, 1.1], glow: 1 });
    this.add({ at: pan.clone(), v: new THREE.Vector3(), life: 0.08, from: 0.04, to: 0.09, swell: 20, alpha: 0.9, tint: [4, 1.8, 0.4], glow: 1 });
  }

  // A misfire: a few sparks and a thin curl of smoke from the pan, and nothing
  // from the muzzle. The pan's so near your eye that smoke there would have
  // faded out, so it's drawn further off, just behind it as you see it.
  fizzle(pan: THREE.Vector3, eye: THREE.Vector3) {
    const at = pan.clone().sub(eye).setLength(1.5).add(eye);
    for (let i = 0; i < 9; i++) this.add({ at: at.clone(), v: new THREE.Vector3(rand(-0.15, 0.15), rand(0.5, 1.7), rand(-0.15, 0.15)), life: rand(0.9, 1.8), from: 0.03, to: rand(0.09, 0.2), alpha: 0.45 });
    for (let i = 0; i < 7; i++) this.add({ at: at.clone(), v: new THREE.Vector3(rand(-0.7, 0.7), rand(0.9, 2), rand(-0.7, 0.7)), life: rand(0.15, 0.35), from: 0.012, to: 0.008, alpha: 0.95, drag: 1, weight: 4, tint: [4, 1.8, 0.4], glow: 1 });
  }

  // Where a ball strikes: dirt, bark, stone dust or spray, thrown back the way it came.
  kickUp(at: THREE.Vector3, dir: THREE.Vector3, tint: [number, number, number], size = 1) {
    for (let i = 0; i < 12; i++) {
      const v = dir.clone().multiplyScalar(-rand(0.2, 1.2)).add(new THREE.Vector3(rand(-1, 1), rand(0.6, 3.4), rand(-1, 1))).multiplyScalar(size);
      this.add({ at: at.clone(), v, life: rand(0.5, 1.3), from: 0.05 * size, to: rand(0.2, 0.5) * size, swell: 4, alpha: 0.5, drag: 2.5, weight: 3 * size, tint });
    }
  }

  // Where a ball misses: a plume that shows you where, so that you learn how
  // the rifle throws. tint is what's flung up, and far how many metres off you
  // are: it's bigger further off, or you'd never see it. Dust hangs, and drifts
  // off with the wind; water leaps and falls back, leaving a little mist.
  plume(at: THREE.Vector3, dir: THREE.Vector3, tint: Puff['tint'], far: number, water = false) {
    const size = Math.min(PLUME.most, Math.max(1, far / PLUME.grows)), lum = tint[0] * 0.3 + tint[1] * 0.59 + tint[2] * 0.11;
    this.kickUp(at, dir, tint, Math.sqrt(size));
    // Its dust is paler than dark ground, and darker than pale, to stand out from it.
    const towards = lum < 0.45 ? PLUME.pale : PLUME.dark;
    const dust = water ? tint : tint.map((c, i) => c + (towards[i] - c) * 0.65) as Puff['tint'];
    for (let i = 0; i < PLUME.puffs; i++) {
      const k = i / PLUME.puffs, spread = rand(0.2, 0.8), falls = water && i % 3 > 0; // the last flies highest
      const v = new THREE.Vector3(rand(-spread, spread), 1 + (falls ? 7 : 3.6) * k, rand(-spread, spread)).addScaledVector(dir, -rand(0, 0.6)).multiplyScalar(size);
      this.add({
        at: at.clone(), v, life: falls ? rand(0.9, 1.6) : rand(4.5, 7), from: 0.1 * size, to: rand(0.35, 0.65) * (falls ? 0.7 : 1) * size,
        swell: 2.5, alpha: 0.65, drag: falls ? 1.5 : 2.8, weight: falls ? 7 * size : 0.2, tint: dust,
      });
    }
  }

  // A wisp of dark smoke off something burning.
  wisp(at: THREE.Vector3) {
    const grey = rand(0.25, 0.4);
    this.add({
      at: at.clone().add(new THREE.Vector3(rand(-0.05, 0.05), 0.03, rand(-0.05, 0.05))), v: new THREE.Vector3(rand(-0.05, 0.05), rand(0.5, 0.8), rand(-0.05, 0.05)),
      life: rand(1.2, 2.2), from: 0.025, to: rand(0.12, 0.22), swell: 1.2, alpha: 0.4, drag: 0.9, tint: [grey, grey, grey],
    });
  }

  // Every frame. wind: 0 to 1 and more; daylight: 0 to 1.
  update(dt: number, wind: number, daylight: number) {
    const breeze = 0.25 + wind * 4;
    this.light.value = 0.05 + 0.95 * daylight;
    for (const p of this.puffs) {
      p.age += dt;
      const ease = 1 - Math.exp(-dt * p.drag);
      p.v.x += (breeze * 0.9 - p.v.x) * ease;
      p.v.z += (breeze * 0.45 - p.v.z) * ease;
      p.v.y += (0.06 - p.v.y) * ease - p.weight * dt;
      p.at.addScaledVector(p.v, dt);
    }
    this.puffs = this.puffs.filter(p => p.age < p.life);
    this.mesh.visible = this.puffs.length > 0;
    this.geometry.instanceCount = this.puffs.length;
    // Placed from the newest puff, not the world's middle, or far from there they'd shake.
    const home = this.mesh.position;
    if (this.puffs.length) home.copy(this.puffs[this.puffs.length - 1].at);
    this.puffs.forEach((p, i) => {
      const t = p.age / p.life, radius = p.to + (p.from - p.to) * Math.exp(-p.age * p.swell);
      this.place.setXYZW(i, p.at.x - home.x, p.at.y - home.y, p.at.z - home.z, radius);
      this.look.setXYZW(i, ...p.tint, p.alpha * (1 - t) ** 1.2);
      this.ways.setXY(i, p.spin + p.age * 0.08, p.glow);
    });
    this.place.needsUpdate = this.look.needsUpdate = this.ways.needsUpdate = true;
  }
}
