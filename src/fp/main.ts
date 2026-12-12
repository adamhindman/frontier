// First-person version of the game. Standalone page (first-person.html) that
// shares the 2D game's world generation and survival rules.
//
// URL params, mostly for testing: seed, x, y (tiles), yaw, pitch (degrees),
// hour, weather (type and intensity, e.g. rain3), fly (metres up), mpt (metres
// per tile), vs (vertical scale), run (start unpaused, ignoring any save), near
// (a site or feature id such as ruins_0, capital, route_turn: start beside it)
// and away (metres), gallery (line up every kind of landmark).

import * as THREE from 'three';
import GUI from 'three/examples/jsm/libs/lil-gui.module.min.js';
import { SEED } from '../constants';
import { MILES_PER_TILE } from '../playerStats';
import type { WeatherEvent, WeatherType } from '../weather';
import { createTerrain, findStart, METRES_PER_TILE } from './terrain';
import { TerrainMesh } from './terrainMesh';
import { Trees } from './trees';
import { Environment, createGroundMaterial, createWaterMaterial } from './environment';
import { Expedition } from './expedition';
import { WeatherFx } from './weatherFx';
import { CampfireSprites } from './campfires';
import { createHud, type Label } from './hud';
import { Journey } from './journey';
import { RuinSites } from './ruinSites';
import { KINDS, Landmarks, kindOf, type Landmark } from './landmarks';
import { LandmarkModels } from './landmarkModels';
import { Solids } from './solids';
import { castToGround, canSee } from './sight';
import { isModalOpen, showModal } from './modal';
import { randomRuinName } from '../ruins';
import { saveFirstPerson, loadFirstPerson, deleteFirstPerson, lastWorld } from './save';

const EYE_HEIGHT = 1.7;
const FIRE_DISTANCE = 2.2;  // metres in front of you
const AUTOSAVE_SECONDS = 20;
const SWIM_EYE   = 0.5; // eye height above the surface when out of depth

const params = new URLSearchParams(location.search);
const num = (key: string, fallback: number) => {
  const raw = params.get(key);
  return raw && Number.isFinite(Number(raw)) ? Number(raw) : fallback;
};
const seed = params.get('seed') ?? lastWorld() ?? localStorage.getItem('lastSeed') ?? SEED;

