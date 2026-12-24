// Draws the animals for animals.html: all of them side by side moving, with
// buttons for each gait, turning to watch the mouse; then still, in profile and from three-quarters front,
// with a person for scale. ?only=moose shows one large from the side, front and
// above; ?strip=horse&gait=gallop shows one through a stride, frame by frame.

import * as THREE from 'three';
import { Environment, createGroundMaterial, createModelMaterial } from './environment';
import { createModelObject } from './landmarkModels';
import { HOOFED, HORSE_COATS, buildPerson, coatFor } from './animalShapes';
import { AnimalMesh } from './animalModels';
import { fishModel, raptorModel } from './wildlife';
import { BIRD_MODELS, buildBird } from './birdShapes';
import { BirdMesh } from './birdModels';
import { Sound, type AnimalCall } from './sound';
import { GALLOP, POSE_SIZE, TROT, WALK, advance, motionAt, pose, watch, type Motion } from './animalMotion';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.1, 5000);
const env = new Environment(scene), material = createModelMaterial(2.2, true);
const weather = { cover: 0.15, gloom: 0, visibility: 1, flash: 0 } as Parameters<Environment['update']>[4];

const ground = (() => {
  const g = new THREE.PlaneGeometry(2400, 2400, 10, 10).rotateX(-Math.PI / 2), n = g.getAttribute('position').count;
  const colors = new Float32Array(n * 3), c = new THREE.Color('#6f8a45');
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(g, createGroundMaterial());
})();
scene.add(ground);

const params = new URLSearchParams(location.search);
const only = params.get('only'), strip = params.get('strip');
const kinds = only ? [only] : strip ? [strip] : Object.keys(HOOFED);

// What each button does: a speed as a share of the animal's natural pace, and
// whether it's grazing or alert.
const ACTS: Record<string, { pace: number; graze?: number; alert?: number; rest?: number; howl?: number; rear?: number }> = {
  stand: { pace: 0 }, walk: { pace: WALK }, trot: { pace: TROT }, gallop: { pace: GALLOP },
  graze: { pace: 0, graze: 1 }, alert: { pace: 0, alert: 1 }, lie: { pace: 0, rest: 1 }, howl: { pace: 0, howl: 1 },
  rear: { pace: 0, alert: 1, rear: 1 },
};
const scratch = new Float32Array(POSE_SIZE);

function animal(kind: string, m: Motion = motionAt()): AnimalMesh {
  const mesh = new AnimalMesh(kind, 1);
  mesh.poseAt(0, pose(mesh.rig, m, scratch));
  return mesh;
}
// Sets an animal doing `name`, easing into it over about a second (at once if
// no dt). Watching something, it lifts its head from the grass.
const act = (mesh: AnimalMesh, name: string, m: Motion, dt = Infinity, watching = false) => {
  const a = ACTS[name], ease = 1 - Math.exp(-dt * 3);
  m.speed = a.pace * Math.sqrt(9.8 * mesh.rig.leg);
  m.graze += ((watching ? 0 : a.graze ?? 0) - m.graze) * ease;
  m.alert += ((a.alert ?? 0) - m.alert) * ease;
  m.rest += ((a.rest ?? 0) - m.rest) * ease;
  m.howl += ((a.howl ?? 0) - m.howl) * ease;
  m.rear += ((a.rear ?? 0) - m.rear) * ease;
};

