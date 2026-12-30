// Sky, sun, fog and the two terrain materials.

import * as THREE from 'three';
import { randomFrom } from './landmarks';
import { SUNRISE, SUNSET } from '../playerStats';
import type { SkyState } from './weatherFx';
import { moonAt } from './heavens';
import { Stars } from './stars';
import { FULL, HOLDS, type IceMark } from './thinIce';
import { HEIGHTS, PALETTES, type Colours, type Twilight } from './twilight';

const NOISE_GLSL = /* glsl */`
  float hash21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x),
               mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
  }
  // Two rotated octaves, which hides the square grid of plain value noise.
  float grain(vec2 p) { return vnoise(mat2(0.8, 0.6, -0.6, 0.8) * p) * 0.6 + vnoise(mat2(0.28, 0.96, -0.96, 0.28) * p * 2.17) * 0.4; }
  // 1 where noise at this coordinate is well resolved, 0 where it would alias.
  float resolved(vec2 p) { vec2 w = fwidth(p); return 1.0 - smoothstep(0.25, 0.8, max(w.x, w.y)); }`;

// The same, looked up in a texture of random numbers rather than worked out.
// Far cheaper, for the ground, which uses a lot of it over most of the screen.
const NOISE_SIZE = 256;
const noiseTexture = (() => {
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4), random = randomFrom('noise texture');
  for (let i = 0; i < data.length; i++) data[i] = random() * 256;
  const texture = new THREE.DataTexture(data, NOISE_SIZE, NOISE_SIZE);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
})();
const TEXTURE_NOISE_GLSL = /* glsl */`
  uniform sampler2D uNoise;
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return texture2D(uNoise, (i + f + 0.5) / ${NOISE_SIZE}.0).r;
  }
  vec4 random4(ivec2 cell) { return texelFetch(uNoise, cell & ${NOISE_SIZE - 1}, 0); }
  ${NOISE_GLSL.slice(NOISE_GLSL.indexOf('// Two rotated octaves'))}`;

// For water. Its squares repeat every WATER_REPEATS, as the texture's do, so that
// it can be measured from anywhere (Pattern, below).
const WATER_REPEATS = 1024;
const WATER_NOISE_GLSL = NOISE_GLSL.replace('{ vec3 q', `{ p = mod(p, ${WATER_REPEATS}.0); vec3 q`);

// The ground's and water's patterns belong to places in the world, but far from its
// middle the graphics card can't tell one place from the next (its numbers are only
// good to 12 cm at 1,500 km). So it's given places measured from a spot near you,
// `home`, and for each pattern how far through its squares `home` is, worked out
// here in full. As patterns repeat after so many squares, that's never a big number;
// and as home moves with you, both change together and nothing on the ground does.
const MOST_SHIFTS = 32;
export class Pattern {
  grid = 16; // home keeps to this many metres
  readonly home = new THREE.Vector2();
  private turns: number[][] = [];
  readonly uniforms = {
    uEye: { value: new THREE.Vector2() },  // you, from home
    uShift: { value: Array.from({ length: MOST_SHIFTS }, () => new THREE.Vector2()) },
    uRoadCorner: { value: new THREE.Vector2() }, // the road map's, from home
    uStreaks: { value: new THREE.Vector4() },    // home, from where each of the two layers of white water is measured
  };
  private layers = [0, 1].map(() => ({ x: NaN, z: NaN, turn: NaN }));

  constructor(private repeats: number) {}

  // How far `home` is through a pattern, in GLSL. The pattern's own (x, y) are
  // a x + b z and c x + d z, for x and z in metres.
  shift(a: number, b = 0, c = 0, d = a): string {
    let i = this.turns.findIndex(t => t[0] === a && t[1] === b && t[2] === c && t[3] === d);
    if (i < 0) {
      i = this.turns.push([a, b, c, d]) - 1;
      if (i >= MOST_SHIFTS) throw new Error('too many patterns: raise MOST_SHIFTS');
      this.place(i); // now, as a material is only written as it's first drawn, after measureFrom
    }
    return `uShift[${i}]`;
  }

  // The GLSL for vnoise and grain, `x` squares to the metre (and `z` the other
  // way), at `at`, metres from home; `more` is added to the place in squares.
  noise(x: number, more = 0, z = x) { return `vnoise(at * vec2(${glsl(x)}, ${glsl(z)}) + ${this.shift(x, 0, 0, z)} + ${glsl(more)})`; }
  grain(x: number, more = 0) {
    const octave = (c: number, s: number, k: number) =>
      `vnoise(mat2(${glsl(c)}, ${glsl(s)}, ${glsl(-s)}, ${glsl(c)}) * (at * ${glsl(x)} + ${glsl(more)}) * ${glsl(k)} + ${this.shift(c * k * x, -s * k * x, s * k * x, c * k * x)})`;
    return `(${octave(0.8, 0.6, 1)} * 0.6 + ${octave(0.28, 0.96, 2.17)} * 0.4)`;
  }

  private place(i: number) {
    const [a, b, c, d] = this.turns[i], { x, y: z } = this.home;
    this.uniforms.uShift.value[i].set((a * x + b * z) % this.repeats, (c * x + d * z) % this.repeats);
  }

  // Measures from a spot near (x, z), where the camera is, in metres.
  measureFrom(x: number, z: number, time: number) {
    const { home, uniforms: { uEye, uRoadCorner, uStreaks } } = this;
    const hx = Math.round(x / this.grid) * this.grid, hz = Math.round(z / this.grid) * this.grid;
    if (hx !== home.x || hz !== home.y) {
      home.set(hx, hz);
      this.turns.forEach((_, i) => this.place(i));
    }
    uEye.value.set(x - hx, z - hz);
    const area = roadMapUniforms.uRoadArea.value;
    uRoadCorner.value.set(area.x - hx, area.y - hz);
    // White water is drawn out along the current, which bends, so it can't be laid
    // out from far off. Each layer starts afresh from where you are whenever it has
    // faded right out, which it does by turns (createWaterMaterial).
    this.layers.forEach((layer, i) => {
      const turn = Math.floor(time / RIPPLES_LAST + i * 0.5);
      if (turn !== layer.turn || Math.hypot(layer.x - x, layer.z - z) > 1000) Object.assign(layer, { x: hx, z: hz, turn });
    });
    const [a, b] = this.layers;
    uStreaks.value.set(hx - a.x, hz - a.z, hx - b.x, hz - b.z);
  }
}
const RIPPLES_LAST = 1.5; // seconds
const glsl = (n: number) => Number.isInteger(n) ? n.toFixed(1) : `${n}`;
const PATTERN_GLSL = /* glsl */`uniform vec2 uEye, uShift[${MOST_SHIFTS}], uRoadCorner; uniform vec4 uStreaks;`;
export const groundPattern = new Pattern(NOISE_SIZE), waterPattern = new Pattern(WATER_REPEATS);
// Before anything's drawn, from where the camera is.
export function measureFrom(camera: THREE.Camera) {
  const at = camera.matrixWorld.elements;
  for (const p of [groundPattern, waterPattern]) p.measureFrom(at[12], at[14], uniforms.uTime.value);
  measureAir(at[12], at[13], at[14], uniforms.uTime.value);
  for (const map of Object.values(castMaps)) map.measure(at[12], at[14]);
  measureIce(at[12], at[14]);
}
// The ice on the lakes (thinIce.ts): how thick it is where it's sound, in cm, and the
// holes and cracks in it near you, which are measured from the camera like everything else.
export const iceLook: { sound: number; marks: IceMark[] } = { sound: FULL, marks: [] };
const MOST_MARKS = 16;
export const iceUniforms = {
  uSoundIce: { value: FULL },
  uMarks: { value: Array.from({ length: MOST_MARKS }, () => new THREE.Vector4()) },
  uMarkTurns: { value: new Array<number>(MOST_MARKS).fill(0) }, // each is turned its own way
};
export function measureIce(x: number, z: number) {
  iceUniforms.uSoundIce.value = iceLook.sound;
  iceUniforms.uMarks.value.forEach((v, i) => {
    const mark = iceLook.marks[i];
    if (!mark) { v.set(0, 0, 0, 0); return; }
    v.set(mark.x - x, mark.z - z, mark.hole, mark.cracks);
    iceUniforms.uMarkTurns.value[i] = Math.abs(mark.x * 7.31 + mark.z * 3.17) % 1;
  });
}
/** Where the light on the land comes from: the sun, or the moon at night. */
export const lightFrom = (): THREE.Vector3 => uniforms.uSunDir.value;

