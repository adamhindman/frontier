// Turns weather into what you see: cloud cover, haze, lightning and falling
// rain or snow. Values ease towards their targets so weather rolls in.

import * as THREE from 'three';
import type { WeatherEvent } from '../weather';

export interface SkyState {
  cover: number;      // 0 clear … 1 fully overcast
  gloom: number;      // 0 … 1 extra darkness under heavy weather
  visibility: number; // multiplier on view distance
  flash: number;      // lightning brightness
}

// drive: how hard the wind drives the snow, from 0, drifting down, to 1.
interface Look extends Omit<SkyState, 'flash'> { rain: number; snow: number; drive: number }

function lookOf({ type, intensity: i }: WeatherEvent): Look {
  const dry = { rain: 0, snow: 0, drive: 0 };
  switch (type) {
    case 'clear':        return { cover: 0.25, gloom: 0, visibility: 1, ...dry };
    case 'overcast':     return { cover: 0.85, gloom: 0.2, visibility: 0.85, ...dry };
    case 'fog':          return { cover: 0.8, gloom: 0.15, visibility: [0.1, 0.05, 0.025][i - 1], ...dry };
    case 'rain':         return { cover: 0.95, gloom: 0.2 + i * 0.12, visibility: 0.75 - i * 0.15, ...dry, rain: i / 3 };
    case 'thunderstorm': return { cover: 1, gloom: 0.4 + i * 0.12, visibility: 0.7 - i * 0.15, ...dry, rain: 0.4 + i * 0.2 };
    case 'snow':         return { cover: 0.95, gloom: 0.08 + i * 0.05, visibility: [0.6, 0.4, 0.22][i - 1], ...dry, snow: [0.12, 0.28, 0.5][i - 1] };
    case 'blizzard':     return { cover: 1, gloom: 0.42, visibility: 0.03, rain: 0, snow: 1, drive: 1 };
  }
}

// Particles fill a box that stays centred on the camera. Each wraps around the
// box, so they hold still in the world as you walk through them.
const BOX = new THREE.Vector3(36, 24, 36);

// Rain is drawn as streaks, snow as round flakes.
interface PrecipitationOptions {
  count: number; velocity: THREE.Vector3; colour: string; opacity: number;
  streak?: number;    // rain: streak length, in seconds of fall
  flakeSize?: number; // snow: metres across
  sway?: number;      // metres of side-to-side drift
}

class Precipitation {
  readonly object: THREE.LineSegments | THREE.Points;
  private count: number;
  readonly velocity: THREE.Vector3; // may be changed as it falls
  private perDrop: number; // vertices
  private offset = new THREE.Vector3();
  private uniforms;
  private viewHeight = { value: 1 };

