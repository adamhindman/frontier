// First-person version of the game. Standalone page (first-person.html) that
// shares the 2D game's world generation and survival rules.
//
// URL params, mostly for testing: seed, x, y (tiles), yaw, pitch (degrees),
// hour, weather (type and intensity, e.g. rain3), fly (metres up), mpt (metres
// per tile), vs (vertical scale), run (start unpaused, ignoring any save).

import * as THREE from 'three';
import GUI from 'three/examples/jsm/libs/lil-gui.module.min.js';
import { SEED } from '../constants';
import type { WeatherEvent, WeatherType } from '../weather';
import { createTerrain } from './terrain';
import { TerrainMesh } from './terrainMesh';
import { Trees } from './trees';
import { Environment, createGroundMaterial, createWaterMaterial } from './environment';
import { Expedition } from './expedition';
import { WeatherFx } from './weatherFx';
import { CampfireSprites } from './campfires';
import { createHud } from './hud';
import { saveFirstPerson, loadFirstPerson, deleteFirstPerson } from './save';

const EYE_HEIGHT = 1.7;
const FIRE_DISTANCE = 2.2;  // metres in front of you
const AUTOSAVE_SECONDS = 20;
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
  walkSpeed: 8,        // m/s before biome, load and slope; about 6 with a full pack
  viewDistance: 3200,  // metres
  weather: params.get('weather') ?? 'natural',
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

// --- Expedition ---
const autorun = params.has('run');
const save = autorun ? null : loadFirstPerson(seed);
const expedition = new Expedition(terrain, save?.expedition);
if (params.has('hour')) expedition.hour = num('hour', 9);
const weatherFx = new WeatherFx(scene);
const fires = new CampfireSprites();
scene.add(fires.group);
const hud = createHud(expedition, { act: code => { if (player.fly) hud.say('Land first (F).'); else act(code); }, pause: () => setPaused(true) });

function applyWeatherSetting() {
  const [, type, intensity] = settings.weather.match(/^([a-z]+)([1-3])?$/) ?? [];
  expedition.weatherOverride = !type || type === 'natural' ? null : {
    type: type as WeatherType, intensity: Number(intensity ?? 2) as WeatherEvent['intensity'], durationHours: 1, startDays: 0,
  };
}

// --- Player ---
// Position is continuous tile space (y = south), unlike the 2D game's tile steps.
const start  = save ? { x: save.startX, y: save.startY } : findStart();
const player = { x: num('x', save?.x ?? start.x), y: num('y', save?.y ?? start.y), eye: 0, fly: params.has('fly') };
let yaw   = params.has('yaw') || !save ? -THREE.MathUtils.degToRad(num('yaw', 0)) : save.yaw; // URL yaw is a compass bearing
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
  if (e.metaKey || e.ctrlKey || e.target instanceof HTMLInputElement) return;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  if (!e.repeat && e.code === 'KeyP') setPaused(!paused);
  else if (!e.repeat && e.code === 'Escape') {
    if (!paused && expedition.action) expedition.cancelAction();
    else setPaused(!paused);
  }
  if (isPaused()) return;
  if (!e.repeat) act(e.code);
  keys.add(e.code);
});
addEventListener('keyup', e => {
  // macOS never sends keyup for keys released while Cmd is held.
  if (e.key === 'Meta') keys.clear(); else keys.delete(e.code);
});
addEventListener('blur', () => { if (!autorun) setPaused(true); });

function act(code: string) {
  if (code === 'KeyF') { player.fly = !player.fly; expedition.cancelAction(); return; }
  if (code === 'KeyM') { toggleMouseLook(); return; }
  const id = { KeyG: 'forage', KeyC: 'build_campfire', KeyR: 'rest' }[code];
  if (!id || player.fly) return;
  // The same key or button again stops the action.
  if (expedition.action?.id === id) { expedition.cancelAction(); return; }
  const { x, y } = player;
  let refusal: string | null = null;
  if (code === 'KeyG') refusal = expedition.startForage(x, y);
  if (code === 'KeyR') refusal = expedition.startRest(x, y);
  if (code === 'KeyC') {
    const reach = FIRE_DISTANCE / settings.metresPerTile;
    refusal = expedition.startCampfire(x, y, x - Math.sin(yaw) * reach, y - Math.cos(yaw) * reach);
  }
  if (refusal) hud.say(refusal);
}

let dead = false;
let paused = !autorun;
const isPaused = () => dead || paused;

function setPaused(on: boolean) {
  if (dead) return;
  paused = on;
  overlay.hidden = !on;
  gui.show(on);
  if (!on) return;
  keys.clear();
  document.exitPointerLock();
  persist();
}
overlay.addEventListener('click', () => setPaused(false));

// Looking around: hold any mouse button on the world and drag. M captures the
// mouse instead, so it looks without dragging, until M or Esc.
const view = renderer.domElement;
const DRAG_LOOK = 0.004, FREE_LOOK = 0.0022; // radians per pixel
const TURN_SPEED = 1.9;                       // radians per second, arrow keys

function look(e: MouseEvent, sensitivity: number) {
  yaw  -= e.movementX * sensitivity;
  pitch = THREE.MathUtils.clamp(pitch - e.movementY * sensitivity, -1.55, 1.55);
}
function toggleMouseLook() {
  if (document.pointerLockElement) document.exitPointerLock();
  // Browsers refuse a new capture for a moment after Esc.
  else Promise.resolve(view.requestPointerLock()).catch(() => hud.say('Press M again to capture the mouse.'));
}
view.addEventListener('pointerdown', e => { view.setPointerCapture(e.pointerId); view.classList.add('dragging'); });
for (const type of ['pointerup', 'pointercancel'] as const) {
  view.addEventListener(type, () => view.classList.remove('dragging'));
}
view.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointermove', e => {
  if (isPaused()) return;
  if (document.pointerLockElement) look(e, FREE_LOOK);
  else if (view.classList.contains('dragging')) look(e, DRAG_LOOK);
});