// The clouds, their shadows, the mist's thicker patches and the wind's gusts belong to
// places in the world too, but are only ever wanted as measured from you: so what the
// graphics card is given is how far through each of them you are, worked out here in full.
//
// The clouds are a flat layer CLOUD_HEIGHT up, in squares CLOUD_SIZE metres across, of four
// sizes at once. The sky draws them, and the land under them is shaded by the first three, by
// the same sums, so you're in the shade just when a cloud's before the sun.
const WIND = { x: 0.92, z: 0.38 }; // which way it blows, everywhere: as the grass bows and smoke drifts
const CLOUD_HEIGHT = 900, CLOUD_SIZE = CLOUD_HEIGHT / 1.3, CLOUD_SPEED = 6; // metres, and metres per second
const CLOUD_OCTAVES = [{ size: 1, by: 0 }, { size: 2.1, by: 7 }, { size: 4.3, by: 3 }, { size: 9.1, by: 0 }], PUFFS = [0.5, 0.27, 0.15, 0.08];
const CLOUD_SHADE = 0.7; // the most of the sun's light a cloud keeps off
const MIST_PATCHES = [170, 53], MIST_SPEED = 0.6; // metres across, and metres per second
const GUSTS = [[0.21, 0.09], [-0.05, 0.11]]; // as in createPlantMaterial, so that trees and grass bow together
const airUniforms = {
  uAirNoise: { value: noiseTexture },
  uClouds: { value: CLOUD_OCTAVES.map(() => new THREE.Vector2()) },
  uMistPatches: { value: MIST_PATCHES.map(() => new THREE.Vector2()) },
  uGust: { value: new THREE.Vector2() },
  uShade: { value: 0 },                   // how much of the sun a cloud keeps off the land
  uSlant: { value: new THREE.Vector2() }, // how far along the light goes for each metre it falls
  uMist: { value: new THREE.Vector3() },  // how thick it is, how far you are above its foot, and 1 for each metre up, both by MIST_DEPTH
};
export function measureAir(x: number, y: number, z: number, time: number) {
  const { uClouds, uMistPatches, uGust, uMist } = airUniforms, by = time * CLOUD_SPEED, creep = time * MIST_SPEED;
  CLOUD_OCTAVES.forEach((o, i) => uClouds.value[i].set(
    ((x - WIND.x * by) / CLOUD_SIZE * o.size + o.by) % NOISE_SIZE, ((z - WIND.z * by) / CLOUD_SIZE * o.size + o.by) % NOISE_SIZE));
  MIST_PATCHES.forEach((size, i) => uMistPatches.value[i].set(((x - WIND.x * creep) / size) % NOISE_SIZE, ((z - WIND.z * creep) / size) % NOISE_SIZE));
  uGust.value.fromArray(GUSTS.map(([a, b]) => (a * x + b * z) % (2 * Math.PI)));
  uMist.value.set(mist.amount * MIST_THICK, (y - mist.foot) / MIST_DEPTH, 1 / MIST_DEPTH);
  return airUniforms;
}
// Mist lying in low ground of a morning (mist.ts), 0 to 1, and the height it lies from, in metres.
// It thins to a third for each MIST_DEPTH up, so hills stand clear of it.
export const mist = { amount: 0, foot: 0 };
// How bright a rainbow is (rainbow.ts), 0 to 1, if the sun's out and low enough for one.
export const rainbow = { amount: 0, double: false };
// It rings the point across the sky from the sun: these are how far from there, in degrees, its
// violet and red edges are, and those of the fainter one now and then seen outside it, whose colours
// run the other way. Both are drawn rather wider than they are.
const BOW = { violet: 39.8, red: 42.6 }, OUTER_BOW = { violet: 53.3, red: 50 }, BOW_BRIGHT = 0.3, OUTER_BRIGHT = 0.18; // the outer's as a share of the other's
const MIST_DEPTH = 9, MIST_THICK = 0.012; // metres; and how much of the view each metre of it hides, at its foot

const AIR_NOISE_GLSL = /* glsl */`
  uniform sampler2D uAirNoise; uniform vec2 uClouds[4];
  float airNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return textureLod(uAirNoise, (i + f + 0.5) / ${NOISE_SIZE}.0, 0.0).r;
  }
  uniform float uCover;
  // Where the clouds' edges are: puffs over this are cloud.
  float cloudEdge() { return mix(0.72, 0.08, uCover); }`;
// The clouds as the sky has them, on a flat layer overhead, thinning towards the horizon.
// openSky is how little of it is cloud, looking along d.
const CLOUDS_GLSL = /* glsl */`${AIR_NOISE_GLSL}
  vec2 cloudsAlong(vec3 d) { return d.xz / (max(d.y, 0.0) + 0.14) * 1.3; }
  float puffsAt(vec2 p) { return ${CLOUD_OCTAVES.map((o, i) => `airNoise(p * ${glsl(o.size)} + uClouds[${i}]) * ${PUFFS[i]}`).join(' + ')}; }
  float cloudFrom(float puff, vec3 d) { float edge = cloudEdge(); return smoothstep(edge, edge + 0.28, puff) * smoothstep(0.0, 0.22, d.y); }
  float openSky(vec3 d) { return (1.0 - cloudFrom(puffsAt(cloudsAlong(d)), d)) * (1.0 - uCover * 0.6); }`;

const uniforms = {
  uTime:   { value: 0 },
  uHorizon: { value: new THREE.Color() }, // the horizon to either side of the sun
  uZenith:  { value: new THREE.Color() },
  uGlow:    { value: new THREE.Color() }, // the horizon below the sun, and its halo
  uAnti:    { value: new THREE.Color() }, // the horizon opposite the sun: the pink band at twilight
  uShadow:  { value: new THREE.Color() }, // the Earth's shadow, rising under the pink band after sunset
  uHalo:    { value: 0 },                 // how strongly the sun's halo shows
  uCloudLit:  { value: new THREE.Color() }, // clouds on the sun's side
  uCloudDark: { value: new THREE.Color() }, // and away from it
  uSunDir:  { value: new THREE.Vector3(0, 1, 0) }, // what lights the land: the sun, or the moon at night
  uSunTrue: { value: new THREE.Vector3(0, 1, 0) }, // where the sun really is, below the horizon too
  uSunColor:{ value: new THREE.Color() },
  uMoon:    { value: new THREE.Vector3(0, -1, 0) }, // where the moon's seen, which by day is nowhere
  uCover:  { value: 0 },
  uNight:   { value: 0 },
  uFogDensity: { value: 0 },
  // A river's current, metres per second: on the level, more per unit of fall
  // (metres per tile), the most, and your walking speed. Set by main.ts from current.ts.
  uCurrent: { value: new THREE.Vector4(1, 15, 10, 6) },
  uLenses:  { value: 0 },                 // 1 while you look through the Night Lenses
  uWash:    { value: 0 },                 // how far the day's warmth hides what's warm from them
};
export const currentUniform = uniforms.uCurrent.value;
export const lensesUniform = uniforms.uLenses;

// The world through the Night Lenses (artifacts.ts): by how warm things are, not
// by the light on them. The ground is dim and grey-blue, its colours barely
// telling; whatever's warm shines. `facing` is how squarely a face is turned to
// you, `far` how much of it distance hides.
const THERMAL_GLSL = /* glsl */`
  uniform float uLenses, uWash;
  vec3 thermalSky(float up) { return mix(vec3(0.020, 0.030, 0.052), vec3(0.004, 0.006, 0.014), smoothstep(0.0, 0.5, up)); }
  vec3 thermal(vec3 paint, float facing, float warmth, float far) {
    float pale = 0.75 + 0.5 * clamp(dot(paint, vec3(0.3, 0.6, 0.1)), 0.0, 1.0);
    vec3 ground = mix(vec3(0.010, 0.015, 0.030), vec3(0.050, 0.068, 0.105), facing) * pale;
    ground = mix(ground, mix(vec3(0.34, 0.17, 0.07), vec3(0.62, 0.38, 0.17), facing) * pale, uWash);
    vec3 heat = mix(vec3(0.42, 0.07, 0.015), vec3(1.5, 0.95, 0.42), facing * facing);
    return mix(mix(ground, thermalSky(0.0), far), heat, warmth * (1.0 - 0.6 * far) * (1.0 - 0.6 * uWash));
  }`;
// How warm a thing is, 0 to 1, in what addHorizonFog adds: put something else in its place for what's alive, or burning.
const COLD = 'float warmth = 0.0;';
export const warmed = (shader: { fragmentShader: string }, warmth: string) => { shader.fragmentShader = shader.fragmentShader.replace(COLD, `float warmth = ${warmth};`); };

// The old roads further off than their own meshes go, painted onto the ground
// (roadModels.ts draws the map): red how plain the road is, green how stony.
// uRoadArea is the map's corner (x, z) and size in metres, and how far from
// you, in metres, the meshes leave off and the map takes over.
export const roadMapUniforms = {
  uRoadMap: { value: (() => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; })() as THREE.Texture },
  uRoadArea: { value: new THREE.Vector4(0, 0, 1, 1e9) },
};
// The soft shadows of trees, boulders, animals and people on the ground round
// you (shade.ts draws the maps, one of what stays put and a smaller one of what
// moves): red what keeps the sun off, green what lies close under something.
// `at` is where you are in a map, from 0 to 1, and how much of it each metre is.
class CastMap {
  readonly map = { value: roadMapUniforms.uRoadMap.value }; // nothing, till there is one
  readonly at = { value: new THREE.Vector3(0.5, 0.5, 0) };
  private x = 0; private z = 0; private reach = Infinity; // metres
  show(map: THREE.Texture, x: number, z: number, reach: number) { this.map.value = map; Object.assign(this, { x, z, reach }); }
  // From where you are, in metres: worked out here in full, as the graphics card couldn't far out.
  measure(x: number, z: number) {
    const each = 0.5 / this.reach;
    return this.at.value.set((x - this.x) * each + 0.5, (z - this.z) * each + 0.5, each);
  }
}
export const castMaps = { still: new CastMap(), moving: new CastMap() };
const castUniforms = {
  uStillMap: castMaps.still.map, uStillAt: castMaps.still.at, uMovingMap: castMaps.moving.map, uMovingAt: castMaps.moving.at,
  uCastBy: { value: new THREE.Vector2(0, 0) }, // how dark each is
};
const CAST = { sun: 0.82, sky: 0.45 }; // the most of each kept off
const CAST_GLSL = /* glsl */`
  uniform sampler2D uStillMap, uMovingMap; uniform vec3 uStillAt, uMovingAt; uniform vec2 uCastBy;
  // How much of the sun's light, and of the sky's, is kept off a spot measured from you.
  vec2 castOn(vec2 from) {
    vec2 a = from * uStillAt.z + uStillAt.xy, b = from * uMovingAt.z + uMovingAt.xy;
    return uCastBy * max(texture2D(uStillMap, a).rg * (1.0 - smoothstep(0.75, 1.0, 2.0 * length(a - 0.5))),
      texture2D(uMovingMap, b).rg * (1.0 - smoothstep(0.75, 1.0, 2.0 * length(b - 0.5))));
  }`;
// Lets those shadows fall on a material that's been through addHorizonFog: looked up at each corner, for small things, or at every pixel.
function takeCast(shader: { uniforms: object; vertexShader: string; fragmentShader: string }, corners = false) {
  Object.assign(shader.uniforms, castUniforms);
  if (corners) shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nvarying vec2 vCast; ${CAST_GLSL}`)
    .replace('vSunlit = 1.0;', 'vSunlit = 1.0;\nvCast = castOn(vHaze.xz);');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${corners ? 'varying vec2 vCast;' : CAST_GLSL}`)
    .replace('#include <lights_lambert_fragment>', `#include <lights_lambert_fragment>\nvec2 keptOff = ${corners ? 'vCast' : 'castOn(vHaze.xz)'};`)
    .replace('directLight.color *= vSunlit;', 'directLight.color *= vSunlit * (1.0 - keptOff.x);')
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 1.0 - keptOff.y;');
}
// Snow lying in winter (snowfall.ts): 1 when it is, 0 when not. The ground
// takes it all over, but for steep rock and wherever its `snowless` attribute
// says; a geometry without one takes it everywhere.
export const snowUniform = { value: 0 };
const SNOW = 'vec3(0.70, 0.73, 0.77)';
// The broadleaved trees' leaves (foliage.ts): 0 green, 1 turned, 2 fallen.
export const leavesUniform = { value: 0 };
// How white the ground is with frost, 0 to 1 (foliage.ts `frostAt`).
export const frostUniform = { value: 0 };
const FROST = 'vec3(0.60, 0.65, 0.70)';
// What green ground and grass are multiplied by as they fade, by `faded`:
// halfway while the leaves are turned, and nearly all the way once they're down.
export const FADED = [1.75, 0.98, 0.8], FADES = 0.45; // for each step of leavesUniform

