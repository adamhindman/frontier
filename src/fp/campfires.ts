// Campfire models: a ring of stones, one of them flat-topped for cooking on,
// stacked logs and shader flames; and, once put out, charred ends of logs
// fallen in on a bed of ash. Also the steaks on the flat stone. One shared
// point light follows the nearest lit fire, because adding a light per fire
// would force every material to recompile.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Steak } from './cooking';
import type { Ashes, Campfire } from './expedition';
import { FLAT_STONE, placeNearest, SteakModel, STONE_BOX } from './steakModel';

const LOGS = mergeGeometries(Array.from({ length: 6 }, (_, i) =>
  new THREE.CylinderGeometry(0.045, 0.06, 0.75, 6)
    .translate(0, 0.3, 0).rotateZ(0.75).translate(0.36, 0, 0).rotateY(i * Math.PI / 3 + 0.2)))!;
// The flat stone is towards +x, and the rest run round from one side of it to the other.
const STONES = mergeGeometries([FLAT_STONE, ...Array.from({ length: 10 }, (_, i) => {
  const s = 0.1 + ((i * 7) % 5) * 0.012;
  return new THREE.DodecahedronGeometry(s).rotateY(i).translate(0.58, 0.04, 0).rotateY(Math.PI * (0.26 + i * 1.48 / 9));
})])!;
const FLAMES = mergeGeometries([0, 1, 2].map(i =>
  new THREE.PlaneGeometry(0.75, 1.15).translate(0, 0.6, 0).rotateY(i * Math.PI / 3)))!;

// A fire that's been put out. Black, cracked lengths of log lie where the
// stack fell in, their burnt-through ends gone to grey ash, on a mound of ash
// and charcoal. The stones are sooty on the side that faced the flames.
const REMAINS = (() => {
  const parts: THREE.BufferGeometry[] = [];
  const add = (geo: THREE.BufferGeometry, shade: (x: number, y: number, z: number, face: number) => THREE.Color) => {
    const g = geo.index ? geo.toNonIndexed() : geo, pos = g.getAttribute('position'), colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 3) {
      const mid = [0, 1, 2].reduce((m, k) => m.add(new THREE.Vector3().fromBufferAttribute(pos, i + k)), new THREE.Vector3()).divideScalar(3);
      const c = shade(mid.x, mid.y, mid.z, i / 3);
      for (let k = 0; k < 3; k++) c.toArray(colors, (i + k) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    parts.push(g);
  };
  const mix = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), THREE.MathUtils.clamp(t, 0, 1));
  const speckle = (i: number) => ((i * 73) % 19) / 19;
  const CHAR = '#14110f', SCORCHED = '#54402e', ASH = '#8d8982';

  // The ash, black about its edge where the ground was scorched, paler in the middle.
  add(new THREE.SphereGeometry(0.56, 26, 11, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.07, 1),
    (x, _, z, i) => mix(ASH, '#1c1916', Math.hypot(x, z) / 0.42 - 0.2 + (speckle(i) - 0.5) * 0.7));
  // Logs: where the middle of each lies, which way it points, its tilt, length and thickness.
  for (const [x, z, way, tilt, length, r] of [
    [0.1, 0.16, 0.35, 0.05, 0.66, 0.075], [-0.2, 0.02, 1.75, -0.06, 0.56, 0.07], [0.06, -0.19, 2.85, 0.05, 0.6, 0.075],
    [0.02, 0.02, 1.0, 0.3, 0.7, 0.065], [0.33, -0.08, 1.9, 0.05, 0.24, 0.06], [-0.3, 0.3, 2.3, 0, 0.18, 0.055],
  ]) {
    const log = new THREE.CylinderGeometry(r * 0.75, r, length, 7, 6);
    // Burnt uneven: thinner in some places than others.
    const pos = log.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const k = 1 - 0.3 * Math.abs(Math.sin(pos.getY(i) * 13 + x * 40));
      pos.setXYZ(i, pos.getX(i) * k, pos.getY(i), pos.getZ(i) * k);
    }
    // Before it's turned: one end ash, the other with a little wood still brown.
    const g = log.toNonIndexed(), ends = g.getAttribute('position').clone();
    g.rotateZ(Math.PI / 2 - tilt).rotateY(way).translate(x, 0.03 + r * 0.8 + Math.abs(Math.sin(tilt)) * length * 0.5, z);
    add(g, (_x, _y, _z, i) => {
      const t = (ends.getY(i * 3) + ends.getY(i * 3 + 1) + ends.getY(i * 3 + 2)) / 3 / length + 0.5;
      return t > 0.85 ? mix(CHAR, ASH, (t - 0.85) * 5 + speckle(i) * 0.3) : mix(CHAR, SCORCHED, (0.28 - t) * 5).multiplyScalar(0.8 + speckle(i) * 1.1);
    });
  }
  // Lumps of charcoal.
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4, d = 0.1 + 0.34 * speckle(i * 5 + 3), s = 0.018 + 0.02 * speckle(i);
    add(new THREE.DodecahedronGeometry(s).rotateY(i).translate(Math.cos(a) * d, 0.035 * (1 - d) + s * 0.6, Math.sin(a) * d), () => new THREE.Color(CHAR));
  }
  add(STONES.clone(), (x, _, z, i) => mix('#24211e', '#7b7770', (Math.hypot(x, z) - 0.52) * 11 + (speckle(i) - 0.5) * 0.3));
  return mergeGeometries(parts)!;
})();

