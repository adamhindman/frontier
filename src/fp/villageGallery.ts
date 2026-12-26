// Walks you round a village, for village.html: on foot, or from above. URL
// parameters: nation=aurenni|hargan|lethmari|brennoi|meridian (the expedition's camp; size=one is the one at the City), size=village|two|one, view=foot|above,
// hour=23, x, z, turn and tilt (radians), zoom, cx and cz (what the view from
// above centres on), t (seconds to let pass first), pace=1 for the hours to pass
// as in the game (as from hour=20.5, to watch people go to bed), and
// seed=1, 2, 3… for which village of the nation, where they differ, and
// river (for the Lethmari) for one laid out along a river, snow=1 for winter, and
// leaves=turned or bare for fall.

import * as THREE from 'three';
import { AurenniVillage } from './aurenniVillage';
import { GATE_LONG, within } from './brennoiPlan';
import { BrennoiVillage } from './brennoiVillage';
import { Environment, createGroundMaterial, createModelMaterial, leavesUniform, snowUniform } from './environment';
import { HarganVillage } from './harganVillage';
import { AurenniHomestead, BrennoiHomestead, HarganHomestead, LethmariHomestead, type Families } from './homesteads';
import { LethmariVillage } from './lethmariVillage';
import './fonts';
import { PASSAGES, WELCOME, type Passage } from './briefing';
import { Sound } from './sound';
import { showSpeech } from './speech';
import { SECONDS_PER_DAY } from './expedition';
import { ExpeditionCamp, campTalk } from './expeditionCamp';
import { NATIONS, type PeopleId } from './peoples';
import type { Village } from './village';
import { Waterside } from './waterside';
import { Woodland } from './woodland';

const EYE = 1.65, PACE = 2.6, RUN = 6; // metres, and metres a second
const params = new URLSearchParams(location.search), number = (key: string, other: number) => Number(params.get(key) ?? other);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 5000);
const env = new Environment(scene), weather = { cover: 0.15, gloom: 0, visibility: 1, flash: 0 } as Parameters<Environment['update']>[4];
const land = new THREE.PlaneGeometry(2400, 2400, 10, 10).rotateX(-Math.PI / 2), green = new THREE.Color('#6f8a45');
land.setAttribute('color', new THREE.BufferAttribute(new Float32Array(land.getAttribute('position').count * 3).map((_, i) => green.toArray()[i % 3]), 3));
const meadow = new THREE.Mesh(land, createGroundMaterial()); // places on the water bring their own
scene.add(meadow);
// Each is built the first time you go there. `start` is where you come in.
const material = createModelMaterial(2.2, true);
snowUniform.value = number('snow', 0);
leavesUniform.value = { green: 0, turned: 1, bare: 2 }[params.get('leaves') ?? ''] ?? snowUniform.value * 2;
const VILLAGES = {
  aurenni: { whole: () => new AurenniVillage(material, String(which)), small: (n: Families) => new AurenniHomestead(material, n), start: [0.5, 24] },
  hargan: { whole: () => new HarganVillage(material, String(which)), small: (n: Families) => new HarganHomestead(material, n), start: [2.6, 44] },
  lethmari: { whole: () => new LethmariVillage(material, String(which), params.has('river')), small: (n: Families) => new LethmariHomestead(material, n), start: [0.5, 42] },
  brennoi: { whole: () => new BrennoiVillage(material, String(which)), small: (n: Families) => new BrennoiHomestead(material, n), start: [0, 60] }, // or rather outside its gate
  meridian: { whole: () => new ExpeditionCamp(material), small: () => new ExpeditionCamp(material, null), start: [0.7, 1] }, // the Commodore's camp by the sea, or the smaller one at the City
};
const nameOf = (w: Where) => w === 'meridian' ? 'The expedition' : NATIONS[w].name;
const VARIES = ['aurenni', 'brennoi', 'hargan', 'lethmari']; // nations whose villages differ
let which = number('seed', 1);
const SIZES = { village: 'village', two: 'two families', one: 'one family' };
type Where = keyof typeof VILLAGES;
type Size = keyof typeof SIZES;
const built = new Map<string, Village<PeopleId>>(), feet = new THREE.Vector3();
let where: Where, size: Size, village: Village<PeopleId>;
function visit(to: Where, how: Size) {
  if (village) scene.remove(village.group);
  where = to; size = how;
  const { whole, small, start } = VILLAGES[to], key = `${to} ${how}`;
  village = built.get(key) ?? (how === 'village' ? whole() : small(how === 'two' ? 2 : 1));
  built.set(key, village);
  scene.add(village.group);
  meadow.visible = !(village instanceof Waterside);
  stand(...(how === 'village' ? start : [1.5, 25]) as [number, number]);
  foot.turn = 0; foot.tilt = -0.02; above.tilt = overlook();
  if (village instanceof BrennoiVillage) { const { gate } = village.plan, { x, z } = within(gate, 0, GATE_LONG / 2 + 7); stand(x, z); foot.turn = gate.facing; }
  if (village instanceof AurenniVillage) { const { gate } = village.plan, { x, z } = within(gate, 0, 12); stand(x, z); foot.turn = gate.facing; } // on the old road
  if (village instanceof HarganVillage) { const { gate } = village.plan, { x, z } = within(gate, 0, 14); stand(x, z); foot.turn = gate.facing; } // outside, where the riders go round
  if (village instanceof LethmariVillage) { const { gate } = village.plan, { x, z } = within(gate, 0, 16); stand(x, z); foot.turn = gate.facing; } // up the road from the water
}
const varies = () => size === 'village' && VARIES.includes(where);
// Goes to another village of the same nation, and forgets this one, as there's no end of them.
function another(by: number) {
  if (!varies() || which + by < 1) return;
  village.group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  built.delete(`${where} ${size}`);
  which += by;
  visit(where, size);
}
const stand = (x: number, z: number) => feet.set(x, village.groundAt(x, z), z);
const middle = { x: number('cx', 0), z: number('cz', -4) };
const foot = { turn: 0, tilt: 0 }, above = { turn: 0.35, tilt: 0, zoom: number('zoom', 1) }, overlook = () => village instanceof Woodland ? 0.85 : 0.42; // steeper, to see in between trees
const asked = params.get('size') ?? '', nation = params.get('nation') ?? '';
visit(nation in VILLAGES ? nation as Where : 'aurenni', asked in SIZES ? asked as Size : 'village');
stand(number('x', feet.x), number('z', feet.z));

