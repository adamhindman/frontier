// What each landmark looks like, by the kinds and variants in landmarks.ts.
// Metres, base at the origin, front facing +z. Anything that stands in water has
// its origin at the surface. Keep heights in step with LIBRARY. Hillsides aren't
// here: the ground material paints them.

import * as THREE from 'three';
import type { KindId } from './landmarks';
import { Builder, type Model, type Point } from './modelBuilder';
import { turn } from './solids';

const ROCK = '#8d7f6c', STONE = '#a3977c', PALE = '#cfc8b8', DARK = '#6d6250', SHADOW = '#1b1814';
const WOOD = '#6b5238', PLANK = '#7d6244', BONE = '#ddd5c0', DEADWOOD = '#d9d3c6', MOSS = '#5c6b3f';

const SHAPES: Record<Exclude<KindId, 'hillside'>, Record<string, (b: Builder) => void>> = {
  spire: {
    split(b) {
      b.limb([[0, -12, 0], [0, 12, 0], [0, 26, 0]], [21, 15, 12], ROCK, 10, 0.25);
      b.limb([[-6, 22, 0], [-10, 48, 0], [-13, 74, 1], [-15, 95, 2]], [8, 7, 4.5, 1.2], ROCK, 8, 0.3);
      b.limb([[6, 22, 0], [10, 44, 0], [14, 64, -1], [17, 80, -2]], [8, 6.5, 4, 1], ROCK, 8, 0.3);
      b.wall(0, 0, 30, 30, 26);
    },
    leaning(b) {
      b.limb([[0, -12, 0], [2, 12, 0], [9, 36, 0], [20, 62, 0], [34, 84, 0], [42, 94, 0]], [19, 15, 11.5, 9, 5, 1.2], ROCK, 10, 0.28);
      b.wall(0, 0, 27, 27, 30);
    },
    pierced(b) {
      b.limb([[0, -12, 0], [0, 14, 0], [0, 40, 0]], [20, 16, 14], ROCK, 10, 0.22);
      b.limb([[-9, 36, 0], [-13, 50, 0], [-11, 64, 0]], [6, 4.5, 5.5], ROCK, 8, 0.2);
      b.limb([[9, 36, 0], [13, 50, 0], [11, 64, 0]], [6, 4.5, 5.5], ROCK, 8, 0.2);
      b.limb([[0, 60, 0], [0, 72, 0], [1, 84, 0], [2, 95, 0]], [17, 11, 6, 1.2], ROCK, 10, 0.22);
      b.wall(0, 0, 29, 29, 40);
    },
  },
  giant_tree: {
    dead(b) {
      const W = DEADWOOD;
      b.limb([[0, -6, 0], [0, 6, 0], [1, 30, 0], [-1, 52, 1], [2, 74, 0]], [8, 5, 3.6, 2.4, 0.4], W, 9, 0.15);
      const arms: [number, number, number, number][] = [[0.3, 26, 24, 20], [2.4, 32, 26, 18], [4.3, 38, 22, 20], [1.3, 46, 18, 18], [3.5, 52, 15, 14], [5.5, 44, 20, 12]];
      for (const [a, y, reach, rise] of arms) {
        const x = Math.cos(a), z = Math.sin(a);
        b.limb([[0, y, 0], [x * reach * 0.5, y + rise * 0.3, z * reach * 0.5], [x * reach, y + rise, z * reach]], [1.8, 1.2, 0.25], W, 6, 0.15);
        b.limb([[x * reach * 0.5, y + rise * 0.3, z * reach * 0.5], [x * reach * 0.9 - z * 5, y + rise * 0.5, z * reach * 0.9 + x * 5]], [0.9, 0.2], W, 5, 0.1);
      }
      b.wall(0, 0, 9, 9, 40);
    },
    flat(b) {
      b.limb([[0, -6, 0], [0, 5, 0], [2, 30, 1], [0, 58, 0]], [8, 4.5, 3.2, 2.6], '#6b5238', 9, 0.15);
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
        b.limb([[0, 44 + i % 3 * 3, 0], [x * 14, 58, z * 14], [x * 25, 65, z * 25]], [1.8, 1.2, 0.6], '#6b5238', 6, 0.1);
        b.blob(x * 24, 68, z * 24, 17, 4.5, '#4d7437');
      }
      b.blob(0, 70, 0, 25, 5.5, '#587f3d');
      b.wall(0, 0, 8, 8, 40);
    },
    twin(b) {
      for (const s of [-1, 1]) {
        b.limb([[s * 2, -6, 0], [s * 5, 8, 0], [s * 13, 30, s], [s * 19, 54, s * 2]], [6, 4.2, 3, 2], '#5e4a35', 9, 0.15);
        b.blob(s * 20, 60, s * 2, 13, 14, '#3f6b33');
        b.blob(s * 25, 50, s * 8, 8, 7, '#4a7a3c');
        b.blob(s * 18, 49, s * -8, 8, 7, '#376030');
      }
      b.wall(0, 0, 16, 9, 12);
    },
  },
  tower: {
    leaning(b) {
      const lean = 0.2;
      const body = new THREE.CylinderGeometry(2.7, 3.4, 24, 12).translate(0, 8, 0).rotateZ(-lean);
      b.add(body, STONE, 0.16);
      b.add(new THREE.CylinderGeometry(3.4, 3.2, 1.6, 12).translate(0, 19, 0).rotateZ(-lean), STONE, 0.16);
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2;
        b.add(new THREE.BoxGeometry(1.3, 1.5, 1.1).translate(0, 20.5, 2.8).rotateY(a).rotateZ(-lean), STONE);
      }
      b.add(new THREE.BoxGeometry(1.4, 2.6, 1).translate(0, 1.4, 3), SHADOW, 0);
      b.wall(0.5, 0, 5.6, 5.6, 14);
    },
    broken(b) {
      const N = 12;
      // A round wall, standing full height on one side and fallen on the other.
      for (let i = 0; i < N; i++) {
        const a = i / N * Math.PI * 2, h = 4 + 15 * Math.max(0, Math.sin(a / 2)) ** 1.6;
        if (i === 0) continue;
        const g = new THREE.BoxGeometry(2.1, h + 6, 0.9).translate(0, (h - 6) / 2, 3.6).rotateY(a);
        b.add(g, STONE, 0.14);
        const [x, z] = turn(0, 3.6, a);
        b.solid.push({ x, z, w: 2.1, d: 0.9, rot: a, y0: -6, y1: h });
      }
      for (const [x, z, s] of [[1, 7, 1.6], [-2, 8.5, 1.2], [3, 10, 0.9], [-0.5, 5.5, 1.1], [4.5, 7, 0.8]]) {
        b.box(x, -1.5, z, s, 1.5 + s * 0.6, s * 1.2, STONE);
      }
    },
    twin(b) {
      for (const s of [-1, 1]) {
        const h = s < 0 ? 18 : 15;
        b.box(s * 4.6, -6, 0, 4.6, h + 6, 4.6, STONE).box(s * 4.6, h, 0, 5.4, 1, 5.4, STONE);
        b.add(new THREE.ConeGeometry(3.6, 4.5, 4).rotateY(Math.PI / 4).translate(s * 4.6, h + 3.2, 0), DARK);
        b.box(s * 4.6, 0, 2.2, 1.3, 2.5, 0.3, SHADOW, false);
      }
    },
  },
  dome: {
    whole(b) {
      b.add(new THREE.CylinderGeometry(8.4, 8.8, 9, 16).translate(0, -1.5, 0), STONE, 0.12);
      b.add(new THREE.SphereGeometry(8, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 3, 0), PALE, 0.1);
      b.add(new THREE.ConeGeometry(0.7, 2.6, 6).translate(0, 12, 0), STONE);
      b.box(0, -1, 8.2, 3, 4, 1.6, STONE, false).box(0, -1, 8.95, 1.6, 3.1, 0.2, SHADOW, false);
      b.wall(0, 0, 15, 15, 9);
    },
    broken(b) {
      b.add(new THREE.CylinderGeometry(8.4, 8.8, 7.6, 16).translate(0, -2.2, 0), STONE, 0.12);
      // A cracked eggshell: every side has lost a different amount, so it looks
      // broken from all round.
      const lost = [0.95, 1.25, 1.35, 1.15, 0.6, 0.25, 0.1, 0.3, 0.2, 0.7, 1.1, 0.75];
      lost.forEach((from, i) => {
        const slice = Math.PI * 2 / lost.length;
        const shell = (r: number) => new THREE.SphereGeometry(r, 2, 5, i * slice, slice, from, Math.PI / 2 - from).translate(0, 1.5, 0);
        b.add(shell(8), PALE, 0.1).add(shell(7.3), DARK, 0.1);
      });
      for (const [x, z, s] of [[2, -4, 2.2], [-3, -5, 1.7], [0, -10.5, 2], [5, -9.5, 1.4], [-5, -10, 1.2]]) b.box(x, -2, z, s, 3.5 + s * 0.5, s * 1.3, PALE, false);
      b.wall(0, 0, 15, 15, 6);
    },
  },
  arch: {
    single(b) { archway(b, 0, 16, 11); },
    triple(b) { for (const x of [-11, 0, 11]) archway(b, x, 11, 8); },
  },
  shrine: {
    roofless(b) {
      b.box(0, -3, 0, 6, 3.4, 6, STONE);
      for (const [x, h] of [[-2.2, 3.6], [2.2, 3.2]]) for (const z of [-2.2, 2.2]) b.box(x, 0.4, z, 0.8, z > 0 ? h : h - 0.9, 0.8, STONE);
      b.box(0, 0.4, -2.3, 3.6, 2.2, 0.6, STONE).box(0, 0.4, -0.3, 1.5, 1.1, 1, PALE);
    },
    peaked(b) {
      b.box(0, -3, 0, 6, 3.4, 6, STONE);
      for (const x of [-2, 2]) for (const z of [-2, 2]) b.box(x, 0.4, z, 0.7, 2.6, 0.7, STONE);
      b.box(0, 0.4, 0, 1.5, 1.1, 1.5, PALE);
      b.add(new THREE.ConeGeometry(4.3, 5.2, 4).rotateY(Math.PI / 4).translate(0, 5.6, 0), '#7a4636');
    },
  },
  stones: {
    row(b) { [4.2, 5.4, 4.6].forEach((h, i) => menhir(b, (i - 1) * 4.2, 0, h, i)); },
    ring(b) {
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2;
        menhir(b, Math.cos(a) * 7, Math.sin(a) * 7, 2.6 + (i * 7 % 5) * 0.35, -a);
      }
    },
  },
  strange_tree: {
    blue(b) {
      b.limb([[0, -2, 0], [0, 2, 0], [0.3, 5, 0]], [0.7, 0.5, 0.35], '#4d4038', 7, 0.1);
      b.blob(0.3, 7.6, 0, 4.2, 3.9, '#2f6fd6');
      b.wall(0, 0, 0.9, 0.9, 5);
    },
    coiled(b) {
      const n = 30, at = (i: number): [number, number, number] => {
        const t = i / n, r = 1.5 * (1 - t * 0.5);
        return [Math.cos(t * 15) * r, -1 + t * 12, Math.sin(t * 15) * r];
      };
      b.limb(Array.from({ length: n + 1 }, (_, i) => at(i)), Array.from({ length: n + 1 }, (_, i) => 0.62 - i / n * 0.5), '#b9ab94', 6, 0.05);
      b.wall(0, 0, 2.4, 2.4, 6);
    },
  },

  colossus: {
    headless(b) {
      plinth(b, 24, 18);
      b.posed([0, 3, 0], [0, 0, 0], () => {
        figure(b, 60);
        b.limb([[0, 48, 0], [0.6, 52, -0.4]], [3.4, 2.9], PALE, 8, 0.35, { cap: 0.1 });
      });
      // The head lies where it fell.
      b.posed([19, 3, 15], [0.5, 0.7, 1.25], () => face(b, 4.2));
      b.wall(0, 0, 20, 14, 30).wall(19, 15, 8, 8, 6);
    },
    kneeling(b) {
      plinth(b, 24, 34);
      b.posed([0, 2, -2], [0, 0, 0], () => {
        for (const s of [-1, 1]) {
          b.limb([[s * 5, 3, -13], [s * 5, 3, 0], [s * 5, 3.4, 10]], [2.6, 3.2, 3.4], PALE, 8, 0.08);
          b.limb([[s * 5, 3.5, 10], [s * 4.6, 9, 3], [s * 4, 14, -3]], [3.8, 4.2, 4.6], PALE, 8, 0.08);
          b.limb([[s * 9.5, 29, 0], [s * 11.5, 21, 3], [s * 7, 13.5, 9]], [2.8, 2.3, 1.9], PALE, 8, 0.08);
          b.box(s * 5.5, 11, 10.5, 3.4, 1.6, 5, PALE, false);
        }
        b.loft([[7, 8, 12], [6.4, 5.2, 19], [8, 5.2, 25], [10.5, 5, 30], [4, 3, 32]].map(([w, d, y]) => oval(w, d, y, -1)), PALE);
        b.posed([0, 35, 1.5], [0.3, 0, 0], () => face(b, 4.4));
        b.limb([[0, 30, 0], [0, 34, 1]], [2.6, 2.4], PALE, 8);
      });
      b.wall(0, 0, 20, 30, 20);
    },
    legs(b) {
      plinth(b, 24, 18);
      [[-1, 19, 3], [1, 24, 6]].forEach(([s, h, z]) => {
        b.box(s * 5.4, 3, z + 2.5, 6, 3, 12, PALE);
        b.limb([[s * 5.4, 3, z], [s * 5.4, 10, z], [s * 5.2, h * 0.65, z - 0.4], [s * 5, h + 2, z - 0.6]], [3, 3.3, 4.2, 3.9], PALE, 9, 0.14, { cap: 0.3 });
        b.wall(s * 5.4, z, 7, 7, h);
      });
      b.rock(17, 1, 4, 4, 3, 5, PALE).rock(-16, 0, 9, 3, 2.4, 3, PALE).rock(13, 0, -10, 5, 3, 3.4, PALE);
    },
  },
  bones: {
    ribs(b) {
      // A spine along x with ribs arching down to the ground on both sides.
      const spine = (x: number) => 23 - ((x - 2) / 13) ** 2 * 1.6;
      b.limb(Array.from({ length: 14 }, (_, i): Point => { const x = -36 + i * 5.4; return [x, Math.max(0, spine(x)), 0]; }),
        Array.from({ length: 14 }, (_, i) => 1.7 - Math.abs(i - 6) * 0.17), BONE, 7, 0.25);
      for (let i = 0; i < 9; i++) {
        const x = -22 + i * 5.5, y = spine(x), w = 12 * Math.sin((i + 1.6) / 11.5 * Math.PI) + 2;
        b.box(x, y, 0, 1.3, 3.6, 0.7, BONE, false);
        for (const s of [-1, 1]) {
          if (i === 6 && s > 0) { b.limb([[x, y, 0], [x, y * 0.95, s * w * 0.6], [x + 0.4, y * 0.72, s * w * 0.95]], [1, 0.9, 0.5], BONE, 6, 0.1); continue; }
          b.limb([[x, y, 0], [x, y * 0.95, s * w * 0.6], [x, y * 0.68, s * w], [x + 0.8, y * 0.3, s * w * 1.03], [x + 1.8, -4, s * w * 0.75]], [1, 1, 0.95, 0.8, 0.5], BONE, 6, 0.1);
          b.wall(x + 1.4, s * w * 0.88, 1.8, 2.6, 8);
        }
      }
    },
    skull(b) {
      b.posed([0, -2.2, 0], [0, 0, 0], () => {
      b.rock(0, 11, -5, 10, 9.5, 11, BONE, 0.07, 2);
      b.loft([[8.2, 7, 11, 3], [6.2, 5, 9, 11], [4.8, 3.6, 7, 19], [3.6, 2.4, 6, 24], [0.5, 0.5, 5.5, 25.5]]
        .map(([w, h, y, z]) => Array.from({ length: 11 }, (_, k): Point => { const a = k / 10 * Math.PI * 2; return [Math.cos(a) * w, y + Math.sin(a) * h, z]; })), BONE, 0.08);
      for (const s of [-1, 1]) {
        b.rock(s * 6.4, 13, 3.4, 2.7, 2.7, 2.2, SHADOW, 0.05).rock(s * 1.6, 8.2, 23.6, 0.9, 1.2, 1, SHADOW, 0.05);
        b.limb([[s * 7, 17, -6], [s * 16, 20, -9], [s * 23, 27, -7], [s * 23.5, 35, -1], [s * 20, 37, 4]], [3, 2.6, 2, 1.1, 0.2], '#a89a80', 8, 0.1);
        for (let i = 0; i < 6; i++) b.add(new THREE.ConeGeometry(0.75, 3.4, 5).rotateX(Math.PI).translate(s * (5.6 - i * 0.45), 2.6, 9 + i * 2.6), PALE);
      }
      });
      b.wall(0, -5, 18, 20, 18).wall(0, 14, 10, 20, 9);
    },
  },
  balanced_rock: {
    stem(b) {
      b.limb([[0, -10, 0], [0, 4, 0], [1, 14, 0], [1, 21, 0]], [13, 6.5, 3, 2.4], ROCK, 9, 0.22);
      b.rock(1.5, 31.5, 0, 18, 12, 14, ROCK, 0.12);
      b.wall(0, 0, 9, 9, 16);
    },
    stack(b) {
      b.rock(0, 6.5, 0, 14.5, 10, 13, ROCK, 0.1).rock(2, 22.5, 1, 10.5, 8, 10, '#9a8a74', 0.1).rock(-0.5, 35.5, 0, 7, 7, 7.5, ROCK, 0.1);
      b.wall(0, 0, 22, 20, 14);
    },
  },
  table_rock: {
    bare(b) { mesa(b); },
    tree(b) {
      mesa(b);
      b.limb([[2, 54, 0], [3, 61, 0], [1, 67, 0]], [1.4, 1, 0.7], WOOD, 7, 0.1);
      b.blob(1, 69, 0, 7.5, 4.6, '#4d7437').blob(6, 66, 2, 4, 2.6, '#587f3d').blob(-4.5, 66.5, -1, 4, 2.6, '#446a32');
    },
  },
  rent: {
    smoke(b) { fissure(b); b.plume = 'smoke'; },
    steam(b) { fissure(b, false); b.plume = 'steam'; },
  },
  sea_stack: {
    pillar(b) {
      b.limb([[0, -30, 0], [0, 0, 0], [1, 14, 0], [0, 28, 1], [1, 39, 0]], [15, 11, 8, 9, 6.5], ROCK, 10, 0.28, { cap: 0.3 });
      b.blob(1, 39.5, 0, 6.4, 2.2, MOSS);
      b.limb([[15, -30, 5], [14, 2, 5], [13, 9, 5]], [7, 4, 1.5], ROCK, 8, 0.3);
      b.wall(0, 0, 18, 18, 30);
    },
    arch(b) {
      b.limb([[-19, -30, 0], [-17, 0, 0], [-15.5, 12, 1], [-13, 21, 0]], [11, 8.5, 6.5, 6], ROCK, 10, 0.22);
      b.limb([[20, -30, 0], [18, 0, 0], [16.5, 11, -1], [14, 19, 0]], [9, 7, 5.5, 5.5], ROCK, 10, 0.22);
      b.rock(-9, 24, 0, 8, 6, 6.5, ROCK, 0.1).rock(1, 26, 0.5, 9, 4.6, 6, ROCK, 0.1).rock(10, 22.5, 0, 7.5, 5.4, 6, ROCK, 0.1);
      b.blob(-3, 29.4, 0, 8, 1.8, MOSS);
      b.wall(-15, 0, 14, 12, 12).wall(17, 0, 11, 11, 12);
    },
  },
  buried_statue: {
    head(b) {
      b.posed([0, 5.2, 0], [-0.1, 0, 0.12], () => face(b, 6.2));
      b.rock(6, 0, 4.5, 1.8, 1.4, 1.6, PALE).rock(-7, 0, 2, 1.4, 1, 1.4, PALE);
      b.wall(0, 0, 10, 10, 8);
    },
    hand(b) {
      b.limb([[0, -5, 0], [0, 1.5, 0]], [2.6, 2.7], PALE, 9, 0.05);
      b.loft([[2.6, 1.5, 1], [3.5, 1.5, 3.4], [3.7, 1.4, 6]].map(([w, d, y]) => oval(w, d, y)), PALE, 0.08);
      [[-2.6, 10.1], [-0.9, 11.5], [0.9, 11.2], [2.6, 9.4]].forEach(([x, tip]) =>
        b.limb([[x, 5.2, 0], [x * 1.12, (5.2 + tip) / 2 + 0.6, 0.2], [x * 1.2, tip, 1.5]], [0.95, 0.85, 0.6], PALE, 7, 0.06));
      b.limb([[2.8, 2.6, 0.3], [5, 4.6, 0.8], [5.8, 7, 1.7]], [1.2, 1, 0.65], PALE, 7, 0.06);
      b.wall(0, 0, 7, 3.6, 9);
    },
  },
  aqueduct: {
    stub(b) { aqueduct(b, [-15, -5, 5, 15], [[-15, 5], [-5, 5], [5, 5], [15, 2.6], [-17.6, 2.6]]); },
    gap(b) {
      aqueduct(b, [-25, -15, -5, 5, 15, 25], [[-25, 5], [-15, 5], [-5, 1.8], [3.2, 1.8], [5, 5], [15, 5]]);
      for (let i = 0; i < 6; i++) b.rock(b.random(-3.5, 3.5), 0.3, b.random(-3, 4), 1.4, 1, 1.2, STONE);
    },
  },
  ship: {
    upright(b) {
      b.posed([0, 1.6, 0], [0.16, 0, 0.04], () => {
        hull(b);
        b.box(-11.5, 4.6, 0, 7, 3, 6.6, PLANK, false).box(-11.5, 7.6, 0, 7.6, 0.5, 7.2, WOOD, false);
        b.limb([[1, 2, 0], [1, 9, 0], [1.4, 12.6, 0.3]], [0.5, 0.42, 0.34], WOOD, 7, 0.12);
        b.limb([[1, 10.4, -5.5], [1, 10.8, 5]], [0.16, 0.22], WOOD, 5);
        b.limb([[14, 5.6, 0], [21, 8.8, 0]], [0.35, 0.16], WOOD, 6);
        // What's left of the sail.
        b.loft([[[1, 10.5, -4.4], [1, 10.6, 1.5]], [[2, 7.6, -4], [1.9, 8.1, 0.6]], [[1.5, 5.4, -3.6], [1.6, 6.6, -1.2]]], '#b9ab8e');
        b.limb([[-6, 3, 0], [-6, 8.6, 0.2]], [0.4, 0.3], WOOD, 7, 0.2, { cap: 1.5 });
      });
      b.wall(0, 0, 25, 6.5, 6.5);
    },
    overturned(b) {
      b.posed([0, 4.2, 0], [Math.PI - 0.2, 0, 0.05], () => hull(b, false));
      b.box(-15.4, 4, 0.6, 1.6, 3.4, 0.35, WOOD, false);
      b.limb([[6, -1, 8], [13, 0.4, 10], [17, 0.6, 9.4]], [0.35, 0.35, 0.25], WOOD, 6);
      b.wall(0, 0, 23, 6, 5.5);
    },
  },
  mushrooms: {
    ring(b) {
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2, r = 10 + b.random(-0.8, 0.8);
        mushroom(b, Math.cos(a) * r, Math.sin(a) * r, b.random(3.6, 5), b.random(2, 2.7), '#a8452f', true);
      }
    },
    huddle(b) {
      mushroom(b, 0, 0, 8, 4.8, '#8c7cae', false);
      for (const [x, z, h, r] of [[4.6, 2, 4, 2.2], [-4.4, 2.8, 4.8, 2.5], [1.2, 5.2, 2.6, 1.6], [-2.6, -4.6, 3.6, 2.1], [4, -4, 3, 1.8], [-6.4, -1, 2.2, 1.3]]) mushroom(b, x, z, h, r, '#9a8ab8', false);
    },
  },
  obelisk: {
    whole(b) {
      obeliskBase(b);
      b.drum(0, 1, 0, 2.5, 1.7, 18, STONE, 4).drum(0, 19, 0, 1.7, 0.05, 3, '#c9ae62', 4);
      for (let i = 0; i < 6; i++) b.box(0, 3.4 + i * 2.5, 1.76 - i * 0.075, 1.2, 1.1, 0.14, DARK, false);
      b.wall(0, 0, 3.4, 3.4, 19);
    },
    snapped(b) {
      obeliskBase(b);
      b.drum(0, 1, 0, 2.5, 2.15, 7.4, STONE, 4);
      b.rock(0.3, 8.4, 0, 1.4, 1.5, 1.3, STONE, 0.3);
      b.posed([7.4, 1.1, 3], [0, 0.5, -1.5], () => { b.drum(0, -5, 0, 2, 1.5, 9, STONE, 4).drum(0, 4, 0, 1.5, 0.05, 2.7, '#c9ae62', 4); });
      b.wall(0, 0, 3.6, 3.6, 8.5);
    },
    fallen(b) {
      obeliskBase(b);
      b.rock(0, 1.4, 0, 1.8, 1, 1.8, STONE, 0.3);
      for (const [x, r0, r1, h, y, tip] of [[4.6, 2.4, 2.1, 5.4, 0.1, 0], [11, 2.05, 1.85, 5, -0.25, 0], [17, 1.8, 1.6, 4.4, 0.2, 1]]) {
        b.posed([x, 1.2, 0.4], [0.2, y, -1.53], () => { b.drum(0, -h / 2, 0, r0, r1, h, STONE, 4); if (tip) b.drum(0, h / 2, 0, r1, 0.05, 2.6, '#c9ae62', 4); });
        b.wall(x, 0.4, h, 2.6, 2.4);
      }
    },
  },
  crystal: {
    spray(b) {
      for (const [x, z, h, r, tx, tz] of [[0, 0, 10, 1.4, 0.05, -0.05], [1.6, 0.8, 8, 1.1, 0.3, -0.45], [-1.7, 0.4, 7.6, 1.1, 0.1, 0.5], [0.4, -1.6, 7, 1, -0.5, -0.1],
        [0.2, 1.8, 5.6, 0.9, 0.65, 0.05], [2.9, -0.6, 4.6, 0.8, -0.2, -0.85], [-2.9, -0.8, 4.4, 0.8, -0.25, 0.9], [-1.4, 2.2, 3.6, 0.6, 0.8, 0.5], [1.8, -2.4, 3.6, 0.6, -0.8, -0.5]]) crystal(b, [x, z], h, r, [tx, tz], '#58b4ea');
      b.rock(0, -0.4, 0, 4.2, 1.4, 4, DARK);
      b.light([0, 5, 0], 34, '#3f8fd0').wall(0, 0, 4.5, 4.5, 6);
    },
    shard(b) {
      crystal(b, [0, 0], 15.4, 2.3, [0.06, -0.1], '#b184ee');
      crystal(b, [2.8, 1], 3.4, 0.6, [0.3, -0.4], '#b184ee');
      crystal(b, [-2.4, 1.6], 2.4, 0.5, [0.4, 0.4], '#b184ee');
      b.rock(0, -0.3, 0, 4, 1.3, 3.6, DARK);
      b.light([0.7, 8, 0.4], 38, '#8a55d8').wall(0, 0, 4, 4, 14);
    },
  },
  door: {
    open(b) { doorway(b); },
    shut(b) {
      doorway(b);
      for (const s of [-1, 1]) {
        b.box(s * 1.42, 0.8, 0, 2.75, 7.6, 0.7, '#5d6a5c');
        for (const y of [1.6, 4.1, 6.5]) b.box(s * 1.42, y, 0.4, 1.9, 1.6, 0.16, '#4b574b', false).box(s * 1.42, y, -0.4, 1.9, 1.6, 0.16, '#4b574b', false);
        b.add(new THREE.TorusGeometry(0.36, 0.08, 5, 10).translate(s * 0.5, 3.5, 0.62), '#b59a54');
      }
    },
  },
  drowned: {
    tower(b) {
      b.posed([0, 0, 0], [0.04, 0, -0.14], () => {
        b.drum(0, -25, 0, 4.6, 4, 36, STONE, 14).drum(0, 10.2, 0, 4.2, 4.7, 1.2, STONE, 14);
        for (let i = 0; i < 8; i++) if (i !== 2 && i !== 3) {
          const [x, z] = turn(0, 4.1, i / 8 * Math.PI * 2);
          b.box(x, 11.4, z, 1.5, 1.6, 1.5, STONE, false);
        }
        for (const a of [0, 2.1, 4.2]) { const [x, z] = turn(0, 4.1, a); b.box(x, 5, z, 1.1, 2.2, 1.1, SHADOW, false); }
        b.drum(0, -0.4, 0, 4.5, 4.45, 1.1, MOSS, 14);
      });
      b.wall(0.6, 0, 7, 7, 11);
    },
    dome(b) {
      b.add(new THREE.SphereGeometry(10, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, -2.5, 0), PALE, 0.1);
      b.drum(0, -22, 0, 10.6, 10.6, 19.8, STONE, 18);
      for (let i = 0; i < 9; i++) b.add(new THREE.TorusGeometry(10.05, 0.28, 4, 10, Math.PI / 2).rotateY(i / 9 * Math.PI * 2).translate(0, -2.5, 0), STONE);
      b.drum(0, 7, 0, 1.6, 1.4, 1.9, STONE, 8).drum(0, 8.9, 0, 1.8, 0.1, 2, '#6f8f7c', 8);
      for (const [x, z, h] of [[14, 6, 3], [-13, 8, 1.6], [-15, -5, 4]]) b.drum(x, -20, z, 1, 1, 20 + h, STONE, 8).wall(x, z, 1.8, 1.8, h);
      b.wall(0, 0, 14, 14, 4);
    },
  },
  lake_statue: {
    waist(b) {
      b.posed([0, -17, 0], [0, 0, 0.04], () => {
        figure(b, 36);
        b.limb([[0, 28, 0], [0, 31, 0.3]], [1.9, 1.7], PALE, 8);
        b.posed([0, 33, 0.8], [0.1, 0, 0], () => face(b, 2.9));
      });
      b.drum(0, -0.3, -0.2, 5.4, 5.3, 0.9, MOSS, 10);
      b.wall(0, 0, 9, 6, 10);
    },
    arm(b) {
      b.limb([[0, -25, 0], [0, -2, 0], [0.5, 5, 0], [0, 10, 0]], [3.4, 2.9, 2.2, 1.6], PALE, 9, 0.05);
      b.rock(0, 11.4, 0, 2, 1.9, 1.7, PALE, 0.08);
      for (let i = 0; i < 4; i++) b.limb([[-1.7, 10.4 + i * 0.75, 0.6], [0, 10.4 + i * 0.75, 1.8], [1.6, 10.4 + i * 0.75, 0.8]], [0.42, 0.45, 0.4], PALE, 6);
      b.drum(0, 8.2, 0, 0.45, 0.45, 6, DARK, 8).box(0, 13.8, 0, 5.6, 0.7, 0.9, '#9aa3a8', false);
      b.loft([[1, 14.4], [0.95, 22], [0.1, 25.4]].map(([w, y]): Point[] => [[-w, y, 0], [0, y, 0.28], [w, y, 0], [0, y, -0.28], [-w, y, 0]]), '#aab4ba', 0.05);
      b.wall(0, 0, 4.6, 4.6, 12);
    },
  },
  dead_trees: {
    ring(b) {
      for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + 0.17; deadTree(b, Math.cos(a) * 15, Math.sin(a) * 15, b.random(20, 24), 0.14); }
    },
    avenue(b) {
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) deadTree(b, s * 8, (i - 2) * 9, b.random(20, 24), 0);
    },
  },
  tree_tower: {
    top(b) {
      b.drum(0, -6, 0, 4.4, 3.8, 24, STONE, 12).drum(0, 17.6, 0, 4, 4.5, 1.2, STONE, 12);
      for (const a of [0, 1.6, 2.6, 4.4]) { const [x, z] = turn(0, 4, a); b.box(x, 18.8, z, 1.5, 1.4, 1.5, STONE, false); }
      b.box(0, 0, 4, 1.6, 3, 1, SHADOW, false);
      b.limb([[0, 16, 0], [0.6, 23, 0], [0, 28, 0.5]], [2, 1.5, 1], WOOD, 8, 0.15);
      canopy(b, 0, 31, 0, 8);
      for (const [a, end] of [[0.5, 3], [2, 7], [3.4, 1], [5.2, 5]]) {
        const at = (r: number, y: number): Point => [Math.sin(a + (18 - y) * 0.03) * r, y, Math.cos(a + (18 - y) * 0.03) * r];
        b.limb([at(1, 19.5), at(4.7, 18.6), at(4.5, 12), at(4.5, end)], [0.6, 0.55, 0.4, 0.15], WOOD, 6, 0.15);
      }
      b.wall(0, 0, 7, 7, 18);
    },
    split(b) {
      for (const s of [-1, 1]) {
        b.posed([s * 4, 0, 0], [0, 0, s * -0.13], () => {
          const N = 6;
          for (let i = 0; i < N; i++) {
            const a = (i + 0.5) / N * Math.PI, h = 17 - i * 1.1 - b.random(0, 2);
            b.add(new THREE.BoxGeometry(2.4, h + 6, 0.9).translate(0, (h - 6) / 2, 4.2).rotateY(s * a), STONE, 0.14);
          }
        });
        b.wall(s * 7.5, 0, 2.6, 7, 14);
      }
      b.limb([[0, -5, 0], [0, 3, 0], [0.8, 14, 0.4], [0, 25, 0]], [4.4, 2.7, 2.1, 1.5], WOOD, 9, 0.18);
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.2; b.limb([[0, 3.5, 0], [Math.cos(a) * 4, 1, Math.sin(a) * 4], [Math.cos(a) * 8, -1, Math.sin(a) * 8]], [1.3, 0.8, 0.3], WOOD, 6, 0.1); }
      canopy(b, 0, 29, 0, 10);
      b.wall(0, 0, 4.6, 4.6, 14);
    },
  },
  flame: {
    pillar(b) {
      b.box(0, -3, 0, 7, 3.6, 7, STONE).box(0, 0.6, 0, 5, 0.8, 5, STONE);
      b.drum(0, 1.4, 0, 1.15, 0.9, 10.6, PALE, 10).drum(0, 12, 0, 0.9, 1.9, 1, PALE, 8);
      for (const x of [-1.1, 1.1]) for (const z of [-1.1, 1.1]) b.box(x, 13, z, 0.22, 2.4, 0.22, DARK, false);
      b.drum(0, 15.4, 0, 2.1, 0.2, 1.5, DARK, 4);
      fire(b, 13, 0.75, 2.2, '#ffc561');
      b.light([0, 14.2, 0], 26, '#ffa040').wall(0, 0, 2.4, 2.4, 13);
    },
    bowl(b) {
      for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; b.limb([[Math.cos(a) * 4.4, -3, Math.sin(a) * 4.4], [Math.cos(a) * 3, 1.6, Math.sin(a) * 3], [Math.cos(a) * 3.2, 4, Math.sin(a) * 3.2]], [0.8, 0.6, 0.7], STONE, 6, 0.1); }
      b.loft([[0.4, 2.6], [3, 3.2], [4.8, 4.8], [5.2, 6], [4.7, 6], [4, 5.2], [0.2, 4.8]].map(([r, y]) => oval(r, r, y)), STONE);
      fire(b, 5, 2.6, 5, '#4f9dff');
      b.light([0, 7, 0], 40, '#3a78ff').wall(0, 0, 8, 8, 6);
    },
  },
  glowing_tree: {
    round(b) {
      b.limb([[0, -3, 0], [0, 2, 0], [0.4, 6, 0]], [1.3, 0.8, 0.6], '#57432f', 8, 0.12);
      for (const [x, y, z, r] of [[0, 9.4, 0, 4.4], [3, 8, 1.6, 2.7], [-3, 8.2, 1, 2.8], [0.6, 7.8, -3, 2.8], [-0.4, 11.6, 0.4, 2.6]]) b.blob(x, y, z, r, r * 0.88, '#e0a92e', 0.75);
      b.light([0, 9, 0], 34, '#d08a20').wall(0, 0, 1.5, 1.5, 6);
    },
    weeping(b) {
      b.limb([[0, -3, 0], [0.4, 3, 0], [-0.3, 8, 0], [0, 11, 0]], [1.2, 0.8, 0.6, 0.5], '#8b8578', 8, 0.12);
      b.blob(0, 11.4, 0, 4.2, 2, '#b9e6c4', 0.65);
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4, r = 2.6 + i % 4, low = b.random(1.2, 4.5), x = Math.cos(a), z = Math.sin(a);
        b.limb([[x * r * 0.5, 12, z * r * 0.5], [x * r, 10.8, z * r], [x * r * 1.12, 7, z * r * 1.12], [x * r * 1.15, low, z * r * 1.15]], [0.3, 0.34, 0.3, 0.08], '#a9dfb8', 4, 0, { glow: 0.75 });
      }
      b.light([0, 8, 0], 32, '#60b880').wall(0, 0, 1.5, 1.5, 6);
    },
  },
  camp: {
    tent(b) {
      const C = '#b7a582';
      // A ridge tent with one side in tatters.
      for (const z of [-2.2, 2.2]) for (const s of [-1, 1]) b.limb([[s * 2.1, -0.4, z], [-s * 0.15, 3.1, z]], [0.08, 0.06], WOOD, 5);
      b.limb([[0, 2.9, -2.5], [0, 2.8, 2.5]], [0.07, 0.07], WOOD, 5);
      b.loft([[[0, 2.9, -2.2], [0, 2.75, 0], [0, 2.9, 2.2]], [[-1, 1.5, -2.2], [-0.85, 1.4, 0], [-1, 1.5, 2.2]], [[-2.1, -0.1, -2.3], [-2, -0.1, 0], [-2.1, -0.1, 2.3]]], C);
      b.loft([[[0, 2.9, -2.2], [0, 2.8, -0.9], [0, 2.75, 0]], [[1, 1.5, -2.2], [0.8, 1.3, -1.1], [0.5, 1.9, -0.3]], [[2.1, -0.1, -2.3], [1.5, 0.2, -1.5], [0.8, 1, -0.8]]], C);
      b.loft([[[0.1, 2.8, 1.6], [0.1, 2.85, 2.2]], [[0.7, 1.4, 1.9], [0.9, 1.7, 2.3]]], C);
      firepit(b, 3.8, 3);
      b.box(-1, -0.3, 0.4, 0.8, 0.5, 2, '#7a4636', false).box(4.6, -0.3, -1.6, 1, 1, 1, PLANK).box(5.5, -0.3, -0.6, 0.8, 0.8, 0.8, PLANK);
      b.limb([[2.6, 0.2, 4.6], [5, 0.2, 5]], [0.25, 0.22], WOOD, 6);
    },
    cart(b) {
      b.posed([0, 1.15, 0], [0, 0.5, Math.PI - 0.3], () => {
        b.box(0, 0, 0, 2.2, 0.16, 3.8, PLANK, false);
        for (const s of [-1, 1]) b.box(s * 1.05, 0.1, 0, 0.12, 0.8, 3.8, PLANK, false);
        b.box(0, 0.1, -1.85, 2.2, 0.8, 0.12, PLANK, false);
        for (const s of [-1, 1]) wheel(b, [s * 1.4, -0.4, 0.2], 1.15);
        b.limb([[-0.7, 0, 1.9], [-0.8, -0.1, 4.2]], [0.09, 0.07], WOOD, 5).limb([[0.7, 0, 1.9], [0.8, -0.1, 4.2]], [0.09, 0.07], WOOD, 5);
      });
      for (const [x, z, a] of [[-2.8, 1.6, 0.3], [-3.6, -0.6, 1.4], [-2.4, -2, 2.2]]) b.posed([x, 0.4, z], [Math.PI / 2, 0, a], () => { b.drum(0, -0.6, 0, 0.42, 0.42, 1.2, PLANK, 9).drum(0, -0.3, 0, 0.47, 0.47, 0.14, DARK, 9).drum(0, 0.2, 0, 0.47, 0.47, 0.14, DARK, 9); });
      firepit(b, 3.6, 3.2);
      b.limb([[3.4, -0.5, -2], [3.3, 3, -2.2]], [0.1, 0.07], WOOD, 5);
      b.loft([[[3.3, 2.9, -2.2], [3.5, 2.8, -1]], [[3.4, 1.8, -2.1], [3.7, 2, -1.2]]], '#8a5a44');
      b.wall(0, 0, 2.2, 3.4, 2);
    },
  },
  cairn: {
    flag(b) {
      cairn(b, 0, 0, 2.6, 1.9);
      b.limb([[0, 2, 0], [0.15, 5.5, 0]], [0.09, 0.06], WOOD, 5);
      b.loft([[[0.14, 5.4, 0], [0.12, 4.3, 0]], [[0.9, 5.3, 0.25], [0.9, 4.3, 0.2]], [[1.7, 5.1, 0], [1.5, 4.5, 0.05]], [[2.5, 4.8, 0.2], [2, 4.5, 0.1]]], '#a03a2c');
    },
    pair(b) { cairn(b, -2, 0, 3, 1.7); cairn(b, 2, 0.4, 2.5, 1.5); },
  },
  carved_stone: {
    spiral(b) {
      slab(b);
      for (const s of [-1, 1]) for (let a = 0, r = 0.06; r < 0.82; a += 0.11 / r, r = 0.06 + a * 0.046) {
        b.box(Math.cos(a) * r, 2.4 + Math.sin(a) * r - 0.07, s * 0.43, 0.14, 0.14, 0.1, SHADOW, false);
      }
    },
    eye(b) {
      slab(b);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 26; i++) { const t = i / 26 * Math.PI * 2; b.box(Math.cos(t) * 0.82, 2.4 + Math.sin(t) * Math.abs(Math.sin(t)) ** 0.4 * 0.48, s * 0.43, 0.17, 0.14, 0.1, SHADOW, false); }
        b.add(new THREE.CylinderGeometry(0.27, 0.27, 0.1, 10).rotateX(Math.PI / 2).translate(0, 2.45, s * 0.44), SHADOW);
      }
    },
  },
  grave: {
    sword(b) {
      b.rock(0, -0.1, 0.6, 1, 0.6, 1.7, '#6f5f45', 0.12);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; b.rock(Math.cos(a) * 1.4, 0, 0.6 + Math.sin(a) * 2.1, 0.28, 0.22, 0.28, PALE); }
      b.posed([0, 0, -0.9], [0.07, 0, 0.05], () => {
        b.box(0, -0.3, 0, 0.17, 2, 0.06, '#aab4ba', false).box(0, 1.65, 0, 0.85, 0.12, 0.16, '#b59a54', false);
        b.drum(0, 1.75, 0, 0.06, 0.06, 0.45, WOOD, 6).rock(0, 2.28, 0, 0.12, 0.12, 0.12, '#b59a54', 0, 0);
      });
    },
    row(b) {
      for (let i = 0; i < 5; i++) {
        const x = (i - 2) * 2.3;
        b.rock(x, -0.1, 0.5, 0.75, 0.45, 1.4, '#6f5f45', 0.12);
        b.posed([x, 0, -1], [0.05 * (i % 3 - 1), 0, 0.07 * (i % 2 ? 1 : -1)], () => { b.box(0, -0.4, 0, 0.85, 1.35 + i % 3 * 0.15, 0.2, '#8b8b86', false).drum(0, 0.95 + i % 3 * 0.15, 0, 0.42, 0.3, 0.3, '#8b8b86', 8); });
      }
    },
  },
};

