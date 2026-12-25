// Walks you round the City on level ground, for city.html: on foot, or from
// above. URL parameters: seed, at (one of City.VIEWS, such as observatory), or
// x, z, turn and tilt (radians); above, zoom, cx and cz for the view from above;
// hour=23, snow=1, leaves=turned or bare, and bar=0 to hide the buttons.

import * as THREE from 'three';
import { City } from './city';
import { Environment, createGroundMaterial, leavesUniform, snowUniform } from './environment';
import { Solids } from './solids';

const EYE = 1.65, PACE = 3.2, RUN = 9; // metres, and metres a second
const params = new URLSearchParams(location.search), number = (key: string, other: number) => Number(params.get(key) ?? other);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 5000);
const env = new Environment(scene), weather = { cover: 0.15, gloom: 0, visibility: 1, flash: 0 } as Parameters<Environment['update']>[4];
const land = new THREE.PlaneGeometry(2400, 2400, 10, 10).rotateX(-Math.PI / 2), green = new THREE.Color('#6f8a45');
land.setAttribute('color', new THREE.BufferAttribute(new Float32Array(land.getAttribute('position').count * 3).map((_, i) => green.toArray()[i % 3]), 3));
scene.add(new THREE.Mesh(land, createGroundMaterial()));
snowUniform.value = number('snow', 0);
leavesUniform.value = { green: 0, turned: 1, bare: 2 }[params.get('leaves') ?? ''] ?? snowUniform.value * 2;

const solids = new Solids(), city = new City(params.get('seed') ?? 'expedition-1', 0, 0, 0, 0, { warm: false, species: ['oak', 'birch'] }, solids);
const began = performance.now();
city.update(0, 0, 0, Infinity);
scene.add(city.group);
const took = performance.now() - began;

const feet = new THREE.Vector3();
let turned = 0, tilt = 0, above = params.has('above'), hour = number('hour', 10.5), zoom = number('zoom', 1);
const floorAt = (x: number, z: number, from: number) => Math.max(0, solids.floorAt(x, z, from) ?? 0);
function stand(name: string) {
  const [x, z, tx, tz] = City.VIEWS[name] ?? City.VIEWS.gate;
  feet.set(x, floorAt(x, z, 2.5), z);
  turned = Math.atan2(x - tx, z - tz); tilt = 0.05; above = false;
}
const wasAbove = above;
stand(params.get('at') ?? 'gate');
above = wasAbove;
if (params.has('x')) feet.set(number('x', 0), floorAt(number('x', 0), number('z', 0), number('y', 3)), number('z', 0));
turned = number('turn', above ? 0.4 : turned); tilt = number('tilt', above ? 0.5 : tilt);

const fit = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; };
fit();
addEventListener('resize', fit);

const bar = document.getElementById('bar')!, help = document.getElementById('help')!;
const button = (textContent: string, onclick: () => void) => bar.append(Object.assign(document.createElement('button'), { textContent, onclick }));
for (const name of Object.keys(City.VIEWS)) button(name, () => stand(name));
bar.append(Object.assign(document.createElement('span'), { className: 'gap' }));
button('from above', () => { above = true; tilt = 0.5; });
for (const [name, at] of [['morning', 10.5], ['evening', 18.2], ['night', 23]] as const) button(name, () => { hour = at; });
help.textContent = 'W A S D or arrows to walk, Shift to run, drag to look, scroll from above';
if (params.get('bar') === '0') bar.style.display = help.style.display = 'none';

const canvas = renderer.domElement, held = new Set<string>();
let dragging = false;
canvas.addEventListener('pointerdown', e => { dragging = true; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointerup', () => { dragging = false; });
canvas.addEventListener('pointermove', e => {
  if (!dragging) return;
  turned += e.movementX * (above ? -0.005 : 0.004);
  tilt = THREE.MathUtils.clamp(tilt + e.movementY * 0.004, above ? 0.05 : -1.3, 1.4);
});
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = THREE.MathUtils.clamp(zoom * Math.exp(e.deltaY * 0.001), 0.1, 3); }, { passive: false });
addEventListener('keydown', e => { held.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); });
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => held.clear());

function walk(dt: number) {
  const on = (...keys: string[]) => keys.some(k => held.has(k)) ? 1 : 0;
  const ahead = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'), side = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft');
  if (!ahead && !side) return;
  const step = (held.has('ShiftLeft') || held.has('ShiftRight') ? RUN : PACE) * dt / Math.hypot(ahead, side), s = Math.sin(turned), c = Math.cos(turned);
  const dx = (-s * ahead + c * side) * step, dz = (-c * ahead - s * side) * step;
  for (const [x, z] of [[feet.x + dx, feet.z + dz], [feet.x + dx, feet.z], [feet.x, feet.z + dz]]) {
    if (solids.blocked(x, z, feet.y)) continue;
    feet.set(x, floorAt(x, z, feet.y), z);
    return;
  }
}

let last = performance.now(), time = 0, eye = feet.y;
function tick(now: number) {
  const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
  last = now; time += dt;
  if (above) {
    const away = 300 * zoom, x = number('cx', 0), z = number('cz', 0);
    camera.fov = 34;
    camera.position.set(x + Math.sin(turned) * Math.cos(tilt) * away, 4 + Math.sin(tilt) * away, z + Math.cos(turned) * Math.cos(tilt) * away);
    camera.lookAt(x, 4, z);
  } else {
    walk(dt);
    eye += (feet.y - eye) * (1 - Math.exp(-dt * 12));
    camera.fov = 65;
    camera.position.set(feet.x, eye + EYE, feet.z);
    camera.rotation.set(tilt, turned, 0, 'YXZ');
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  env.update(camera, hour, 6000, time, weather);
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
let bytes = 0, triangles = 0;
city.group.traverse(o => { if (o instanceof THREE.Mesh && o.geometry.getAttribute('color')) { triangles += o.geometry.getAttribute('position').count / 3; for (const a of Object.values(o.geometry.attributes as Record<string, THREE.BufferAttribute>)) bytes += a.array.byteLength; } });
if (params.has('sizes')) console.warn(city.group.children.map(o => Math.round((o as THREE.Mesh).geometry.getAttribute('position').count / 3000)).join(' '));
document.body.dataset.note = `built in ${Math.round(took)} ms, ${Math.round(triangles / 1000)}k triangles, ${Math.round(bytes / 1e6)} MB, ${city.plan.lots.length} lots`;
document.body.dataset.ready = 'true';