let view = params.get('view') ?? 'foot', hour = number('hour', 10.5);
const pace = number('pace', 0);
const looking = view === 'foot' ? foot : above;
Object.assign(looking, { turn: number('turn', looking.turn), tilt: number('tilt', looking.tilt) });

const fit = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; };
fit();
addEventListener('resize', fit);

const bar = document.getElementById('bar')!, help = document.getElementById('help')!;
const choice = (names: [string, string][], current: () => string, pick: (key: string) => void) => {
  const all = names.map(([key, textContent]) => {
    const el = Object.assign(document.createElement('button'), { textContent });
    el.onclick = () => { pick(key); show(); el.blur(); };
    bar.append(el);
    return { key, el };
  });
  const show = () => {
    all.forEach(({ key, el }) => el.classList.toggle('on', key === current()));
    help.textContent = view === 'foot' ? 'W A S D or arrows to walk, Shift to run, drag to look' : 'Drag to look round, scroll to come closer';
  };
  show();
};
const go = (to: Where, how: Size) => { if (to !== where || how !== size) { visit(to, how); showSteps(); } };
const space = () => bar.append(Object.assign(document.createElement('span'), { className: 'gap' }));
choice(Object.keys(VILLAGES).map((key): [string, string] => [key, nameOf(key as Where)]), () => where, key => go(key as Where, size));
space();
choice(Object.entries(SIZES), () => size, key => go(where, key as Size));
space();
choice([['foot', 'on foot'], ['above', 'from above']], () => view, key => { view = key; });
space();
choice([['10.5', 'morning'], ['17.6', 'evening'], ['23', 'night']], () => String(hour), key => { hour = Number(key); });
space();
const steps = [-1, 1].map(by => {
  const el = document.createElement('button');
  el.onclick = () => { another(by); showSteps(); el.blur(); };
  bar.append(el);
  return el;
});
const showSteps = () => {
  steps.forEach(el => { el.style.display = varies() ? '' : 'none'; });
  steps[0].textContent = '‹'; steps[0].disabled = which === 1;
  steps[1].textContent = `village ${which}: another ›`;
};
showSteps();