// --- Tuning panel ---
const gui = new GUI({ title: 'Tuning' }).close();
const rescale = () => { applyScale(); trees.clear(); player.eye = Math.max(player.eye, floorHeight(player.x, player.y).eye); };
gui.add(settings, 'metresPerTile', 2, 12, 0.5).name('metres per tile').onFinishChange(rescale);
gui.add(settings, 'verticalScale', 0.25, 3, 0.05).name('vertical scale').onFinishChange(rescale);
gui.add(settings, 'walkSpeed', 1.5, 30, 0.5).name('walk speed (m/s)');
gui.add(settings, 'viewDistance', 800, 8000, 100).name('view distance (m)').onFinishChange(applyScale);
gui.add(expedition, 'hour', 0, 23.75, 0.25).name('hour of day').decimals(2).listen();
gui.add(settings, 'weather', ['natural', 'clear', 'overcast', ...['fog', 'rain', 'thunderstorm', 'blizzard'].flatMap(w => [1, 2, 3].map(i => w + i))])
  .onChange(applyWeatherSetting);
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

const groundPoint = (x: number, y: number) => new THREE.Vector3(
  x * settings.metresPerTile, terrain.sample(x, y).height * settings.verticalScale, y * settings.metresPerTile);

// --- Loop ---
const held = (...codes: string[]) => (codes.some(c => keys.has(c)) ? 1 : 0);

function move(dt: number) {
  const forward = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown');
  const strafe  = held('KeyD') - held('KeyA');
  yaw += (held('ArrowLeft') - held('ArrowRight')) * TURN_SPEED * dt;
  const from = { x: player.x, y: player.y };
  let rise = 0, running = false;

  if (forward || strafe) {
    const len = Math.hypot(forward, strafe);
    const dx = (-Math.sin(yaw) * forward + Math.cos(yaw) * strafe) / len;
    const dy = (-Math.cos(yaw) * forward - Math.sin(yaw) * strafe) / len;
    const wantsToRun = held('ShiftLeft', 'ShiftRight') > 0;
    let speed = settings.walkSpeed;
    if (player.fly) {
      speed *= wantsToRun ? 25 : 10;
    } else {
      const probe = 0.5; // tiles
      rise = (terrain.sample(player.x + dx * probe, player.y + dy * probe).height - terrain.sample(player.x, player.y).height)
        * settings.verticalScale / (probe * settings.metresPerTile);
      const travel = expedition.travel(player.x, player.y, rise, wantsToRun);
      running = travel.running;
      speed *= travel.speed;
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
    const tilesMoved = Math.hypot(player.x - from.x, player.y - from.y);
    expedition.update(dt, player.x, player.y, tilesMoved, rise, running).forEach(hud.say);
    if (expedition.dead) die();
  }
}

function persist() {
  if (dead || autorun) return;
  saveFirstPerson(seed, {
    x: player.x, y: player.y, startX: start.x, startY: start.y, yaw, expedition: expedition.toSave(),
  });
}
setInterval(() => { if (!isPaused()) persist(); }, AUTOSAVE_SECONDS * 1000);
addEventListener('pagehide', persist);

function die() {
  dead = true; // also stops persist(), so the last autosave survives
  document.exitPointerLock();
  keys.clear();
  const restart = () => { deleteFirstPerson(seed); location.reload(); };
  hud.showDeath(loadFirstPerson(seed) ? () => location.reload() : null, restart);
}

const debug = document.getElementById('debug')!;
let fps = 60;
function updateDebug() {
  if (overlay.hidden && !autorun) return;
  const s = terrain.sample(player.x, player.y);
  debug.textContent =
    `${terrain.biomeOf(s)} · ${Math.round(s.height * settings.verticalScale)} m · tile ${Math.floor(player.x)}, ${Math.floor(player.y)}\n` +
    `seed ${seed} · ${Math.round(fps)} fps · ${renderer.info.render.triangles.toLocaleString()} triangles`;
}

let last = performance.now(), clock = 0;
function tick(now: number) {
  requestAnimationFrame(tick);
  const raw = Math.max(0.001, (now - last) / 1000);
  last = now;
  fps += (1 / raw - fps) * 0.05;
  const dt = isPaused() ? 0 : Math.min(raw, 0.1);
  if (dt) move(dt);
  clock += dt;

  ground.update(player.x, player.y, 5);
  if (settings.trees) trees.update(player.x, player.y, 2);

  camera.position.set(player.x * settings.metresPerTile, player.eye, player.y * settings.metresPerTile);
  camera.rotation.set(pitch, yaw, 0);

  const { weather } = expedition.conditions(player.x, player.y);
  weatherFx.update(dt, clock, weather, camera.position, env.daylight);
  env.update(camera, expedition.hour, settings.viewDistance, clock, weatherFx.sky);
  fires.update(expedition.fires, clock, camera.position, groundPoint);
  renderer.render(scene, camera);
  hud.update(now, {
    x: player.x, y: player.y, startX: start.x, startY: start.y,
    headingDeg: -THREE.MathUtils.radToDeg(yaw), flying: player.fly,
  });
  updateDebug();
}

overlay.hidden = autorun;
gui.show(!autorun);
applyWeatherSetting();
weatherFx.snapTo(expedition.conditions(player.x, player.y).weather);
applyScale();
resize();
player.eye = floorHeight(player.x, player.y).eye + num('fly', 0);
ground.update(player.x, player.y, Infinity);
trees.update(player.x, player.y, Infinity);
requestAnimationFrame(tick);