const settings = {
  metresPerTile: num('mpt', METRES_PER_TILE),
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
const solids  = new Solids();
const ruins   = new RuinSites(seed, solids);
const trees   = new Trees(terrain, world.scale, (x, y) =>
  ruins.covers(x * settings.metresPerTile, y * settings.metresPerTile) || landmarks.clears(x, y));
const env     = new Environment(scene);
world.add(ground.group, trees.group);
scene.add(ruins.group);

// --- Expedition ---
const autorun = params.has('run');
const save = autorun ? null : loadFirstPerson(seed);
const expedition = new Expedition(terrain, save?.expedition);
if (params.has('hour')) expedition.hour = num('hour', 9);
const weatherFx = new WeatherFx(scene);
const fires = new CampfireSprites();
scene.add(fires.group);
const lantern = new THREE.PointLight('#ff6a48', 0, 45, 1.4);
scene.add(lantern);

function applyWeatherSetting() {
  const [, type, intensity] = settings.weather.match(/^([a-z]+)([1-3])?$/) ?? [];
  expedition.weatherOverride = !type || type === 'natural' ? null : {
    type: type as WeatherType, intensity: Number(intensity ?? 2) as WeatherEvent['intensity'], durationHours: 1, startDays: 0,
  };
}

// --- Player ---
// Position is continuous tile space (y = south), unlike the 2D game's tile steps.
const start  = save ? { x: save.startX, y: save.startY } : findStart(terrain);
const journey = new Journey(
  terrain, expedition.stats, seed, { tileX: Math.round(start.x), tileY: Math.round(start.y) }, save?.journey);
const landmarks = new Landmarks(terrain, seed, params.has('gallery') ? gallery() : journey.route?.landmarks ?? [], journey.reserved, journey.start);
const landmarkModels = new LandmarkModels(landmarks, solids);
scene.add(landmarkModels.group);

// One of everything, in rows north of the start by how far off they're meant to be seen.
function gallery(): Landmark[] {
  const rows = { near: { y: 8, gap: 4 }, mid: { y: 22, gap: 9 }, far: { y: 75, gap: 22 } };
  return Object.entries(rows).flatMap(([reach, { y, gap }]) => {
    const all = KINDS.filter(k => kindOf(k).reach === reach).flatMap(kind => Object.keys(kindOf(kind).variants).map(variant => ({ kind, variant })));
    return all.map((l, i) => ({ ...l, id: `gallery:${l.kind}:${l.variant}`, rot: 0, x: num('x', start.x) + (i - (all.length - 1) / 2) * gap, y: num('y', start.y) - y }));
  });
}

const hud = createHud(expedition, journey, {
  act: code => { if (player.fly && !['KeyQ', 'KeyL', 'KeyN', 'KeyT'].includes(code)) hud.say('Land first (F).'); else act(code); },
  pause: () => setPaused(true),
  rename: id => { void namePlace(id); },
});
const player = { x: num('x', save?.x ?? start.x), y: num('y', save?.y ?? start.y), eye: 0, feet: 0, fly: params.has('fly') };
{
  const id = params.get('near');
  const site = [
    ...journey.sites.map(s => ({ id: s.id, x: s.tile.tileX, y: s.tile.tileY })), ...journey.route?.landmarks ?? [],
  ].find(s => s.id === id);
  if (site) { player.x = site.x; player.y = site.y + num('away', 60) / settings.metresPerTile; }
}
let yaw   = params.has('yaw') || !save ? -THREE.MathUtils.degToRad(num('yaw', 0)) : save.yaw; // URL yaw is a compass bearing
let pitch = THREE.MathUtils.degToRad(num('pitch', 0));

function floorHeight(x: number, y: number) {
  const s = terrain.sample(x, y);
  const eye = s.wet > 0
    ? Math.max(s.height * settings.verticalScale + EYE_HEIGHT, s.waterLevel * settings.verticalScale + SWIM_EYE)
    : s.height * settings.verticalScale + EYE_HEIGHT;
  // Standing on stonework, if there's any underfoot within a step's reach.
  const stone = solids.floorAt(x * settings.metresPerTile, y * settings.metresPerTile, player.feet);
  return { s, eye: stone === null ? eye : Math.max(eye, stone + EYE_HEIGHT) };
}

let countFrom = save?.countFrom ?? 0; // miles traveled when the distance counter was last reset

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
  if (code === 'KeyQ') { hud.toggleJournal(); return; }
  if (code === 'KeyN') { hud.toggleCompass(); return; }
  if (code === 'KeyT') { countFrom = expedition.stats.milesTraveled; return; }
  if (code === 'KeyL') { toggleLantern(); return; }
  if (code === 'KeyF') { player.fly = !player.fly; expedition.cancelAction(); return; }
  if (code === 'KeyM') { toggleMouseLook(); return; }
  if (code === 'KeyE' && !player.fly) {
    const ruin = journey.nameableAt(player.x, player.y);
    if (ruin) void namePlace(ruin.id);
    return;
  }
  const id = { KeyG: 'forage', KeyC: 'build_campfire', KeyR: 'rest', KeyV: 'survey' }[code];
  if (!id || player.fly) return;
  // The same key or button again stops the action.
  if (expedition.action?.id === id) { expedition.cancelAction(); return; }
  const { x, y } = player;
  let refusal: string | null = null;
  if (code === 'KeyG') refusal = expedition.startForage(x, y);
  if (code === 'KeyR') refusal = expedition.startRest(x, y);
  if (code === 'KeyC') {
    const reach = FIRE_DISTANCE / settings.metresPerTile;
    const fx = x - Math.sin(yaw) * reach, fy = y - Math.cos(yaw) * reach, m = settings.metresPerTile;
    refusal = solids.floorAt(fx * m, fy * m, Infinity) !== null || solids.floorAt(x * m, y * m, player.feet) !== null
      ? 'Build your fire on open ground, away from the stonework.'
      : expedition.startCampfire(x, y, fx, fy);
  }
  if (code === 'KeyV') {
    refusal = expedition.startSurvey(x, y);
    if (!refusal) beginSurvey();
  }
  if (refusal) hud.say(refusal);
}

