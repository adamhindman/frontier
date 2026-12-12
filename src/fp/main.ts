// First-person terrain prototype. Standalone page (first-person.html); shares
// only noise, biomes and constants with the 2D game, which is untouched.
//
// URL params: seed, x, y (tiles), yaw, pitch (degrees), hour, fly (metres up),
// mpt (metres per tile), vs (vertical scale).

import * as THREE from 'three';
import GUI from 'three/examples/jsm/libs/lil-gui.module.min.js';
import { SEED } from '../constants';
import { BIOMES } from '../biomes';
import { compassLabel } from '../worldQueries';
import { createTerrain } from './terrain';
import { TerrainMesh } from './terrainMesh';
import { Trees } from './trees';
import { Environment, createGroundMaterial, createWaterMaterial } from './environment';

const EYE_HEIGHT = 1.7;
const SWIM_EYE   = 0.5; // eye height above the surface when out of depth

const params = new URLSearchParams(location.search);
const num = (key: string, fallback: number) => {
  const raw = params.get(key);
  return raw && Number.isFinite(Number(raw)) ? Number(raw) : fallback;
};
const seed = params.get('seed') ?? localStorage.getItem('lastSeed') ?? SEED;

const settings = {
  metresPerTile: num('mpt', 6),
  verticalScale: num('vs', 1),
  walkSpeed: 6,        // m/s on plains, before biome and slope
  viewDistance: 3200,  // metres
  hour: num('hour', 10),
  fov: 70,
  trees: true,
};

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.body.prepend(renderer.domElement);

const scene   = new THREE.Scene();
const camera  = new THREE.PerspectiveCamera(settings.fov, 1, 0.3, 12000);
camera.rotation.order = 'YXZ';
const world   = new THREE.Group(); // tile units in, metres out
scene.add(world);

const terrain = createTerrain(seed);
const ground  = new TerrainMesh(terrain, createGroundMaterial(), createWaterMaterial());
const trees   = new Trees(terrain, world.scale);
const env     = new Environment(scene);
world.add(ground.group, trees.group);

// --- Player ---
// Position is continuous tile space (y = south), unlike the 2D game's tile steps.
const start  = findStart();
const player = { x: num('x', start.x), y: num('y', start.y), eye: 0, fly: params.has('fly') };
let yaw   = -THREE.MathUtils.degToRad(num('yaw', 0)); // URL yaw is a compass bearing
let pitch = THREE.MathUtils.degToRad(num('pitch', 0));

// Nearest dry ground next to water, spiralling out from the 2D game's default tile.
function findStart() {
  for (let r = 0; r < 3000; r += 4) {
    for (let a = 0; a < 24; a++) {
      const x = 24 + Math.cos(a * Math.PI / 12) * r, y = 12 + Math.sin(a * Math.PI / 12) * r;
      const { wet, elev } = terrain.sample(x, y);
      if (wet > -0.6 && wet < -0.2 && elev > 0.42 && elev < 0.5) return { x, y };
    }
  }
  return { x: 24, y: 12 };
}

function floorHeight(x: number, y: number) {
  const s = terrain.sample(x, y);
  const eye = s.wet > 0
    ? Math.max(s.height * settings.verticalScale + EYE_HEIGHT, s.waterLevel * settings.verticalScale + SWIM_EYE)
    : s.height * settings.verticalScale + EYE_HEIGHT;
  return { s, eye };
}

// --- Input ---
const keys = new Set<string>();
const overlay = document.getElementById('start')!;
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey) return;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  if (e.code === 'KeyF' && !e.repeat) player.fly = !player.fly;
  keys.add(e.code);
});
addEventListener('keyup', e => {
  // macOS never sends keyup for keys released while Cmd is held.
  if (e.key === 'Meta') keys.clear(); else keys.delete(e.code);
});
addEventListener('blur', () => keys.clear());
overlay.addEventListener('click', () => renderer.domElement.requestPointerLock());
renderer.domElement.addEventListener('click', () => renderer.domElement.requestPointerLock());
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement) overlay.hidden = true;
});
document.addEventListener('mousemove', e => {
  if (!document.pointerLockElement) return;
  yaw  -= e.movementX * 0.0022;
  pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.0022, -1.55, 1.55);
});

