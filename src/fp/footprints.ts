// Footprints left in soft ground: snow, sand and mud. Each is a flat shape
// lying on the ground under the foot that made it, fading over a few minutes.
// One instanced mesh draws them all; the oldest are reused first.

import * as THREE from 'three';

const MAX = 400;
const LIFE = 240;      // seconds before a print has faded away
const LENGTH = 0.3, WIDTH = 0.12; // metres

// Tint and darkness: snow shows blue shadow, sand and mud a darker patch.
export const PRINT_TINTS = {
  snow: [0.32, 0.4, 0.55, 0.45],
  sand: [0.25, 0.18, 0.1, 0.35],
  mud:  [0.12, 0.09, 0.06, 0.45],
} as const;
export type PrintGround = keyof typeof PRINT_TINTS;

export class Footprints {
  readonly mesh: THREE.InstancedMesh;
  private born = new Float32Array(MAX).fill(-Infinity);
  private fade = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
  private tint = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private next = 0;
  private matrix = new THREE.Matrix4();
  private turn = new THREE.Quaternion();
  private tilt = new THREE.Quaternion();

  constructor() {
    const geometry = new THREE.PlaneGeometry(WIDTH, LENGTH).rotateX(-Math.PI / 2); // uv.y runs heel to toe, towards -z
    geometry.setAttribute('aFade', this.fade);
    geometry.setAttribute('aTint', this.tint);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: /* glsl */`
        attribute float aFade;
        attribute vec4 aTint;
        varying vec2 vUv;
        varying vec4 vTint;
        void main() {
          vUv = uv;
          vTint = vec4(aTint.rgb, aTint.a * aFade);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vUv;
        varying vec4 vTint;
        // Inside an ellipse, with a soft edge.
        float blob(vec2 p, vec2 c, vec2 r) { return 1.0 - smoothstep(0.75, 1.0, length((p - c) / r)); }
        void main() {
          float sole = max(blob(vUv, vec2(0.5, 0.66), vec2(0.46, 0.3)), blob(vUv, vec2(0.5, 0.2), vec2(0.38, 0.19)));
          float a = sole * vTint.a;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vTint.rgb, a);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, MAX);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    for (let i = 0; i < MAX; i++) this.mesh.setMatrixAt(i, this.matrix);
  }

  // A print at `at` (metres, on the ground), the foot pointing along yaw,
  // lying on ground facing `normal`. now is in seconds.
  add(at: THREE.Vector3, yaw: number, normal: THREE.Vector3, ground: PrintGround, now: number) {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    this.turn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw + (Math.random() - 0.5) * 0.15);
    this.tilt.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
    this.matrix.compose(at.clone().addScaledVector(normal, 0.02), this.tilt.multiply(this.turn), new THREE.Vector3(1, 1, 1));
    this.mesh.setMatrixAt(i, this.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.tint.set(PRINT_TINTS[ground], i * 4);
    this.tint.needsUpdate = true;
    this.born[i] = now;
  }

  update(now: number) {
    for (let i = 0; i < this.mesh.count; i++) this.fade.setX(i, Math.max(0, 1 - (now - this.born[i]) / LIFE));
    this.fade.needsUpdate = true;
  }

  clear() {
    this.born.fill(-Infinity);
    this.mesh.count = 0;
    this.next = 0;
  }
}