function archway(b: Builder, cx: number, height: number, width: number) {
  const r = width / 2, spring = height - r, N = 9, t = r * 0.34;
  for (const s of [-1, 1]) b.box(cx + s * r, -5, 0, t * 1.35, spring + 5, t * 1.5, STONE);
  for (let i = 0; i < N; i++) {
    const a = (i + 0.5) / N * Math.PI;
    b.add(new THREE.BoxGeometry(Math.PI * r / N * 1.22, t, t * 1.4).rotateZ(a + Math.PI / 2).translate(cx + Math.cos(a) * r, spring + Math.sin(a) * r, 0), STONE);
  }
}

function menhir(b: Builder, x: number, z: number, h: number, rot: number) {
  b.add(new THREE.CylinderGeometry(0.55, 0.95, h + 2, 5).scale(1, 1, 0.55).rotateY(rot).translate(x, (h - 2) / 2, z), '#8b8b86', 0.14);
  b.wall(x, z, 1.2, 1.2, h);
}

// An oval outline to loft through.
const oval = (w: number, d: number, y: number, z = 0): Point[] =>
  Array.from({ length: 13 }, (_, k) => { const a = k / 12 * Math.PI * 2; return [Math.cos(a) * w, y, z + Math.sin(a) * d]; });

function plinth(b: Builder, w: number, d: number) { b.box(0, -8, 0, w, 9.5, d, STONE).box(0, 1.5, 0, w - 3, 1.5, d - 3, STONE); }