function render(width: number, height: number, place: (group: THREE.Group) => void, look: (camera: THREE.PerspectiveCamera) => void): HTMLCanvasElement {
  renderer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  const group = new THREE.Group();
  place(group);
  scene.add(group);
  look(camera);
  camera.updateMatrixWorld();
  env.update(camera, 10.5, 6000, 20, weather);
  renderer.render(scene, camera);
  scene.remove(group);
  const canvas = document.createElement('canvas');
  canvas.width = renderer.domElement.width;
  canvas.height = renderer.domElement.height;
  canvas.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
  return canvas;
}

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
const side = -Math.PI / 2; // facing -x
// Something small shown alone is framed on its own, the person only partly in view.
const small = kinds.length === 1 && HOOFED[kinds[0]].build.shoulder < 0.5 ? row[0] : null;
const frame = (cam: THREE.PerspectiveCamera, width: number, height: number, from: THREE.Vector3) => {
  cam.fov = 14;
  cam.updateProjectionMatrix();
  const half = Math.tan(THREE.MathUtils.degToRad(14) / 2);
  if (small) {
    const size = HOOFED[small.kind].build.shoulder * 2;
    const fit = size / half * 0.9, y = size * 0.45;
    cam.position.set(small.at + from.x * fit, y + from.y * fit, from.z * fit);
    cam.lookAt(small.at, y, 0);
    return;
  }
  const middle = span / 2 - 0.3;
  const fit = Math.max(span / 2 / half / (width / height), 1.6 / half) * 1.1; // the whole row, and up to the tallest antlers
  cam.position.set(middle + from.x * fit, 1.2 + from.y * fit, from.z * fit);
  cam.lookAt(middle, 1.2, 0);
};
const placeRow = (group: THREE.Group, turn: number, m?: (kind: string) => Motion) => {
  group.add(createModelObject(buildPerson(), material));
  return row.map(({ kind, at }) => {
    const mesh = animal(kind, m?.(kind));
    mesh.rotation.y = turn;
    mesh.position.set(at, 0, 0);
    group.add(mesh);
    return mesh;
  });
};
const lineup = (width: number, height: number, turn: number, from: THREE.Vector3) =>
  render(width, height, group => placeRow(group, turn), cam => frame(cam, width, height, from));

const section = (title: string, id: string) => {
  const h = Object.assign(document.createElement('h2'), { textContent: title });
  const div = Object.assign(document.createElement(id === 'hoofed' ? 'section' : 'div'), { id });
  document.body.append(h, div);
  return div;
};