// --- Tuning panel ---
const gui = new GUI({ title: 'Tuning (Esc to use)' });
const rescale = () => { applyScale(); trees.clear(); player.eye = Math.max(player.eye, floorHeight(player.x, player.y).eye); };
gui.add(settings, 'metresPerTile', 2, 12, 0.5).name('metres per tile').onFinishChange(rescale);
gui.add(settings, 'verticalScale', 0.25, 3, 0.05).name('vertical scale').onFinishChange(rescale);
gui.add(settings, 'walkSpeed', 1.5, 30, 0.5).name('walk speed (m/s)');
gui.add(settings, 'viewDistance', 800, 8000, 100).name('view distance (m)').onFinishChange(applyScale);
gui.add(settings, 'hour', 0, 24, 0.25).name('hour of day');
gui.add(settings, 'fov', 50, 100, 1).onChange(resize);
gui.add(settings, 'trees').onChange((on: boolean) => { trees.group.visible = on; });

function applyScale() {
  world.scale.set(settings.metresPerTile, settings.verticalScale, settings.metresPerTile);
  ground.viewTiles = settings.viewDistance / settings.metresPerTile;
}

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = settings.fov;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);

// --- Loop ---
const held = (...codes: string[]) => (codes.some(c => keys.has(c)) ? 1 : 0);

function move(dt: number) {
  const forward = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown');
  const strafe  = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft');
  const here = floorHeight(player.x, player.y);

  if (forward || strafe) {
    const len = Math.hypot(forward, strafe);
    const dx = (-Math.sin(yaw) * forward + Math.cos(yaw) * strafe) / len;
    const dy = (-Math.cos(yaw) * forward - Math.sin(yaw) * strafe) / len;
    let speed = settings.walkSpeed * (held('ShiftLeft', 'ShiftRight') ? 2.5 : 1);
    if (player.fly) {
      speed *= 12;
    } else {
      const probe = 0.5; // tiles
      const rise = (terrain.sample(player.x + dx * probe, player.y + dy * probe).height - here.s.height)
        * settings.verticalScale / (probe * settings.metresPerTile);
      speed *= BIOMES[terrain.biomeOf(here.s)].speedMultiplier;
      if (here.s.wet <= 0) speed *= THREE.MathUtils.clamp(1 - rise * 0.9, 0.15, 1.1);
    }
    player.x += dx * speed * dt / settings.metresPerTile;
    player.y += dy * speed * dt / settings.metresPerTile;
  }

  const floor = floorHeight(player.x, player.y).eye;
  if (player.fly) {
    player.eye += (held('Space') - held('KeyC')) * 80 * dt;
    player.eye = Math.max(player.eye, floor);
  } else {
    player.eye += (floor - player.eye) * (1 - Math.exp(-dt * 14));
  }
}

const info = document.getElementById('info')!;
let fps = 60, infoAt = 0;
function updateInfo(now: number) {
  if (now - infoAt < 200) return;
  infoAt = now;
  const s = terrain.sample(player.x, player.y);
  const biome = terrain.biomeOf(s).replace('_', ' ');
  const tiles = Math.hypot(player.x - start.x, player.y - start.y);
  info.textContent =
    `${biome} · ${Math.round(s.height * settings.verticalScale)} m · facing ${compassLabel(-THREE.MathUtils.radToDeg(yaw))}` +
    `${player.fly ? ' · flying' : ''}\n` +
    `tile ${Math.floor(player.x)}, ${Math.floor(player.y)} · ${Math.round(tiles)} tiles from start\n` +
    `seed ${seed} · ${Math.round(fps)} fps · ${renderer.info.render.triangles.toLocaleString()} triangles`;
}

let last = performance.now();
function tick(now: number) {
  requestAnimationFrame(tick);
  const raw = Math.max(0.001, (now - last) / 1000);
  last = now;
  fps += (1 / raw - fps) * 0.05;
  move(Math.min(raw, 0.1));

  ground.update(player.x, player.y, 5);
  if (settings.trees) trees.update(player.x, player.y, 2);

  camera.position.set(player.x * settings.metresPerTile, player.eye, player.y * settings.metresPerTile);
  camera.rotation.set(pitch, yaw, 0);
  env.update(camera, settings.hour, settings.viewDistance, now / 1000);
  renderer.render(scene, camera);
  updateInfo(now);
}

applyScale();
resize();
player.eye = floorHeight(player.x, player.y).eye + num('fly', 0);
ground.update(player.x, player.y, Infinity);
trees.update(player.x, player.y, Infinity);
requestAnimationFrame(tick);