// A green leaf turned, kept as light or shaded as it was. The trees' greens
// (trees.ts) tell them apart: an oak's has the least red in it for its green,
// and a willow's the most of them. `own` is the tree's own luck, 0 to 1; `at`, where
// it is, as whole groves lean one way or the other.
const TURNED_GLSL = /* glsl */ `
  uniform float uLeaves;
  vec3 turnedLeaf(vec3 leaf, vec2 at, float own) {
    float kind = leaf.r / max(leaf.g, 0.001), light = dot(leaf, vec3(0.3, 0.6, 0.1));
    if (kind > 1.0) return leaf; // bark, in models that have it in with the leaves
    float grove = 0.5 + 0.5 * sin(at.x * 0.021 + 1.7 * sin(at.y * 0.013)) * cos(at.y * 0.023 + 1.3 * sin(at.x * 0.011));
    float t = smoothstep(0.1, 0.9, own * 0.6 + grove * 0.4);
    vec3 hue = kind < 0.58 ? mix(vec3(0.36, 0.018, 0.012), vec3(0.46, 0.15, 0.025), t) * light / 0.165
      : kind < 0.69 ? mix(vec3(0.70, 0.30, 0.02), vec3(0.76, 0.47, 0.05), t) * light / 0.318
      : kind < 0.76 ? mix(vec3(0.44, 0.30, 0.05), vec3(0.36, 0.33, 0.06), t) * light / 0.23
      : mix(vec3(0.46, 0.06, 0.015), vec3(0.58, 0.22, 0.03), t) * light / 0.24; // the yellower of the Brennoi's great oaks (brennoiProps.ts)
    return mix(leaf, hue, 0.55 + 0.45 * smoothstep(0.0, 0.2, own)); // a few lag behind
  }`;
// How snow settles on a model: on faces whose upward tilt (1 for level) is
// past `from`, fully by `full`, and hiding at most `most` of what's under it.
export interface SnowCap { from: number; full: number; most: number }

const glslColor = (hex: string) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };

// Passes the world normal to the fragment shader, with what it needs for its
// pattern. The normal is divided by the model scale because the terrain group is
// scaled non-uniformly. Where it is comes from vHaze (addHorizonFog), which is
// measured from the camera; never use a place in world metres (Pattern, above).
function addWorldVaryings(shader: { uniforms: object; vertexShader: string; fragmentShader: string }, noise: string, pattern: Pattern) {
  Object.assign(shader.uniforms, pattern.uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWNormal;')
    .replace('#include <project_vertex>', `#include <project_vertex>
      vWNormal = normalize(transpose(inverse(mat3(modelMatrix))) * normal); // turned as well as stretched, as a village's ground is`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vWNormal; ${PATTERN_GLSL}\n${noise}`);
}

// The clear sky's colour looking along d (a unit vector, y up): warm on the
// sun's side, hugging the horizon at sunset; at twilight a pink band opposite,
// over the blue-grey of the Earth's shadow rising; a halo round the sun. The
// sky, the haze over far country and reflections in water all use it, so they
// always match. Clouds and stars are the sky's own.
const SKY_GLSL = /* glsl */`
  uniform vec3 uHorizon, uZenith, uGlow, uAnti, uShadow, uSunTrue; uniform float uHalo;
  // 1 looking towards the sun, 0 away, whatever the height.
  float sunward(vec3 d) { return dot(normalize(d.xz + vec2(1e-4, 0.0)), normalize(uSunTrue.xz + vec2(1e-4, 0.0))) * 0.5 + 0.5; }
  vec3 skyAt(vec3 d) {
    float up = max(d.y, 0.0), toward = sunward(d), s = max(dot(d, uSunTrue), 0.0);
    vec3 h = mix(uAnti, uHorizon, smoothstep(0.05, 0.6, toward));
    h = mix(h, uGlow, pow(toward, 3.0));
    float shadowTop = clamp(-uSunTrue.y * 0.7, 0.0, 0.1);
    h = mix(h, uShadow, (1.0 - smoothstep(shadowTop * 0.4, shadowTop + 0.001, up)) * smoothstep(0.55, 0.9, 1.0 - toward));
    vec3 c = mix(h, uZenith, pow(up, mix(0.5, 0.3, toward * toward)));
    return c + uGlow * uHalo * (pow(s, 5.0) * 0.25 + pow(s, 40.0) * 0.5) * (1.0 - up * 0.5);
  }`;

// Three.js applies fog after tone mapping, which leaves distant terrain a
// different colour from the (tone-mapped) sky. Fade to the sky's own colour at
// the horizon that way first, so far hills go gold towards a low sun and
// violet away from it.
// Everything on the land goes through here, so this is also where mist hides
// it, and where clouds shade it from the sun (but not from fires or your
// lantern). Both change slowly enough over the land to be worked out only at
// each corner of a shape: how sunlit it is, and how patchy the mist.
const SUNLIT_CHUNK = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', '$&\ndirectLight.color *= vSunlit;');
export function addHorizonFog(shader: { uniforms: object; vertexShader: string; fragmentShader: string }) {
  Object.assign(shader.uniforms, uniforms, airUniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      varying vec3 vHaze; varying float vSunlit, vMist; uniform vec2 uMistPatches[2], uSlant; uniform vec3 uMist; uniform float uShade;
      ${AIR_NOISE_GLSL}`)
    .replace('#include <fog_vertex>', `#include <fog_vertex>
      vHaze = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;
      vSunlit = 1.0;
      if (uShade > 0.0) {
        vec2 over = (vHaze.xz - uSlant * vHaze.y) / ${glsl(CLOUD_SIZE)} + uSlant * 1.3; // where the light here came through the clouds
        float puff = 0.04 + ${CLOUD_OCTAVES.slice(0, 3).map((o, i) => `airNoise(over * ${glsl(o.size)} + uClouds[${i}]) * ${PUFFS[i]}`).join(' + ')};
        vSunlit = 1.0 - uShade * smoothstep(cloudEdge(), cloudEdge() + 0.13, puff); // sharper than the cloud looks, or thin ones would hardly show
      }
      vMist = 1.0;
      if (uMist.x > 0.0) vMist = 0.25 + 1.5 * smoothstep(0.2, 0.8, ${MIST_PATCHES.map((size, i) => `airNoise(vHaze.xz / ${glsl(size)} + uMistPatches[${i}]) * ${i ? 0.35 : 0.65}`).join(' + ')});`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vHaze; varying float vSunlit, vMist; uniform vec3 uMist;\n${SKY_GLSL}\n${THERMAL_GLSL}`)
    .replace('#include <lights_fragment_begin>', () => SUNLIT_CHUNK)
    .replace('#include <tonemapping_fragment>', `
      float fogAmount = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
      float farOff = fogAmount;
      if (uMist.x > 0.0) { // the mist between you and here, thinning with height all the way
        float from = max(uMist.y, -0.5), to = max(uMist.y + vHaze.y * uMist.z, -0.5), rise = to - from;
        float among = abs(rise) < 0.01 ? exp(-from) : (exp(-from) - exp(-to)) / rise;
        fogAmount = 1.0 - (1.0 - fogAmount) * exp(-uMist.x * vMist * among * length(vHaze));
      }
      gl_FragColor.rgb = mix(gl_FragColor.rgb, skyAt(normalize(vHaze)), fogAmount);
      if (uLenses > 0.5) { // which see through mist
        ${COLD}
        gl_FragColor.rgb = thermal(diffuseColor.rgb, abs(dot(normal, normalize(vViewPosition))), warmth, farOff);
      }
      #include <tonemapping_fragment>`)
    .replace('#include <fog_fragment>', '');
}

/** Puts a plain material through all that, for something `warmth` warm (0 to 1). */
export function outOfDoors<T extends THREE.Material>(mat: T, warmth = 0): T {
  mat.onBeforeCompile = shader => { addHorizonFog(shader); if (warmth) warmed(shader, glsl(warmth)); };
  mat.customProgramCacheKey = () => `plain-${warmth}`;
  return mat;
}

/** For what you hold (nearView.ts), which no haze reaches: only how the Night Lenses show it. */
export function inHand<T extends THREE.Material>(mat: T): T {
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uLenses: uniforms.uLenses, uWash: uniforms.uWash });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${THERMAL_GLSL}`)
      .replace('#include <tonemapping_fragment>', `
        if (uLenses > 0.5) gl_FragColor.rgb = thermal(diffuseColor.rgb, abs(dot(normal, normalize(vViewPosition))), 0.0, 0.0);
        #include <tonemapping_fragment>`);
  };
  mat.customProgramCacheKey = () => 'in hand';
  return mat;
}

// How much of the difference between a crown's lit and shaded sides is kept, 0 to 1.
const CROWN_CONTRAST = 0.35;
const LEAF_GLOW = 1.1; // how brightly a low sun shows through leaves, by what lands on them