// A robed standing figure up to the shoulders, at 0.8 of the full height.
function figure(b: Builder, height: number) {
  const h = height / 100;
  const at = (x: number, y: number, z = 0): Point => [x * h, y * h, z * h];
  for (const s of [-1, 1]) {
    b.box(s * 7 * h, 0, 4 * h, 9 * h, 4 * h, 18 * h, PALE, false);
    b.limb([at(s * 7, 2), at(s * 7, 22), at(s * 6.5, 44)], [4.6 * h, 5.2 * h, 7 * h], PALE, 9, 0.05);
    b.limb([at(s * 17, 77), at(s * 20, 62, 1), at(s * 19, 45, 4)], [5 * h, 4.2 * h, 3.4 * h], PALE, 8, 0.05);
    b.rock(19 * s * h, 41 * h, 5 * h, 3.4 * h, 4.4 * h, 3.4 * h, PALE, 0.08);
  }
  b.loft([[17, 12, 24], [15, 11, 38], [13, 9, 50], [12, 8.4, 56], [15, 9.5, 66], [19, 9.5, 76], [16, 8, 80], [5, 4, 82]]
    .map(([w, d, y]) => oval(w * h, d * h, y * h)), PALE);
  b.drum(0, 52 * h, 0, 13.4 * h, 13.4 * h, 3.4 * h, STONE, 12);
  b.box(0, 24 * h, 11.4 * h, 7 * h, 27 * h, 1.4 * h, STONE, false);
}