  constructor({ count, velocity, colour, opacity, streak = 0, flakeSize = 0, sway = 0 }: PrecipitationOptions) {
    this.count = count;
    this.velocity = velocity;
    const n = this.perDrop = flakeSize ? 1 : 2;
    const seeds = new Float32Array(count * n * 3), ends = new Float32Array(count * n);
    for (let i = 0; i < count; i++) {
      const seed = [Math.random(), Math.random(), Math.random()];
      for (let v = 0; v < n; v++) { seeds.set(seed, (i * n + v) * 3); ends[i * n + v] = v; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    geo.setAttribute('end', new THREE.BufferAttribute(ends, 1));
    this.uniforms = {
      uOffset: { value: this.offset }, uBox: { value: BOX }, uTime: { value: 0 }, uSway: { value: sway },
      uStreak: { value: velocity.clone().multiplyScalar(streak) },
      uColor: { value: new THREE.Color(colour) }, uLight: { value: 1 }, uOpacity: { value: opacity }, uFlake: { value: flakeSize },
      uViewHeight: this.viewHeight,
    };
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        attribute float end; uniform vec3 uOffset, uBox, uStreak; uniform float uTime, uSway, uFlake, uViewHeight; varying float vFade;
        void main() {
          vec3 p = mod(position * uBox + uOffset, uBox) - uBox * 0.5;
          p.xz += uSway * vec2(sin(uTime * 1.7 + position.x * 60.0), cos(uTime * 1.3 + position.z * 60.0));
          vFade = smoothstep(0.5, 0.3, max(length(p.xz) / uBox.x, abs(p.y) / uBox.y)) * smoothstep(0.4, 1.5, length(p));
          p -= uStreak * end;
          vec4 view = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * view;
          // At least 2 px, so distant flakes don't vanish.
          gl_PointSize = clamp(uFlake * uViewHeight * projectionMatrix[1][1] * 0.5 / -view.z, 2.0, 24.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor; uniform float uOpacity, uLight, uFlake; varying float vFade;
        void main() {
          float shape = uFlake > 0.0 ? smoothstep(0.5, 0.25, length(gl_PointCoord - 0.5)) : 1.0;
          gl_FragColor = vec4(uColor * uLight, uOpacity * vFade * shape);
        }`,
    });
    this.object = flakeSize ? new THREE.Points(geo, material) : new THREE.LineSegments(geo, material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 2;
    // Point sizes are in the pixels actually drawn, whatever the pixel ratio is set to.
    const drawn = new THREE.Vector2();
    this.object.onBeforeRender = renderer => { this.viewHeight.value = renderer.getDrawingBufferSize(drawn).y; };
  }

  update(dt: number, time: number, camera: THREE.Vector3, moved: THREE.Vector3, amount: number, light: number) {
    this.object.visible = amount > 0.01;
    this.object.geometry.setDrawRange(0, Math.round(this.count * Math.min(1, amount)) * this.perDrop);
    this.object.position.copy(camera);
    for (const a of ['x', 'y', 'z'] as const) {
      this.offset[a] = (((this.offset[a] + this.velocity[a] * dt - moved[a]) % BOX[a]) + BOX[a]) % BOX[a];
    }
    this.uniforms.uTime.value = time;
    this.uniforms.uLight.value = light;
  }
}

// How snow falls, in metres a second: in still air, and in a blizzard.
const DRIFTING = new THREE.Vector3(0.5, -1.2, 0.2), DRIVEN = new THREE.Vector3(10, -2.8, 4);

export class WeatherFx {
  readonly sky: SkyState = { cover: 0.25, gloom: 0, visibility: 1, flash: 0 };
  private rain = new Precipitation({
    count: 7000, velocity: new THREE.Vector3(2, -20, 1), streak: 0.035, colour: '#b4c4d4', opacity: 0.35,
  });
  private snow = new Precipitation({
    count: 20000, velocity: DRIFTING.clone(), flakeSize: 0.045, sway: 0.35, colour: '#ffffff', opacity: 0.9,
  });
  sheltered = false; // in the Commodore's tent: none falls round you
  roofed = 0;        // how much of you is under some other roof, which keeps it off as well
  wooded = 0;        // and how much of the rain trees keep off you, which thins it
  private under = 0; // those two, eased, so it doesn't stop and start all at once
  private among = 0;
  private amounts = { rain: 0, snow: 0, drive: 0 };
  private lastCamera: THREE.Vector3 | null = null;
  private nextStrike = 6;

  constructor(scene: THREE.Scene) {
    scene.add(this.rain.object, this.snow.object);
  }

  // Jump straight to the given weather instead of easing into it.
  snapTo(weather: WeatherEvent) { this.ease(lookOf(weather), 1); }

  private ease(look: Look, k: number) {
    for (const key of ['cover', 'gloom', 'visibility'] as const) this.sky[key] += (look[key] - this.sky[key]) * k;
    for (const key of ['rain', 'snow', 'drive'] as const) this.amounts[key] += (look[key] - this.amounts[key]) * k;
    this.snow.velocity.lerpVectors(DRIFTING, DRIVEN, this.amounts.drive);
  }

  update(dt: number, time: number, weather: WeatherEvent, camera: THREE.Vector3, light: number) {
    this.ease(lookOf(weather), 1 - Math.exp(-dt * 0.35));

    // One soft flicker per strike, spaced well apart.
    this.sky.flash *= Math.exp(-dt * 5);
    if (weather.type === 'thunderstorm' && (this.nextStrike -= dt) < 0) {
      this.sky.flash = 0.6 + Math.random() * 0.4;
      this.nextStrike = 5 + Math.random() * 14 / weather.intensity;
    }

    const moved = this.lastCamera ? camera.clone().sub(this.lastCamera) : new THREE.Vector3();
    this.lastCamera = camera.clone();
    this.under += (THREE.MathUtils.smoothstep(this.roofed, 0.3, 0.9) - this.under) * (1 - Math.exp(-dt * 6));
    this.among += (this.wooded - this.among) * (1 - Math.exp(-dt * 3));
    this.rain.update(dt, time, camera, moved, this.amounts.rain * (1 - this.under) * (1 - this.among), light);
    this.snow.update(dt, time, camera, moved, this.amounts.snow * (1 - this.under), light);
    if (this.sheltered) this.rain.object.visible = this.snow.object.visible = false;
  }
}
