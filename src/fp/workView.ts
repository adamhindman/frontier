// Your work, as you see it while you sit making something (crafting.ts): in
// front of you, at the bottom of the view, with no hands. Each way of working
// has a Bench of its own in BENCHES, and a sound in sound.ts (work()). To add
// one, give both a new entry. Metres from your eye, looking along -z.

import * as THREE from 'three';
import type { Method } from './crafting';
import { inHand } from './environment';
import { Builder, type Point } from './modelBuilder';
import { bringNear } from './nearView';

interface Bench {
  readonly group: THREE.Group;
  // progress: the share of the whole thing done, 0 to 1. Returns true on a
  // frame when the work should be heard.
  update(dt: number, progress: number): boolean;
}

const material = () => inHand(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }));
const UP = new THREE.Vector3(0, 1, 0);

// ── Sewing ──

// Two furs across your lap, skin side up, the hair showing round their edges,
// and a seam joining them that grows from left to right as the work gets done.
const LAP = { half: 0.36, near: -0.3, far: -0.64, low: -0.37, high: -0.235 };
const SEAM = { at: 0.6, from: -0.42, to: 0.72, stitches: 56 }; // clear of the vitals panel
const STITCH_SECONDS = 1.9;

// A spot on the furs: u across, -1 to 1, and v away from you, 0 to 1.
function onLap(u: number, v: number): THREE.Vector3 {
  const drape = -0.07 * Math.max(0, Math.abs(u) - 0.55) ** 1.5 * 3; // over your knees' sides
  const fold = 0.008 * Math.sin(u * 7 + v * 3) + 0.005 * Math.sin(u * 13 - v * 8 + 1);
  return new THREE.Vector3(u * LAP.half * (1 + 0.1 * v), LAP.low + (LAP.high - LAP.low) * Math.sin(v * Math.PI / 2) + fold + drape, LAP.near + (LAP.far - LAP.near) * v);
}

function buildFurs(): THREE.BufferGeometry {
  const b = new Builder('furs'), across = 34;
  const ragged = (u: number, k: number) => 0.018 * Math.sin(u * 9 + k) + 0.012 * Math.sin(u * 23 + k * 2);
  const panel = (v0: (u: number) => number, v1: (u: number) => number, lift: number, hex: string) => {
    // Smooth, unlike most models: faceted, it looks like patchwork by firelight.
    const g = new THREE.PlaneGeometry(1, 1, across, 8), at = g.getAttribute('position');
    for (let i = 0; i < at.count; i++) {
      const u = at.getX(i) * 2, p = onLap(u, v0(u) + (v1(u) - v0(u)) * (at.getY(i) + 0.5));
      at.setXYZ(i, p.x, p.y + lift, p.z);
    }
    g.computeVertexNormals();
    b.add(g, hex, 0.015);
  };
  const farEdge = (u: number) => 1 + ragged(u, 1) - 0.1 * u * u;
  panel(() => -0.1, () => SEAM.at + 0.012, 0.0025, '#c9a57c'); // nearer, lapped over
  panel(() => SEAM.at - 0.03, farEdge, 0, '#b98f64');
  // Hair along the far edge and the sides, in locks.
  const lock = (u: number, v: number, du: number, dv: number, long: number) => {
    const root = onLap(u, v), tip = onLap(u + du, v + dv);
    const along = tip.sub(root).normalize().multiplyScalar(long).add(new THREE.Vector3(0, b.random(-0.004, 0.012), 0));
    const side = along.clone().cross(UP).normalize().multiplyScalar(b.random(0.003, 0.006));
    const at = (p: THREE.Vector3): Point => [p.x, p.y, p.z], end = root.clone().add(along);
    b.loft([[at(root.clone().sub(side)), at(root.clone().add(side))], [at(end), at(end)]], ['#66513b', '#7b654b', '#54432f', '#958064'][Math.floor(b.random(0, 4))], 0.12);
  };
  for (let i = 0; i < 1100; i++) { const u = b.random(-1, 1); lock(u, farEdge(u) - b.random(0, 0.05), b.random(-0.07, 0.07), 0.1, b.random(0.02, 0.05)); }
  for (let i = 0; i < 800; i++) { const s = i % 2 ? 1 : -1, v = b.random(-0.1, farEdge(1)); lock(s * b.random(0.95, 1), v, s * 0.1, b.random(-0.07, 0.07), b.random(0.02, 0.045)); }
  return b.build().geometry;
}

const seamAt = (k: number) => onLap(SEAM.from + (SEAM.to - SEAM.from) * k / SEAM.stitches, SEAM.at);

class Sewing implements Bench {
  readonly group = new THREE.Group();
  private stitches: THREE.InstancedMesh;
  private needle: THREE.Mesh;
  private thread: THREE.Mesh;
  private phase = 0;