// A stern stone face about 2r tall, centred on the origin.
function face(b: Builder, r: number) {
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, hex = PALE) =>
    b.add(new THREE.BoxGeometry(w * r, h * r, d * r).translate(x * r, y * r, z * r), hex, 0.08);
  b.loft([[0.45, 0.45, -1.05], [0.66, 0.68, -0.75], [0.76, 0.78, -0.2], [0.8, 0.8, 0.4], [0.7, 0.72, 0.85], [0.2, 0.2, 1]].map(([w, d, y]) => oval(w * r, d * r, y * r)), PALE);
  box(0, 0.34, 0.72, 1.16, 0.17, 0.3);
  for (const s of [-1, 1]) {
    box(s * 0.32, 0.14, 0.72, 0.34, 0.17, 0.14, SHADOW);
    box(s * 0.83, 0.05, 0, 0.16, 0.6, 0.3);
  }
  b.limb([[0, 0.3 * r, 0.82 * r], [0, 0, 0.94 * r], [0, -0.16 * r, 0.95 * r]], [0.08 * r, 0.12 * r, 0.17 * r], PALE, 6);
  box(0, -0.42, 0.74, 0.5, 0.1, 0.16, DARK);
  box(0, -0.54, 0.72, 0.42, 0.1, 0.18);
  b.drum(0, 0.6 * r, 0, 0.84 * r, 0.92 * r, 0.34 * r, STONE, 12);
}

