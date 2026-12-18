// Draws the animals for animals.html: all of them side by side in profile,
// then each from three-quarters front, with a person for scale.

import * as THREE from 'three';
import { Environment, createGroundMaterial, createModelMaterial } from './environment';
import { createModelObject } from './landmarkModels';
import { HOOFED, buildHoofed, buildPerson } from './animalShapes';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.1, 5000);
const env = new Environment(scene), material = createModelMaterial(2.2, true);

const ground = (() => {
  const g = new THREE.PlaneGeometry(2400, 2400, 10, 10).rotateX(-Math.PI / 2), n = g.getAttribute('position').count;
  const colors = new Float32Array(n * 3), c = new THREE.Color('#6f8a45');
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(g, createGroundMaterial());
})();
scene.add(ground);

function render(width: number, height: number, place: (group: THREE.Group) => void, look: (camera: THREE.PerspectiveCamera) => void): HTMLCanvasElement {
  renderer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  const group = new THREE.Group();
  place(group);
  scene.add(group);
  look(camera);
  camera.updateMatrixWorld();
  env.update(camera, 10.5, 6000, 20, { cover: 0.15, gloom: 0, visibility: 1, flash: 0 } as Parameters<Environment['update']>[4]);
  renderer.render(scene, camera);
  scene.remove(group);
  const canvas = document.createElement('canvas');
  canvas.width = renderer.domElement.width;
  canvas.height = renderer.domElement.height;
  canvas.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
  return canvas;
}

const object = (model: ReturnType<typeof buildPerson>) => createModelObject(model, material);
const only = new URLSearchParams(location.search).get('only'); // one animal, large, from the side, front and above
const kinds = only ? [only] : Object.keys(HOOFED);

// All in a row from left to right, facing left, a person first.
const GAP = 0.6;
const row: { kind: string; at: number }[] = [];
let x = 0.5;
for (const kind of kinds) {
  const { length, neck, head } = HOOFED[kind].build;
  const front = neck * 0.6 + head * 0.5, back = length / 2 + 0.25;
  x += GAP + length / 2 + front;
  row.push({ kind, at: x });
  x += back;
}
const span = x + 0.3;
const lineup = (width: number, height: number, turn: number, from: THREE.Vector3) => render(width, height, group => {
  group.add(object(buildPerson()));
  for (const { kind, at } of row) {
    const animal = object(buildHoofed(kind));
    animal.rotation.y = turn;
    animal.position.set(at, 0, 0);
    group.add(animal);
  }
}, cam => {
  cam.fov = 14;
  cam.updateProjectionMatrix();
  const half = Math.tan(THREE.MathUtils.degToRad(14) / 2), middle = span / 2 - 0.3;
  const fit = Math.max(span / 2 / half / (width / height), 1.6 / half) * 1.1; // the whole row, and up to the tallest antlers
  cam.position.set(middle + from.x * fit, 1.2 + from.y * fit, from.z * fit);
  cam.lookAt(middle, 1.2, 0);
});
const side = -Math.PI / 2; // facing -x
document.getElementById('lineup')!.append(lineup(1400, only ? 600 : 330, side, new THREE.Vector3(0, 0.03, 1)));
if (only) {
  document.getElementById('lineup')!.append(
    lineup(1400, 600, 0, new THREE.Vector3(0, 0.05, 1)),          // facing you
    lineup(1400, 600, side, new THREE.Vector3(0.3, 0.75, 0.6)),   // from above
  );
}

// Each from three-quarters front.
for (const kind of kinds) {
  const { name, build } = HOOFED[kind];
  const figure = document.createElement('figure'), caption = document.createElement('figcaption');
  const size = Math.max(build.shoulder * 1.6, build.length * 1.4, 1.9);
  figure.append(render(460, 340, group => {
    const animal = object(buildHoofed(kind));
    animal.rotation.y = 1.15;
    const person = object(buildPerson());
    person.position.set(-build.length * 0.7 - 0.6, 0, -0.4);
    group.add(animal, person);
  }, cam => {
    cam.fov = 30;
    cam.updateProjectionMatrix();
    cam.position.set(size * 1.1, size * 0.55, size * 2.4);
    cam.lookAt(-0.3, build.shoulder * 0.55, 0);
  }), caption);
  caption.append(name, document.createElement('br'),
    Object.assign(document.createElement('small'), { textContent: `${kind} · ${build.shoulder} m at the shoulder` }));
  document.getElementById('hoofed')!.append(figure);
}
document.body.dataset.ready = 'true';