function toggleLantern() {
  const { stats } = expedition;
  if (stats.worklightLantern > 0) stats.worklightOn = !stats.worklightOn;
}

// --- Naming places and completing quests ---
async function namePlace(id: string) {
  const place = journey.find(id);
  if (!place || place.fixed || isModalOpen()) return;
  const isRuin = id === 'capital' || id.startsWith('ruins_');
  if (isRuin && place.known !== 'found') { hud.say('Reach the ruins to name them.'); return; }
  const name = await ask({
    title: id === 'capital' ? 'Name the ancient capital' : isRuin ? 'Name the ruins' : 'Rename this place',
    text: [], confirm: 'Name it',
    input: { value: place.name.startsWith('Nameless') ? '' : place.name, random: isRuin ? randomRuinName : undefined },
  });
  if (!name) return;
  const done = journey.name(id, name);
  if (done) {
    buildRuins(); // the next site now exists
    const { stats } = expedition;
    await ask({
      title: done.isCapital ? 'The capital is found' : 'Quest complete',
      text: [
        done.isCapital ? `${done.name}. Your name will be remembered with it.` : `You explored ${done.name}.`,
        `Day ${Math.floor(stats.daysTraveled) + 1}. You’ve traveled ${stats.milesTraveled.toFixed(1)} miles, eaten ${stats.foodConsumed.toFixed(1)} lb of food and drunk ${stats.waterConsumed.toFixed(1)} gallons of water.`,
      ],
    });
    if (done.clue.length) await ask({ title: 'A clue', text: done.clue });
    if (done.artifact) {
      const { id: artifact, emoji, name: title, flavor } = done.artifact;
      await ask({ title: `${emoji} ${title}`, text: [flavor, ARTIFACT_USE[artifact]] });
    }
  }
  persist();
}

// What each artifact does here, where its 2D instructions don't apply.
const ARTIFACT_USE: Record<string, string> = {
  night_boots: 'You now walk 50% faster at night.',
  worklight_lantern: 'Press L or the Lantern button to light it. Its glow lets you survey at night.',
};

// Shows a dialog with the mouse free and no keys stuck down.
function ask(options: Parameters<typeof showModal>[0]) {
  keys.clear();
  document.exitPointerLock();
  return showModal(options);
}

// --- Surveying ---
const SPYGLASS_FOV = 18, SPYGLASS_FOV_MIN = 5, SPYGLASS_FOV_MAX = 45;
let surveyReading = '';
let spyglassFov = SPYGLASS_FOV;
const pointer = { x: 0, y: 0 }; // where the mouse was last pressed
const isSurveying = () => expedition.action?.id === 'survey';
// Sight stops where the haze swallows everything.
const sightRange = () => settings.viewDistance * weatherFx.sky.visibility * 0.95;

function beginSurvey() {
  spyglassFov = SPYGLASS_FOV;
  const { effects } = expedition.conditions(player.x, player.y);
  surveyReading = journey.survey(player.x, player.y, player.feet / settings.verticalScale, effects.surveyVisibilityMult <= 0.3);
  persist();
}

// The ground a screen position points at. Defaults to the crosshair.
function groundUnder(screenX = innerWidth / 2, screenY = innerHeight / 2) {
  const dir = new THREE.Vector3(screenX / innerWidth * 2 - 1, 1 - screenY / innerHeight * 2, 0.5)
    .unproject(camera).sub(camera.position).normalize();
  return castToGround(camera.position, dir, sightRange(), groundAt);
}

function describeTarget(): string {
  const hit = groundUnder();
  if (!hit) return '';
  const s = terrain.sample(hit.x / settings.metresPerTile, hit.z / settings.metresPerTile);
  if (journey.directions) return terrain.biomeOf(s).replace('_', ' ');
  const miles = hit.distance / settings.metresPerTile * MILES_PER_TILE;
  return `${terrain.biomeOf(s).replace('_', ' ')} · ${miles.toFixed(1)} mi · ${Math.max(0, Math.round((s.elev - 0.42) / 0.58 * 14400)).toLocaleString()} ft`;
}

