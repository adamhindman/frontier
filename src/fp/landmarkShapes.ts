// What each landmark looks like, by the kinds and variants in landmarks.ts.
// Metres, base at the origin, front facing +z. Anything that stands in water has
// its origin at the surface. Keep heights in step with LIBRARY.

import * as THREE from 'three';
import type { KindId } from './landmarks';
import { OLD_PALE, OLD_STONES, domeCourses, fallenStones, masonry, ringCourse, roundWall, stack } from './masonry';
import { Builder, type Model, type Point } from './modelBuilder';
import { turn } from './solids';
import { treeShape } from './trees';

const ROCK = '#8d7f6c', STONE = '#a3977c', PALE = '#cfc8b8', DARK = '#6d6250', SHADOW = '#1b1814';
const PALES = ['#cfc8b8', '#d8d1c2', '#c4bcaa', '#cbbfab', '#ddd6c6']; // for domes
// Carvings are the stone's own grey, only darker, cut almost flush.
const CUT = '#5f5f5a';
const WOOD = '#6b5238', PLANK = '#7d6244', BONE = '#ddd5c0', DEADWOOD = '#d9d3c6', MOSS = '#5c6b3f';

const SHAPES: Record<KindId, Record<string, (b: Builder) => void>> = {
  spire: {
    leaning(b) {
      b.limb([[0, -12, 0], [2, 12, 0], [9, 36, 0], [20, 62, 0], [34, 84, 0], [42, 94, 0]], [19, 15, 11.5, 9, 5, 1.2], ROCK, 10, 0.28);
      b.wall(0, 0, 27, 27, 30);
    },
  },
  tower: {
    broken(b) {
      // A round wall, standing full height on one side and fallen on the other.
      const left = (a: number) => 4 + 15 * Math.max(0, Math.sin((a < 0 ? a + Math.PI * 2 : a) / 2)) ** 1.6;
      const slits = [[2.6, 6], [-2.5, 9.5], [3.1, 13]];
      b.drum(0, -6, 0, 4.0, 4.0, 5.2, STONE, 14);
      roundWall(b, { r0: 4.05, y0: -0.8, y1: 18.6, thick: 0.9, open: (a, y) =>
        Math.abs(a) < 0.3 || y > left(a) + Math.sin(a * 11) * 0.7 || slits.some(([at, up]) => Math.abs(Math.atan2(Math.sin(a - at), Math.cos(a - at))) < 0.13 && y > up && y < up + 1.5) });
      const N = 12;
      for (let i = 1; i < N; i++) {
        const a = i / N * Math.PI * 2, [x, z] = turn(0, 3.6, a);
        b.solid.push({ x, z, w: 2.1, d: 0.9, rot: a, y0: -6, y1: left(a) });
      }
      fallenStones(b, 0.8, 7.2, 22, 3, 1.7);
      for (const [x, z, s] of [[1, 7, 1.6], [-2, 8.5, 1.2], [3, 10, 0.9]]) { b.posed([x, s * 0.3, z], [0.15, s * 2, 0.1], () => b.box(0, -s, 0, s, s * 1.5, s * 1.2, STONE, false)); b.wall(x, z, s, s * 1.2, s * 0.8); }
      for (let i = 0; i < 9; i++) { const a = b.random(0.8, 5.5); b.blob(Math.sin(a) * 4.2, 0.15, Math.cos(a) * 4.2, b.random(0.3, 0.7), b.random(0.2, 0.5), MOSS); }
    },
  },
  dome: {
    whole(b) {
      b.drum(0, -6, 0, 8.5, 8.1, 9.4, STONE, 20);
      roundWall(b, { r0: 8.8, r1: 8.55, y0: -0.8, y1: 3.5, thick: 0.7, stone: [1.2, 2.2] });
      b.add(new THREE.SphereGeometry(7.6, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 3, 0), DARK);
      domeCourses(b, { r: 8, y: 3, thick: 0.5, hexes: PALES });
      b.add(new THREE.ConeGeometry(0.7, 2.6, 6).translate(0, 12, 0), STONE);
      for (const s of [-1, 1]) stack(b, { x: s * 1.25, z: 8.5, w: 0.8, d: 1.5, y0: -0.8, y1: 2.3, stone: 1.5 });
      b.box(0, 2.3, 8.5, 3.7, 0.7, 1.7, OLD_PALE, false).box(0, -1, 8.75, 1.75, 3.35, 0.4, SHADOW, false);
      b.wall(0, 0, 15, 15, 9);
    },
    broken(b) {
      b.drum(0, -6, 0, 8.5, 8.1, 7.4, STONE, 20);
      roundWall(b, { r0: 8.8, r1: 8.55, y0: -0.8, y1: 1.7, thick: 0.7, stone: [1.2, 2.2] });
      // A cracked eggshell: every side has lost a different amount, so it looks
      // broken from all round.
      const lost = [0.95, 1.25, 1.35, 1.15, 0.6, 0.25, 0.1, 0.3, 0.2, 0.7, 1.1, 0.75];
      domeCourses(b, { r: 8, y: 1.5, thick: 0.75, bands: 10, stone: 1.4, hexes: PALES, open: (a, up) => Math.PI / 2 - up < lost[Math.floor(((a / (Math.PI * 2) + 1.25) % 1) * lost.length)] });
      for (const [x, z, s] of [[2, -4, 2.2], [-3, -5, 1.7], [0, -10.5, 2], [5, -9.5, 1.4], [-5, -10, 1.2]]) b.posed([x, Math.hypot(x, z) < 8 ? 1.6 : 0.2, z], [0.2, s, -0.15], () => b.box(0, -s * 0.5, 0, s, s * 1.2, s * 1.3, PALE, false));
      fallenStones(b, -1, -10.5, 14, 3.4, 1.8);
      b.wall(0, 0, 15, 15, 6);
    },
  },
  arch: {
    single(b) { archway(b, 0, 16, 11); },
  },
  aqueduct: {
    gap(b) {
      fallenStones(b, 0, 0.5, 16, 4, 2);
      aqueduct(b, [-25, -15, -5, 5, 15, 25], [[-25, 5], [-15, 5], [-5, 1.8], [3.2, 1.8], [5, 5], [15, 5]]);
      for (let i = 0; i < 6; i++) b.rock(b.random(-3.5, 3.5), 0.3, b.random(-3, 4), 1.4, 1, 1.2, STONE);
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
  door: {
    open(b) { doorway(b); },
  },
  drowned: {
    tower(b) {
      b.posed([0, 0, 0], [0.04, 0, -0.14], () => {
        b.drum(0, -25, 0, 4.6, 4.5, 23.6, STONE, 14).drum(0, -1.5, 0, 3.7, 3.4, 12, SHADOW, 12);
        const windows = [0, 2.1, -2.08];
        roundWall(b, { r0: 4.65, r1: 4.15, y0: -1.5, y1: 10.2, thick: 0.8, stone: [1, 1.9], open: (a, y) => y > 5 && y < 7.2 && windows.some(w => Math.abs(a - w) < 0.25) });
        ringCourse(b, { r: 4.1, y: 10.2, h: 0.6, thick: 1.0, stone: [1, 1.6] });
        ringCourse(b, { r: 4.25, y: 10.8, h: 0.6, thick: 1.1, stone: [1, 1.6] });
        for (let i = 0; i < 8; i++) if (i !== 2 && i !== 3) {
          const a = i / 8 * Math.PI * 2, [x, z] = turn(0, 4.1, a);
          b.posed([x, 0, z], [0, a, 0], () => stack(b, { w: 1.5, d: 1.1, y0: 11.4, y1: i === 4 ? 12.1 : 13, stone: 1 }));
        }
        for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, t = b.random(0.1, 0.9); b.posed([Math.sin(a) * 4.6, t * 0.4, Math.cos(a) * 4.6], [0, a, 0], () => b.box(0, -1, 0, 1.4, 1.2 + t * 0.6, 0.16, MOSS, false)); }
      });
      b.wall(0.6, 0, 7, 7, 11);
    },
    dome(b) {
      b.add(new THREE.SphereGeometry(9.5, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, -2.5, 0), DARK);
      domeCourses(b, { r: 10, y: -2.5, thick: 0.6, bands: 10, stone: 1.9, hexes: PALES });
      b.drum(0, -22, 0, 10.6, 10.6, 19.8, STONE, 18);
      for (let i = 0; i < 9; i++) b.add(new THREE.TorusGeometry(10.05, 0.28, 4, 10, Math.PI / 2).rotateY(i / 9 * Math.PI * 2).translate(0, -2.5, 0), STONE);
      b.drum(0, 7, 0, 1.6, 1.4, 1.9, STONE, 8).drum(0, 8.9, 0, 1.8, 0.1, 2, '#6f8f7c', 8);
      for (const [x, z, h] of [[14, 6, 3], [-13, 8, 1.6], [-15, -5, 4]]) b.drum(x, -20, z, 1, 1, 20 + h, STONE, 8).wall(x, z, 1.8, 1.8, h);
      b.wall(0, 0, 14, 14, 4);
    },
  },
  tree_tower: {
    split(b) {
      for (const s of [-1, 1]) {
        b.posed([s * 4, 0, 0], [0, 0, s * -0.13], () => {
          roundWall(b, { r0: 4.65, y0: -0.8, y1: 17.4, thick: 0.9, stone: [1, 1.9], open: (a, y) => a * s < 0.04 || y > 17 - a * s / Math.PI * 6.6 + Math.sin(a * 9 + s) * 0.9 });
          roundWall(b, { r0: 4.6, y0: -6, y1: -0.8, thick: 0.9, course: [5, 6], stone: [2, 2.4], open: a => a * s < 0.04 });
        });
        b.wall(s * 7.5, 0, 2.6, 7, 14);
      }
      for (const s of [-1, 1]) fallenStones(b, s * 6, 5, 12, 2.6, 1.7);
      // One of the ordinary oaks, grown huge.
      b.addColored(treeShape('oak').scale(5, 5, 5).translate(0, -1.5, 0));
      b.wall(0, 0, 4.6, 4.6, 14);
    },
  },
  shrine: {
    roofless(b) {
      stack(b, { w: 6, d: 6, y0: -0.4, y1: 0.4, deep: -3, course: [0.36, 0.44] });
      b.wall(0, 0, 6, 6, 0.4);
      for (const [x, h] of [[-2.2, 3.6], [2.2, 3.2]]) for (const z of [-2.2, 2.2]) {
        const top = 0.4 + (z > 0 ? h : h - 0.9);
        stack(b, { x, z, w: 1.1, d: 1.1, y0: 0.4, y1: 0.7 });
        stack(b, { x, z, w: 0.8, d: 0.8, y0: 0.7, y1: top, course: [0.4, 0.65], stone: 0.7 });
        b.wall(x, z, 0.8, 0.8, top);
      }
      b.posed([0, 0.4, -2.3], [0, 0, 0], () => masonry(b, { long: 3.6, thick: 0.6, base: 0, top: u => 2.2 - Math.max(0, u) * 0.55, mossy: 0.5 }));
      b.wall(0, -2.3, 3.6, 0.6, 2.2);
      b.box(0, 0.4, -0.3, 1.5, 1.1, 1, PALE).box(0, 1.42, -0.3, 1.75, 0.14, 1.2, OLD_PALE, false);
      fallenStones(b, 3.6, -2.6, 10, 1.2);
    },
    peaked(b) {
      stack(b, { w: 6, d: 6, y0: -0.4, y1: 0.4, deep: -3, course: [0.36, 0.44] });
      b.wall(0, 0, 6, 6, 0.4);
      for (const x of [-2, 2]) for (const z of [-2, 2]) { stack(b, { x, z, w: 0.75, d: 0.75, y0: 0.4, y1: 3, course: [0.4, 0.6], stone: 0.65 }); b.wall(x, z, 0.7, 0.7, 3); }
      b.box(0, 0.4, 0, 1.5, 1.1, 1.5, PALE).box(0, 1.42, 0, 1.7, 0.14, 1.7, OLD_PALE, false);
      // A corbelled roof: square courses stacked, each a little smaller, up to a capstone.
      for (let i = 0; i < 7; i++) { const w = 5.4 - i * 0.7; stack(b, { w, d: w, y0: 3 + i * 0.68, y1: 3.68 + i * 0.68, course: [0.68, 0.68], stone: 1 }); }
      b.box(0, 7.76, 0, 0.7, 0.24, 0.7, OLD_PALE, false);
      for (let i = 0; i < 9; i++) { const k = Math.floor(b.random(0, 4)), w = 2.6 - k * 0.35; b.box((i % 2 ? 1 : -1) * w, 3.67 + k * 0.68, b.random(-w, w) * 0.8, 0.35, 0.07, b.random(0.4, 0.9), MOSS, false); }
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
  carved_stone: {
    spiral(b) {
      slab(b);
      for (const s of [-1, 1]) for (let a = 0, r = 0.06; r < 0.82; a += 0.11 / r, r = 0.06 + a * 0.046) {
        b.box(Math.cos(a) * r, 2.4 + Math.sin(a) * r - 0.07, s * 0.41, 0.14, 0.14, 0.04, CUT, false);
      }
    },
    eye(b) {
      slab(b);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 26; i++) { const t = i / 26 * Math.PI * 2; b.box(Math.cos(t) * 0.82, 2.4 + Math.sin(t) * Math.abs(Math.sin(t)) ** 0.4 * 0.48, s * 0.41, 0.17, 0.14, 0.04, CUT, false); }
        b.add(new THREE.CylinderGeometry(0.27, 0.27, 0.04, 10).rotateX(Math.PI / 2).translate(0, 2.45, s * 0.41), CUT);
      }
    },
    sun(b) {
      slab(b);
      carve(b, (x, y) => { const r = Math.hypot(x, y); return r < 0.3 || (r > 0.42 && r < 0.78 && Math.abs(Math.sin(Math.atan2(y, x) * 4)) > 0.82); });
    },
    moon(b) { slab(b); carve(b, (x, y) => Math.hypot(x, y) < 0.72 && Math.hypot(x - 0.34, y - 0.12) > 0.6); },
    serpent(b) {
      slab(b);
      carve(b, (x, y) => Math.abs(x - 0.38 * Math.sin(y * 4.2) * (0.5 + (y + 0.9) * 0.3)) < 0.075 && y > -0.95 && y < 0.8
        || Math.hypot(x - 0.38 * Math.sin(0.95 * 4.2) * 0.85, y - 0.92) < 0.15);
    },
    hand(b) {
      slab(b);
      const fingers = [[-0.33, 0.62], [-0.11, 0.78], [0.11, 0.74], [0.32, 0.56]];
      carve(b, (x, y) => Math.hypot(x / 0.44, (y + 0.3) / 0.42) < 1
        || fingers.some(([fx, top]) => Math.abs(x - fx) < 0.08 && y > -0.1 && y < top)
        || (Math.abs((x + 0.42) - (y + 0.35) * -0.6) < 0.08 && y > -0.45 && y < 0.05));
    },
  },

  mound: {
    door(b) {
      barrow(b);
      for (const s of [-1, 1]) {
        stack(b, { x: s * 1.35, z: 10.3, w: 0.85, d: 1, y0: -0.6, y1: 2.6, course: [0.4, 0.65], stone: 0.9 });
        stack(b, { x: s * 2.5, z: 10.4, w: 1.5, d: 0.7, y0: -0.6, y1: 1.5, course: [0.3, 0.5], stone: 0.7 }); // walls holding back the earth
        b.wall(s * 1.35, 10.3, 0.8, 1, 2.7);
      }
      b.box(0, 2.6, 10.3, 3.7, 0.7, 1.2, OLD_PALE).box(0, -0.6, 10.05, 1.9, 3.2, 0.4, SHADOW, false);
    },
    ringed(b) {
      barrow(b);
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; menhir(b, Math.cos(a) * 17, Math.sin(a) * 14, 2 + (i * 5 % 3) * 0.3, -a); }
    },
  },
  erratic: {
    red(b) {
      // Carried here by ice long ago: nothing like the rock around it.
      b.rock(0, 3.4, 0, 6.2, 4.6, 5.2, '#9a5a4e', 0.14);
      b.rock(4.8, 0.6, 3.6, 1.6, 1.2, 1.4, '#8d5246', 0.2).rock(-5, 0.4, -3, 1.1, 0.8, 1, '#9a5a4e', 0.2);
      b.wall(0, 0, 10, 8.4, 7);
    },
  },
  fallen_head: {
    side(b) {
      b.posed([0, 1.4, 0], [0.15, 0.3, Math.PI / 2 - 0.1], () => face(b, 6.3));
      for (const [x, z, s] of [[7, 5, 1.6], [-6, 6, 1.1], [5, -6, 1.3], [-7.5, -3, 0.9]]) b.rock(x, 0, z, s * 1.3, s, s * 1.2, '#7d6a4f', 0.2);
      b.wall(0, 0, 12, 12, 7);
    },
  },
  stele: {
    written(b) {
      b.box(0, -1, 0, 2.6, 1.4, 1.4, STONE);
      b.loft([[0.75, 0.3], [0.8, 3], [0.8, 4.3], [0.65, 5], [0.35, 5.3], [0.02, 5.4]].map(([w, y]): Point[] =>
        [[-w, y, 0.24], [w, y, 0.24], [w, y, -0.24], [-w, y, -0.24], [-w, y, 0.24]]), '#8b8b86', 0.08);
      for (const s of [-1, 1]) for (let row = 0; row < 11; row++) for (let i = 0; i < 6; i++) {
        if ((row * 7 + i * 3) % 5 === 0) continue;
        b.box(-0.55 + i * 0.22, 0.9 + row * 0.33, s * 0.24, 0.13 + (row + i) % 3 * 0.03, 0.17, 0.03, CUT, false);
      }
      b.wall(0, 0, 1.7, 0.6, 5);
    },
  },
  // On a summit: deep footings, since the ground falls away on every side.
  summit: {
    beacon(b) {
      stack(b, { w: 10.5, d: 10.5, y0: -0.8, y1: 1.5, deep: -6, stone: 2 }); stack(b, { w: 8.4, d: 8.4, y0: 1.5, y1: 2.7, stone: 1.7 });
      b.drum(0, 2.7, 0, 3.2, 2.6, 24.3, STONE, 12);
      roundWall(b, { r0: 3.65, r1: 3.05, y0: 2.7, y1: 27, thick: 0.6, course: [0.75, 1.1], stone: [1.2, 2.2] });
      for (const y of [10.5, 19.5]) b.drum(0, y, 0, 3.75, 3.6, 0.7, PALE, 14);
      b.box(0, 2.7, 3.4, 1.8, 3.4, 0.6, SHADOW, false);
      for (const [a, y] of [[0, 14], [2.1, 16.5], [4.2, 14], [1, 23], [3.6, 23]]) { const [x, z] = turn(0, 3.3, a); b.box(x, y, z, 0.75, 2, 0.75, SHADOW, false); }
      // The lantern: a gallery, open sides round a dark hearth, and a pointed roof.
      b.drum(0, 27, 0, 4.5, 4.5, 0.9, PALE, 14).drum(0, 27.9, 0, 2.2, 2.2, 3.9, SHADOW, 10);
      for (let i = 0; i < 6; i++) { const [x, z] = turn(0, 3, i / 6 * Math.PI * 2); b.drum(x, 27.9, z, 0.42, 0.36, 4.5, PALE, 6); }
      b.drum(0, 32.4, 0, 4, 4, 0.75, PALE, 14).drum(0, 33.15, 0, 3.75, 0.1, 2.85, DARK, 14);
      b.wall(0, 0, 10.5, 10.5, 2.7).wall(0, 0, 7, 7, 27);
    },
    statue(b) {
      stack(b, { w: 9, d: 9, y0: -0.8, y1: 4.5, deep: -6, course: [0.8, 1.1], stone: 2 }); b.box(0, 4.5, 0, 7.5, 0.9, 7.5, PALE);
      b.posed([0, 5.4, 0], [0, 0, 0], () => figure(b, 22.5, true));
      b.rock(0, 5.4 + 22.5 * 0.885, 0.3, 1.6, 1.9, 1.65, PALE, 0.06, 2); // the head, worn smooth
      b.wall(0, 0, 9, 9, 5.4).wall(0, 0, 6, 4.5, 22);
    },
    column(b) {
      stack(b, { w: 7.5, d: 7.5, y0: -0.8, y1: 1.5, deep: -6, stone: 1.8 }); stack(b, { w: 6, d: 6, y0: 1.5, y1: 2.4, stone: 1.5 });
      b.drum(0, 2.4, 0, 1.9, 1.6, 19.5, PALE, 14);
      for (let i = 0; i < 3; i++) b.drum(0, 6 + i * 6, 0, 1.85 - i * 0.08, 1.85 - i * 0.08, 0.3, STONE, 14);
      b.box(0, 21.9, 0, 4.2, 1.35, 4.2, STONE);
      b.posed([0, 23.25, 0], [0, 0, 0], () => figure(b, 6));
      b.rock(0, 23.25 + 6 * 0.89, 0.08, 0.45, 0.54, 0.48, PALE, 0.06, 2);
      b.wall(0, 0, 7.5, 7.5, 1.5).wall(0, 0, 3.8, 3.8, 23.25);
    },
    obelisk(b) {
      stack(b, { w: 7.5, d: 7.5, y0: -0.8, y1: 1.2, deep: -6, stone: 1.8 }); stack(b, { w: 5.4, d: 5.4, y0: 1.2, y1: 2.1, stone: 1.4 });
      b.drum(0, 2.1, 0, 2, 1.3, 24.9, PALE, 4).drum(0, 27, 0, 1.3, 0.05, 3, '#c9ae62', 4);
      b.wall(0, 0, 7.5, 7.5, 1.2).wall(0, 0, 3.9, 3.9, 27);
    },
  },
  milestone: {
    ball(b) {
      milestone(b, 7);
      b.drum(0, 6.9, 0, 1, 1, 0.4, STONE, 12);
      b.add(new THREE.SphereGeometry(0.95, 10, 8).translate(0, 8.1, 0), STONE, 0.1);
    },
    pair(b) { milestone(b, 7, -1.7); milestone(b, 6.3, 1.7); },
    snapped(b) {
      stack(b, { w: 3.4, d: 3.4, y0: -0.4, y1: 0.8, deep: -2, stone: 1.1 });
      b.drum(0, 0.8, 0, 1.25, 1.2, 3.6, PALE, 12);
      b.rock(0.1, 4.2, 0, 1.15, 0.8, 1.1, PALE, 0.3);
      b.posed([3.4, 0.9, 1.6], [0, 0.6, -1.5], () => { b.drum(0, -1.6, 0, 1.15, 1.05, 3.2, PALE, 12); });
      b.wall(0, 0, 3.4, 3.4, 0.8).wall(0, 0, 2.4, 2.4, 4.6);
    },
  },
  holed_stone: {
    ring(b) {
      b.add(new THREE.TorusGeometry(1.25, 0.62, 6, 16).scale(1, 1, 0.65).translate(0, 1.5, 0), '#8b8b86', 0.14);
      for (const s of [-1, 1]) menhir(b, s * 3.6, 0, 1.6, s * 0.3);
      b.wall(0, 0, 3.8, 0.9, 3);
    },
  },
  toppled_statue: {
    fallen(b) {
      // Lying on its back, its head (worn smooth) rolled away, an arm and chunks broken off.
      b.posed([0, 1.3, 7], [-Math.PI / 2, 0, 0.1], () => figure(b, 22));
      b.posed([3.5, 1.4, -16.5], [0.4, 0.7, 0.35], () => { b.rock(0, 0, 0, 1.9, 1.8, 2.4, PALE, 0.06, 2); });
      // Drawn upright and laid down, as a limb's rings are always level. It starts at a point, to close the broken end.
      b.posed([8, 0.8, -1], [-Math.PI / 2, 0, 0], () => b.limb([[0, -0.25, 0], [0, 0, 0], [1.5, 5.5, 0.1], [2.2, 8, 0]], [0.02, 1.15, 1, 0.85], PALE, 8, 0.1));
      for (const [x, z, r] of [[-6, -6, 1.3], [5.5, 4, 0.9], [-4, 10, 1], [8, -13, 0.8], [-7.5, -14, 1.1]]) b.rock(x, 0.2, z, r * 1.2, r, r, PALE, 0.25);
      b.wall(0, -2, 6, 18, 3).wall(3.5, -16.5, 4.6, 4.6, 3).wall(9.2, -5, 2.4, 8, 1.6);
    },
  },
  house: {
    roofless(b) {
      const W = 8, D = 6, H = 3.2, T = 0.6, PEAK = 5.6;
      // The long walls have lost their tops, most at one corner; the gables keep theirs.
      const worn = (u: number, low: number) => H - low * Math.max(0, u / (W / 2)) ** 2 - 0.35 * Math.abs(Math.sin(u * 2.3));
      b.posed([0, 0, -D / 2], [0, 0, 0], () => masonry(b, { long: W, thick: T, top: u => worn(-u, 1.7), mossy: 0.5 }));
      b.posed([0, 0, D / 2], [0, 0, 0], () => {
        masonry(b, { long: W, thick: T, top: u => Math.abs(u) < 1.7 ? H : worn(u, 1.3), holes: [[-1.2, 1.2, -0.5, 2.3]], mossy: 0.5 });
        b.box(0, 2.3, 0, 3.1, 0.42, T + 0.1, OLD_PALE, false);                     // the lintel
        b.box(0, -0.5, 0.1, 2.7, 0.62, T + 0.5, OLD_PALE, false);                  // and a worn step
      });
      for (const s of [-1, 1]) {
        b.posed([s * W / 2, 0, 0], [0, Math.PI / 2, 0], () => {
          masonry(b, { long: D + T, thick: T, top: u => H + (PEAK - H) * (1 - Math.abs(u) / (D / 2 + T / 2)) + 0.12, holes: [[-0.4, 0.4, 1.3, 2.4]], mossy: 0.3 });
          b.box(0, 2.4, 0, 1.3, 0.28, T + 0.1, OLD_PALE, false);
          // Holes where the beams of the upper floor went in.
          for (const u of [-2, -1.2, 1.2, 2]) b.box(u, 2.75, 0, 0.2, 0.2, T + 0.14, SHADOW, false);
        });
        b.wall(s * W / 2, 0, T, D, H);
        b.wall(s * (W / 4 + 0.6), D / 2, W / 2 - 1.2, T, H);
      }
      b.wall(0, -D / 2, W, T, H);
      fallenStones(b, 3.6, 4.2, 12, 1.7);
      fallenStones(b, -2.6, -1.4, 10, 1.4);
      for (const [x, z] of [[-4.5, 3.1], [4.5, -2.7], [-1.9, 3.5]]) for (let i = 0; i < 4; i++) b.blob(x + b.random(-0.3, 0.3), 0.15 + i * 0.1, z + b.random(-0.2, 0.2), b.random(0.2, 0.42), b.random(0.16, 0.3), MOSS);
    },
    // Dry stone all the way up, each course of the roof a little further in, and part of it fallen through.
    round(b) {
      b.drum(0, -0.6, 0, 2.75, 2.7, 3.0, SHADOW, 16).drum(0, 2.3, 0, 2.7, 0.3, 1.55, SHADOW, 16);
      let y = -0.5;
      while (y < 2.4) {
        const h = b.random(0.28, 0.42), from = y;
        ringCourse(b, { r: 2.95, y, h, thick: 0.5, open: a => from < 1.75 && Math.abs(a) < 0.2 });
        y += h;
      }
      const eave = y;
      for (let i = 0; i < 8; i++) {
        const t = i / 8, r = 2.95 * Math.sqrt(1 - t ** 1.7) + 0.1;
        ringCourse(b, { r, y: eave + i * 0.24, h: 0.26, thick: 0.75, open: a => i > 2 && Math.abs(a - 0.95) < 0.12 + i * 0.07 });
      }
      b.box(0, 1.7, 2.98, 1.9, 0.34, 0.75, OLD_PALE, false).box(0, -0.2, 2.75, 1.1, 1.95, 0.3, SHADOW, false);
      for (const s of [1, -1]) b.box(s * 0.68, -0.3, 2.98, 0.3, 2.0, 0.66, OLD_PALE, false);
      fallenStones(b, 2.9, 2.9, 11, 1.2);
      for (let i = 0; i < 12; i++) { const a = b.random(1.6, 5.6); b.blob(Math.sin(a) * 3.15, 0.1, Math.cos(a) * 3.15, b.random(0.2, 0.45), b.random(0.12, 0.3), MOSS); }
      b.wall(0, 0, 6, 6, 2.6);
    },
  },
  well: {
    old(b) {
      b.drum(0, -0.8, 0, 1.2, 1.2, 1.35, SHADOW, 14);
      roundWall(b, { r0: 1.5, r1: 1.44, y0: -0.5, y1: 0.95, thick: 0.45, course: [0.26, 0.4], stone: [0.35, 0.75] });
      ringCourse(b, { r: 1.23, y: 0.95, h: 0.2, thick: 0.6, stone: [0.6, 0.95], open: a => Math.abs(a - 0.9) < 0.3 });
      fallenStones(b, 1.5, 1.6, 4, 0.5, 0.9);
      for (let i = 0; i < 7; i++) { const a = b.random(0, 6.3); b.blob(Math.sin(a) * 1.52, 0.06, Math.cos(a) * 1.52, b.random(0.14, 0.3), b.random(0.1, 0.22), MOSS); }
      b.wall(0, 0, 2.9, 2.9, 1);
    },
  },
  dodecahedron: {
    plain(b) {
      const R = 3;
      b.add(new THREE.DodecahedronGeometry(R).translate(0, R * 0.8, 0), STONE, 0.1);
      b.wall(0, 0, 4.6, 4.6, 5);
    },
  },
};