if (strip) {
  // One animal through a stride, eight frames.
  document.getElementById('top')!.remove();
  const gait = params.get('gait') ?? 'walk', box = section(`${HOOFED[strip].name}: ${gait}`, 'hoofed');
  const { shoulder, length } = HOOFED[strip].build, size = Math.max(shoulder * 1.5, length * 1.3);
  for (let i = 0; i < 8; i++) {
    const m = motionAt(i / 8);
    m.time = i * 0.4;
    const figure = document.createElement('figure');
    figure.append(render(460, 300, group => {
      const mesh = new AnimalMesh(strip, 1);
      act(mesh, gait, m);
      mesh.poseAt(0, pose(mesh.rig, m, scratch));
      mesh.rotation.y = side;
      group.add(mesh);
    }, cam => {
      cam.fov = 30;
      cam.updateProjectionMatrix();
      cam.position.set(0, shoulder * 0.6, size * 2.2);
      cam.lookAt(0, shoulder * 0.55, 0);
    }), Object.assign(document.createElement('figcaption'), { textContent: `${i}/8 of a stride` }));
    box.append(figure);
  }
} else {
  // Still, side by side, and each from three-quarters front.
  const still = section('Side by side, still', 'lineup');
  still.append(lineup(1400, only ? 600 : 330, side, new THREE.Vector3(0, 0.03, 1)));
  if (only) still.append(
    lineup(1400, 600, 0, new THREE.Vector3(0, 0.05, 1)),          // facing you
    lineup(1400, 600, side, new THREE.Vector3(0.3, 0.75, 0.6)),   // from above
  );
  if (!only) {
    // Every horse coat, side by side.
    const coats = section('Horse coats', 'coats');
    const total = HORSE_COATS.reduce((s, c) => s + c.weight, 0);
    let before = 0;
    const picks = HORSE_COATS.map(c => { const p = (before + c.weight / 2) / total; before += c.weight; return p; });
    const W = 1400, H = 300, gap = 3, wide = gap * (picks.length - 1);
    coats.append(render(W, H, group => picks.forEach((p, i) => {
      const mesh = animal('horse');
      mesh.coatAt(0, coatFor('horse', p, 0.5));
      mesh.rotation.y = side;
      mesh.position.set(i * gap - wide / 2, 0, (i % 2) * 0.8);
      group.add(mesh);
    }), cam => {
      cam.fov = 14;
      cam.updateProjectionMatrix();
      const dist = (wide / 2 + 1.5) / Math.tan(THREE.MathUtils.degToRad(7)) / (W / H);
      cam.position.set(0, 1.2 + dist * 0.05, dist);
      cam.lookAt(0, 1, 0);
    }));
    coats.append(Object.assign(document.createElement('p'), { textContent: HORSE_COATS.map(c => c.name).join(' · ') }));
  }
  if (!only) {
    // Hawk and eagle, as you'd see them overhead, and from the side with wings beating up.
    const birds = section('Hawk and eagle', 'birds');
    const W = 1400, H = 320;
    birds.append(render(W, H, group => {
      [false, true].forEach((eagle, i) => {
        for (const [k, from] of [[0, 'below'], [1, 'side']] as const) {
          const { object, wings } = raptorModel(eagle, material);
          object.position.set((i * 2 + k) * 2.3 - 5, 1.6, 0);
          if (from === 'below') { object.rotation.set(-Math.PI / 2 + 0.35, 0.3, 0); wings[0].rotation.z = 0.12; wings[1].rotation.z = -0.12; } // from beneath, as it glides
          else { object.rotation.set(0, -Math.PI / 2, 0); wings[0].rotation.z = 0.6; wings[1].rotation.z = -0.6; }
          group.add(object);
        }
      });
      // A trout leaping, from the side and a little above, its tail flexed.
      for (const [k, x] of [[0, 4.6], [1, 5.6]]) {
        const { object, tail } = fishModel(0.42, material);
        object.scale.setScalar(2);
        object.position.set(x, 1.6, 0);
        object.rotation.set(k ? -0.5 : 0.4, k ? -Math.PI / 2 : Math.PI / 2 - 0.4, 0);
        tail.rotation.y = k ? -0.4 : 0.4;
        group.add(object);
      }
    }, cam => {
      cam.fov = 30;
      cam.updateProjectionMatrix();
      cam.position.set(0, 1.6, 7.5);
      cam.lookAt(0, 1.6, 0);
    }));
    birds.append(Object.assign(document.createElement('p'), { textContent: 'hawk from below · hawk from the side · eagle from below · eagle from the side · trout leaping (twice life size)' }));

    // Water and land birds, each at rest, wings up and wings down, all drawn a metre long.
    const flock = section('Ducks, geese, crows and sparrows', 'flock');
    flock.append(render(1400, 380, group => {
      BIRD_MODELS.forEach((model, i) => {
        const poses: [number, number, number][] = [[0, 1, 0], [1.0, 0, -0.1], [-0.45, 0, 0.1]]; // flap, fold, pitch
        poses.forEach(([flap, fold, pitch], k) => {
          const mesh = new BirdMesh(model, 1), shape = buildBird(model);
          mesh.place(0, 0, 0, 0, 0, pitch, 0, flap, fold);
          mesh.count = 1;
          mesh.scale.setScalar(1 / shape.length);
          mesh.position.set(i * 2.2 - 4.4, k === 0 ? 0 : 1.1 + (k - 1) * 1.1, 0);
          mesh.rotation.y = -0.9;
          group.add(mesh);
        });
      });
    }, cam => {
      cam.fov = 30;
      cam.updateProjectionMatrix();
      cam.position.set(0, 2.8, 8.5);
      cam.lookAt(0, 1.1, 0);
    }));
    flock.append(Object.assign(document.createElement('p'), { textContent: `${BIRD_MODELS.join(' · ')}: at rest, wings up, wings down (each a metre long)` }));
  }
  const grid = section('Hoofed', 'hoofed');
  for (const kind of kinds) {
    const { name, build } = HOOFED[kind];
    const figure = document.createElement('figure'), caption = document.createElement('figcaption');
    const size = Math.max(build.shoulder * 1.6, build.length * 1.4, 1.9);
    figure.append(render(460, 340, group => {
      const mesh = animal(kind);
      mesh.rotation.y = 1.15;
      const person = createModelObject(buildPerson(), material);
      person.position.set(-build.length * 0.7 - 0.6, 0, -0.4);
      group.add(mesh, person);
    }, cam => {
      cam.fov = 30;
      cam.updateProjectionMatrix();
      cam.position.set(size * 1.1, size * 0.55, size * 2.4);
      cam.lookAt(-0.3, build.shoulder * 0.55, 0);
    }), caption);
    caption.append(name, document.createElement('br'),
      Object.assign(document.createElement('small'), { textContent: `${kind} · ${build.shoulder} m at the shoulder` }));
    grid.append(figure);
  }

  // Moving, on top: the renderer's own canvas, drawn every frame.
  const moving = document.getElementById('moving')!, buttons = document.getElementById('acts')!;
  const W = 1400, H = only ? 600 : 330;
  renderer.setSize(W, H);
  camera.aspect = W / H;
  frame(camera, W, H, new THREE.Vector3(0, 0.03, 1));
  const group = new THREE.Group();
  const motions = new Map<string, Motion>(kinds.map((k, i) => [k, motionAt(i * 0.37 % 1)]));
  const meshes = placeRow(group, side, k => motions.get(k)!);
  scene.add(group);
  moving.append(renderer.domElement);
  let current = params.get('gait') ?? 'walk';
  const show = () => buttons.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.textContent === current));
  for (const name of Object.keys(ACTS)) {
    const button = Object.assign(document.createElement('button'), { textContent: name });
    button.onclick = () => { current = name; show(); };
    buttons.append(button);
  }
  show();
  // Their calls, to listen to, at about 40 m; and hoofbeats of a herd going past.
  const calls = document.createElement('div');
  calls.style.marginTop = '6px';
  calls.append('Calls: ');
  const voice = new Sound();
  const CALLS: [string, () => void][] = [
    ...(['bleat', 'goat', 'bellow', 'grunt', 'whinny', 'snort', 'blow', 'stamp', 'thump', 'woof', 'quack', 'honk', 'caw', 'flurry', 'whirr', 'huff', 'roar', 'snarl', 'growl', 'whine'] as AnimalCall[])
      .map((c): [string, () => void] => [c, () => voice.call(c, 0, 0.6)]),
    ['wolves howling', () => voice.howl(5, 0.2, 0.6, 0.15)],
    ['one wolf howling', () => voice.howl(1, 0, 0.7, 0.05)],
    ['wolf padding by', () => { for (let i = 0; i < 16; i++) setTimeout(() => voice.pad(i / 8 - 1, 0.6, i === 9), i * 170); }],
    ['wolves far off', () => voice.howl(4, -0.4, 0.35, 0.85)],
    ...([['deer running', 0.3, 6.5], ['bison running', 1, 4.5], ['goats running', 0.08, 7]] as const)
      .map(([name, heavy, rate]): [string, () => void] => [name, () => {
        for (let i = 0; i < rate * 3; i++) setTimeout(() => voice.hoof(Math.sin(i / rate) * 0.5, 0.5 * (1 - Math.abs(i / (rate * 1.5) - 1)) + 0.1, heavy), i * 1000 / rate);
      }]),
  ];
  for (const [name, play] of CALLS) {
    const button = Object.assign(document.createElement('button'), { textContent: name });
    button.onclick = () => { voice.start(); setTimeout(play, 50); };
    calls.append(button);
  }
  buttons.after(calls);
  // Where the mouse points, on an upright plane a few metres in front of the
  // row: they turn to watch it, and back to the side when it leaves.
  const canvas = renderer.domElement, ray = new THREE.Raycaster(), facing = new THREE.Plane(new THREE.Vector3(0, 0, 1), -4);
  let pointer: THREE.Vector3 | null = null;
  canvas.addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera);
    pointer = ray.ray.intersectPlane(facing, new THREE.Vector3());
  });
  canvas.addEventListener('pointerleave', () => { pointer = null; });
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  let last = performance.now();
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    meshes.forEach((mesh, i) => {
      const m = motions.get(row[i].kind)!;
      act(mesh, current, m, dt, !!pointer);
      // Its bearing to the mouse, + to its left: facing +z turned by h, its
      // left is (cos h, -sin h) and ahead (sin h, cos h).
      const h = mesh.rotation.y;
      let want = wrap(side - h);
      if (pointer) {
        const dx = pointer.x - mesh.position.x, dz = pointer.z - mesh.position.z;
        want = Math.atan2(dx * Math.cos(h) - dz * Math.sin(h), dx * Math.sin(h) + dz * Math.cos(h));
      }
      watch(m, want, dt);
      mesh.rotation.y += m.turn * dt;
      advance(m, mesh.rig, dt);
      mesh.poseAt(0, pose(mesh.rig, m, scratch));
    });
    env.update(camera, 10.5, 6000, 20, weather);
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
document.body.dataset.ready = 'true';