// Anything notable near the middle of the glass, with nothing in the way?
function lookForSites() {
  const forward = camera.getWorldDirection(new THREE.Vector3());
  for (const { id } of journey.sites) {
    const peak = ruins.peak(id);
    if (!peak || peak.distanceTo(camera.position) > sightRange()) continue;
    const angle = THREE.MathUtils.radToDeg(forward.angleTo(peak.clone().sub(camera.position)));
    if (angle > camera.fov * 0.35 || !canSee(camera.position, peak, groundAt)) continue;
    const message = journey.spot(id);
    if (message) hud.say(message);
  }
}

async function nameSpot(screenX: number, screenY: number) {
  const hit = groundUnder(screenX, screenY);
  if (!hit) { hud.say('That’s too far away to make out.'); return; }
  const x = hit.x / settings.metresPerTile, y = hit.z / settings.metresPerTile;
  const s = terrain.sample(x, y);
  const biome = terrain.biomeOf(s).replace('_', ' ');
  const suggestion = biome[0].toUpperCase() + biome.slice(1) + (s.elev > 0.76 ? ' peak' : '');
  const name = await ask({ title: 'Name this place', text: [], confirm: 'Name it', input: { value: suggestion } });
  if (name) { journey.addLandmark(x, y, name, expedition.stats.daysTraveled); persist(); }
}

// Names over known places: everything in sight through the glass, and nearby or
// sought-after ones while walking. While there are directions to follow, only
// through the glass and without distances, so they don't do the navigating.
const LABEL_RANGE = 900; // metres
function labelsInView(): Label[] {
  const surveying = isSurveying(), labels: Label[] = [], guided = journey.directions !== null;
  if (guided && !surveying) return labels;
  const quest = journey.destination;
  for (const p of journey.places) {
    if (p.known === 'rumoured') continue;
    const at = ruins.peak(p.id) ?? groundPoint(p.tileX, p.tileY);
    at.y += 5;
    const distance = at.distanceTo(camera.position);
    if (distance > (surveying || p === quest ? sightRange() : Math.min(LABEL_RANGE, sightRange())) || distance < 12) continue;
    const screen = at.clone().project(camera);
    if (screen.z > 1 || Math.abs(screen.x) > 1 || Math.abs(screen.y) > 1) continue;
    if (guided && !canSee(camera.position, at, groundAt)) continue;
    const miles = distance / settings.metresPerTile * MILES_PER_TILE;
    labels.push({
      id: p.id, text: guided ? p.name : `${p.name} · ${miles.toFixed(1)} mi`, editable: !p.fixed,
      x: (screen.x + 1) / 2 * innerWidth, y: (1 - screen.y) / 2 * innerHeight,
    });
  }
  return labels;
}

let dead = false;
let paused = !autorun;
const isPaused = () => dead || paused || isModalOpen();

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
overlay.addEventListener('click', () => {
  setPaused(false);
  if (!save && !introShown) {
    introShown = true;
    void ask({
      title: 'The lost capital', confirm: 'Begin expedition',
      text: [
        'The ancient ruins scattered across this continent are remnants of a civilization lost to time. Legend holds that their great capital still stands, a discovery that would make your name eternal.',
        ...journey.directions ? [
          'Find and name four ruins to learn where it lies. All you have is a letter from someone who claims to have reached the first:',
          ...journey.directions,
          'The letter is in your journal (Q). Use your compass (N) and spyglass (V) to follow it. The compass also counts the miles you walk; press T at each landmark to start again from zero.',
        ] : [
          `Find and name four ruins to learn where it lies. The first are ${journey.activeQuests[0].description}.`.replace('are About', 'are about'),
          'Climb to high ground and survey (V) to take a bearing, and to spot ruins from afar.',
        ],
      ],
    }).then(() => hud.toggleJournal());
  }
});
let introShown = false;