// A long grassy mound over a tomb.
function barrow(b: Builder) {
  b.add(new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(14, 11.5, 11).translate(0, -0.5, 0), MOSS, 0.12);
  b.drum(0, -2, 0, 14, 14, 1.6, MOSS, 18);
  b.wall(0, 0, 22, 16, 9);
}

// Marks cut into both faces of a slab: every point (x, y) on a grid, with the
// carving's centre at 0, for which inside(x, y) is true.
function carve(b: Builder, inside: (x: number, y: number) => boolean) {
  for (const s of [-1, 1]) for (let y = -1; y <= 1; y += 0.09) for (let x = -0.95; x <= 0.95; x += 0.09) {
    if (inside(x * s, y)) b.box(x, 2.4 + y - 0.05, s * 0.41, 0.1, 0.1, 0.04, CUT, false);
  }
}

function archway(b: Builder, cx: number, height: number, width: number) {
  const r = width / 2, spring = height - r, N = 15, t = r * 0.34;
  for (const s of [-1, 1]) {
    stack(b, { x: cx + s * r, w: t * 1.35, d: t * 1.5, y0: -0.8, y1: spring - 0.5, deep: -5, course: [0.6, 1], stone: 1.3 });
    b.box(cx + s * r, spring - 0.5, 0, t * 1.6, 0.5, t * 1.75, OLD_PALE, false);
    b.wall(cx + s * r, 0, t * 1.35, t * 1.5, spring);
  }
  for (let i = 0; i < N; i++) {
    const a = (i + 0.5) / N * Math.PI, key = i === (N - 1) / 2;
    b.add(new THREE.BoxGeometry(Math.PI * r / N * 1.16, t * (key ? 1.16 : 1), t * (key ? 1.6 : b.random(1.34, 1.44))).rotateZ(a + Math.PI / 2).translate(cx + Math.cos(a) * r, spring + Math.sin(a) * r, 0), key ? OLD_PALE : OLD_STONES[(i * 5) % 6], 0.08);
  }
  fallenStones(b, cx + r + 1.5, 2, 7, 1.4, 1.5);
}