function mesa(b: Builder) {
  b.limb([[0, -14, 0], [0, 8, 0], [0.5, 26, 0], [0, 44, 0], [0, 50, 0], [0, 55, 0]], [40, 29, 20, 19, 20.5, 20], ROCK, 14, 0.1, { cap: 0.03 });
  b.wall(0, 0, 36, 36, 46);
}

// A crack in the ground between tilted slabs, glowing if there's fire below.
function fissure(b: Builder, hasFire = true) {
  for (let i = 0; i < 10; i++) for (const s of [-1, 1]) {
    const x = -18 + i * 4, w = 2.6 * Math.sin((i + 0.8) / 10.6 * Math.PI) + 0.5;
    b.posed([x + s * 0.8, 0, s * (w + 1.5) + Math.sin(i * 1.7) * 1.4], [s * -0.5 + b.random(-0.12, 0.12), b.random(-0.25, 0.25), b.random(-0.12, 0.12)],
      () => { b.add(new THREE.BoxGeometry(4.8, 4.4 + b.random(0, 1.6), 3).translate(0, -0.6, 0), i % 3 ? DARK : '#544a3f', 0.2); });
  }
  const crack = (w: number, y: number, hex: string, glow: number) => {
    const edge = (s: number) => Array.from({ length: 11 }, (_, i): Point => [-20 + i * 4, y, s * w * Math.sin((i + 0.3) / 10.6 * Math.PI) + Math.sin(i * 1.7) * 1.4]);
    const g = new THREE.BufferGeometry(), a = edge(-1), c = edge(1), v: number[] = [];
    for (let i = 0; i < 10; i++) v.push(...a[i], ...c[i], ...a[i + 1], ...a[i + 1], ...c[i], ...c[i + 1]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    b.add(g, hex, 0.2, glow);
  };
  crack(3.4, 0.7, '#14100d', 0);
  if (hasFire) { crack(1.5, 0.85, '#ff5a1c', 1); b.light([0, 2.5, 0], 30, '#ff5010'); }
  b.wall(0, 0, 34, 3, 1.4);
}

// Arches along x between piers, with the channel on top. Spans are [start, length].
function aqueduct(b: Builder, piers: number[], spans: [number, number][]) {
  const SPRING = 10, TOP = 14.6;
  for (const x of piers) b.box(x, -10, 0, 2.2, SPRING + 10, 3.4, STONE).box(x, SPRING, 0, 2.7, 0.6, 3.9, STONE, false);
  const r = 3.95;
  const centres = piers.slice(1).map((x, i) => (x + piers[i]) / 2);
  for (const [from, length] of spans) {
    const to = from + (length === 5 ? 10 : length);
    for (let x = from + 0.45; x < to; x += 0.9) {
      const centre = centres.find(c => Math.abs(x - c) < 5) ?? (x < piers[0] ? piers[0] - 5 : piers[piers.length - 1] + 5);
      const u = x - centre, y = Math.abs(u) < r ? SPRING + Math.sqrt(r * r - u * u) : SPRING;
      b.box(x, y, 0, 0.92, TOP - y, 3, STONE, false);
      const isEnd = (length !== 5) && (x > to - 1 || x < from + 0.5);
      if (!isEnd) b.box(x, TOP, 1.35, 0.92, 2 + b.random(-0.15, 0.1), 0.6, PALE, false).box(x, TOP, -1.35, 0.92, 2 + b.random(-0.15, 0.1), 0.6, PALE, false);
    }
    b.solid.push({ x: (from + to) / 2, z: 0, w: to - from, d: 3, y0: TOP - 0.7, y1: TOP + 0.2 });
  }
}

// A ship's hull along x, with its deck at about 4.5 m.
function hull(b: Builder, hasDeck = true) {
  const N = 12, half = 14.5;
  const sections = Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N * 2 - 1; // -1 at the stern, 1 at the bow
    const w = t < 0 ? 4 - t * t * 1.4 : 4 * Math.sqrt(Math.max(0, 1 - t ** 2.6));
    return { x: t * half + (t > 0 ? t * t * 1.5 : 0), w: Math.max(0.12, w), keel: -2.6 + Math.max(0, t) ** 4 * 4.5 + Math.max(0, -t) ** 5 * 2, rail: 4.8 + t * t * 1.7 };
  });
  const profile = (grow: number) => sections.map(({ x, w, keel, rail }) => Array.from({ length: 11 }, (_, k): Point => {
    const a = (k / 10 * 2 - 1) * Math.PI / 2;
    return [x, keel + (rail - keel) * (1 - Math.cos(a)), Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.75 * (w + grow)];
  }));
  b.loft(profile(0), PLANK, 0.22);
  // Planks along the sides and a keel.
  for (const s of [-1, 1]) for (const k of [2.6, 4]) b.limb(sections.map(({ x, w, rail }): Point => [x, rail - k + 1.8, s * (w + 0.02)]), sections.map(() => 0.17), WOOD, 4);
  b.limb(sections.map(({ x, keel }): Point => [x, keel - 0.1, 0]), sections.map(() => 0.3), WOOD, 4);
  if (hasDeck) b.loft(sections.map(({ x, w, rail }): Point[] => [[x, rail - 1.1, -w], [x, rail - 1.1, w]]), '#8d7150', 0.22);
  b.loft([[[-half, 5.5, -2.5], [-half, 5.5, 2.5]], [[-half, 1, -2], [-half, 1, 2]], [[-half, -1, -0.2], [-half, -1, 0.2]]], PLANK);
}