// --- New game ---
let leaving = false; // stops the save on the way out from bringing the old game back
async function newGame() {
  const world = await ask({
    title: 'New game', confirm: 'Start',
    text: [
      `Name a world to explore. The same name always makes the same world. You’re in “${seed}” now.`,
      'You’ll start from scratch, erasing any progress in the world you name. Other worlds keep theirs.',
    ],
    input: { value: randomRuinName(), random: randomRuinName },
  });
  if (!world) return;
  persist(); // keep the game being left, unless it's the one restarting
  leaving = true;
  deleteFirstPerson(world);
  location.href = `${location.pathname}?seed=${encodeURIComponent(world)}`;
}

// Looking around: hold any mouse button on the world and drag. M captures the
// mouse instead, so it looks without dragging, until M or Esc.
const view = renderer.domElement;
const DRAG_LOOK = 0.004, FREE_LOOK = 0.0022; // radians per pixel
const TURN_SPEED = 1.9;                       // radians per second, arrow keys

function look(e: MouseEvent, sensitivity: number) {
  sensitivity *= camera.fov / settings.fov; // steadier through the spyglass
  yaw  -= e.movementX * sensitivity;
  pitch = THREE.MathUtils.clamp(pitch - e.movementY * sensitivity, -1.55, 1.55);
}
function toggleMouseLook() {
  if (document.pointerLockElement) document.exitPointerLock();
  // Browsers refuse a new capture for a moment after Esc.
  else Promise.resolve(view.requestPointerLock()).catch(() => hud.say('Press M again to capture the mouse.'));
}
view.addEventListener('pointerdown', e => {
  view.setPointerCapture(e.pointerId);
  view.classList.add('dragging');
  Object.assign(pointer, { x: e.clientX, y: e.clientY });
});
view.addEventListener('pointerup', e => {
  view.classList.remove('dragging');
  // A click rather than a drag.
  const still = Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) < 5;
  if (!still || e.button !== 0 || isPaused() || !isSurveying()) return;
  if (document.pointerLockElement) void nameSpot(innerWidth / 2, innerHeight / 2);
  else void nameSpot(e.clientX, e.clientY);
});
view.addEventListener('pointercancel', () => view.classList.remove('dragging'));
view.addEventListener('wheel', e => {
  if (!isSurveying()) return;
  spyglassFov = THREE.MathUtils.clamp(spyglassFov * Math.exp(e.deltaY * 0.0015), SPYGLASS_FOV_MIN, SPYGLASS_FOV_MAX);
}, { passive: true });
view.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointermove', e => {
  if (isPaused()) return;
  if (document.pointerLockElement) look(e, FREE_LOOK);
  else if (view.classList.contains('dragging')) look(e, DRAG_LOOK);
});

// --- Tuning panel ---
const gui = new GUI({ title: 'Tuning' }).close();
const rescale = () => { applyScale(); ruins.clear(); buildRuins(); landmarkModels.clear(); trees.clear(); player.eye = Math.max(player.eye, floorHeight(player.x, player.y).eye); };
gui.add(settings, 'metresPerTile', 2, 12, 0.5).name('metres per tile').onFinishChange(rescale);
gui.add(settings, 'verticalScale', 0.25, 3, 0.05).name('vertical scale').onFinishChange(rescale);
gui.add(settings, 'walkSpeed', 1.5, 30, 0.5).name('walk speed (m/s)');
gui.add(settings, 'viewDistance', 800, 8000, 100).name('view distance (m)').onFinishChange(applyScale);
gui.add(expedition, 'hour', 0, 23.75, 0.25).name('hour of day').decimals(2).listen();
gui.add(settings, 'weather', ['natural', 'clear', 'overcast', ...['fog', 'rain', 'thunderstorm', 'blizzard'].flatMap(w => [1, 2, 3].map(i => w + i))])
  .onChange(applyWeatherSetting);
gui.add(settings, 'fov', 50, 100, 1).onChange(resize);
gui.add(settings, 'trees').onChange((on: boolean) => { trees.group.visible = on; });
// Kept in here, away from the click-to-resume screen, so nobody starts over by accident.
gui.add({ newGame }, 'newGame').name('New game…');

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

