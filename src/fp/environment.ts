// Sky, sun, fog and the two terrain materials.

import * as THREE from 'three';
import { randomFrom } from './landmarks';
import { SUNRISE, SUNSET } from '../playerStats';
import type { SkyState } from './weatherFx';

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

const uniforms = {
  uTime:   { value: 0 },
  uHorizon: { value: new THREE.Color() },
  uZenith:  { value: new THREE.Color() },
  uSunDir:  { value: new THREE.Vector3(0, 1, 0) },
  uSunColor:{ value: new THREE.Color() },
  uCover:   { value: 0 },
  uNight:   { value: 0 },
  uFogDensity: { value: 0 },
  // A river's current, metres per second: on the level, more per unit of fall
  // (metres per tile), the most, and your walking speed. Set by main.ts from current.ts.
  uCurrent: { value: new THREE.Vector4(1, 15, 10, 6) },
};
export const currentUniform = uniforms.uCurrent.value;

// Passes world position and world normal to the fragment shader. The normal is
// divided by the model scale because the terrain group is scaled non-uniformly.
function addWorldVaryings(shader: { vertexShader: string; fragmentShader: string }, noise = NOISE_GLSL) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNormal;')
    .replace('#include <project_vertex>', `#include <project_vertex>
      vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vWNormal = normalize(normal / vec3(modelMatrix[0][0], modelMatrix[1][1], modelMatrix[2][2]));`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vWPos; varying vec3 vWNormal;\n${noise}`);
}

// Three.js applies fog after tone mapping, which leaves distant terrain a
// different colour from the (tone-mapped) sky. Fade to the horizon colour first.
function addHorizonFog(shader: { uniforms: object; fragmentShader: string }) {
  Object.assign(shader.uniforms, uniforms);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uHorizon;')
    .replace('#include <tonemapping_fragment>', `
      float fogAmount = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, uHorizon, fogAmount);
      #include <tonemapping_fragment>`)
    .replace('#include <fog_fragment>', '');
}

// skylight scales the light reaching shaded faces. Landmarks are drawn on both
// sides and have a 'glow' attribute for parts that shine, mostly after dark.
// lifted: for trees, whose instances carry a `lift`, metres of extra bare
// trunk; everything above the model's base is raised by it.
export function createModelMaterial(skylight = 1, isLandmark = false, lifted = false): THREE.Material {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: isLandmark ? THREE.DoubleSide : THREE.FrontSide });
  mat.onBeforeCompile = shader => {
    addHorizonFog(shader);
    if (lifted) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float lift;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += lift * step(0.0, position.y);');
    }
    if (isLandmark) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vGlow; uniform float uNight;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vGlow * mix(0.3, 0.75, uNight);');
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>',
      `#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= ${skylight.toFixed(2)};`);
  };
  mat.customProgramCacheKey = () => `model-${skylight}-${isLandmark}-${lifted}`;
  return mat;
}