function mushroom(b: Builder, x: number, z: number, h: number, r: number, hex: string, hasSpots: boolean) {
  const lean = b.random(-0.12, 0.12) * h, cx = x + lean;
  b.limb([[x, -2, z], [x, h * 0.4, z], [cx, h, z]], [r * 0.34, r * 0.22, r * 0.2], '#d8ccb2', 8, 0.08);
  b.add(new THREE.SphereGeometry(1, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(r, r * 0.62, r).translate(cx, h - 0.1, z), hex, 0.1);
  b.drum(cx, h - 0.1 - r * 0.16, z, r * 0.3, r * 0.99, r * 0.17, '#c9b998', 12);
  if (hasSpots) for (let i = 0; i < 7; i++) {
    const a = i * 2.4, t = 0.35 + i % 3 * 0.32;
    b.blob(cx + Math.cos(a) * Math.sin(t) * r, h - 0.1 + Math.cos(t) * r * 0.62, z + Math.sin(a) * Math.sin(t) * r, r * 0.13, r * 0.08, '#eee3cf');
  }
  b.wall(x, z, r * 0.5, r * 0.5, h);
}

function obeliskBase(b: Builder) { b.box(0, -4, 0, 6, 4.5, 6, STONE).box(0, 0.5, 0, 4.4, 0.7, 4.4, STONE); }

function crystal(b: Builder, [x, z]: [number, number], h: number, r: number, [tiltX, tiltZ]: [number, number], hex: string) {
  b.posed([x, -0.6, z], [tiltX, 0, tiltZ], () => { b.drum(0, 0, 0, r * 0.8, r, h * 0.76, hex, 6, 0.8).drum(0, h * 0.76, 0, r, 0.02, h * 0.28, hex, 6, 0.8); });
}

function doorway(b: Builder) {
  b.box(0, -3, 0, 10, 3.4, 5, STONE).box(0, 0.4, 0, 8.6, 0.4, 3.6, STONE);
  for (const s of [-1, 1]) b.box(s * 3.6, 0.8, 0, 1.6, 8, 1.8, STONE).box(s * 3.6, 0.8, 0, 2, 0.8, 2.2, DARK, false);
  b.box(0, 8.8, 0, 9.6, 1.5, 2.2, STONE).box(0, 10.3, 0, 7, 0.8, 1.8, STONE, false);
}

function deadTree(b: Builder, x: number, z: number, h: number, lean: number) {
  const at = (y: number, dx = 0, dz = 0): Point => [x * (1 - lean * (y / h) ** 2 * 2) + dx, y, z * (1 - lean * (y / h) ** 2 * 2) + dz];
  b.limb([at(-3), at(h * 0.2), at(h * 0.6, 0.5), at(h)], [1.2, 0.75, 0.5, 0.12], DEADWOOD, 7, 0.15);
  for (let i = 0; i < 6; i++) {
    const a = i * 2.2 + x, y = h * (0.4 + i * 0.09), reach = h * (0.26 - i * 0.025), c = Math.cos(a), s = Math.sin(a);
    b.limb([at(y), at(y + reach * 0.35, c * reach * 0.55, s * reach * 0.55), at(y + reach, c * reach, s * reach)], [0.32, 0.22, 0.05], DEADWOOD, 5, 0.1);
  }
  b.wall(x, z, 1.5, 1.5, h * 0.5);
}

function canopy(b: Builder, x: number, y: number, z: number, r: number) {
  b.blob(x, y + r * 0.15, z, r * 0.8, r * 0.6, '#4a7337');
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, lift = i % 2 * r * 0.18;
    b.blob(x + Math.cos(a) * r * 0.65, y - r * 0.1 + lift, z + Math.sin(a) * r * 0.65, r * 0.46, r * 0.36, i % 2 ? '#587f3d' : '#416a31');
  }
}