function menhir(b: Builder, x: number, z: number, h: number, rot: number) {
  b.add(new THREE.CylinderGeometry(0.55, 0.95, h + 2, 5).scale(1, 1, 0.55).rotateY(rot).translate(x, (h - 2) / 2, z), '#8b8b86', 0.14);
  b.wall(x, z, 1.2, 1.2, h);
}

// An oval outline to loft through.
const oval = (w: number, d: number, y: number, z = 0): Point[] =>
  Array.from({ length: 13 }, (_, k) => { const a = k / 12 * Math.PI * 2; return [Math.cos(a) * w, y, z + Math.sin(a) * d]; });

function plinth(b: Builder, w: number, d: number) { b.box(0, -8, 0, w, 9.5, d, STONE).box(0, 1.5, 0, w - 3, 1.5, d - 3, STONE); }

// A robed standing figure up to the shoulders, at 0.8 of the full height. Its
// right arm raised overhead if `raised`, reaching to about 1.07 of the height.
function figure(b: Builder, height: number, raised = false) {
  const h = height / 100;
  const at = (x: number, y: number, z = 0): Point => [x * h, y * h, z * h];
  for (const s of [-1, 1]) {
    b.box(s * 7 * h, 0, 4 * h, 9 * h, 4 * h, 18 * h, PALE, false);
    b.limb([at(s * 7, 2), at(s * 7, 22), at(s * 6.5, 44)], [4.6 * h, 5.2 * h, 7 * h], PALE, 9, 0.05);
    b.rock(s * 17 * h, 77 * h, 0, 5.3 * h, 4.6 * h, 5.3 * h, PALE, 0.04); // the shoulder, closing the top of the arm
    if (raised && s === 1) {
      b.limb([at(17, 76), at(22, 90, 2), at(24, 103, 3)], [5 * h, 4.2 * h, 3.4 * h], PALE, 8, 0.05);
      continue;
    }
    b.limb([at(s * 17, 77), at(s * 20, 62, 1), at(s * 19, 45, 4)], [5 * h, 4.2 * h, 3.4 * h], PALE, 8, 0.05);
    b.rock(19 * s * h, 41 * h, 5 * h, 3.4 * h, 4.4 * h, 3.4 * h, PALE, 0.08);
  }
  // Closed at the hem and the neck, as it's solid stone.
  b.loft([[0, 0, 24], [17, 12, 24], [15, 11, 38], [13, 9, 50], [12, 8.4, 56], [15, 9.5, 66], [19, 9.5, 76], [16, 8, 80], [5, 4, 82], [0, 0, 82.6]]
    .map(([w, d, y]) => oval(w * h, d * h, y * h)), PALE);
  b.drum(0, 52 * h, 0, 13.4 * h, 13.4 * h, 3.4 * h, STONE, 12);
  b.box(0, 24 * h, 11.4 * h, 7 * h, 27 * h, 1.4 * h, STONE, false);
}