// skylight scales the light reaching shaded faces. Landmarks are drawn on both
// sides and have a 'glow' attribute for parts that shine, mostly after dark.
// lifted: for trees, whose instances carry a `lift`, metres of extra bare
// trunk; everything above the model's base is raised by it, and the trunk
// (vertices with `bark` 1) thickened by `thicken` for each metre.
// rounded uses the shape's own normals instead of each facet's (trees.ts).
// snow is how snow settles on it in winter; without it, it never does.
// leaves: whether trees in it turn and shed their leaves (always, if it takes snow).
// shaded: whether the shadows of trees and the like fall on it (shade.ts): only for
// what lies flat on the ground, as anything taller would be darkened by its own.
export function createModelMaterial(skylight = 1, isLandmark = false, lifted = false, thicken = 0, rounded = false, snow: SnowCap | null = null, leaves = !!snow && (isLandmark || lifted), shaded = false): THREE.Material {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !rounded, side: isLandmark ? THREE.DoubleSide : THREE.FrontSide });
  mat.onBeforeCompile = shader => {
    addHorizonFog(shader);
    if (shaded) takeCast(shader);
    if (lifted) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float lift; attribute float bark; uniform float uTime, uWind; uniform vec2 uGust; varying float vLeaf;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
transformed.xz *= 1.0 + bark * lift * ${thicken.toFixed(3)};
transformed.y += lift * step(0.0, position.y);`)
        // Bowing in the same gusts as the grass, more the higher up, while the foliage stirs. Where it
        // stands is measured from you, and it's moved as you see it, so it's as fine far out as anywhere.
        .replace('#include <project_vertex>', `#include <project_vertex>
{
  vec2 stands = (vec4((modelViewMatrix * (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0))).xyz, 0.0) * viewMatrix).xz;
  float gust = 0.5 + 0.5 * sin(uTime * 1.6 - dot(stands, vec2(${GUSTS[0].join(', ')})) - uGust.x + 1.5 * sin(dot(stands, vec2(${GUSTS[1].join(', ')})) + uGust.y));
  float high = max(transformed.y, 0.0) * 0.1, own = dot(instanceColor, vec3(37.0, 61.0, 17.0)); // tens of metres; and its own luck
  float bow = high * high * (uWind * (0.35 + 0.65 * gust) * 0.7 + (0.04 + uWind * 0.1) * sin(uTime * 1.1 + own));
  float stir = (1.0 - bark) * min(high, 1.0) * (0.02 + uWind * 0.09);
  vec3 moved = vec3(${WIND.x}, 0.0, ${WIND.z}) * bow + stir * vec3(sin(uTime * 2.3 + position.y * 2.7 + own), 0.7 * sin(uTime * 2.9 + position.x * 1.9 + position.z * 2.3 + own), cos(uTime * 2.6 + position.x * 2.1 + own));
  mvPosition.xyz += mat3(viewMatrix) * moved;
  gl_Position = projectionMatrix * mvPosition;
}
vLeaf = (1.0 - bark)${leaves ? ' * (uLeaves > 1.5 ? 1.0 - turns : 1.0)' : ''}; // bare boughs aren't bark, but they aren't leaves either`);
      shader.uniforms.uWind = plantUniforms.uWind;
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLeaf;');
    }
    if (isLandmark) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow, vAlive;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vGlow = glow;
#ifdef USE_SKINNING
vAlive = 0.95; // only people have joints (peopleModels.ts)
#else
vAlive = 0.0;
#endif`);
      warmed(shader, 'max(vAlive, vGlow)');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vGlow, vAlive; uniform float uNight;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vGlow * mix(0.3, 0.75, uNight);');
    }
    // Trees in models are in leaf or bare by their SEASON (modelBuilder.ts); ordinary ones say which of them are leaves that turn (trees.ts `turns`).
    if (leaves) {
      shader.uniforms.uLeaves = leavesUniform;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute float ${isLandmark ? 'season' : 'turns'};${TURNED_GLSL}`);
      if (isLandmark) shader.vertexShader = shader.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
if (abs(season - (uLeaves > 1.5 ? 1.0 : 2.0)) < 0.5) transformed = vec3(0.0); // drawn to a point: not there`)
        .replace('#include <color_vertex>', `#include <color_vertex>
if (uLeaves == 1.0 && season == 1.0) {
  vec2 at = (modelMatrix * vec4(position, 1.0)).xz;
  vColor.rgb = turnedLeaf(vColor.rgb, at, 0.5 + 0.5 * sin(at.x * 0.31 + 2.0 * sin(at.y * 0.23)));
}`);
      else shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
if (uLeaves == 1.0 && turns > 0.5) {
  vec2 at = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
  // By its own green, before each tree's shade, which only makes it lighter or darker.
  vColor.rgb = turnedLeaf(color.rgb, at, fract(sin(dot(floor(at * 2.0), vec2(0.129898, 0.78233))) * 4375.85)) * dot(instanceColor, vec3(0.35, 0.5, 0.15));
}`);
    }
    // Snow keeps off what's under a roof (shelter.ts) and what shines.
    if (snow && isLandmark) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uSnow; attribute float sheltered; varying float vOpen; varying vec2 vTree;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vOpen = (1.0 - sheltered) * step(glow, 0.01) * step(season, 3.5);
vTree = vec2(step(0.5, season) * step(season, 3.5), normal.y); // as round as in trees.ts, not by its facets`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOpen; varying vec2 vTree;');
    }
    if (snow) {
      shader.uniforms.uSnow = snowUniform;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uSnow;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float snowed = uSnow * ${isLandmark ? 'vOpen * ' : ''}${snow.most.toFixed(3)} * smoothstep(${snow.from.toFixed(3)}, ${snow.full.toFixed(3)}, dot(normal, viewMatrix[1].xyz));
          ${isLandmark ? 'snowed = mix(snowed, uSnow * 0.9 * smoothstep(0.25, 0.75, vTree.y), vTree.x);' : ''}
          diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW}, snowed);`);
    }
    // Light and shade across a tree's crown are drawn in towards an even light,
    // or each looks painted with a gradient. Snow on it is lit as elsewhere.
    if (rounded) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0 && NUM_HEMI_LIGHTS > 0
{
  float contrast = ${snow ? `mix(${CROWN_CONTRAST.toFixed(2)}, 1.0, snowed)` : CROWN_CONTRAST.toFixed(2)};
  vec3 leaf = BRDF_Lambert(diffuseColor.rgb);
  reflectedLight.directDiffuse = mix(directionalLights[0].color * vSunlit * leaf * 0.4, reflectedLight.directDiffuse, contrast);${lifted ? `
  // Looking towards the sun, its light comes through the leaves, the more so the lower it is.
  float through = pow(max(dot(normalize(vHaze), uSunTrue), 0.0), 4.0) * smoothstep(-0.02, 0.06, uSunTrue.y) * mix(1.0, 0.3, smoothstep(0.15, 0.6, uSunTrue.y));
  reflectedLight.directDiffuse += directionalLights[0].color * vSunlit * leaf * vec3(1.15, 1.05, 0.6) * through * vLeaf * ${LEAF_GLOW}${snow ? ' * (1.0 - snowed)' : ''};` : ''}
  reflectedLight.indirectDiffuse = mix((hemisphereLights[0].skyColor + hemisphereLights[0].groundColor) * 0.5 * leaf, reflectedLight.indirectDiffuse, contrast);
}
#endif`);
    // Snow is lit as the ground's is, or in shade it would shine out from it.
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>',
      `#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= ${snow ? `mix(${skylight.toFixed(2)}, 1.0, snowed)` : skylight.toFixed(2)};`);
  };
  mat.customProgramCacheKey = () => `model-${skylight}-${isLandmark}-${lifted}-${thicken}-${rounded}-${snow ? `${snow.from}-${snow.full}-${snow.most}` : ''}-${leaves}-${shaded}`;
  return mat;
}

