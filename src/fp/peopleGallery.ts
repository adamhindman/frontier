// Draws the nations and their houses for people.html: one live picture to look
// round, then stills. URL parameters: ?view=people|all|aurenni|…, style=both|chief|people, act=walk,
// hour=23, turn=0.6 and tilt=0.2 (radians), zoom=0.5, aim=0.7 (look that many metres higher, at faces).

import * as THREE from 'three';
import { Environment, createGroundMaterial, createModelMaterial } from './environment';
import { buildHome, type Home } from './homeShapes';
import { buildHumbleHome } from './humbleHomes';
import { createModelObject } from './landmarkModels';
import { randomFrom } from './landmarks';
import { ACTS, type Act } from './peopleMotion';
import { Person } from './peopleModels';
import { Smoke } from './smoke';
import { NATIONS, NATION_IDS, SKINS, HAIRS, lookFor, type Look, type NationId } from './peoples';

const W = 1400, H = 640;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, W / H, 0.1, 5000);
const env = new Environment(scene), material = createModelMaterial(2.2, true);
const weather = { cover: 0.15, gloom: 0, visibility: 1, flash: 0 } as Parameters<Environment['update']>[4];
const params = new URLSearchParams(location.search);

function patch(hex: string) {
  const g = new THREE.PlaneGeometry(2400, 2400, 10, 10).rotateX(-Math.PI / 2), n = g.getAttribute('position').count;
  const colors = new Float32Array(n * 3), c = new THREE.Color(hex);
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(g, createGroundMaterial());
}
const grass = patch('#6f8a45'), water = patch('#2c5f7e');
scene.add(grass, water);

// The same two people each time, given different complexions across the nations.
const pair = (nation: NationId): Look[] => {
  const i = NATION_IDS.indexOf(nation);
  return [
    { nation, woman: false, skin: SKINS[[3, 1, 4, 2][i]], hair: HAIRS[[0, 3, 1, 2][i]], dye: 0, style: 0.15, height: 1, breadth: 1.04 },
    { nation, woman: true, skin: SKINS[[1, 4, 2, 5][i]], hair: HAIRS[[2, 0, 3, 0][i]], dye: 1, style: 0.75, height: 0.95, breadth: 0.98 },
  ];
};

// ── The live picture ──────────────────────────────────────────────────────────

interface View { label: string; group: THREE.Group; people: { person: Person; sits: boolean }[]; smoke: Smoke[]; middle: THREE.Vector3; away: number; turn: number; tilt: number; water?: boolean; caption: string }

const homes = new Map<NationId, Home>(NATION_IDS.map(n => [n, buildHome(n)]));
const humbler = new Map<NationId, Home>(NATION_IDS.map(n => [n, buildHumbleHome(n)]));
const addSmoke = (view: Pick<View, 'group' | 'smoke'>, home: Home, x = 0, y = 0, z = 0) => {
  for (const [cx, cy, cz] of home.chimneys) {
    const s = new Smoke();
    s.position.set(x + cx, y + cy, z + cz);
    view.smoke.push(s); view.group.add(s);
  }
};

function peopleView(): View {
  const group = new THREE.Group(), people: View['people'] = [];
  NATION_IDS.forEach((n, i) => pair(n).forEach((look, k) => {
    const person = new Person(look, material, i * 1.7 + k * 0.6);
    person.position.x = (i - 1.5) * 2.1 + (k - 0.5) * 0.95;
    group.add(person);
    people.push({ person, sits: false });
  }));
  return { label: 'people', group, people, smoke: [], middle: new THREE.Vector3(0, 0.98, 0), away: 10.2, turn: 0, tilt: 0.05, caption: NATION_IDS.map(n => NATIONS[n].name).join('  ·  ') + ', from left to right: a man and a woman of each' };
}

// The houses to show: the chief's, everyone else's, or each beside the other.
const STYLES = { both: 'both', chief: 'the chief’s', people: 'everyone else’s' } as const;
type Style = keyof typeof STYLES;

// Adds a house and its people to a view, with its origin at (x, 0, z).
function settle(view: View, nation: NationId, home: Home, x: number, z: number, sitter: boolean) {
  const house = createModelObject(home.model, material);
  house.position.set(x, 0, z);
  view.group.add(house);
  addSmoke(view, home, x, 0, z);
  const looks = pair(nation);
  if (sitter) looks.push(lookFor(nation, true, randomFrom(`sitter-${nation}`)));
  looks.forEach((look, i) => {
    const person = new Person(look, material, i * 2.3), { at, facing } = home.stand[i] ?? home.seat;
    person.position.set(x + at[0], at[1], z + at[2]);
    person.rotation.y = facing;
    if (i === 2) { person.act = 'sit'; person.settle(); }
    view.group.add(person);
    view.people.push({ person, sits: i === 2 });
  });
}

