// Leaves drifting down from the broadleaved trees around you while they're
// turned (foliage.ts), a few from each, and more in a wind. Looks only.

import * as THREE from 'three';
import type { Broadleaf } from './foliage';
import { randomFrom } from './landmarks';

const REACH = 40;      // metres around you
const MOVED = 8;       // metres you go before the trees about you are looked over again
const EACH = 10;       // leaves from a tree, at most in the air at once in a gale; in still air, about a tenth
const FALL = 9;        // metres, from in the crown to the ground
const ACROSS = 0.13;   // metres across a leaf
const COLORS: Record<Broadleaf['species'], string[]> = {
  oak: ['#b0401e', '#c26a24'], birch: ['#e0ac2c', '#d08f20'], willow: ['#b9a03e', '#9c8c36'],
};

export class FallingLeaves {
  readonly points: THREE.Points;
  falling = false; // whether the leaves are turned
  private material: THREE.ShaderMaterial;
  private at = { x: Infinity, z: Infinity, trees: 0 };
  private wind = 0;

  constructor() {
    this.material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uWind: { value: 0 }, uLight: { value: 1 }, uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec3 color; attribute float luck;
        uniform float uTime, uWind, uScale;
        varying vec3 vColor; varying float vTurn, vThin;
        void main() {
          float own = fract(luck * 17.31), seconds = 9.0 + 6.0 * own;
          float turn = uTime / seconds + luck, down = fract(turn);
          // Each fall is its own throw of the dice, so a leaf shows only now and then.
          float falls = step(fract(sin(floor(turn) * 12.99 + luck * 78.23) * 437.58), 0.1 + uWind * 0.8);
          vec3 p = position;
          p.y += ${FALL.toFixed(1)} * (1.0 - down);
          float sway = uTime * (1.3 + own) + luck * 40.0;
          p.xz += vec2(sin(sway), cos(sway * 0.8)) * 0.5 + vec2(0.85, 0.35) * down * (0.8 + uWind * 9.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vColor = color; vTurn = sway * 1.7;
          vThin = 0.25 + 0.75 * abs(sin(sway * 1.4)); // tumbling, now flat on to you, now edge on
          float shows = falls * smoothstep(0.0, 0.08, down) * (1.0 - smoothstep(${(REACH * 0.7).toFixed(1)}, ${REACH.toFixed(1)}, -mv.z));
          gl_PointSize = shows * min(40.0, ${ACROSS.toFixed(2)} * uScale / max(0.1, -mv.z));
          gl_Position = shows > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLight; varying vec3 vColor; varying float vTurn, vThin;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          p = mat2(cos(vTurn), -sin(vTurn), sin(vTurn), cos(vTurn)) * p;
          if (length(p / vec2(0.5, 0.36 * vThin)) > 1.0) discard;
          gl_FragColor = vec4(vColor * uLight, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(new THREE.BufferGeometry(), this.material);
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  clear() { this.at.x = Infinity; }

  // You're at (x, z) metres; m metres to a tile. wind from 0 to 1, light from 0
  // at night to 1 by day; pixels, how many a metre covers a metre away.
  update(clock: number, x: number, z: number, m: number, wind: number, light: number, pixels: number,
    trees: (x: number, y: number, radius: number) => Broadleaf[], ground: (x: number, z: number) => number) {
    this.points.visible = this.falling;
    if (!this.falling) return;
    this.wind += (wind - this.wind) * 0.01;
    const { uTime, uWind, uLight, uScale } = this.material.uniforms;
    uTime.value = clock; uWind.value = this.wind; uLight.value = 0.08 + light * 0.9; uScale.value = pixels;
    if (Math.hypot(x - this.at.x, z - this.at.z) < MOVED) return;
    this.at.x = x; this.at.z = z;
    this.points.position.set(x, 0, z); // placed from here, not the world's middle, or far from there they'd shake
    const position: number[] = [], color: number[] = [], luck: number[] = [], c = new THREE.Color();
    for (const t of trees(x / m, z / m, (REACH + MOVED) / m)) {
      const rand = randomFrom(`leaves:${t.x.toFixed(2)},${t.y.toFixed(2)}`), tx = t.x * m, tz = t.y * m, y = ground(tx, tz);
      for (let i = 0; i < EACH; i++) {
        const a = rand() * Math.PI * 2, r = 0.8 + rand() * 2.4;
        position.push(tx - x + Math.cos(a) * r, y, tz - z + Math.sin(a) * r);
        color.push(...c.set(COLORS[t.species][Math.floor(rand() * 2)]).toArray());
        luck.push(rand());
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setAttribute('luck', new THREE.Float32BufferAttribute(luck, 1));
    this.points.geometry.dispose();
    this.points.geometry = g;
  }
}