// Grass and other small plants (grass.ts), drawn as instances. They shrink away
// to nothing towards uReach metres, some sooner than others, and wherever
// something lies on the ground (uBare: x, z and radius); bow in the wind, in
// gusts you can see cross a meadow; and lean away from your feet.
export const MOST_BARE = 12;
export const PLANTS_THIN = 0.4; // the share of uReach at which the first of them are gone
export const plantUniforms = {
  uReach: { value: 100 },
  uWind:  { value: 0.15 },
  uHome:  { value: new THREE.Vector2() }, // a spot near you, in whole metres, that uFeet and uBare are measured from
  uFeet:  { value: new THREE.Vector3() },
  uBare: { value: Array.from({ length: MOST_BARE }, () => new THREE.Vector3()) },
};
export function createPlantMaterial(): THREE.Material {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = shader => {
    addHorizonFog(shader);
    takeCast(shader, true);
    Object.assign(shader.uniforms, plantUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uTime, uReach, uWind; uniform vec2 uHome; uniform vec3 uFeet, uBare[${MOST_BARE}];`)
      // Far from the world's middle these numbers are only good to a centimetre, so plants are
      // drawn from their own cell's corner, which only ever moves them (grass.ts), and compared
      // with what's near you from uHome. Both are in whole metres, so nothing's lost between them.
      .replace('#include <project_vertex>', `
        vec3 root = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec2 corner = modelMatrix[3].xz, here = root.xz + (corner - uHome), there = root.xz + corner;
        float edge = uReach * mix(${glsl(PLANTS_THIN)}, 1.0, instanceMatrix[0].w); // its luck (grass.ts), kept where a matrix has only a 0
        float grown = 1.0 - smoothstep(edge * 0.8, edge, distance(here, cameraPosition.xz - uHome));
        for (int i = 0; i < ${MOST_BARE}; i++) if (uBare[i].z > 0.0) grown *= smoothstep(uBare[i].z, uBare[i].z + 0.3, distance(here, uBare[i].xy));
        vec4 standing = vec4((instanceMatrix * vec4(transformed * grown, 1.0)).xyz, 1.0);
        float bend = max(0.0, standing.y - root.y);
        float gust = 0.5 + 0.5 * sin(uTime * 1.6 - dot(there, vec2(0.21, 0.09)) + 1.5 * sin(dot(there, vec2(-0.05, 0.11))));
        float flutter = sin(uTime * 5.0 + root.x * 3.1 + root.z * 4.7);
        standing.xz += vec2(0.85, 0.35) * bend * (uWind * (0.3 + gust) + flutter * (0.03 + uWind * 0.08));
        vec2 aside = here - uFeet.xz;
        float trodden = (1.0 - smoothstep(0.15, 0.65, length(aside))) * step(abs(root.y - uFeet.y), 1.0) * bend;
        standing.xz += normalize(aside + 0.001) * trodden * 0.8;
        standing.y -= trodden * 0.6;
        vec4 mvPosition = modelViewMatrix * standing;
        gl_Position = projectionMatrix * mvPosition;`);
    // Both sides of a leaf are lit from above, like the ground.
    shader.uniforms.uFrost = frostUniform;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFrost;')
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, ${FROST}, uFrost * 0.38);`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  return mat;
}

const BILLBOARD_FOG = /* glsl */`
  uniform float uFogDensity; varying float vDepth;
  float fogged() { return 1.0 - exp(-uFogDensity * uFogDensity * vDepth * vDepth); }`;

// The glow around a light, size metres across at night and lift metres above the
// ground, which it fades out towards. Never shrinks below a
// point you could pick out, so lights carry for miles after dark.
export function createHaloMaterial(color: string, size: number, lift: number): THREE.Material {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uColor: { value: new THREE.Color(color) }, uSize: { value: size }, uLift: { value: lift } },
    side: THREE.DoubleSide, // or it would vanish from a mirrored model
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      uniform float uSize, uNight, uLift; varying vec2 vAt; varying float vDepth, vClear;
      void main() {
        vAt = position.xy;
        vec4 p = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vDepth = -p.z;
        float radius = max(uSize * 0.5 * mix(0.45, 1.0, uNight), vDepth * 0.006 * uNight);
        vClear = 1.0 + position.y * radius / uLift; // 0 at ground level
        p.xy += position.xy * radius;
        p.xyz *= max(0.1, 1.0 - 1.5 / vDepth); // nearer you along your line of sight, clear of whatever is shining
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uNight, uTime; varying vec2 vAt; varying float vClear;
      ${BILLBOARD_FOG}
      void main() {
        float r = length(vAt), flicker = 0.93 + 0.07 * sin(uTime * 9.0) * sin(uTime * 5.3);
        float strength = pow(max(1.0 - r, 0.0), 2.5) * mix(0.12, 0.5, uNight) * flicker * (1.0 - fogged());
        strength *= smoothstep(0.0, 0.9, vClear);
        gl_FragColor = vec4(uColor * strength, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

// Puffs that rise 70 m, spreading and drifting downwind as they thin out.
// A hearth's are paler, thinner and smaller, for the haze over a village's
// fires seen from far off (scale the plume to rise less).
const PLUMES = { smoke: { tint: 0.07, thickness: 0.75, size: 1 }, steam: { tint: 1.9, thickness: 0.85, size: 1 }, hearth: { tint: 0.75, thickness: 0.55, size: 0.6 } };
export function createPlumeMaterial(kind: keyof typeof PLUMES): THREE.Material {
  const { tint, thickness, size } = PLUMES[kind];
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uTint: { value: tint }, uThickness: { value: thickness }, uSize: { value: size } },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      attribute float puff; uniform float uTime, uSize; varying vec2 vAt; varying float vAge, vPuff, vDepth;
      void main() {
        vAge = fract(puff + uTime * 0.035);
        vPuff = puff;
        vAt = position.xy;
        float spin = puff * 40.0;
        vec3 at = vec3((fract(puff * 7.31) - 0.5) * 9.0, 0.0, (fract(puff * 3.77) - 0.5) * 3.0) * (1.0 - vAge * 0.6);
        at += vec3(sin(spin + vAge * 5.0) * 3.0 * vAge, vAge * 64.0, cos(spin * 1.3 + vAge * 4.0) * 3.0 * vAge);
        vec4 p = modelViewMatrix * vec4(at, 1.0); // never by way of the world's own metres, too coarse far out
        p.xyz += mat3(viewMatrix) * vec3(0.85, 0.0, 0.35) * pow(vAge, 1.6) * 34.0 * uSize; // the wind blows the same way everywhere
        vDepth = -p.z;
        p.xy += position.xy * mix(2.2, 13.0, pow(vAge, 0.8)) * uSize;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uHorizon; uniform float uTint, uThickness; varying vec2 vAt; varying float vAge, vPuff;
      ${NOISE_GLSL}
      ${BILLBOARD_FOG}
      ${THERMAL_GLSL}
      void main() {
        float lumps = grain(vAt * 2.2 + vPuff * 50.0 + vAge * 2.0);
        float body = smoothstep(1.0, 0.25, length(vAt) + (lumps - 0.5) * 0.9);
        float alpha = body * uThickness * smoothstep(0.0, 0.05, vAge) * pow(1.0 - vAge, 0.8);
        if (alpha < 0.01) discard;
        vec3 c = uHorizon * uTint * (0.55 + 0.3 * vAt.y + lumps * 0.5); // lit from above
        gl_FragColor = vec4(uLenses > 0.5 ? thermal(vec3(0.2), 0.7, pow(1.0 - vAge, 3.0), fogged()) : mix(c, uHorizon, fogged()), alpha); // cooling as it rises
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// A waterfall and the brook that feeds it (waterfallShapes.ts): `run` is how far across it, -1 to 1, how many
// metres along, and how broken it is by falling, 0 to 1. When snow lies it hangs frozen.
export function createFallMaterial(): THREE.Material {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uSnow: snowUniform },
    transparent: true, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec3 run; varying vec3 vRun; varying float vDepth;
      void main() {
        vRun = run;
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vDepth = -p.z;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uHorizon, uZenith; uniform float uTime, uSnow; varying vec3 vRun;
      ${NOISE_GLSL}
      ${BILLBOARD_FOG}
      ${THERMAL_GLSL}
      void main() {
        float fell = vRun.z, along = vRun.y - uTime * mix(2.2, 6.5, step(0.001, fell)) * (1.0 - uSnow);
        // Threads of falling water, finer ones among broader, and tongues of it that come down together, breaking up as they go.
        float broad = grain(vec2(vRun.x * 5.0, along * 0.22)), fine = grain(vec2(vRun.x * 19.0 + 9.0, along * 0.45));
        float tongues = grain(vec2(vRun.x * 2.2 + 4.0 + 0.3 * broad, along * 0.36 - abs(vRun.x) * 0.5));
        float white = broad * 0.35 + fine * 0.35 + tongues * 0.3;
        float edge = smoothstep(1.0, mix(0.82, 0.6, fell), abs(vRun.x) + (fine * 0.5 + broad * 0.5 - 0.42) * mix(0.25, 1.3, fell));
        float alpha = edge * mix(mix(mix(0.8, 0.3, fell), 1.0, smoothstep(0.36, 0.56, white)), 0.97, uSnow);
        if (alpha < 0.02) discard;
        vec3 sky = mix(uHorizon, uZenith, 0.35), deep = mix(vec3(0.045, 0.11, 0.13), sky, 0.18);
        // Clear and dark in the brook, with a little white on it; bright once it's broken.
        float foam = smoothstep(mix(0.58, 0.36, smoothstep(0.0, 0.35, fell)), mix(0.78, 0.6, smoothstep(0.0, 0.35, fell)), white);
        vec3 c = mix(mix(mix(deep, sky * 0.42, fell), mix(sky, vec3(dot(sky, vec3(0.333))), 0.5) * 1.25, foam), sky * vec3(0.8, 0.95, 1.05) * mix(0.75, 1.1, white), uSnow);
        gl_FragColor = vec4(uLenses > 0.5 ? thermal(vec3(0.2), 0.7, 0.0, fogged()) : mix(c, uHorizon, fogged()), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// The pool it churns up, spreading from where it lands: `run` is metres from there, right and out, and the share of
// the way to the edge. None once it's frozen.
export function createChurnMaterial(): THREE.Material {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uSnow: snowUniform },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
    vertexShader: /* glsl */`
      attribute vec3 run; varying vec3 vRun; varying float vDepth;
      void main() {
        vRun = run;
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vDepth = -p.z;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uHorizon, uZenith; uniform float uTime, uSnow; varying vec3 vRun;
      ${NOISE_GLSL}
      ${BILLBOARD_FOG}
      ${THERMAL_GLSL}
      void main() {
        // Two layers borne outwards by turns, so that it never smears.
        vec2 way = vRun.xy / max(length(vRun.xy), 0.01);
        float a = fract(uTime * 0.45), b = fract(uTime * 0.45 + 0.5);
        vec2 pa = vRun.xy - way * a * 2.4, pb = vRun.xy - way * b * 2.4 + 31.0;
        float churn = mix(grain(pb * 1.1) * 0.6 + grain(pb * 3.1) * 0.4, grain(pa * 1.1) * 0.6 + grain(pa * 3.1) * 0.4, 1.0 - abs(2.0 * a - 1.0));
        float alpha = smoothstep(0.0, 0.16, churn - mix(0.05, 0.62, pow(vRun.z, 0.75))) * smoothstep(1.0, 0.75, vRun.z) * mix(0.95, 0.5, vRun.z) * (1.0 - uSnow);
        if (alpha < 0.02) discard;
        vec3 sky = mix(uHorizon, uZenith, 0.35);
        gl_FragColor = vec4(uLenses > 0.5 ? thermal(vec3(0.2), 0.7, 0.0, fogged()) : mix(sky * mix(0.8, 1.1, churn), uHorizon, fogged()), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// The spray where it lands, puffs drifting up from there. None once it's frozen.
export function createSprayMaterial(): THREE.Material {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uSnow: snowUniform },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      attribute float puff; uniform float uTime; varying vec2 vAt; varying float vAge, vPuff, vDepth;
      void main() {
        vAge = fract(puff * 7.31 + uTime * 0.16);
        vPuff = puff;
        vAt = position.xy;
        float a = puff * 40.0, out_ = 0.6 + vAge * (2.5 + 3.0 * fract(puff * 3.77));
        vec4 p = modelViewMatrix * vec4(cos(a) * out_ * 1.4, 0.3 + 4.5 * vAge * (1.4 - vAge) * (0.5 + fract(puff * 5.3)), sin(a) * out_, 1.0);
        vDepth = -p.z;
        p.xy += position.xy * mix(0.7, 3.0, vAge);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uHorizon; uniform float uSnow; varying vec2 vAt; varying float vAge, vPuff;
      ${NOISE_GLSL}
      ${BILLBOARD_FOG}
      ${THERMAL_GLSL}
      void main() {
        float body = smoothstep(1.0, 0.1, length(vAt) + (grain(vAt * 2.0 + vPuff * 50.0) - 0.5) * 0.7);
        float alpha = body * 0.34 * smoothstep(0.0, 0.12, vAge) * (1.0 - vAge) * (1.0 - uSnow);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uLenses > 0.5 ? thermal(vec3(0.2), 0.7, 0.0, fogged()) : uHorizon * 1.05, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function createGroundMaterial(): THREE.Material {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), on = groundPattern;
  mat.onBeforeCompile = shader => {
    addWorldVaryings(shader, TEXTURE_NOISE_GLSL, on);
    addHorizonFog(shader);
    takeCast(shader);
    shader.uniforms.uNoise = { value: noiseTexture };
    Object.assign(shader.uniforms, roadMapUniforms, { uSnow: snowUniform, uLeaves: leavesUniform, uFrost: frostUniform });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float snowless; varying float vSnowless;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSnowless = snowless;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `
      uniform sampler2D uRoadMap; uniform vec4 uRoadArea; uniform float uSnow, uLeaves, uFrost; varying float vSnowless;
      // Scattered pebbles, about one to a square of the grid at most: x is how
      // much of one is here, y its shade, z how near its edge.
      vec3 pebbles(vec2 p, float share) {
        vec2 cell = floor(p), f = fract(p) - 0.5;
        vec4 a = random4(ivec2(cell)), b = random4(ivec2(cell) + ivec2(97, 41));
        float luck = a.x, turn = a.y * 6.283, size = mix(0.13, 0.3, a.z);
        f -= (b.xy - 0.5) * (0.9 - size * 2.0);
        f = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * f;
        float d = (length(f * vec2(1.0, 1.35)) + 0.25 * max(abs(f.x + f.y * 0.5), abs(f.y))) / size; // roundish, with corners
        return vec3(step(luck, share) * (1.0 - smoothstep(0.85, 1.0, d)), b.z, d);
      }
      void main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 at = vHaze.xz + uEye; // metres from home
      // What sort of ground this is, from its colour: green with grass, white
      // with snow, or else bare.
      vec3 base = diffuseColor.rgb;
      float green = smoothstep(0.0, 0.35, (base.g - base.r) / max(base.g, 0.001));
      float snowy = smoothstep(0.3, 0.5, base.b);
      float luma = dot(base, vec3(0.3, 0.6, 0.1));
      // Grassland runs from dry and yellowish to damp and mossy.
      float damp = ${on.noise(0.045, 9)} * 0.65 + ${on.grain(0.23, 40)} * 0.35;
      diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(1.28, 1.07, 0.85), vec3(0.86, 0.93, 0.74), smoothstep(0.3, 0.7, damp)), green);
      // Fading in the fall, as the grass on it does (grass.ts).
      diffuseColor.rgb *= mix(vec3(1.0), vec3(${FADED.map(v => v.toFixed(2)).join(', ')}), green * uLeaves * ${FADES.toFixed(2)});
      // Worn patches of bare earth, ragged at the edges.
      float worn = ${on.noise(0.13, 70)} * 0.55 + ${on.grain(0.6)} * 0.3 + ${on.noise(3.1)} * 0.15 * resolved(at * 3.1);
      float earth = smoothstep(0.6, 0.7, worn) * green * (1.0 - snowy);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.35, 0.92, 0.5) * luma, earth * 0.7);
      // Pebbles, thickest on bare ground.
      float stony = (1.0 - snowy) * mix(0.3, mix(0.03, 0.45, earth), green) * smoothstep(0.25, 0.6, ${on.noise(0.21, 5)});
      float seen = resolved(at * 5.0);
      if (seen > 0.0) {
        for (int i = 0; i < 2; i++) {
          vec3 s = pebbles(i == 0 ? at * 2.6 + ${on.shift(2.6)} : at * 6.5 + ${on.shift(6.5)} + 50.0, stony);
          vec3 stone = vec3(1.1, 1.0, 0.82) * mix(0.09, 0.27, s.y) * (1.1 - 0.45 * s.z * s.z);
          diffuseColor.rgb = mix(diffuseColor.rgb, stone, s.x * seen);
        }
      }
      // Bare rock on steep slopes, with a ragged edge.
      float ragged = ${on.noise(0.15)} * 0.12 + ${on.noise(0.9)} * 0.06;
      float rock = smoothstep(0.80, 0.68, normalize(vWNormal).y + ragged - 0.09);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.145, 0.13), rock * 0.85);
      // Under a roof (4, from village.ts), what grass there was has died back.
      diffuseColor.rgb = mix(diffuseColor.rgb, ${glslColor('#75654c')}, uSnow * smoothstep(1.02, 1.3, vSnowless) * 0.8);
      // Snow lying in winter, ragged where it gives out, and frost where snow would lie, thicker in patches.
      float holds = (1.0 - rock) * smoothstep(0.75, 0.45, vSnowless + (${on.noise(0.7)} - 0.5) * 0.4 * step(0.001, vSnowless));
      diffuseColor.rgb = mix(diffuseColor.rgb, ${FROST}, uFrost * holds * mix(0.1, 0.5, ${on.noise(0.3)}));
      float snowed = uSnow * holds;
      diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW}, snowed);
      // The old roads, beyond where their own meshes are drawn, fading out
      // towards the edge of the circle painted.
      vec2 roadUV = (at - uRoadCorner) / uRoadArea.z;
      vec2 road = texture2D(uRoadMap, roadUV).rg;
      float roadShows = road.r * smoothstep(uRoadArea.w, uRoadArea.w * 1.1, length(vHaze.xz))
        * smoothstep(1.0, 0.85, 2.0 * length(roadUV - 0.5));
      // Paler than the bed close to, as worn tracks look from afar.
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(${glslColor('#a69c84')}, ${glslColor('#99958a')}, road.g * 0.7), roadShows * mix(0.9, 0.35, snowed));
      // Brightness detail at several scales; the finest fade out before they shimmer.
      float detail = (${on.noise(0.02)} - 0.5) * 0.30 + (${on.grain(0.2)} - 0.5) * 0.35;
      detail += (${on.grain(1.7)} - 0.5) * 0.45 * resolved(at * 3.6);
      detail += (${on.grain(11)} - 0.5) * 0.6 * resolved(at * 24.0);
      diffuseColor.rgb *= 1.0 + detail * mix(1.0, 0.4, snowed);`);
  };
  return mat;
}

// Water, and in winter the ice on it, where `ice` (snowfall.ts `iceAt`) is over 0;
// without that, it never freezes. Its second number, if it has one, is how thin
// the ice is there (thinIce.ts `thinnessAt`).
export function createWaterMaterial(): THREE.Material {
  const mat = new THREE.MeshPhongMaterial({
    color: '#1d4f6e', specular: '#8899aa', shininess: 120, transparent: true, opacity: 0.86,
  });
  const on = waterPattern;
  mat.onBeforeCompile = shader => {
    addWorldVaryings(shader, WATER_NOISE_GLSL, on);
    addHorizonFog(shader);
    Object.assign(shader.uniforms, iceUniforms, { uSnow: snowUniform });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 flow; varying vec3 vFlow; attribute vec2 ice; varying vec2 vIce;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvFlow = flow; vIce = ice;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime, uSnow, uSoundIce, uMarkTurns[${MOST_MARKS}]; uniform vec4 uCurrent, uMarks[${MOST_MARKS}]; varying vec3 vFlow; varying vec2 vIce;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 at = vHaze.xz + uEye; // metres from home
        vec2 q = at * 0.6; float e = 0.15;
        // A river carries its ripples downstream. Each of two layers drifts
        // for a while then starts over, and they take turns, so the pattern
        // moves without ever smearing out.
        float runs = min(uCurrent.z, uCurrent.x + uCurrent.y * vFlow.z);
        vec2 drift = vFlow.xy * runs * 0.6;
        float rough = clamp(length(vFlow.xy), 0.0, 1.0) * smoothstep(0.6, 1.3, runs / uCurrent.w)
          * (1.0 - smoothstep(500.0, 1000.0, length(vHaze))); // fading off before the coarse patches, which have none
        float ph0 = fract(uTime / ${glsl(RIPPLES_LAST)}), ph1 = fract(uTime / ${glsl(RIPPLES_LAST)} + 0.5), w0 = 1.0 - abs(2.0 * ph0 - 1.0);
        vec2 qa = q - drift * (ph0 - 0.5) * 1.5, qb = q - drift * (ph1 - 0.5) * 1.5 + 17.0;
        #define RIPPLE(p) (vnoise((p) + ${on.shift(0.6)} + uTime * vec2(0.5, 0.3)) + 0.6 * vnoise((p) * 2.3 + ${on.shift(0.6 * 2.3)} - uTime * vec2(0.6, 0.8)))
        float ra = RIPPLE(qa), rb = RIPPLE(qb);
        vec2 slope = mix(vec2(RIPPLE(qb + vec2(e, 0.0)) - rb, RIPPLE(qb + vec2(0.0, e)) - rb),
                         vec2(RIPPLE(qa + vec2(e, 0.0)) - ra, RIPPLE(qa + vec2(0.0, e)) - ra), w0) / e;
        slope *= 0.16 * (1.0 + 1.8 * rough) * resolved(q * 2.3);
        vec3 wN = normalize(vec3(-slope.x, 1.0, -slope.y));
        // Where it runs fast, thin streaks of white water drawn out along the current.
        vec2 way = length(vFlow.xy) > 0.001 ? normalize(vFlow.xy) : vec2(1.0, 0.0);
        mat2 toFlow = mat2(way.x, -way.y, way.y, way.x); // (along, across)
        vec2 sa = toFlow * (qa + uStreaks.xy * 0.6) * vec2(0.7, 5.0), sb = toFlow * (qb + uStreaks.zw * 0.6) * vec2(0.7, 5.0);
        float churn = mix(vnoise(sb + 3.0) * 0.7 + vnoise(sb * 2.3) * 0.3, vnoise(sa + 3.0) * 0.7 + vnoise(sa * 2.3) * 0.3, w0);
        float foam = rough * smoothstep(0.72, 0.9, churn) * resolved(sa);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.84, 0.86), foam * 0.6);
        diffuseColor.a = mix(diffuseColor.a, 1.0, foam * 0.6);
        // Ice, bare and dark in patches where the wind has swept it, with pale
        // cracks across it, and snow drifted over the rest. Where it's too thin
        // to walk on it's black, with the water showing through, and no snow.
        float frozen = uSnow * smoothstep(0.0, 0.015, vIce.x), drifted = 0.0, thin = 0.0, fresh = 0.0;
        if (frozen > 0.0) {
          thin = 1.0 - smoothstep(${glsl(HOLDS.crouched)}, ${glsl(HOLDS.running)}, uSoundIce * (1.0 - vIce.y));
          // Holes in it, their edges jagged, and the cracks running out from them.
          for (int i = 0; i < ${MOST_MARKS}; i++) {
            vec4 mark = uMarks[i];
            vec2 from = vHaze.xz - mark.xy;
            float off = length(from);
            if (off >= max(mark.z * 1.15, mark.w) || off < 0.001) continue;
            float turn = atan(from.y, from.x) / 6.2831853 + 0.5 + uMarkTurns[i];
            float jag = abs(fract(turn * 5.0) - 0.5) + abs(fract(turn * 8.0 + 0.3) - 0.5); // 0 to 1; whole numbers, to meet where it comes round
            if (off < mark.z * (0.85 + 0.3 * jag)) { frozen = 0.0; continue; }
            float bend = 0.10 * sin(off * 2.3 + uMarkTurns[i] * 40.0) + 0.05 * sin(off * 6.1);
            float ray = abs(fract(turn * 7.0 + bend) - 0.5) / 7.0 * 6.2831853 * off; // metres from the nearest
            float ring = abs(off - mark.w * (0.42 + 0.16 * jag));
            fresh = max(fresh, (1.0 - smoothstep(0.012, 0.035, min(ray, ring))) * (1.0 - smoothstep(0.6, 1.0, off / max(mark.w, 0.001))));
          }
        }
        if (frozen > 0.0) {
          float lie = ${on.noise(0.035, 11)} * 0.6 + ${on.noise(0.09, 5, 0.2)} * 0.28 + ${on.noise(0.5, 0, 1.1)} * 0.12;
          drifted = smoothstep(0.42, 0.56, lie) * 0.92 * (1.0 - smoothstep(0.0, 0.5, thin));
          vec3 opened = mix(vec3(0.62, 0.70, 0.74), vec3(0.07, 0.13, 0.17), drifted); // new cracks: pale in bare ice, dark through snow
          drifted *= 1.0 - fresh;
          // It's cracked into plates some 9 m across: how near the edge between the two nearest middles.
          vec2 bent = at / 9.0 + ${on.shift(1 / 9)} + 0.12 * vec2(${on.noise(0.5)}, ${on.noise(0.5, 40)}), first = vec2(9.0), second = vec2(9.0);
          for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
            vec2 cell = floor(bent) + vec2(float(i), float(j)), to = cell + vec2(hash21(cell), hash21(mod(cell, ${WATER_REPEATS}.0) + 57.3)) - bent;
            if (dot(to, to) < dot(first, first)) { second = first; first = to; } else if (dot(to, to) < dot(second, second)) second = to;
          }
          float crack = 1.0 - smoothstep(0.002, 0.012, dot(0.5 * (first + second), normalize(second - first)));
          crack *= smoothstep(0.3, 0.55, ${on.noise(0.13, 70)}); // closed up here and there
          vec3 sheet = mix(vec3(0.17, 0.27, 0.33), vec3(0.34, 0.45, 0.50), ${on.noise(0.07, 30)});
          sheet = mix(sheet, vec3(0.03, 0.06, 0.08), thin * 0.9);
          // Feathers of frost and frozen bubbles, or you'd take it for open water.
          float frost = smoothstep(0.45, 0.8, ${on.grain(0.8, 20)}) * 0.3 + smoothstep(0.66, 0.84, ${on.grain(9.7)}) * 0.45 * resolved(at * 14.0);
          sheet = mix(sheet, vec3(0.45, 0.52, 0.56), thin * frost);
          sheet = mix(sheet, vec3(0.62, 0.70, 0.74), crack * 0.6 * (1.0 - 0.8 * thin) * resolved(at * 1.2));
          sheet = mix(sheet, opened, fresh * 0.9);
          sheet = mix(sheet, ${SNOW}, drifted) * (1.0 + (${on.noise(1.9)} - 0.5) * 0.12 * resolved(at * 1.9));
          diffuseColor = mix(diffuseColor, vec4(sheet, 1.0), frozen);
          wN = normalize(mix(wN, vec3(0.0, 1.0, 0.0), frozen));
        }
        normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);`)
      .replace('#include <opaque_fragment>', `
        vec3 toEye = -normalize(vHaze);
        float fresnel = 0.04 + 0.96 * pow(1.0 - max(dot(toEye, wN), 0.0), 5.0);
        vec3 refl = reflect(-toEye, wN);
        fresnel *= 0.75; // rough water never mirrors fully, even edge-on
        fresnel *= mix(1.0, 0.45 * (1.0 - drifted), frozen); // nor does ice, and snow not at all
        outgoingLight = mix(outgoingLight, skyAt(normalize(vec3(refl.x, max(refl.y, 0.0), refl.z))), fresnel); // the sunset in the water
        diffuseColor.a = mix(diffuseColor.a, 1.0, fresnel);
        #include <opaque_fragment>`);
  };
  return mat;
}