// Grass and other small plants (grass.ts), drawn as instances. They shrink away
// to nothing towards uReach metres, some sooner than others, and wherever
// something lies on the ground (uBare: x, z and radius); bow in the wind, in
// gusts you can see cross a meadow; and lean away from your feet.
export const MOST_BARE = 12;
export const plantUniforms = {
  uReach: { value: 55 },
  uWind:  { value: 0.15 },
  uFeet:  { value: new THREE.Vector3() },
  uBare:  { value: Array.from({ length: MOST_BARE }, () => new THREE.Vector3()) },
};
export function createPlantMaterial(): THREE.Material {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = shader => {
    addHorizonFog(shader);
    Object.assign(shader.uniforms, plantUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uTime, uReach, uWind; uniform vec3 uFeet, uBare[${MOST_BARE}];`)
      .replace('#include <project_vertex>', `
        vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float edge = uReach * mix(0.4, 1.0, fract(float(gl_InstanceID) * 0.61803));
        float grown = 1.0 - smoothstep(edge * 0.8, edge, distance(root.xz, cameraPosition.xz));
        for (int i = 0; i < ${MOST_BARE}; i++) if (uBare[i].z > 0.0) grown *= smoothstep(uBare[i].z, uBare[i].z + 0.3, distance(root.xz, uBare[i].xy));
        vec4 standing = modelMatrix * instanceMatrix * vec4(transformed * grown, 1.0);
        float bend = max(0.0, standing.y - root.y);
        float gust = 0.5 + 0.5 * sin(uTime * 1.6 - dot(root.xz, vec2(0.21, 0.09)) + 1.5 * sin(dot(root.xz, vec2(-0.05, 0.11))));
        float flutter = sin(uTime * 5.0 + root.x * 3.1 + root.z * 4.7);
        standing.xz += vec2(0.85, 0.35) * bend * (uWind * (0.3 + gust) + flutter * (0.03 + uWind * 0.08));
        vec2 aside = root.xz - uFeet.xz;
        float trodden = (1.0 - smoothstep(0.15, 0.65, length(aside))) * step(abs(root.y - uFeet.y), 1.0) * bend;
        standing.xz += normalize(aside + 0.001) * trodden * 0.8;
        standing.y -= trodden * 0.6;
        vec4 mvPosition = viewMatrix * standing;
        gl_Position = projectionMatrix * mvPosition;`);
    // Both sides of a leaf are lit from above, like the ground.
    shader.fragmentShader = shader.fragmentShader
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
        p.z += 1.5; // clear of whatever is shining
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
export function createPlumeMaterial(kind: 'smoke' | 'steam'): THREE.Material {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uTint: { value: kind === 'smoke' ? 0.07 : 1.9 }, uThickness: { value: kind === 'smoke' ? 0.75 : 0.85 } },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      attribute float puff; uniform float uTime; varying vec2 vAt; varying float vAge, vPuff, vDepth;
      void main() {
        vAge = fract(puff + uTime * 0.035);
        vPuff = puff;
        vAt = position.xy;
        float spin = puff * 40.0;
        vec3 at = vec3((fract(puff * 7.31) - 0.5) * 9.0, 0.0, (fract(puff * 3.77) - 0.5) * 3.0) * (1.0 - vAge * 0.6);
        at += vec3(sin(spin + vAge * 5.0) * 3.0 * vAge, vAge * 64.0, cos(spin * 1.3 + vAge * 4.0) * 3.0 * vAge);
        vec4 world = modelMatrix * vec4(at, 1.0);
        world.xz += vec2(0.85, 0.35) * pow(vAge, 1.6) * 34.0; // the wind blows the same way everywhere
        vec4 p = viewMatrix * world;
        vDepth = -p.z;
        p.xy += position.xy * mix(2.2, 13.0, pow(vAge, 0.8));
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uHorizon; uniform float uTint, uThickness; varying vec2 vAt; varying float vAge, vPuff;
      ${NOISE_GLSL}
      ${BILLBOARD_FOG}
      void main() {
        float lumps = grain(vAt * 2.2 + vPuff * 50.0 + vAge * 2.0);
        float body = smoothstep(1.0, 0.25, length(vAt) + (lumps - 0.5) * 0.9);
        float alpha = body * uThickness * smoothstep(0.0, 0.05, vAge) * pow(1.0 - vAge, 0.8);
        if (alpha < 0.01) discard;
        vec3 c = uHorizon * uTint * (0.55 + 0.3 * vAt.y + lumps * 0.5); // lit from above
        gl_FragColor = vec4(mix(c, uHorizon, fogged()), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function createGroundMaterial(): THREE.Material {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = shader => {
    addWorldVaryings(shader, TEXTURE_NOISE_GLSL);
    addHorizonFog(shader);
    shader.uniforms.uNoise = { value: noiseTexture };
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `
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
      // What sort of ground this is, from its colour: green with grass, white
      // with snow, or else bare.
      vec3 base = diffuseColor.rgb;
      float green = smoothstep(0.0, 0.35, (base.g - base.r) / max(base.g, 0.001));
      float snowy = smoothstep(0.3, 0.5, base.b);
      float luma = dot(base, vec3(0.3, 0.6, 0.1));
      // Grassland runs from dry and yellowish to damp and mossy.
      float damp = vnoise(vWPos.xz * 0.045 + 9.0) * 0.65 + grain(vWPos.xz * 0.23 + 40.0) * 0.35;
      diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(1.28, 1.07, 0.85), vec3(0.86, 0.93, 0.74), smoothstep(0.3, 0.7, damp)), green);
      // Worn patches of bare earth, ragged at the edges.
      float worn = vnoise(vWPos.xz * 0.13 + 70.0) * 0.55 + grain(vWPos.xz * 0.6) * 0.3 + vnoise(vWPos.xz * 3.1) * 0.15 * resolved(vWPos.xz * 3.1);
      float earth = smoothstep(0.6, 0.7, worn) * green * (1.0 - snowy);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.35, 0.92, 0.5) * luma, earth * 0.7);
      // Pebbles, thickest on bare ground.
      float stony = (1.0 - snowy) * mix(0.3, mix(0.03, 0.45, earth), green) * smoothstep(0.25, 0.6, vnoise(vWPos.xz * 0.21 + 5.0));
      float seen = resolved(vWPos.xz * 5.0);
      if (seen > 0.0) {
        for (int i = 0; i < 2; i++) {
          vec3 s = pebbles(vWPos.xz * (i == 0 ? 2.6 : 6.5) + float(i) * 50.0, stony);
          vec3 stone = vec3(1.1, 1.0, 0.82) * mix(0.09, 0.27, s.y) * (1.1 - 0.45 * s.z * s.z);
          diffuseColor.rgb = mix(diffuseColor.rgb, stone, s.x * seen);
        }
      }
      // Bare rock on steep slopes, with a ragged edge.
      float ragged = vnoise(vWPos.xz * 0.15) * 0.12 + vnoise(vWPos.xz * 0.9) * 0.06;
      float rock = smoothstep(0.80, 0.68, normalize(vWNormal).y + ragged - 0.09);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.145, 0.13), rock * 0.85);
      // Brightness detail at several scales; the finest fade out before they shimmer.
      float detail = (vnoise(vWPos.xz * 0.02) - 0.5) * 0.30 + (grain(vWPos.xz * 0.2) - 0.5) * 0.35;
      detail += (grain(vWPos.xz * 1.7) - 0.5) * 0.45 * resolved(vWPos.xz * 3.6);
      detail += (grain(vWPos.xz * 11.0) - 0.5) * 0.6 * resolved(vWPos.xz * 24.0);
      diffuseColor.rgb *= 1.0 + detail;`);
  };
  return mat;
}

export function createWaterMaterial(): THREE.Material {
  const mat = new THREE.MeshPhongMaterial({
    color: '#1d4f6e', specular: '#8899aa', shininess: 120, transparent: true, opacity: 0.86,
  });
  mat.onBeforeCompile = shader => {
    addWorldVaryings(shader);
    addHorizonFog(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 flow; varying vec3 vFlow;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvFlow = flow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uZenith; uniform vec4 uCurrent; varying vec3 vFlow;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 q = vWPos.xz * 0.6; float e = 0.15;
        // A river carries its ripples downstream. Each of two layers drifts
        // for a while then starts over, and they take turns, so the pattern
        // moves without ever smearing out.
        float runs = min(uCurrent.z, uCurrent.x + uCurrent.y * vFlow.z);
        vec2 drift = vFlow.xy * runs * 0.6;
        float rough = clamp(length(vFlow.xy), 0.0, 1.0) * smoothstep(0.6, 1.3, runs / uCurrent.w)
          * (1.0 - smoothstep(500.0, 1000.0, distance(cameraPosition, vWPos))); // fading off before the coarse patches, which have none
        float ph0 = fract(uTime / 1.5), ph1 = fract(uTime / 1.5 + 0.5), w0 = 1.0 - abs(2.0 * ph0 - 1.0);
        vec2 qa = q - drift * (ph0 - 0.5) * 1.5, qb = q - drift * (ph1 - 0.5) * 1.5 + 17.0;
        #define RIPPLE(p) (vnoise((p) + uTime * vec2(0.5, 0.3)) + 0.6 * vnoise((p) * 2.3 - uTime * vec2(0.6, 0.8)))
        float ra = RIPPLE(qa), rb = RIPPLE(qb);
        vec2 slope = mix(vec2(RIPPLE(qb + vec2(e, 0.0)) - rb, RIPPLE(qb + vec2(0.0, e)) - rb),
                         vec2(RIPPLE(qa + vec2(e, 0.0)) - ra, RIPPLE(qa + vec2(0.0, e)) - ra), w0) / e;
        slope *= 0.16 * (1.0 + 1.8 * rough) * resolved(q * 2.3);
        vec3 wN = normalize(vec3(-slope.x, 1.0, -slope.y));
        // Where it runs fast, thin streaks of white water drawn out along the current.
        vec2 way = length(vFlow.xy) > 0.001 ? normalize(vFlow.xy) : vec2(1.0, 0.0);
        mat2 toFlow = mat2(way.x, -way.y, way.y, way.x); // (along, across)
        vec2 sa = toFlow * qa * vec2(0.7, 5.0), sb = toFlow * qb * vec2(0.7, 5.0);
        float churn = mix(vnoise(sb + 3.0) * 0.7 + vnoise(sb * 2.3) * 0.3, vnoise(sa + 3.0) * 0.7 + vnoise(sa * 2.3) * 0.3, w0);
        float foam = rough * smoothstep(0.72, 0.9, churn) * resolved(sa);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.84, 0.86), foam * 0.6);
        diffuseColor.a = mix(diffuseColor.a, 1.0, foam * 0.6);
        normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);`)
      .replace('#include <opaque_fragment>', `
        vec3 toEye = normalize(cameraPosition - vWPos);
        float fresnel = 0.04 + 0.96 * pow(1.0 - max(dot(toEye, wN), 0.0), 5.0);
        vec3 refl = reflect(-toEye, wN);
        fresnel *= 0.75; // rough water never mirrors fully, even edge-on
        outgoingLight = mix(outgoingLight, mix(uHorizon, uZenith, pow(max(refl.y, 0.0), 0.5)), fresnel);
        diffuseColor.a = mix(diffuseColor.a, 1.0, fresnel);
        #include <opaque_fragment>`);
  };
  return mat;
}