function fire(b: Builder, y: number, r: number, h: number, hex: string) {
  for (let i = 0; i < 5; i++) {
    const a = i * 2.5, d = i ? r * 0.5 : 0, s = i ? 0.6 : 1;
    b.limb([[Math.cos(a) * d, y, Math.sin(a) * d], [Math.cos(a) * d * 1.3, y + h * 0.35 * s, Math.sin(a) * d * 1.3], [Math.cos(a) * d * 0.4, y + h * s, Math.sin(a) * d * 0.4]], [r * 0.5 * s, r * 0.62 * s, 0.03], hex, 6, 0.15, { glow: 1 });
  }
}

function firepit(b: Builder, x: number, z: number) {
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; b.rock(x + Math.cos(a) * 0.8, 0, z + Math.sin(a) * 0.8, 0.26, 0.22, 0.26, '#8b8b86'); }
  b.limb([[x - 0.5, 0.1, z - 0.2], [x + 0.5, 0.25, z + 0.2]], [0.1, 0.08], SHADOW, 5).limb([[x + 0.1, 0.1, z + 0.5], [x - 0.1, 0.3, z - 0.5]], [0.1, 0.08], SHADOW, 5);
}

function wheel(b: Builder, [x, y, z]: Point, r: number) {
  b.add(new THREE.TorusGeometry(r, 0.09, 5, 14).rotateY(Math.PI / 2).translate(x, y, z), WOOD);
  for (let i = 0; i < 4; i++) b.add(new THREE.BoxGeometry(0.08, r * 2, 0.1).rotateX(i * Math.PI / 4).translate(x, y, z), WOOD);
}