// A stern stone face about 2r tall, centred on the origin.
// The eyes and mouth are the same stone, only shadowed a little.
const SOCKET = '#aaa291';
function face(b: Builder, r: number) {
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, hex = PALE) =>
    b.add(new THREE.BoxGeometry(w * r, h * r, d * r).translate(x * r, y * r, z * r), hex, 0.08);
  b.loft([[0.45, 0.45, -1.05], [0.66, 0.68, -0.75], [0.76, 0.78, -0.2], [0.8, 0.8, 0.4], [0.7, 0.72, 0.85], [0.2, 0.2, 1]].map(([w, d, y]) => oval(w * r, d * r, y * r)), PALE);
  box(0, 0.34, 0.72, 1.16, 0.17, 0.3);
  for (const s of [-1, 1]) {
    box(s * 0.32, 0.14, 0.72, 0.34, 0.17, 0.14, SOCKET);
    box(s * 0.83, 0.05, 0, 0.16, 0.6, 0.3);
  }
  b.limb([[0, 0.3 * r, 0.82 * r], [0, 0, 0.94 * r], [0, -0.16 * r, 0.95 * r]], [0.08 * r, 0.12 * r, 0.17 * r], PALE, 6);
  box(0, -0.42, 0.74, 0.5, 0.1, 0.16, SOCKET);
  box(0, -0.54, 0.72, 0.42, 0.1, 0.18);
  b.drum(0, 0.6 * r, 0, 0.84 * r, 0.92 * r, 0.34 * r, STONE, 12);
}