function homeView(nation: NationId, style: Style): View {
  const grand = homes.get(nation)!, humble = humbler.get(nation)!, n = NATIONS[nation], both = style === 'both';
  const size = both ? { width: 18, height: 7.5 } : (style === 'people' ? humble : grand).size;
  const view: View = {
    label: n.name, group: new THREE.Group(), people: [], smoke: [], water: grand.water, turn: both ? 0.25 : 0.5, tilt: 0.12,
    middle: new THREE.Vector3(0, size.height * 0.42, 1.2), away: both ? 31 : Math.max(size.height * 3.2, size.width * 2.7),
    caption: `${both ? 'The chief’s house on the left, everyone else’s on the right. ' : ''}${n.name}: ${n.land}; ${n.descent}. Villages: ${n.villages.join(', ')}. People: ${[...n.men, ...n.women].join(', ')}.`,
  };
  if (style !== 'people') settle(view, nation, grand, both ? -6 : 0, 0, true);
  if (style !== 'chief') settle(view, nation, humble, both ? 6 : 0, 0, true);
  return view;
}

function allHomes(style: Style): View {
  const both = style === 'both', names = NATION_IDS.map(n => NATIONS[n].name).join('  ·  ');
  const view: View = { label: 'all houses', group: new THREE.Group(), people: [], smoke: [], middle: new THREE.Vector3(0, both ? 3 : 4, both ? 4 : 0), away: both ? 72 : style === 'people' ? 54 : 62, turn: both ? 0.12 : 0.35, tilt: both ? 0.28 : 0.1, caption: `${names}, from left to right${both ? ': the chief’s house behind, everyone else’s in front' : ''}` };
  NATION_IDS.forEach((n, i) => {
    const x = (i - 1.5) * (style === 'people' ? 11.5 : 14);
    if (style !== 'people') settle(view, n, homes.get(n)!, x, both ? -8 : 0, false);
    if (style !== 'chief') settle(view, n, humbler.get(n)!, x, both ? 10 : 0, false);
  });
  return view;
}

const makers: Record<string, (style: Style) => View> = { people: peopleView, all: allHomes, ...Object.fromEntries(NATION_IDS.map(n => [n, (style: Style) => homeView(n, style)])) };
const made = new Map<string, View>();
let view!: View, act = (params.get('act') ?? 'stand') as Act, hour = Number(params.get('hour') ?? 10.5);
let turn = 0, tilt = 0, zoom = 1;

const buttons = (id: string, names: [key: string, label: string][], current: () => string, pick: (key: string) => void) => {
  const row = document.getElementById(id)!;
  const all = names.map(([key, textContent]) => {
    const el = Object.assign(document.createElement('button'), { textContent });
    el.onclick = () => { pick(key); show(); };
    row.append(el);
    return { key, el };
  });
  const show = () => all.forEach(({ key, el }) => el.classList.toggle('on', key === current()));
  show();
};

let shown = '', style = (params.get('style') ?? 'both') as Style;
function open(key: string) {
  if (view) scene.remove(view.group);
  const id = `${key}-${style}`;
  if (!made.has(id)) made.set(id, makers[key](style));
  view = made.get(id)!;
  shown = key;
  scene.add(view.group);
  grass.visible = !view.water; water.visible = !!view.water;
  turn = view.turn; tilt = view.tilt; zoom = 1;
  document.getElementById('caption')!.textContent = view.caption;
}

// ── Stills ────────────────────────────────────────────────────────────────────