const SKY = {
  day:   { zenith: new THREE.Color('#3f78b8'), horizon: new THREE.Color('#b9cfdd'), sun: new THREE.Color('#fff3dc') },
  dusk:  { zenith: new THREE.Color('#3a4a78'), horizon: new THREE.Color('#dd9a6c'), sun: new THREE.Color('#ff9a50') },
  night: { zenith: new THREE.Color('#121c38'), horizon: new THREE.Color('#2c3d5c'), sun: new THREE.Color('#8fa8d8') },
};

export class Environment {
  private sun  = new THREE.DirectionalLight();
  private hemi = new THREE.HemisphereLight();
  private fog  = new THREE.FogExp2(0, 0.001);
  private dome: THREE.Mesh;
  private tmp = new THREE.Color();

  constructor(scene: THREE.Scene) {
    scene.fog = this.fog;
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 24),
      new THREE.ShaderMaterial({
        uniforms, side: THREE.BackSide, depthTest: false, depthWrite: false,
        vertexShader: `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */`
          varying vec3 vDir; uniform vec3 uHorizon, uZenith, uSunDir, uSunColor; uniform float uCover, uNight, uTime;
          ${NOISE_GLSL}
          void main() {
            vec3 d = normalize(vDir);
            vec3 c = mix(uHorizon, uZenith, pow(max(d.y, 0.0), 0.5));
            float s = max(dot(d, uSunDir), 0.0);
            // Clouds on a flat layer overhead, thinning towards the horizon.
            vec2 p = d.xz / (max(d.y, 0.0) + 0.14) * 1.3 + uTime * vec2(0.008, 0.004);
            float puff = vnoise(p) * 0.5 + vnoise(p * 2.1 + 7.0) * 0.27 + vnoise(p * 4.3 + 3.0) * 0.15 + vnoise(p * 9.1) * 0.08;
            float edge = mix(0.72, 0.08, uCover);
            float cloud = smoothstep(edge, edge + 0.28, puff) * smoothstep(0.0, 0.22, d.y);
            float open = (1.0 - cloud) * (1.0 - uCover * 0.6);
            c += uSunColor * open * (pow(s, 12.0) * 0.12 + smoothstep(0.9994, 0.9997, s) * 2.0);
            vec3 cell = d * 90.0;
            float star = step(0.994, hash21(floor(cell.xy) + floor(cell.z) * 17.0)) * smoothstep(0.35, 0.05, length(fract(cell) - 0.5));
            c += star * uNight * open * smoothstep(0.0, 0.3, d.y) * 0.9;
            c = mix(c, uHorizon * (0.75 + puff * 0.6), cloud * 0.85);
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.dome.renderOrder = -1;
    this.dome.frustumCulled = false;
    this.dome.scale.setScalar(100);
    scene.add(this.dome, this.sun, this.sun.target, this.hemi);
  }

  // Ambient brightness, 0 (night) to 1 (clear day), for things that aren't lit.
  daylight = 1;

  update(camera: THREE.Camera, hour: number, viewMetres: number, time: number, sky: SkyState) {
    const day = (hour / 24 - SUNRISE) / (SUNSET - SUNRISE);
    const altitude = Math.sin(day * Math.PI) * (day >= 0 && day <= 1 ? 1 : 0.6);
    const isDay = altitude > 0;
    const angle = day * Math.PI;
    const dir = uniforms.uSunDir.value;
    if (isDay) dir.set(Math.cos(angle), Math.sin(angle) * 1.1, 0.45).normalize(); // rises east, leans south
    else dir.set(-0.4, 0.8, 0.45).normalize();

    const toDay   = THREE.MathUtils.smoothstep(altitude, 0.05, 0.4);
    const toNight = THREE.MathUtils.smoothstep(-altitude, -0.05, 0.2);
    const mix = (out: THREE.Color, k: 'zenith' | 'horizon' | 'sun') =>
      out.copy(SKY.dusk[k]).lerp(SKY.day[k], toDay).lerp(SKY.night[k], toNight);
    mix(uniforms.uZenith.value, 'zenith');
    mix(uniforms.uHorizon.value, 'horizon');
    mix(this.sun.color, 'sun');

    // Weather greys the sky out, then darkens it. Lightning lights it up.
    const { uZenith: { value: zenith }, uHorizon: { value: horizon } } = uniforms;
    const grey = horizon.r * 0.3 + horizon.g * 0.6 + horizon.b * 0.1;
    // Nights are dark enough already, so gloom counts for less.
    const gloom = sky.gloom * (1 - toNight * 0.7);
    const dim = (1 - gloom * 0.7) + sky.flash * 1.2;
    zenith.lerp(this.tmp.setRGB(grey * 0.62, grey * 0.67, grey * 0.74), sky.cover * sky.cover * 0.95).multiplyScalar(dim);
    horizon.lerp(this.tmp.setRGB(grey * 0.88, grey * 0.93, grey), sky.cover * sky.cover * 0.85).multiplyScalar(dim);
    uniforms.uCover.value = sky.cover;
    uniforms.uNight.value = toNight;
    this.daylight = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.5, 1, toDay), 0.3, toNight) * (1 - gloom * 0.5) + sky.flash * 0.4;

    uniforms.uSunColor.value.copy(this.sun.color).multiplyScalar(isDay ? 1 : 0.15);
    uniforms.uTime.value = time;

    this.sun.intensity = THREE.MathUtils.lerp(THREE.MathUtils.lerp(1.6, 2.6, toDay), 0.9, toNight)
      * (1 - Math.max(0, sky.cover - 0.25) * 1.2);
    this.hemi.color.copy(uniforms.uZenith.value).lerp(uniforms.uHorizon.value, 0.5);
    this.hemi.groundColor.set('#6b6250').multiplyScalar(THREE.MathUtils.lerp(1, 0.1, toNight));
    this.hemi.intensity = THREE.MathUtils.lerp(1.3, 4, toNight) * (1 + sky.cover * (0.3 + toNight * 0.9));

    this.fog.color.copy(uniforms.uHorizon.value);
    uniforms.uFogDensity.value = this.fog.density = 1.7 / (viewMetres * sky.visibility); // ~94% fogged at the edge of the loaded terrain

    this.sun.target.position.copy(camera.position);
    this.sun.position.copy(camera.position).addScaledVector(dir, 100);
    this.dome.position.copy(camera.position);
  }
}