// Arches along x between piers, with the channel on top. Spans are [start, length].
function aqueduct(b: Builder, piers: number[], spans: [number, number][]) {
  const SPRING = 10, TOP = 14.6;
  for (const x of piers) {
    stack(b, { x, w: 2.2, d: 3.4, y0: -0.8, y1: SPRING, deep: -10, course: [0.7, 1.05], stone: 1.4 });
    b.wall(x, 0, 2.2, 3.4, SPRING);
    b.box(x, SPRING, 0, 2.7, 0.6, 3.9, OLD_PALE, false);
  }
  const r = 3.95;
  const centres = piers.slice(1).map((x, i) => (x + piers[i]) / 2);
  for (const [from, length] of spans) {
    const to = from + (length === 5 ? 10 : length);
    for (let x = from + 0.45; x < to; x += 0.9) {
      const centre = centres.find(c => Math.abs(x - c) < 5) ?? (x < piers[0] ? piers[0] - 5 : piers[piers.length - 1] + 5);
      const u = x - centre, y = Math.abs(u) < r ? SPRING + Math.sqrt(r * r - u * u) : SPRING;
      const courses = Math.max(1, Math.round((TOP - y) / 0.85)), h = (TOP - y) / courses;
      for (let i = 0; i < courses; i++) b.box(x, y + i * h, 0, 0.91, h - 0.015, 3 + b.random(-0.04, 0.08), OLD_STONES[Math.floor(b.random(0, 6))], false);
      const isEnd = (length !== 5) && (x > to - 1 || x < from + 0.5);
      if (!isEnd) b.box(x, TOP, 1.35, 0.92, 2 + b.random(-0.15, 0.1), 0.6, PALE, false).box(x, TOP, -1.35, 0.92, 2 + b.random(-0.15, 0.1), 0.6, PALE, false);
    }
    b.solid.push({ x: (from + to) / 2, z: 0, w: to - from, d: 3, y0: TOP - 0.7, y1: TOP + 0.2 });
  }
}