  constructor() {
    const sinew = inHand(new THREE.MeshLambertMaterial({ color: '#2e2118', fog: false }));
    this.stitches = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0011, 0.0011, 1, 5), sinew, SEAM.stitches);
    for (let k = 0; k < SEAM.stitches; k++) {
      // Each slants over the edge.
      const at = seamAt(k + 0.5), slant = new THREE.Vector3(0.0035, 0.001, -0.011);
      this.stitches.setMatrixAt(k, new THREE.Matrix4().compose(at.setY(at.y + 0.0045), new THREE.Quaternion().setFromUnitVectors(UP, slant.clone().normalize()), new THREE.Vector3(1, slant.length() * 1.7, 1)));
    }
    // Its point at the origin, running up +y to the eye.
    this.needle = new THREE.Mesh(new THREE.CylinderGeometry(0.0021, 0.0004, 0.062, 7).translate(0, 0.031, 0), inHand(new THREE.MeshLambertMaterial({ color: '#e9dfc4', emissive: '#2b2820', fog: false })));
    this.thread = new THREE.Mesh(new THREE.CylinderGeometry(0.0009, 0.0009, 1, 5).translate(0, 0.5, 0), sinew);
    this.group.add(new THREE.Mesh(buildFurs(), material()), this.stitches, this.needle, this.thread);
  }

  update(dt: number, progress: number): boolean {
    const before = this.phase;
    this.phase = (this.phase + dt / STITCH_SECONDS) % 1;
    const p = this.phase, done = Math.min(SEAM.stitches, progress * SEAM.stitches);
    this.stitches.count = Math.floor(done);
    // In through the skins, drawn up and away to the right till the thread is
    // taut, and back for the next.
    const smooth = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };
    const at = seamAt(Math.floor(done) + 0.5);
    const pull = smooth((p - 0.28) / 0.32) * (1 - smooth((p - 0.7) / 0.3)), push = smooth(p / 0.12) * (1 - smooth((p - 0.18) / 0.12));
    const point = at.clone().add(new THREE.Vector3(0.012 + 0.085 * pull, 0.012 + 0.12 * pull - 0.03 * push, 0.012 + 0.05 * pull));
    const lean = new THREE.Vector3(0.75, 0.8 - 0.5 * pull, 0.45).normalize();
    this.needle.position.copy(point);
    this.needle.quaternion.setFromUnitVectors(UP, lean);
    const eye = point.clone().addScaledVector(lean, 0.06), run = eye.clone().sub(at);
    this.thread.position.copy(at);
    this.thread.scale.set(1, run.length(), 1);
    this.thread.quaternion.setFromUnitVectors(UP, run.normalize());
    // The skins give a little as it's pulled tight.
    this.group.position.y = 0.003 * pull;
    return before < 0.28 && p >= 0.28;
  }
}

const BENCHES: Record<Method, () => Bench> = { sewing: () => new Sewing() };

export class WorkView {
  readonly group = new THREE.Group(); // where your eye is
  private holder = new THREE.Group(); // lowered out of sight and raised
  private benches = {} as Record<Method, Bench>;
  private raised = 0;
  private showing: Method | null = null;
  // Your lantern is far too near to light it truly, so this stands in for it.
  private lamp = new THREE.PointLight('#fff', 0, 6, 1);

  constructor() {
    for (const method of Object.keys(BENCHES) as Method[]) {
      this.benches[method] = BENCHES[method]();
      this.holder.add(this.benches[method].group);
    }
    this.lamp.position.set(-0.3, 0.35, -0.2);
    this.group.add(this.holder, this.lamp);
    this.group.visible = false;
    bringNear(this.group);
  }

  // Every frame, once the camera's in place. method: how you're working, or
  // null. color and lit: your lantern's light. Returns true when it's heard.
  update(dt: number, camera: THREE.Camera, method: Method | null, progress: number, color: THREE.Color, lit: number): boolean {
    if (method) this.showing = method;
    this.raised = Math.min(1, Math.max(0, this.raised + (method ? dt / 0.7 : -dt / 0.35)));
    this.group.visible = this.raised > 0;
    if (!this.group.visible || !this.showing) return false;
    for (const m of Object.keys(this.benches) as Method[]) this.benches[m].group.visible = m === this.showing;
    this.group.position.copy(camera.position);
    this.group.quaternion.copy(camera.quaternion);
    this.holder.position.y = -0.3 * (1 - this.raised) ** 2;
    this.lamp.color.copy(color);
    this.lamp.intensity = lit * 1.2;
    return method !== null && this.benches[method].update(dt, progress);
  }
}