const HEART = new THREE.Vector3(0, 0.35, 0), CLICK_RADIUS = 0.65; // metres: where a click takes hold of a fire
const STEAK_CLICK = 0.17; // metres from the middle of a steak: past its edges, so a near miss doesn't put the fire out

export class CampfireSprites {
  readonly group = new THREE.Group();
  private cold = new Map<Ashes, THREE.Mesh>();
  private coldMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  private light = new THREE.PointLight('#ff8a3c', 0, 30, 1.6);
  private models = new Map<Campfire, THREE.Group>();
  private steaks = new Map<Steak, { fire: Campfire; model: SteakModel }>();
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

  // The lit fire a ray meets first, within its reach.
  pick(ray: THREE.Raycaster): Campfire | null {
    const ball = new THREE.Sphere(), at = new THREE.Vector3();
    let found: Campfire | null = null, nearest = ray.far;
    for (const [fire, model] of this.models) {
      if (fire.litDays === null || !ray.ray.intersectSphere(ball.set(at.copy(model.position).add(HEART).clone(), CLICK_RADIUS), at)) continue;
      const d = at.distanceTo(ray.ray.origin);
      if (d < nearest) { nearest = d; found = fire; }
    }
    return found;
  }

  // The steak a ray passes nearest the middle of, within its reach.
  pickSteak(ray: THREE.Raycaster): { fire: Campfire; steak: Steak } | null {
    let found: { fire: Campfire; steak: Steak } | null = null, nearest = STEAK_CLICK;
    for (const [steak, { fire }] of this.steaks) {
      const at = this.steakAt(steak)!, off = ray.ray.distanceToPoint(at);
      if (off < nearest && at.distanceTo(ray.ray.origin) <= ray.far) { nearest = off; found = { fire, steak }; }
    }
    return found;
  }

  // The lit fire whose flat stone a ray meets first, within its reach, and the
  // place for a steak nearest where it does.
  pickStone(ray: THREE.Raycaster): { fire: Campfire; place: number } | null {
    let found: { fire: Campfire; place: number } | null = null, nearest = ray.far;
    for (const [fire, model] of this.models) {
      if (fire.litDays === null) continue;
      model.updateWorldMatrix(true, false);
      const local = ray.ray.clone().applyMatrix4(model.matrixWorld.clone().invert());
      const at = local.intersectBox(STONE_BOX, new THREE.Vector3()), d = at?.distanceTo(local.origin) ?? Infinity;
      if (at && d < nearest) { nearest = d; found = { fire, place: placeNearest(at.z) }; }
    }
    return found;
  }

  // Where a steak lies, in world metres.
  steakAt(steak: Steak): THREE.Vector3 | null {
    return this.steaks.get(steak)?.model.group.getWorldPosition(new THREE.Vector3()) ?? null;
  }

  // Lays out what's on each fire's stone.
  private serve(fires: Campfire[]) {
    for (const [steak, { fire, model }] of this.steaks) {
      if (fires.includes(fire) && fire.steaks?.includes(steak)) continue;
      model.group.removeFromParent();
      model.dispose();
      this.steaks.delete(steak);
    }
    for (const fire of fires) for (const steak of fire.steaks ?? []) {
      let shown = this.steaks.get(steak);
      if (!shown) {
        shown = { fire, model: new SteakModel(steak.place) };
        this.models.get(fire)!.add(shown.model.group);
        this.steaks.set(steak, shown);
      }
      shown.model.update(steak.days);
    }
  }

  // place() converts a tile position to world metres on the ground.
  update(fires: Campfire[], ashes: Ashes[], time: number, eye: THREE.Vector3, place: (x: number, y: number) => THREE.Vector3) {
    this.time.value = time;
    for (const [a, mesh] of this.cold) if (!ashes.includes(a)) { this.group.remove(mesh); this.cold.delete(a); }
    for (const a of ashes) {
      let mesh = this.cold.get(a);
      if (!mesh) {
        mesh = new THREE.Mesh(REMAINS, this.coldMat);
        this.group.add(mesh);
        this.cold.set(a, mesh);
      }
      mesh.position.copy(place(a.x, a.y));
      mesh.rotation.y = -(a.turned ?? 0);
    }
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
      model.rotation.y = -(fire.turned ?? 0);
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
    this.serve(fires);
    if (nearest === Infinity) this.light.intensity = 0;
  }
}
