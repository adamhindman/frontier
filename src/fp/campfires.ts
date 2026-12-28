// Campfire models: a ring of stones, one of them flat-topped for cooking on,
// logs laid in on a heap of embers, and shader flames; and, once put out,
// charred ends of logs fallen in on a bed of ash. Also the steaks on the flat stone. One shared
// point light follows the nearest lit fire, because adding a light per fire
// would force every material to recompile.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Steak } from './cooking';
import { outOfDoors } from './environment';
import type { Ashes, Campfire } from './expedition';
import { FLAT_STONE, placeNearest, SteakModel, STONE_BOX } from './steakModel';

// The wood of a fire that's been burning a while: logs laid in low from about
// the ring, outer ends on the ground and inner ends on the embers or on one
// another, none passing through another. Each log is its outer end (x, y, z),
// its inner end, and its radius at each, in metres; y is up, and the flat
// stone is towards +x. Each fire has one of these, at random.
const ARRANGEMENTS = [
  [[0.319, 0.018, 0.202, 0.062, 0.079, -0.035, 0.035, 0.034], [0.145, 0.027, 0.344, -0.023, 0.093, 0.047, 0.054, 0.049], [-0.138, 0.026, 0.314, 0.008, 0.209, 0.075, 0.051, 0.043], [-0.374, 0.026, 0.042, -0.002, 0.094, -0.074, 0.051, 0.047], [-0.271, 0.021, -0.261, -0.107, 0.167, -0.047, 0.042, 0.034], [0.026, 0.021, -0.376, 0.013, 0.148, -0.104, 0.043, 0.034], [0.307, 0.027, -0.201, 0.017, 0.24, -0.078, 0.054, 0.05]],
  [[-0.328, 0.021, -0.106, 0.01, 0.093, -0.043, 0.042, 0.037], [-0.2, 0.02, -0.288, 0.037, 0.182, -0.031, 0.039, 0.032], [0.111, 0.026, -0.323, 0.064, 0.075, -0.067, 0.053, 0.04], [0.305, 0.027, -0.186, 0.031, 0.244, -0.091, 0.055, 0.049], [0.305, 0.018, 0.22, -0.015, 0.13, 0.004, 0.036, 0.032], [0.069, 0.025, 0.332, 0.051, 0.173, 0.085, 0.051, 0.043], [-0.314, 0.027, 0.192, -0.091, 0.081, 0.013, 0.054, 0.049]],
  [[0.251, 0.026, -0.232, -0.005, 0.084, -0.081, 0.053, 0.049], [0.339, 0.022, 0.17, -0.005, 0.095, 0.01, 0.044, 0.034], [0.066, 0.024, 0.36, 0.056, 0.144, 0.082, 0.049, 0.046], [-0.327, 0.027, 0.16, 0.004, 0.185, 0.048, 0.054, 0.05], [-0.18, 0.026, -0.294, 0.013, 0.198, -0.057, 0.051, 0.042]],
];

// The wood as one geometry. Bark of a few browns, blackened where the flames
// reach, towards the middle and up.
const woodGeometry = (logs: number[][]) => mergeGeometries(logs.map(([fx, fy, fz, tx, ty, tz, rFoot, rTip], i) => {
  const foot = new THREE.Vector3(fx, fy, fz), way = new THREE.Vector3(tx, ty, tz).sub(foot), length = way.length();
  const g = new THREE.CylinderGeometry(rTip, rFoot, length, 8, 5)
    .translate(0, length / 2, 0)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()))
    .translate(foot.x, foot.y, foot.z);
  const bark = new THREE.Color(['#4a3524', '#57402b', '#3f2f22', '#5e4a36'][i % 4]), char = new THREE.Color('#16110d');
  const pos = g.getAttribute('position'), colors = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let v = 0; v < pos.count; v++) {
    const heat = THREE.MathUtils.clamp(1.15 - Math.hypot(pos.getX(v), pos.getZ(v)) / 0.3, 0, 1) * THREE.MathUtils.clamp(0.4 + pos.getY(v) * 2, 0, 1);
    c.copy(bark).lerp(char, heat * 0.85).toArray(colors, v * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}))!;
const LOGS = ARRANGEMENTS.map(woodGeometry);
const arrangementAt = (x: number, y: number) => Math.abs(Math.floor(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453)) % LOGS.length;
// The heap of embers the logs rest on, low in the middle.
const EMBERS = new THREE.LatheGeometry(Array.from({ length: 13 }, (_, i) => {
  const out = 0.26 * (1 - i / 12);
  return new THREE.Vector2(out, 0.07 * (0.5 + 0.5 * Math.cos(Math.PI * out / 0.26)));
}), 24);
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
  private coldMat = outOfDoors(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  private light = new THREE.PointLight('#ff8a3c', 0, 30, 1.6);
  private models = new Map<Campfire, THREE.Group>();
  private steaks = new Map<Steak, { fire: Campfire; model: SteakModel }>();
  private time = { value: 0 };
  private logMat   = outOfDoors(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.7);
  private stoneMat = outOfDoors(new THREE.MeshLambertMaterial({ color: '#7b7770', flatShading: true }), 0.5);
  private emberMat = outOfDoors(new THREE.MeshLambertMaterial({ color: '#3a2a22', emissive: '#7a2306' }), 1);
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
        shown = { fire, model: new SteakModel(steak.place, steak.fish) };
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
        model.add(new THREE.Mesh(STONES, this.stoneMat), new THREE.Mesh(LOGS[arrangementAt(fire.x, fire.y)], this.logMat),
          new THREE.Mesh(FLAMES, this.flameMat), new THREE.Mesh(EMBERS, this.emberMat));
        this.group.add(model);
        this.models.set(fire, model);
      }
      model.position.copy(place(fire.x, fire.y));
      model.rotation.y = -(fire.turned ?? 0);
      // Dies down over its last tenth.
      const strength = fire.litDays === null ? 0 : Math.min(1, 0.35 + (1 - fire.litDays / fire.burnDays) * 6.5);
      model.children[2].visible = model.children[3].visible = strength > 0;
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
