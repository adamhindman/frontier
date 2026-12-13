// Draws one picture of every landmark, for landmarks.html.

import * as THREE from 'three';
import { Environment, createGroundMaterial, createModelMaterial, setHillsides } from './environment';
import { KINDS, describe, heightOf, kindOf, kindsWith, type KindId, type Reach } from './landmarks';
import { createModelObject } from './landmarkModels';
import { buildModel } from './landmarkShapes';

const WIDTH = 460, HEIGHT = 380;
const TITLES: Record<Reach, string> = { far: 'Far', mid: 'Middle distance', near: 'Near' };

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(WIDTH, HEIGHT);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, WIDTH / HEIGHT, 0.1, 5000);
const env = new Environment(scene), material = createModelMaterial(2.2, true);

// A patch of rolling ground, or flat water.
function groundPatch(hex: string, isHilly: boolean): THREE.Mesh {
  const g = new THREE.PlaneGeometry(2400, 2400, 200, 200).rotateX(-Math.PI / 2), p = g.getAttribute('position');
  if (isHilly) for (let i = 0; i < p.count; i++) p.setY(i, 26 * Math.exp(-((p.getX(i) / 90) ** 2) - ((p.getZ(i) + 70) / 70) ** 2));
  g.computeVertexNormals();
  const c = new THREE.Color(hex), colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(g, createGroundMaterial());
}
const grass = groundPatch('#6f8a45', false), hill = groundPatch('#6f8a45', true), water = groundPatch('#2c5f7e', false);
scene.add(grass, hill, water);

function draw(kind: KindId, variant: string, isNight: boolean, canvas: HTMLCanvasElement) {
  const isHillside = kind === 'hillside', height = isHillside ? 50 : heightOf({ kind, variant });
  const model = isHillside ? null : createModelObject(buildModel(kind, variant), material);
  if (model) scene.add(model);
  setHillsides(isHillside ? [{ x: 0, z: -35, radius: 54, pattern: ['red', 'ring', 'stripe'].indexOf(variant) }] : []);
  const isWet = !!kindOf(kind).water;
  grass.visible = !isWet && !isHillside;
  hill.visible = isHillside;
  water.visible = isWet;

  // Frame it by whichever is larger, height or breadth.
  const box = new THREE.Box3();
  if (model) box.setFromBufferAttribute((model as THREE.Mesh<THREE.BufferGeometry>).geometry.getAttribute('position') as THREE.BufferAttribute);
  const breadth = model ? Math.max(box.max.x - box.min.x, (box.max.z - box.min.z) * 0.8) : 90;
  const size = Math.max(height * 1.25, breadth * 0.95), away = size * 1.9;
  const middle = model ? (box.min.x + box.max.x) / 2 : 0;
  camera.position.set(middle + away * 0.42, height * 0.35 + size * 0.22, away * 0.95);
  camera.lookAt(middle, height * 0.44, 0);
  camera.updateMatrixWorld();
  // Uncluttered weather, at mid-morning or late at night.
  env.update(camera, isNight ? 23.5 : 10.5, 6000, 20, { cover: 0.15, gloom: 0, visibility: 1, flash: 0 } as Parameters<Environment['update']>[4]);
  renderer.render(scene, camera);
  canvas.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
  if (model) scene.remove(model);
}

const night = document.getElementById('night') as HTMLInputElement;
const pictures: { kind: KindId; variant: string; canvas: HTMLCanvasElement }[] = [];
for (const reach of ['far', 'mid', 'near'] as const) {
  const section = document.createElement('section'), title = document.createElement('h2');
  const kinds = kindsWith(reach);
  title.textContent = `${TITLES[reach]} (${kinds.reduce((n, k) => n + Object.keys(kindOf(k).variants).length, 0)})`;
  document.querySelector('main')!.append(title, section);
  for (const kind of kinds) for (const variant of Object.keys(kindOf(kind).variants)) {
    const figure = document.createElement('figure'), canvas = document.createElement('canvas'), caption = document.createElement('figcaption');
    canvas.width = renderer.domElement.width;
    canvas.height = renderer.domElement.height;
    const { water: isWet, forest, chance } = kindOf(kind);
    const notes = [`${kind}.${variant}`, ...kind === 'hillside' ? [] : [`${heightOf({ kind, variant })} m`], ...isWet ? ['water'] : forest ? ['woods too'] : [], ...chance ? ['rare'] : []];
    caption.append(describe({ kind, variant }), document.createElement('br'), Object.assign(document.createElement('small'), { textContent: notes.join(' · ') }));
    figure.append(canvas, caption);
    section.append(figure);
    pictures.push({ kind, variant, canvas });
  }
}
const drawAll = () => pictures.forEach(p => draw(p.kind, p.variant, night.checked, p.canvas));
night.addEventListener('change', drawAll);
drawAll();
document.body.dataset.ready = String(KINDS.length);
