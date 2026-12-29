// Draws the stars, and the constellations that have been stared at (heavens.ts).
// They're drawn straight after the sky, before anything else, which covers them.

import * as THREE from 'three';
import { Gaze, PLACED, axes, fieldStars, turned, type Vec } from './heavens';

const DRAWN = /* glsl */`
  uniform mat3 uTurn; uniform vec3 uMoon; uniform float uNight, uLenses, uPixel;
  // How plainly a star shows: not through cloud, by the moon or down in the haze.
  float outAt(vec3 d) {
    return openSky(d) * smoothstep(0.02, 0.2, d.y) * (1.0 - smoothstep(0.9988, 0.9993, dot(d, uMoon))) * (1.0 - uLenses);
  }
  vec4 onSky(vec3 d) {
    vec4 at = projectionMatrix * vec4(mat3(viewMatrix) * d, 1.0);
    return vec4(at.xy, 0.0, at.w); // however near or far things may be drawn
  }`;

export class Stars {
  readonly group = new THREE.Group();
  private gaze = new Gaze();
  private look = new THREE.Vector3();
  private uniforms = {
    uTurn: { value: new THREE.Matrix3() },    // from the stars' axes to the world's
    uPixel: { value: 0.001 },                 // how much of the sky one is, in radians
    uTall: { value: 1 },                      // pixels up the screen
    uShown: { value: PLACED.map(() => new THREE.Vector3()) }, // as in Gaze: lines, figure and all
  };

  /** `air` is what `openSky` in the given GLSL needs, with the sky's own uNight, uMoon and uLenses. */
  constructor(air: Record<string, THREE.IUniform>, openSky: string) {
    const made = (vertexShader: string, fragmentShader: string) => new THREE.ShaderMaterial({
      uniforms: { ...air, ...this.uniforms }, vertexShader: `${openSky}\n${DRAWN}\nuniform vec3 uShown[${PLACED.length}];\n${vertexShader}`, fragmentShader,
      blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, side: THREE.DoubleSide, // not `transparent`, or they'd wait for everything solid
    });
    const points = new THREE.Points(this.starShapes(), made(/* glsl */`
      attribute float bright, warm, which; uniform float uTall; varying vec3 vColor;
      void main() {
        vec3 d = uTurn * position;
        gl_Position = onSky(d);
        float joined = which < 0.0 ? 0.0 : uShown[int(which)].z;
        gl_PointSize = (3.4 + 9.0 * bright * bright) * (1.0 + 0.25 * joined) * max(uTall / 800.0, 0.8);
        // They come out one by one, the brightest first.
        float faint = 1.0 - bright, light = smoothstep(faint * 0.7, faint * 0.7 + 0.3, uNight) * mix(0.42, 1.0, smoothstep(0.0, 0.7, bright));
        vec3 tint = mix(vec3(1.0, 0.98, 0.94), warm < 0.0 ? vec3(0.72, 0.82, 1.0) : vec3(1.0, 0.74, 0.48), abs(warm));
        vColor = tint * light * outAt(d) * (1.0 + 0.3 * joined);
      }`, /* glsl */`
      varying vec3 vColor;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vColor * (exp(-r * r * 9.0) * 1.1 + 0.18 * exp(-r * r * 3.0)) * smoothstep(1.0, 0.7, r), 1.0);
      }`));
    const lines = new THREE.Mesh(this.lineShapes(), made(/* glsl */`
      attribute vec3 along; attribute float side, when, which; varying float vSide, vLight;
      void main() {
        vec3 d = uTurn * position, shown = uShown[int(which)];
        bool isFigure = when < 0.0;
        vSide = side;
        vLight = shown.z * (isFigure ? shown.y * 0.2 : 0.38 * smoothstep(when, when + 0.02, shown.x)) * outAt(d) * uNight;
        gl_Position = onSky(d + normalize(cross(d, uTurn * along)) * side * uPixel * 1.6);
      }`, /* glsl */`
      varying float vSide, vLight;
      void main() { gl_FragColor = vec4(vec3(0.72, 0.82, 1.0) * vLight * (1.0 - smoothstep(0.2, 1.0, abs(vSide))), 1.0); }`));
    for (const o of [points, lines]) { o.frustumCulled = false; o.renderOrder = -0.5; this.group.add(o); }
    const size = new THREE.Vector2();
    lines.onBeforeRender = points.onBeforeRender = (renderer, _scene, camera) => {
      this.uniforms.uTall.value = renderer.getDrawingBufferSize(size).y;
      this.uniforms.uPixel.value = 2 / (camera.projectionMatrix.elements[5] * size.y);
    };
    // Nothing to draw till one's been stared at.
    lines.visible = false;
    this.showLines = shown => { lines.visible = shown; };
  }
  private showLines: (shown: boolean) => void;

  private starShapes(): THREE.BufferGeometry {
    const all = [...PLACED.flatMap((p, which) => p.stars.map((s, i) => ({ ...s, which, warm: p.id === 'lantern' && i === 0 ? 0.7 : 0 }))), ...fieldStars().map(s => ({ ...s, which: -1 }))];
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(all.flatMap(s => s.at), 3));
    for (const key of ['bright', 'warm', 'which'] as const) geo.setAttribute(key, new THREE.Float32BufferAttribute(all.map(s => s[key]), 1));
    return geo;
  }

  // Ribbons, two corners to each point. `when` is when a line's drawn, and -1 in a figure.
  private lineShapes(): THREE.BufferGeometry {
    const position: number[] = [], along: number[] = [], side: number[] = [], when: number[] = [], whose: number[] = [], index: number[] = [];
    const add = (points: readonly Vec[], which: number, at: (t: number) => number) => points.forEach((p, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], n = side.length;
      for (const s of [-1, 1]) {
        position.push(...p); along.push(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        side.push(s); when.push(at(i / (points.length - 1))); whose.push(which);
      }
      if (i) index.push(n - 2, n - 1, n, n, n - 1, n + 1);
    });
    PLACED.forEach((p, which) => {
      for (const l of p.lines) add(l.points, which, t => (l.from + (l.to - l.from) * t) * 0.98); // so that the last is whole by the end
      for (const f of p.figure) add(f, which, () => -1);
    });
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3)).setAttribute('along', new THREE.Float32BufferAttribute(along, 3));
    geo.setAttribute('side', new THREE.Float32BufferAttribute(side, 1)).setAttribute('when', new THREE.Float32BufferAttribute(when, 1)).setAttribute('which', new THREE.Float32BufferAttribute(whose, 1));
    return geo.setIndex(index);
  }

  /** `out` is whether the stars are, for joining up those stared at. */
  update(dt: number, camera: THREE.Camera, hour: number, daysTraveled: number, night: number, out: boolean) {
    this.group.visible = night > 0;
    const now = axes(turned(hour, daysTraveled)), [x, y, z] = now;
    this.uniforms.uTurn.value.set(x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]);
    this.gaze.update(dt, camera.getWorldDirection(this.look).toArray(), now, out);
    this.gaze.shown.forEach((s, i) => this.uniforms.uShown.value[i].set(s.lines, s.figure, s.plain));
    this.showLines(this.gaze.shown.some(s => s.plain > 0));
  }
}