function still(box: string, height: number, looks: Look[], gap: number, outline: boolean) {
  const group = new THREE.Group(), wide = gap * looks.length;
  const black = new THREE.MeshBasicMaterial({ color: '#0c0f12', fog: false, side: THREE.DoubleSide });
  looks.forEach((look, i) => {
    const person = new Person(look, outline ? black : material, i * 1.3);
    person.position.x = (i + 0.5) * gap - wide / 2;
    person.rotation.y = outline && i % 2 ? 0.5 : 0.25;
    group.add(person);
  });
  scene.add(group);
  grass.visible = true; water.visible = false;
  renderer.setSize(W, height);
  camera.aspect = W / height; camera.fov = 12;
  camera.updateProjectionMatrix();
  const fit = Math.max(wide / 2 / (W / height), 1.15) / Math.tan(THREE.MathUtils.degToRad(6));
  camera.position.set(0, 1.1, fit);
  camera.lookAt(0, 1.02, 0);
  camera.updateMatrixWorld();
  env.update(camera, 10.5, 6000, 20, weather);
  renderer.render(scene, camera);
  scene.remove(group);
  const canvas = document.createElement('canvas');
  canvas.width = renderer.domElement.width; canvas.height = renderer.domElement.height;
  canvas.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
  document.getElementById(box)!.append(canvas);
}
still('outlines', 330, NATION_IDS.flatMap(pair), 1.1, true);
const rand = randomFrom('crowd');
still('crowd', 300, NATION_IDS.flatMap(n => [false, true, false, true].map(woman => lookFor(n, woman, rand))), 0.82, false);
// Every way a Hargan dresses their head and face: nine men, then three women.
const styled = (woman: boolean, style: number, k: number): Look => ({ ...lookFor('hargan', woman, randomFrom(`styles${k}`)), style, dye: k % 3 });
still('hargans', 300, [...Array.from({ length: 9 }, (_, k) => styled(false, k / 9 + 0.05, k)), ...[0.1, 0.45, 0.8].map((s, k) => styled(true, s, k))], 0.82, false);

// ── Running ───────────────────────────────────────────────────────────────────

renderer.setSize(W, H);
camera.aspect = W / H; camera.fov = 24;
camera.updateProjectionMatrix();
open(params.get('view') ?? 'people');
turn = Number(params.get('turn') ?? turn); tilt = Number(params.get('tilt') ?? tilt); zoom = Number(params.get('zoom') ?? zoom);
buttons('views', [['people', 'people'], ['all', 'all houses'], ...NATION_IDS.map((n): [string, string] => [n, NATIONS[n].name])], () => shown, open);
buttons('styles', Object.entries(STYLES), () => style, key => { style = key as Style; open(shown); });
buttons('acts', [...ACTS, 'hurt'].map((a): [string, string] => [a, a]), () => act, key => { act = key as Act; });
buttons('hours', [['10.5', 'morning'], ['17.6', 'evening'], ['23', 'night']], () => String(hour), key => { hour = Number(key); });

const canvas = renderer.domElement, ray = new THREE.Raycaster();
document.getElementById('live')!.append(canvas);
let pointer: THREE.Vector2 | null = null, dragging = false;
canvas.addEventListener('pointerdown', e => { dragging = true; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointerup', () => { dragging = false; });
canvas.addEventListener('pointerleave', () => { pointer = null; });
canvas.addEventListener('pointermove', e => {
  const r = canvas.getBoundingClientRect();
  pointer = new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
  if (dragging) { turn -= e.movementX * 0.006; tilt = THREE.MathUtils.clamp(tilt + e.movementY * 0.004, -0.02, 1.4); }
});
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = THREE.MathUtils.clamp(zoom * Math.exp(e.deltaY * 0.001), 0.2, 2.5); }, { passive: false });

const head = new THREE.Vector3(), target = new THREE.Vector3(), aimed = new THREE.Vector3();
const aim = Number(params.get('aim') ?? 0); // metres above the middle of the view to look at
let last = performance.now(), time = 0;
const tick = (now: number) => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now; time += dt;
  const away = view.away * zoom, middle = aimed.copy(view.middle).setY(view.middle.y + aim);
  camera.position.set(middle.x + Math.sin(turn) * Math.cos(tilt) * away, Math.max(0.3, middle.y + Math.sin(tilt) * away), middle.z + Math.cos(turn) * Math.cos(tilt) * away);
  camera.lookAt(middle);
  camera.updateMatrixWorld();
  if (pointer) ray.setFromCamera(pointer, camera);
  for (const { person, sits } of view.people) {
    person.act = sits ? 'sit' : act;
    person.gaze = null;
    if (pointer && !dragging) {
      // They look at a point on the mouse's ray, a little nearer than they stand.
      head.copy(person.position); head.y += 1.6;
      ray.ray.at(Math.max(1, ray.ray.origin.distanceTo(head) - 2.5), target);
      const dx = target.x - head.x, dz = target.z - head.z, a = Math.atan2(dx, dz) - person.rotation.y;
      person.gaze = { yaw: Math.atan2(Math.sin(a), Math.cos(a)), pitch: Math.atan2(target.y - head.y, Math.hypot(dx, dz)) };
    }
    person.update(dt);
  }
  env.update(camera, hour, 6000, time, weather);
  for (const s of view.smoke) s.update(time + 20, env.daylight);
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);
document.body.dataset.ready = 'true';