// The sky's colours by the sun's true height (y of its direction, below the
// horizon too): day, golden hour, sunset, the afterglow, the blue hour, night.
// glow is the horizon under the sun, anti the horizon opposite, shadow the
// Earth's shadow rising there; lit and dark are the clouds towards the sun and
// away; sun is the light on the land (the moon's at night); halo how strongly
// the sun's halo shows.
type Hue = 'zenith' | 'horizon' | 'glow' | 'anti' | 'shadow' | 'lit' | 'dark' | 'sun';
const HUES: readonly Hue[] = ['zenith', 'horizon', 'glow', 'anti', 'shadow', 'lit', 'dark', 'sun']; // as in a palette
const huesOf = (colours: Colours) => Object.fromEntries(HUES.map((hue, i) => [hue, colours[i]])) as Record<Hue, string>;
const SKY_KEYS: ({ y: number; halo: number } & Record<Hue, string>)[] = [
  { y: 0.6,   halo: 0.25, zenith: '#3f78b8', horizon: '#b9cfdd', glow: '#dfe7ea', anti: '#b2c7d8', shadow: '#b2c7d8', lit: '#e9eef2', dark: '#bcc6d0', sun: '#fff3dc' },
  { y: 0.25,  halo: 0.35, zenith: '#3d72b0', horizon: '#c0ccd4', glow: '#efe0c2', anti: '#aec0d2', shadow: '#aec0d2', lit: '#f6ecda', dark: '#b4bcc8', sun: '#ffe6bc' },
  { y: 0.08, halo: 0.8, ...huesOf(PALETTES.amber[0]) },
  { y: 0, halo: 1, ...huesOf(PALETTES.amber[1]) },
  // Below the horizon the land has only the sky's own light, cool and dim.
  { y: -0.05, halo: 0.9, ...huesOf(PALETTES.amber[2]) },
  { y: -0.13, halo: 0.5, ...huesOf(PALETTES.amber[3]) },
  { y: -0.24, halo: 0.1,  zenith: '#141e42', horizon: '#2c3a5c', glow: '#363d64', anti: '#2c3a5c', shadow: '#2c3a5c', lit: '#3a4260', dark: '#20263a', sun: '#8fa8d8' },
  { y: -0.4,  halo: 0,    zenith: '#121c38', horizon: '#2c3d5c', glow: '#2c3d5c', anti: '#2c3d5c', shadow: '#2c3d5c', lit: '#2a3248', dark: '#181e2e', sun: '#8fa8d8' },
];
const SKY = SKY_KEYS.map(k => ({ ...k, colors: Object.fromEntries(HUES.map(h => [h, new THREE.Color(k[h])])) as Record<Hue, THREE.Color> }));
// Today's sunrise or sunset (twilight.ts), put in place of the colours above for a low sun.
export function setTwilight({ main, other, share }: Twilight) {
  HEIGHTS.forEach((y, i) => {
    const { colors } = SKY.find(k => k.y === y)!, a: Colours = PALETTES[main][i], b: Colours = PALETTES[other][i];
    HUES.forEach((hue, h) => colors[hue].set(a[h]).lerp(blended.set(b[h]), share));
  });
}
const blended = new THREE.Color(), MOON_LIGHT_FROM = 0.8;
// The sky's colours for the sun at height y, between the keys either side.
function skyFor(y: number, hue: Hue, out: THREE.Color): THREE.Color {
  const i = SKY.findIndex(k => k.y <= y);
  if (i <= 0) return out.copy(SKY[i < 0 ? SKY.length - 1 : 0].colors[hue]);
  const a = SKY[i - 1], b = SKY[i];
  return out.copy(a.colors[hue]).lerp(b.colors[hue], (a.y - y) / (a.y - b.y));
}
function haloFor(y: number): number {
  const i = SKY.findIndex(k => k.y <= y);
  if (i <= 0) return SKY[i < 0 ? SKY.length - 1 : 0].halo;
  const a = SKY[i - 1], b = SKY[i];
  return a.halo + (b.halo - a.halo) * (a.y - y) / (a.y - b.y);
}

