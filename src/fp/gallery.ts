// Draws one picture of every landmark, for landmarks.html.

import * as THREE from 'three';
import { Environment, createGroundMaterial, createModelMaterial } from './environment';
import { KINDS, describe, heightOf, kindOf, kindsWith, type Reach } from './landmarks';
import { createModelObject } from './landmarkModels';
import { buildModel } from './landmarkShapes';
import type { Model } from './modelBuilder';
import { ROADSIDE, type RoadsideKind } from './roadside';
import { ROADSIDE_HEIGHT, buildRoadside } from './roadsideShapes';
import type { ShapeId } from './wonders';
import { SHAPE_VARIANTS, SHAPE_WORDS, wonderModel } from './wonderShapes';

const WIDTH = 460, HEIGHT = 380;
const TITLES: Record<Reach, string> = { far: 'Far', mid: 'Middle distance', near: 'Near' };

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(WIDTH, HEIGHT);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, WIDTH / HEIGHT, 0.1, 5000);
const env = new Environment(scene), material = createModelMaterial(2.2, true, false, 0, false, null, true);

// A patch of ground, or water.
function groundPatch(hex: string): THREE.Mesh {
  const g = new THREE.PlaneGeometry(2400, 2400, 200, 200).rotateX(-Math.PI / 2), p = g.getAttribute('position');
  g.computeVertexNormals();
  const c = new THREE.Color(hex), colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(g, createGroundMaterial());
}
const grass = groundPatch('#6f8a45'), water = groundPatch('#2c5f7e');
scene.add(grass, water);

interface Picture { model: () => Model; height: number; isWet: boolean; canvas: HTMLCanvasElement }

function draw({ model: build, height, isWet }: Picture, isNight: boolean, canvas: HTMLCanvasElement) {
  const model = createModelObject(build(), material);
  scene.add(model);
  grass.visible = !isWet;
  water.visible = isWet;

  // Frame it by whichever is larger, height or breadth.
  const box = new THREE.Box3();
  box.setFromBufferAttribute((model as THREE.Mesh<THREE.BufferGeometry>).geometry.getAttribute('position') as THREE.BufferAttribute);
  const breadth = Math.max(box.max.x - box.min.x, (box.max.z - box.min.z) * 0.8);
  const size = Math.max(height * 1.25, breadth * 0.95), away = size * 1.9;
  const middle = (box.min.x + box.max.x) / 2;
  camera.position.set(middle + away * 0.42, height * 0.35 + size * 0.22, away * 0.95);
  camera.lookAt(middle, height * 0.44, 0);
  camera.updateMatrixWorld();
  // Uncluttered weather, at mid-morning or late at night.
  env.update(camera, isNight ? 23.5 : 10.5, 6000, 20, { cover: 0.15, gloom: 0, visibility: 1, flash: 0 } as Parameters<Environment['update']>[4]);
  renderer.render(scene, camera);
  canvas.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
  scene.remove(model);
}

const night = document.getElementById('night') as HTMLInputElement;
const pictures: Picture[] = [];
function picture(section: HTMLElement, words: string, notes: string[], p: Omit<Picture, 'canvas'>) {
  const figure = document.createElement('figure'), canvas = document.createElement('canvas'), caption = document.createElement('figcaption');
  canvas.width = renderer.domElement.width;
  canvas.height = renderer.domElement.height;
  caption.append(words, document.createElement('br'), Object.assign(document.createElement('small'), { textContent: notes.join(' · ') }));
  figure.append(canvas, caption);
  section.append(figure);
  pictures.push({ ...p, canvas });
}
function heading(text: string) {
  const section = document.createElement('section'), title = document.createElement('h2');
  title.textContent = text;
  document.querySelector('main')!.append(title, section);
  return section;
}

for (const reach of ['far', 'mid', 'near'] as const) {
  const kinds = kindsWith(reach);
  const section = heading(`${TITLES[reach]} (${kinds.reduce((n, k) => n + Object.keys(kindOf(k).variants).length, 0)})`);
  for (const kind of kinds) for (const variant of Object.keys(kindOf(kind).variants)) {
    const { water: isWet, chance } = kindOf(kind);
    const notes = [`${kind}.${variant}`, `${heightOf({ kind, variant })} m`, ...isWet ? ['water'] : [], ...chance ? ['rare'] : []];
    picture(section, describe({ kind, variant }), notes, { model: () => buildModel(kind, variant), height: heightOf({ kind, variant }), isWet: !!isWet });
  }
}

// What stands by the old roads, never named in directions (roadside.ts).
const ROADSIDE_WORDS: Record<RoadsideKind, string> = { cairn: 'a cairn', niche: 'a wayside niche', footings: 'footings of a building', station: 'a way station' };
const besides = Object.entries(ROADSIDE) as [RoadsideKind, (typeof ROADSIDE)[RoadsideKind]][];
const roadsideSection = heading(`Beside the roads, not in directions (${besides.reduce((n, [, k]) => n + k.variants.length, 0)})`);
for (const [kind, { variants }] of besides) for (const variant of variants) {
  const height = ROADSIDE_HEIGHT[`${kind}.${variant}`];
  picture(roadsideSection, ROADSIDE_WORDS[kind], [`${kind}.${variant}`, `${height} m`], { model: () => buildRoadside(kind, variant), height: Math.max(height, 2), isWet: false });
}

// What the rare sights are made of (wonders.ts). Meadows and groves are best seen in the game: near=meadow.
const shapes = Object.entries(SHAPE_VARIANTS) as [ShapeId, number][];
const wonderSection = heading(`Rare sights, not in directions (${shapes.reduce((n, [, v]) => n + v, 0)})`);
for (const [shape, variants] of shapes) for (let v = 0; v < variants; v++) {
  const { geometry, solid } = wonderModel(shape, v), height = new THREE.Box3().setFromBufferAttribute(geometry.getAttribute('position') as THREE.BufferAttribute).max.y;
  picture(wonderSection, SHAPE_WORDS[shape], [`${shape}.${v}`, `${Math.round(height)} m`], { model: () => ({ geometry, solid, lights: [], plume: null }), height, isWet: shape === 'stack' });
}

const drawAll = () => pictures.forEach(p => draw(p, night.checked, p.canvas));
night.addEventListener('change', drawAll);
drawAll();
document.body.dataset.ready = String(KINDS.length);