function cairn(b: Builder, x: number, z: number, h: number, r: number) {
  const layers = 6;
  for (let i = 0; i < layers; i++) {
    const t = i / layers, ring = r * (1 - t * 0.85), n = Math.max(1, Math.round(ring * 5.5));
    for (let k = 0; k < n; k++) {
      const a = k / n * Math.PI * 2 + i, d = n === 1 ? 0 : ring * 0.72;
      b.rock(x + Math.cos(a) * d, t * (h + 0.5) - 0.3, z + Math.sin(a) * d, 0.48 - t * 0.12, 0.34, 0.45 - t * 0.1, i % 2 ? '#8b8b86' : '#9b968a', 0.2, 0);
    }
  }
  b.rock(x, h - 0.2, z, 0.35, 0.3, 0.32, '#9b968a', 0.15, 0).wall(x, z, r * 1.3, r * 1.3, h * 0.7);
}

function slab(b: Builder) {
  b.loft([[1.05, -1.5], [1.15, 1], [1.2, 2.6], [1, 3.5], [0.45, 4], [0.05, 4.05]].map(([w, y]): Point[] =>
    [[-w, y, 0.4], [w, y, 0.4], [w, y, -0.4], [-w, y, -0.4], [-w, y, 0.4]]), '#8b8b86', 0.1);
  b.wall(0, 0, 2.3, 0.9, 4);
}

export function buildModel(kind: KindId, variant: string): Model {
  const b = new Builder(`${kind}:${variant}`);
  SHAPES[kind as Exclude<KindId, 'hillside'>][variant](b);
  return b.build();
}