export class Environment {
  private sun  = new THREE.DirectionalLight();
  private hemi = new THREE.HemisphereLight();
  private fog  = new THREE.FogExp2(0, 0.001);
  private dome: THREE.Mesh;
  private stars: Stars;
  private drawnAt = 0; // the time of the last update
  private tmp = new THREE.Color();
  private bow = { value: 0 }; // how bright the rainbow is
  private outerBow = { value: 0 }; // and the one outside it, as a share of that

  constructor(scene: THREE.Scene) {
    scene.fog = this.fog;
    scene.onBeforeRender = (_renderer, _scene, camera) => measureFrom(camera);
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 24),
      new THREE.ShaderMaterial({
        uniforms: { ...uniforms, ...airUniforms, uBow: this.bow, uOuterBow: this.outerBow }, side: THREE.BackSide, depthTest: false, depthWrite: false,
        vertexShader: `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */`
          varying vec3 vDir; uniform vec3 uMoon, uSunColor, uCloudLit, uCloudDark; uniform float uNight, uBow, uOuterBow;
          // A rainbow's colours, from 0 at its violet edge to 1 at its red one.
          vec3 spectrum(float t) {
            vec3 c = vec3(smoothstep(0.42, 0.72, t) + 0.45 * (1.0 - smoothstep(0.08, 0.3, t)), smoothstep(0.2, 0.45, t) * (1.0 - smoothstep(0.68, 0.92, t)), 1.0 - smoothstep(0.3, 0.52, t));
            return c * vec3(1.35, 0.85, 1.0) * smoothstep(0.0, 0.2, t) * (1.0 - smoothstep(0.88, 1.0, t)); // red is the hardest to see against a blue sky
          }
          ${CLOUDS_GLSL}
          ${SKY_GLSL}
          ${THERMAL_GLSL}
          void main() {
            vec3 d = normalize(vDir);
            vec3 c = skyAt(d);
            float sun = max(dot(d, uSunTrue), 0.0), toward = sunward(d);
            vec2 p = cloudsAlong(d);
            float puff = puffsAt(p), edge = cloudEdge(), cloud = cloudFrom(puff, d), open = (1.0 - cloud) * (1.0 - uCover * 0.6);
            // The sun's disc reddens as it nears the horizon. The stars (stars.ts) are drawn over all this.
            if (uSunTrue.y > 0.0) c += mix(uGlow * 1.7, uSunColor * 2.0, smoothstep(0.02, 0.3, uSunTrue.y)) * open * smoothstep(0.9994, 0.9997, sun);
            float moon = dot(d, uMoon);
            if (moon > 0.9) {
              vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), uMoon));
              vec2 on = vec2(dot(d, across), dot(d, cross(uMoon, across))) * 70.0;
              float seas = smoothstep(0.42, 0.62, airNoise(on + 31.0) * 0.7 + airNoise(on * 2.3 + 7.0) * 0.3);
              c += vec3(0.62, 0.68, 0.80) * open * (smoothstep(0.99945, 0.99955, moon) * (1.0 - 0.4 * seas) * 0.9 + 0.10 * pow(moon, 900.0) + 0.05 * pow(moon, 90.0)) * uNight;
            }
            // Lit from the sun's side, thin edges blazing near it; still lit
            // from below the horizon after sunset.
            float thick = clamp((puff - edge) / 0.3, 0.0, 1.0);
            vec3 shade = mix(uCloudDark, uCloudLit, mix(0.4, 1.0, toward) * (1.0 - thick * 0.45));
            shade += uCloudLit * pow(sun, 8.0) * (1.0 - thick) * 0.8;
            c = mix(c, shade, cloud * 0.9);
            if (uBow > 0.0) { // before the clouds, as the rain is, which darkens that side of the sky as it goes
              float across = -dot(d, uSunTrue), off = degrees(acos(clamp(across, -1.0, 1.0)));
              c *= 1.0 - uBow * 0.35 * smoothstep(0.0, 0.8, across);
              // Thicker in some places than others, as the rain is.
              float drops = uBow * (0.55 + 0.45 * smoothstep(0.3, 0.7, airNoise(p * 0.8 + uClouds[0])));
              c += ${glsl(BOW_BRIGHT)} * drops * uSunColor * (spectrum((off - ${glsl(BOW.violet)}) / ${glsl(BOW.red - BOW.violet)})
                + uOuterBow * spectrum((off - ${glsl(OUTER_BOW.violet)}) / ${glsl(OUTER_BOW.red - OUTER_BOW.violet)})
                + 0.12 * (1.0 - smoothstep(${glsl(BOW.violet - 6)}, ${glsl(BOW.violet + 1)}, off))); // and paler inside it
            }
            if (uLenses > 0.5) c = thermalSky(d.y); // nothing up there is warm
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.dome.renderOrder = -1;
    this.dome.frustumCulled = false;
    this.dome.scale.setScalar(100);
    this.stars = new Stars({ ...airUniforms, uCover: uniforms.uCover, uNight: uniforms.uNight, uMoon: uniforms.uMoon, uLenses: uniforms.uLenses }, CLOUDS_GLSL);
    scene.add(this.dome, this.stars.group, this.sun, this.sun.target, this.hemi);
  }

  // Ambient brightness, 0 (night) to 1 (clear day), for things that aren't lit.
  daylight = 1;

  /** `daysTraveled` tells the time of year, which the stars go by. */
  update(camera: THREE.Camera, hour: number, viewMetres: number, time: number, sky: SkyState, daysTraveled = hour / 24) {
    const day = (hour / 24 - SUNRISE) / (SUNSET - SUNRISE);
    const altitude = Math.sin(day * Math.PI) * (day >= 0 && day <= 1 ? 1 : 0.6);
    const isDay = altitude > 0;
    const angle = day * Math.PI;
    const dir = uniforms.uSunDir.value, truly = uniforms.uSunTrue.value;
    truly.set(Math.cos(angle), Math.sin(angle) * 1.1, 0.45).normalize(); // rises east, leans south
    if (isDay) dir.copy(truly);
    // Its light comes from the moon's side, but never from low down, or the land would be black till it had risen.
    const moon = uniforms.uMoon.value.fromArray(isDay ? [0, -1, 0] : moonAt(((hour / 24 - SUNSET + 1) % 1) / (1 - SUNSET + SUNRISE)));
    if (!isDay) dir.set(moon.x, Math.max(moon.y, MOON_LIGHT_FROM), moon.z).normalize();

    const toDay   = THREE.MathUtils.smoothstep(altitude, 0.05, 0.4);
    const toNight = THREE.MathUtils.smoothstep(-altitude, -0.05, 0.2);
    const { uZenith: { value: zenith }, uHorizon: { value: horizon }, uGlow: { value: glow }, uAnti: { value: anti },
      uShadow: { value: shadow }, uCloudLit: { value: lit }, uCloudDark: { value: dark } } = uniforms;
    const y = truly.y;
    skyFor(y, 'zenith', zenith); skyFor(y, 'horizon', horizon); skyFor(y, 'glow', glow); skyFor(y, 'anti', anti);
    skyFor(y, 'shadow', shadow); skyFor(y, 'lit', lit); skyFor(y, 'dark', dark); skyFor(y, 'sun', this.sun.color);

    // Weather greys the sky out, then darkens it. Lightning lights it up.
    const grey = horizon.r * 0.3 + horizon.g * 0.6 + horizon.b * 0.1;
    // Nights are dark enough already, so gloom counts for less.
    const gloom = sky.gloom * (1 - toNight * 0.7);
    const dim = (1 - gloom * 0.7) + sky.flash * 1.2, overcast = sky.cover * sky.cover;
    zenith.lerp(this.tmp.setRGB(grey * 0.62, grey * 0.67, grey * 0.74), overcast * 0.95).multiplyScalar(dim);
    this.tmp.setRGB(grey * 0.88, grey * 0.93, grey);
    for (const c of [horizon, glow, anti, shadow]) c.lerp(this.tmp, overcast * 0.85).multiplyScalar(dim);
    lit.lerp(this.tmp.setRGB(grey * 0.95, grey, grey * 1.04), overcast * 0.9).multiplyScalar(dim);
    dark.lerp(this.tmp.setRGB(grey * 0.72, grey * 0.76, grey * 0.8), overcast * 0.9).multiplyScalar(dim);
    uniforms.uHalo.value = haloFor(y) * (1 - sky.cover * 0.8);
    uniforms.uCover.value = sky.cover;
    this.outerBow.value = rainbow.double ? OUTER_BRIGHT : 0;
    // Gone once the sun's so high that all of it would be below the horizon.
    this.bow.value = truly.y < 0.8 ? rainbow.amount * THREE.MathUtils.smoothstep(truly.y, 0, 0.08) * (1 - THREE.MathUtils.smoothstep(sky.cover, 0.35, 0.8)) : 0;
    // Under a sky that's all cloud there are no shadows to pick out (and the sun's dimmer below),
    // nor from a sun so low that it shines in beneath them.
    airUniforms.uShade.value = CLOUD_SHADE * (1 - THREE.MathUtils.smoothstep(sky.cover, 0.35, 0.8)) * THREE.MathUtils.smoothstep(dir.y, 0.03, 0.25);
    airUniforms.uSlant.value.set(dir.x, dir.z).divideScalar(Math.max(dir.y, 0) + 0.14); // the 0.14 is the sky's, for its horizon
    uniforms.uNight.value = toNight;
    // Things' own shadows are gone by the time the sun gives way to the moon, which stands elsewhere in the sky.
    const shines = isDay ? THREE.MathUtils.smoothstep(dir.y, 0.04, 0.2) : THREE.MathUtils.smoothstep(-altitude, 0, 0.2);
    castUniforms.uCastBy.value.set(CAST.sun * shines, CAST.sky);
    uniforms.uWash.value = toDay * (1 - gloom * 0.3);
    this.daylight = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.5, 1, toDay), 0.3, toNight) * (1 - gloom * 0.5) + sky.flash * 0.4;

    uniforms.uSunColor.value.copy(this.sun.color).multiplyScalar(isDay ? 1 : 0.15);
    uniforms.uTime.value = time;

    this.sun.intensity = THREE.MathUtils.lerp(THREE.MathUtils.lerp(1.6, 2.6, toDay), 0.9, toNight)
      * (1 - Math.max(0, sky.cover - 0.25) * 1.2);
    // The sky's light on the land, softened: a pink horizon shouldn't turn the ground pink.
    this.hemi.color.copy(uniforms.uZenith.value).lerp(uniforms.uHorizon.value, 0.4);
    const luma = this.hemi.color.r * 0.3 + this.hemi.color.g * 0.6 + this.hemi.color.b * 0.1;
    this.hemi.color.lerp(this.tmp.setRGB(luma, luma, luma), 0.35);
    this.hemi.groundColor.set('#6b6250').multiplyScalar(THREE.MathUtils.lerp(1, 0.1, toNight));
    this.hemi.intensity = THREE.MathUtils.lerp(1.3, 4, toNight) * (1 + sky.cover * (0.3 + toNight * 0.9));

    this.fog.color.copy(uniforms.uHorizon.value);
    uniforms.uFogDensity.value = this.fog.density = 1.7 / (viewMetres * sky.visibility); // ~94% fogged at the edge of the loaded terrain

    this.sun.target.position.copy(camera.position);
    this.sun.position.copy(camera.position).addScaledVector(dir, 100);
    this.dome.position.copy(camera.position);
    this.stars.update(THREE.MathUtils.clamp(time - this.drawnAt, 0, 0.1), camera, hour, daysTraveled, toNight, toNight > 0.8 && sky.cover < 0.6 && uniforms.uLenses.value < 0.5);
    this.drawnAt = time;
  }
}