// A round Roman milestone on a square foot, its face cut with lines of writing.
function milestone(b: Builder, top: number, x = 0) {
  stack(b, { x, w: 2.4, d: 2.4, y0: -0.4, y1: 0.7, deep: -2, course: [0.45, 0.6], stone: 0.9 });
  b.drum(x, 0.7, 0, 0.8, 0.72, top - 0.7, PALE, 12);
  for (let row = 0; row < 5; row++) b.box(x, 1.7 + row * 0.42, 0.74, 0.8 - (row % 2) * 0.2, 0.18, 0.1, CUT, false);
  b.wall(x, 0, 2.4, 2.4, 0.7).wall(x, 0, 1.5, 1.5, top);
}

function obeliskBase(b: Builder) {
  stack(b, { w: 6, d: 6, y0: -0.4, y1: 0.5, deep: -4, course: [0.4, 0.5], stone: 1.4 }); stack(b, { w: 4.4, d: 4.4, y0: 0.5, y1: 1.2, stone: 1.1 });
  b.wall(0, 0, 6, 6, 0.5).wall(0, 0, 4.4, 4.4, 1.2);
}

function doorway(b: Builder) {
  stack(b, { w: 10, d: 5, y0: -0.5, y1: 0.4, deep: -3, course: [0.4, 0.5], stone: 1.5 }); stack(b, { w: 8.6, d: 3.6, y0: 0.4, y1: 0.8, course: [0.4, 0.4], stone: 1.3 });
  b.wall(0, 0, 10, 5, 0.4).wall(0, 0, 8.6, 3.6, 0.8);
  for (const s of [-1, 1]) {
    stack(b, { x: s * 3.6, w: 2, d: 2.2, y0: 0.8, y1: 1.5, stone: 2 }); stack(b, { x: s * 3.6, w: 1.6, d: 1.8, y0: 1.5, y1: 8.8, course: [0.75, 1.15], stone: 1.3 });
    b.wall(s * 3.6, 0, 1.6, 1.8, 8.8);
  }
  // One great lintel, and what's left of the cornice over it.
  b.box(0, 8.8, 0, 9.6, 1.5, 2.2, OLD_PALE).box(0, 9.35, 1.1, 8.6, 0.3, 0.12, DARK, false);
  b.posed([-0.8, 10.3, 0], [0, 0, 0], () => masonry(b, { long: 7, thick: 1.8, base: 0, top: u => 0.85 - Math.max(0, u - 1) * 0.3, mossy: 0.6, course: [0.38, 0.45], stone: [0.9, 1.7] }));
  fallenStones(b, 4.4, 3.4, 9, 1.4, 1.5);
}

function slab(b: Builder) {
  b.loft([[1.05, -1.5], [1.15, 1], [1.2, 2.6], [1, 3.5], [0.45, 4], [0.05, 4.05]].map(([w, y]): Point[] =>
    [[-w, y, 0.4], [w, y, 0.4], [w, y, -0.4], [-w, y, -0.4], [-w, y, 0.4]]), '#8b8b86', 0.1);
  b.wall(0, 0, 2.3, 0.9, 4);
}

export function buildModel(kind: KindId, variant: string): Model {
  const b = new Builder(`${kind}:${variant}`);
  SHAPES[kind][variant](b);
  return b.build();
}