const groundAt = (x: number, z: number) =>
  terrain.sample(x / settings.metresPerTile, z / settings.metresPerTile).height * settings.verticalScale;
function buildRuins() { ruins.sync(journey.sites, settings.metresPerTile, groundAt); }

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
    const stepX = dx * speed * dt / settings.metresPerTile, stepY = dy * speed * dt / settings.metresPerTile;
    const blocked = (x: number, y: number) =>
      !player.fly && solids.blocked(x * settings.metresPerTile, y * settings.metresPerTile, player.feet);
    // Slide along walls by trying each axis alone. Never trap someone already inside one.
    if (!blocked(player.x + stepX, player.y + stepY) || blocked(player.x, player.y)) { player.x += stepX; player.y += stepY; }
    else if (!blocked(player.x + stepX, player.y)) player.x += stepX;
    else if (!blocked(player.x, player.y + stepY)) player.y += stepY;
  }

  const floor = floorHeight(player.x, player.y).eye;
  if (player.fly) {
    player.eye += (held('Space') - held('KeyC')) * 80 * dt;
    player.eye = Math.max(player.eye, floor);
    player.feet = player.eye - EYE_HEIGHT;
  } else {
    player.feet = floor - EYE_HEIGHT;
    player.eye += (floor - player.eye) * (1 - Math.exp(-dt * 14));
    const tilesMoved = Math.hypot(player.x - from.x, player.y - from.y);
    expedition.update(dt, player.x, player.y, tilesMoved, rise, running).forEach(hud.say);
    journey.update(player.x, player.y).forEach(hud.say);
    if (expedition.dead) die();
  }
}

function persist() {
  if (dead || leaving || autorun) return;
  saveFirstPerson(seed, {
    x: player.x, y: player.y, startX: start.x, startY: start.y, yaw, countFrom, expedition: expedition.toSave(),
    journey: journey.toSave(),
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

let last = performance.now(), clock = 0, surveyedAt = 0, surveyTarget = '';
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
  landmarkModels.update(player.x, player.y, settings.viewDistance / settings.metresPerTile, settings.metresPerTile, groundAt);

  camera.position.set(player.x * settings.metresPerTile, player.eye, player.y * settings.metresPerTile);
  camera.rotation.set(pitch, yaw, 0);
  const surveying = isSurveying();
  const fov = surveying ? spyglassFov : settings.fov;
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov += (fov - camera.fov) * (1 - Math.exp(-raw * 12));
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
  if (surveying && now - surveyedAt > 150) {
    surveyedAt = now;
    surveyTarget = describeTarget();
    lookForSites();
  }
  lantern.position.copy(camera.position);
  lantern.intensity = expedition.stats.worklightOn ? 30 : 0;

  const { weather } = expedition.conditions(player.x, player.y);
  weatherFx.update(dt, clock, weather, camera.position, env.daylight);
  env.update(camera, expedition.hour, settings.viewDistance, clock, weatherFx.sky);
  fires.update(expedition.fires, clock, camera.position, groundPoint);
  renderer.render(scene, camera);
  hud.update(now, {
    x: player.x, y: player.y, headingDeg: -THREE.MathUtils.radToDeg(yaw), flying: player.fly,
    milesCounted: expedition.stats.milesTraveled - countFrom,
    survey: surveying ? { reading: surveyReading, target: surveyTarget } : null,
  });
  hud.updateLabels(labelsInView());
  updateDebug();
}

overlay.hidden = autorun;
gui.show(!autorun);
applyWeatherSetting();
weatherFx.snapTo(expedition.conditions(player.x, player.y).weather);
applyScale();
resize();
buildRuins();
player.feet = groundAt(player.x * settings.metresPerTile, player.y * settings.metresPerTile);
player.eye = floorHeight(player.x, player.y).eye + num('fly', 0);
ground.update(player.x, player.y, Infinity);
trees.update(player.x, player.y, Infinity);
requestAnimationFrame(tick);