const canvas = renderer.domElement, held = new Set<string>();
let dragging = false;
const pressed = { x: 0, y: 0 };
canvas.addEventListener('pointerdown', e => { dragging = true; canvas.setPointerCapture(e.pointerId); Object.assign(pressed, { x: e.clientX, y: e.clientY }); });
canvas.addEventListener('pointerup', e => {
  dragging = false;
  if (Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 5) ask(e.clientX, e.clientY);
});
// In the expedition's camp, a click shows what someone there says (the Commodore,
// his briefing) or what there is to say of a thing in his tent.
const spokenTo = new Map<string, number>();
const voice = new Sound(); // only the Commodore's
const say = (pages: Passage[], isAloud = false) => {
  held.clear();
  if (isAloud) voice.start();
  showSpeech(pages, 'Close', () => voice.hush(), null, page => { if (isAloud) voice.orate(page.lines); });
};
function ask(sx: number, sy: number) {
  if (!(village instanceof ExpeditionCamp)) return;
  const caster = new THREE.Raycaster(), far = view === 'foot' ? 14 : 400;
  caster.setFromCamera(new THREE.Vector2(sx / innerWidth * 2 - 1, 1 - sy / innerHeight * 2), camera);
  const { origin, direction } = caster.ray, person = village.villagerOn(origin, direction, far);
  const found = view === 'foot' ? village.thingOn(origin, direction, person?.distance ?? far) : null, said = found?.gear ?? found?.thing;
  if (said) { say([{ title: found?.gear?.title ?? 'The Commodore’s tent', lines: said.lines }]); return; }
  if (!person) return;
  const isLater = size !== 'village'; // the camp at the City
  if (person.villager === village.commodore) { say(isLater ? WELCOME : PASSAGES, true); return; }
  const { role } = person.villager, times = spokenTo.get(role) ?? 0;
  spokenTo.set(role, times + 1);
  say([campTalk(role, times, isLater)]);
}
canvas.addEventListener('pointermove', e => {
  if (!dragging) return;
  if (view === 'foot') { foot.turn += e.movementX * 0.004; foot.tilt = THREE.MathUtils.clamp(foot.tilt + e.movementY * 0.004, -1.2, 1.2); }
  else { above.turn -= e.movementX * 0.005; above.tilt = THREE.MathUtils.clamp(above.tilt + e.movementY * 0.004, 0.04, 1.45); }
});
canvas.addEventListener('wheel', e => { e.preventDefault(); if (view === 'above') above.zoom = THREE.MathUtils.clamp(above.zoom * Math.exp(e.deltaY * 0.001), 0.12, 2.5); }, { passive: false });
addEventListener('keydown', e => { held.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); });
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => held.clear());

const WADE = -0.7; // metres: how deep you'll go in

// Walking, stopped by walls, by the edge of the terrace and by deep water.
function walk(dt: number) {
  const on = (...keys: string[]) => keys.some(k => held.has(k)) ? 1 : 0;
  const ahead = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'), side = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft');
  if (!ahead && !side) return;
  const step = (held.has('ShiftLeft') || held.has('ShiftRight') ? RUN : PACE) * dt / Math.hypot(ahead, side), s = Math.sin(foot.turn), c = Math.cos(foot.turn);
  const dx = (-s * ahead + c * side) * step, dz = (-c * ahead - s * side) * step;
  const groundAt = (x: number, z: number) => village.groundAt(x, z), height = (x: number, z: number) => Math.max(groundAt(x, z), village.solids.floorAt(x, z, feet.y) ?? -1);
  for (const [x, z] of [[feet.x + dx, feet.z + dz], [feet.x + dx, feet.z], [feet.x, feet.z + dz]]) {
    if (village.solids.blocked(x, z, feet.y) || groundAt(x, z) - feet.y > 0.65 || height(x, z) < WADE) continue;
    feet.set(x, height(x, z), z);
    return;
  }
}

let last = performance.now(), time = 0;
const frame = (dt: number) => {
  time += dt;
  hour = (hour + dt * pace * 24 / SECONDS_PER_DAY) % 24;
  if (view === 'foot') {
    walk(dt);
    camera.fov = 60;
    camera.position.set(feet.x, camera.position.y + (feet.y + EYE - camera.position.y) * (time < 0.2 ? 1 : 1 - Math.exp(-dt * 12)), feet.z);
    camera.rotation.set(foot.tilt, foot.turn, 0, 'YXZ');
  } else {
    const away = (size === 'village' ? 92 : 55) * above.zoom;
    camera.fov = 34;
    camera.position.set(middle.x + Math.sin(above.turn) * Math.cos(above.tilt) * away, 2 + Math.sin(above.tilt) * away, middle.z + Math.cos(above.turn) * Math.cos(above.tilt) * away);
    camera.lookAt(middle.x, 2, middle.z);
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  env.update(camera, hour, 6000, time, weather);
  village.update(dt, time, env.daylight, view === 'foot' ? camera.position : null, { hour, unseen: false });
};
for (let t = number('t', 0); t > 0; t -= 0.05) frame(0.05);
const tick = (now: number) => {
  frame(Math.min(0.05, Math.max(0, now - last) / 1000)); // the first can come before `last`
  last = now;
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);
document.body.dataset.ready = 'true';
