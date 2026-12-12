// Campfire models: a ring of stones, stacked logs and shader flames. One shared
// point light follows the nearest lit fire, because adding a light per fire
// would force every material to recompile.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Campfire } from './expedition';

const LOGS = mergeGeometries(Array.from({ length: 6 }, (_, i) =>
  new THREE.CylinderGeometry(0.045, 0.06, 0.75, 6)
    .translate(0, 0.3, 0).rotateZ(0.75).translate(0.36, 0, 0).rotateY(i * Math.PI / 3 + 0.2)))!;
const STONES = mergeGeometries(Array.from({ length: 11 }, (_, i) => {
  const s = 0.1 + ((i * 7) % 5) * 0.012;
  return new THREE.DodecahedronGeometry(s).rotateY(i).translate(0.58, 0.04, 0).rotateY(i * Math.PI * 2 / 11);
}))!;
const FLAMES = mergeGeometries([0, 1, 2].map(i =>
  new THREE.PlaneGeometry(0.75, 1.15).translate(0, 0.6, 0).rotateY(i * Math.PI / 3)))!;

export class CampfireSprites {
  readonly group = new THREE.Group();
  private light = new THREE.PointLight('#ff8a3c', 0, 30, 1.6);
  private models = new Map<Campfire, THREE.Group>();
  private time = { value: 0 };
  private logMat   = new THREE.MeshLambertMaterial({ color: '#4a3524' });
  private stoneMat = new THREE.MeshLambertMaterial({ color: '#7b7770', flatShading: true });
  private flameMat = new THREE.ShaderMaterial({
    uniforms: { uTime: this.time }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; uniform float uTime;
      float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float y = vUv.y;
        float wobble = (n(vec2(vUv.x * 3.0, y * 3.0 - uTime * 2.6)) - 0.5) * 0.5 * y;
        float x = abs(vUv.x - 0.5 + wobble) * 2.0;
        float body = (1.0 - y) * (0.55 + 0.75 * n(vec2(vUv.x * 5.0 + 9.0, y * 4.0 - uTime * 3.4)));
        float heat = smoothstep(0.0, 0.55, body - x * 0.8) * smoothstep(0.0, 0.08, y);
        gl_FragColor = vec4(mix(vec3(0.9, 0.18, 0.02), vec3(1.0, 0.75, 0.25), heat) * heat, 1.0);
      }`,
  });

  constructor() { this.group.add(this.light); }

  // place() converts a tile position to world metres on the ground.
  update(fires: Campfire[], time: number, eye: THREE.Vector3, place: (x: number, y: number) => THREE.Vector3) {
    this.time.value = time;
    for (const [fire, model] of this.models) {
      if (!fires.includes(fire)) { this.group.remove(model); this.models.delete(fire); }
    }
    let nearest = Infinity;
    for (const fire of fires) {
      let model = this.models.get(fire);
      if (!model) {
        model = new THREE.Group();
        model.add(new THREE.Mesh(STONES, this.stoneMat), new THREE.Mesh(LOGS, this.logMat), new THREE.Mesh(FLAMES, this.flameMat));
        this.group.add(model);
        this.models.set(fire, model);
      }
      model.position.copy(place(fire.x, fire.y));
      // Dies down over its last tenth.
      const strength = fire.litDays === null ? 0 : Math.min(1, 0.35 + (1 - fire.litDays / fire.burnDays) * 6.5);
      model.children[2].visible = strength > 0;
      model.children[2].scale.setScalar(strength);
      const d = model.position.distanceTo(eye);
      if (strength > 0 && d < nearest) {
        nearest = d;
        this.light.position.copy(model.position).y += 0.9;
        this.light.intensity = strength * (26 + Math.sin(time * 11) * 2.5 + Math.sin(time * 17.3) * 2.5);
      }
    }
    if (nearest === Infinity) this.light.intensity = 0;
  }
}
