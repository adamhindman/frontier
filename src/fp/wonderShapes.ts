// What the pieces of the rare sights in wonders.ts look like, and what you bump
// into and stand on. Metres, base at the origin and going on down below it to
// meet sloping ground. A waterfall's origin is at the water's surface, and it
// falls towards +z.

import * as THREE from 'three';
import { boneHut, looseBone, loneSkull, loneTusk, mammoth, whaleChest, whaleFin, whaleJoint, whaleSkull } from './boneShapes';
import { randomFrom } from './landmarks';
import { Builder, type LocalBlock, type Point } from './modelBuilder';
import { turn } from './solids';
import { drawTree } from './trees';
import { LANDS } from './waterfall';
import { plainFall } from './waterfallShapes';
import { COLUMNS, STACKS, type Piece, type ShapeId } from './wonders';

export interface LocalHill { radius: number; top: (x: number, z: number) => number | null }
export interface WonderModel {
  geometry: THREE.BufferGeometry;
  solid: LocalBlock[];
  hill?: LocalHill;
  foot?: Point;                 // what its height goes by, if not the ground at its middle: where a waterfall lands, say
}

// How far a piece's foot is from its middle in the world, in metres.
export const footOf = (p: Piece) => turn(0, (p.shape === 'falls' ? LANDS : wonderModel(p.shape, p.variant).foot?.[2] ?? 0) * p.size, p.rot);

const BANDS = ['#a9623f', '#c08259', '#96543a', '#cda077', '#b3704b', '#8c4f39', '#c9956a'];
const TALUS = '#a37c5a', DRY_GRASS = '#8f8a55';
const GRANITE = ['#8f8c86', '#9b978f', '#858380'], BASALT = ['#83838a', '#8f8e95', '#77777f'];
const CLIFF = ['#77756f', '#6a6964', '#838078', '#5f5f5b'], MOSS = '#5b6b3c', TURF = '#6b7d43';
const BARK = '#74503c', BARK_DARK = '#5f3827', NEEDLES = ['#3b5f37', '#446a3d', '#35573a', '#4d7343'];

// ── Hills of rock: a table of heights round a middle, so that what you stand on is just what's drawn. ──

interface Mesa {
  r: number; h: number;              // its cliff's radius and its height
  foot: number;                      // height at which fallen rock lies against the cliff
  cliff: number;                     // how far out the cliff goes from top to bottom
  way?: number;                      // the angle of a gully that leads up it
  ragged: number;                    // how far from round it is
  craggy?: number;                   // metres its cliff's corners are pushed in, out, up and down
  color: (h: number, steep: boolean, rand: () => number) => string;
}
const SCREE = 0.6, WAY = 0.82; // rise per metre, of fallen rock and of a gully up a cliff
const DEEP = -12;

function mesa(seed: string, m: Mesa): { geometry: THREE.BufferGeometry; hill: LocalHill } {
  const rand = randomFrom(seed), SECTORS = m.r > 25 ? 128 : 56, [p1, p2, p3] = [rand() * 6.3, rand() * 6.3, rand() * 6.3];
  const edge = Array.from({ length: SECTORS }, (_, j) => {
    const a = j / SECTORS * Math.PI * 2;
    const nearWay = m.way === undefined ? 0 : Math.exp(-((angle(a - m.way) * m.r / 9) ** 2));
    return m.r * (1 + m.ragged * (Math.sin(a * 2 + p1) + 0.7 * Math.sin(a * 3 + p2) + 0.45 * Math.sin(a * 7 + p3) + (rand() - 0.5) * 0.7 * (1 - nearWay)));
  });
  const scree = (m.foot - DEEP) / SCREE;
  const inner = [0, 0.12, 0.24, 0.36, 0.46, 0.56, 0.65, 0.74, 0.82, 0.9, 0.96].map(f => (r: number) => r * f);
  const outer = [0, 0.18, 0.4, 0.62, 0.85, 1].map(f => f * m.cliff).concat([0.06, 0.14, 0.24, 0.36, 0.5, 0.66, 0.82, 1].map(f => m.cliff + scree * f)).map(o => (r: number) => r + o);
  const rings = [...inner, ...outer];
  const height = (d: number, a: number, r: number) => {
    let h: number;
    if (d <= 0) h = m.h + 0.5 * Math.sin(d * 0.3 + a * 3) * Math.min(1, -d / 5, (r + d) / (r * 0.5)); // level at the middle, where every side meets
    else if (d < m.cliff) {
      // Two cliffs, with a ledge between them.
      const t = d / m.cliff, drop = t < 0.38 ? t / 0.38 * 0.45 : t < 0.64 ? 0.45 + (t - 0.38) * 0.15 : 0.489 + (t - 0.64) / 0.36 * 0.511;
      h = m.h - (m.h - m.foot) * drop;
    } else h = m.foot - (d - m.cliff) * SCREE;
    if (m.way !== undefined && d < m.cliff) {
      const off = Math.abs(angle(a - m.way)) * r, inWay = 1 - THREE.MathUtils.smoothstep(off, 3, 7);
      h += (Math.min(h, m.foot + (m.cliff - d) * WAY) - h) * inWay;
    }
    return h;
  };
  const isCliff = (o: number) => o > 0.01 && o < m.cliff + 0.01, crag = m.craggy ?? 0;
  const radii = rings.map(at => edge.map(r => at(r) + (isCliff(at(r) - r) ? (rand() - 0.5) * crag * 0.8 : 0)));
  const smoothed = (a: number, r: number) => m.way === undefined ? 1 : THREE.MathUtils.smoothstep(Math.abs(angle(a - m.way)) * r, 5, 10); // the way up is clear of crags
  const heights = rings.map((_, i) => edge.map((r, j) => {
    const d = radii[i][j] - r, a = j / SECTORS * Math.PI * 2, isScree = d > m.cliff + 0.01;
    return height(d, a, r) + (i === 0 ? 0 : (rand() - 0.5) * (isScree ? 0.7 : d < 0 ? 0.25 * Math.min(1, i / 4) : 0.1 + crag * smoothed(a, r)));
  }));
  // Drawn as flat faces, each coloured by its height and how steep it is.
  const pos: number[] = [], col: number[] = [], c = new THREE.Color(), u = new THREE.Vector3(), v = new THREE.Vector3();
  const at = (i: number, j: number): Point => { const a = (j % SECTORS) / SECTORS * Math.PI * 2, r = radii[i][j % SECTORS]; return [Math.cos(a) * r, heights[i][j % SECTORS], Math.sin(a) * r]; };
  // One colour to each four-sided face, or the cliffs would look sewn from triangles.
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < SECTORS; j++) {
    const [p, q, s, t] = [at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1)];
    u.set(t[0] - p[0], t[1] - p[1], t[2] - p[2]); v.set(s[0] - q[0], s[1] - q[1], s[2] - q[2]);
    const flat = Math.abs(u.cross(v).normalize().y);
    c.set(m.color((p[1] + q[1] + s[1] + t[1]) / 4, flat < 0.62, rand)).multiplyScalar(0.92 + rand() * 0.16);
    const corners = i ? [p, q, s, q, t, s] : [q, t, s];
    for (const corner of corners) { pos.push(...corner); col.push(c.r, c.g, c.b); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geometry.computeVertexNormals();
  const last = rings.length - 1;
  const top = (x: number, z: number) => {
    const turnAt = ((Math.atan2(z, x) / (Math.PI * 2) + 1) % 1) * SECTORS, j = Math.floor(turnAt) % SECTORS, k = (j + 1) % SECTORS, f = turnAt - Math.floor(turnAt);
    const d = Math.hypot(x, z), r = (i: number) => radii[i][j] * (1 - f) + radii[i][k] * f, h = (i: number) => heights[i][j] * (1 - f) + heights[i][k] * f;
    if (d >= r(last)) return null;
    let i = 0;
    while (i < last - 1 && r(i + 1) < d) i++;
    const t = (d - r(i)) / Math.max(1e-6, r(i + 1) - r(i));
    return h(i) * (1 - t) + h(i + 1) * t;
  };
  return { geometry, hill: { radius: Math.max(...radii[last]), top } };
}
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const desert = (phase: number, h: number, foot: number) => (y: number, steep: boolean, rand: () => number) => {
  if (steep) return BANDS[Math.abs(Math.floor((y + phase + (rand() - 0.5) * 0.5) / 2.1)) % BANDS.length];
  if (y > h - 2) return rand() < 0.6 ? DRY_GRASS : '#a08a60';
  return rand() < 0.25 ? '#ab8560' : y < foot * 0.4 ? '#a98a5f' : TALUS; // paling towards the dust round it
};

// ── The shapes. ──

const SHAPES: Record<ShapeId, (b: Builder, variant: number) => Partial<WonderModel> | void> = {
  mesa(b, variant) {
    const h = [30, 33, 27][variant % 3], way = b.random(0, Math.PI * 2);
    const made = mesa(`mesa:${variant}`, { r: [42, 38, 46][variant % 3], h, foot: h * 0.42, cliff: 4.6, way, ragged: 0.055, craggy: 0.9, color: desert(variant * 3, h, h * 0.42) });
    b.addColored(made.geometry);
    // What little grows on top, and boulders that have come down.
    for (let i = 0; i < 9; i++) {
      const a = b.random(0, 6.28), r = b.random(4, 30), x = Math.cos(a) * r, z = Math.sin(a) * r, y = made.hill.top(x, z)!;
      if (Math.abs(angle(a - way)) < 0.5) continue; // the way up stays clear
      if (i < 3) { const size = b.random(0.45, 0.65); b.posed([x, y - 0.1, z], [0, a, 0], () => drawTree(b, 'pine', size)); b.solid.push({ x, z, w: 0.5, d: 0.5, y0: y - 1, y1: y + 5, round: true }); }
      else b.rock(x, y, z, b.random(0.5, 1.3), b.random(0.4, 0.8), b.random(0.5, 1.2), BANDS[i % BANDS.length], 0.25);
    }
    boulders(b, made.hill, 16, [48, 62], BANDS, way);
    return { hill: made.hill };
  },
  butte(b, variant) {
    const h = [31, 26, 35][variant % 3], r = [9, 12, 6.5][variant % 3], foot = h * 0.36;
    const made = mesa(`butte:${variant}`, { r, h, foot, cliff: 3.4, ragged: 0.09, craggy: 0.9, color: desert(variant * 3 + 1, h, foot) });
    b.addColored(made.geometry);
    boulders(b, made.hill, 8, [r + 8, r + 18], BANDS);
    return { hill: made.hill };
  },
  hoodoo(b, variant) {
    // Soft banded stone worn to a waist, under a cap of harder rock.
    const h = [10, 13, 8, 15][variant % 4], wide = [1.5, 1.8, 1.6, 1.7][variant % 4], bands = Math.round(h / 1.15);
    let x = 0, z = 0, r = wide * 1.25;
    for (let i = -3; i < bands; i++) {
      const y = i * h / bands, t = Math.max(0, i / bands), next = wide * (1.25 - 0.75 * t ** 0.8) * b.random(0.84, 1.14);
      const nx = x + b.random(-0.12, 0.12), nz = z + b.random(-0.12, 0.12);
      b.limb([[x, y, z], [(x + nx) / 2, y + h / bands * 0.5, (z + nz) / 2], [nx, y + h / bands, nz]], [r, Math.max(r, next) * 1.07, next], BANDS[(i + variant * 2 + 14) % BANDS.length], 9, 0.1, { cap: 0 });
      x = nx; z = nz; r = next;
    }
    b.rock(x, h + 0.5, z, r * 2, 0.95, r * 1.8, '#7a4836', 0.18);
    b.solid.push({ x: 0, z: 0, w: wide * 2.1, d: wide * 2.1, y0: -4, y1: h * 0.6, round: true }, { x, z, w: r * 3, d: r * 3, y0: h * 0.6, y1: h + 1.3, round: true });
  },
  arch(b) {
    const SPAN = 12.5, HIGH = 15.5, N = 22;
    const line = (t: number) => { const a = Math.PI * t; return { x: -Math.cos(a) * SPAN, y: Math.sin(a) ** 0.62 * (HIGH + 2.6 * Math.cos(a + 0.5)), z: Math.sin(t * 7) * 1.2 }; };
    const rings: Point[][] = [], thick = (t: number) => (1.9 + (t < 0.5 ? 4.6 : 2.4) * Math.abs(2 * t - 1) ** 2) * (1 + 0.16 * Math.sin(t * 17));
    const ringAt = (x: number, y: number, z: number, ux: number, uy: number, r: number) => {
      const ring: Point[] = Array.from({ length: 11 }, (_, k) => { const a = k / 11 * Math.PI * 2, q = r * b.random(0.78, 1.2); return [x + Math.cos(a) * q * ux, y + Math.cos(a) * q * uy, z + Math.sin(a) * q * 0.85]; });
      return [...ring, ring[0]];
    };
    rings.push(ringAt(-SPAN - 1.6, -7, 0, -1, 0, 8.5));
    for (let i = 0; i <= N; i++) {
      const t = i / N, p = line(t), q = line(Math.min(1, t + 0.01)), o = line(Math.max(0, t - 0.01)), dx = q.x - o.x, dy = q.y - o.y, long = Math.hypot(dx, dy) || 1;
      rings.push(ringAt(p.x, p.y, p.z, -dy / long, dx / long, thick(t)));
      // A run of stone underfoot and overhead, turned the way it goes.
      if (i && i < N) b.solid.push({ x: p.x, z: p.z, w: Math.max(2, Math.abs(dx) / 0.02 / N + 1), d: thick(t) * 1.5, y0: p.y > 5 ? p.y - thick(t) : -7, y1: p.y + thick(t) * 0.9 });
    }
    rings.push(ringAt(SPAN + 0.8, -7, 0, 1, 0, 5.2));
    for (let i = 0; i + 1 < rings.length; i++) b.loft([rings[i], rings[i + 1]], BANDS[[1, 6, 4, 1, 3, 4][i % 6]], 0.13);
  },
  // Loose pieces lying about, each on its own ground, or they'd hang in the air where it falls away.
  redstone: (b, variant) => loose(b, BANDS[variant * 2]),
  boulder: (b, variant) => loose(b, GRANITE[variant]),
  prism(b, variant) {
    // A length of column, on its side.
    const long = [2.6, 1.7, 2.2][variant];
    b.add(new THREE.CylinderGeometry(0.67, 0.67, long, 6).rotateZ(Math.PI / 2).translate(0, 0.25, 0), BASALT[variant], 0.1);
    b.solid.push({ x: 0, z: 0, w: long, d: 1.1, y0: -1, y1: 0.8 });
  },
  tor(b, variant) {
    if (variant === 3) {
      // One balanced on hardly anything.
      b.rock(0, 0.4, 0, 3.4, 1.8, 2.8, GRANITE[0], 0.12, 2).rock(0.3, 2.6, 0, 1, 0.8, 0.9, GRANITE[2], 0.12).rock(0.1, 5.3, 0.1, 3.1, 2.5, 2.6, GRANITE[1], 0.1, 2);
      b.solid.push({ x: 0, z: 0, w: 5.4, d: 5.4, y0: -3, y1: 1.9, round: true }, { x: 0.3, z: 0, w: 1.8, d: 1.8, y0: 1.5, y1: 3.4, round: true }, { x: 0.1, z: 0.1, w: 5.2, d: 5.2, y0: 3.2, y1: 7.6, round: true });
      return;
    }
    for (let s = 0; s < 2 + variant % 2; s++) {
      const a = s * 2.3 + variant, away = s ? 5.2 : 0, layers = [6, 4, 3][s];
      let x = Math.cos(a) * away, z = Math.sin(a) * away, y = -3.8, r = s ? 3.1 : 4.3; // begun well down, for ground that slopes
      for (let i = 0; i < layers; i++) {
        const thick = b.random(0.95, 1.4);
        b.posed([x, y + thick, z], [b.random(-0.07, 0.07), b.random(0, 3), b.random(-0.07, 0.07)], () => b.rock(0, 0, 0, r * b.random(0.95, 1.1), thick * 1.18, r * b.random(0.75, 0.95), GRANITE[(i + s) % 3], 0.09, 2));
        b.solid.push({ x, z, w: r * 1.75, d: r * 1.75, y0: y - 2, y1: y + thick * 2, round: true });
        y += thick * 2; x += b.random(-0.4, 0.4); z += b.random(-0.4, 0.4); r *= b.random(0.78, 0.95);
      }
    }
  },
  columns(b, variant) {
    // Packed six-sided columns standing out of a mountainside, which has closed over them behind and to either
    // side. The front ones are broken off in steps, up to a cliff.
    const R = 0.8, STEP = R * Math.sqrt(3), ROW = R * 1.5, { front, back, half } = COLUMNS, h = COLUMNS.heights[variant], DOWN = 12, phase = variant * 2.1;
    for (let j = -Math.ceil(back / ROW); j <= front / ROW; j++) for (let i = -Math.ceil(half / STEP); i <= half / STEP; i++) {
      const x = (i + (j % 2 ? 0.5 : 0)) * STEP, z = j * ROW, side = Math.abs(x) / half;
      // How far in from the front, whose line comes and goes, and falls back to either side.
      const into = front - z - 1.4 * Math.sin(x * 0.33 + phase) - 0.8 * Math.sin(x * 0.9 + phase * 2) - 2.5 * side ** 2 - 1.5;
      if (into < 0 || side > 1) continue;
      const cliff = h * (1 - 0.6 * side ** 2.5) + 1.1 * Math.sin(x * 0.5 + phase) + 0.7 * Math.sin(x * 1.3 + z * 0.4);
      const steps = 3.2 + 1.2 * Math.sin(x * 0.45 + phase), high = (into < steps ? 0.3 + into * 0.62 : Math.min(cliff, 0.3 + steps * 0.62 + (into - steps) * 4.5)) + b.random(-0.3, 0.3);
      b.add(new THREE.CylinderGeometry(R * 0.985, R * 0.985, high + DOWN, 6).translate(x, (high - DOWN) / 2, z), BASALT[Math.floor(b.random(0, 3))], 0.1);
      if (b.random() < (into > 8 ? 0.6 : 0.2)) b.add(new THREE.CylinderGeometry(R * 0.92, R * 0.92, 0.06, 6).translate(x, high + 0.02, z), into > 8 && b.random() < 0.6 ? TURF : MOSS, 0.1);
      b.solid.push({ x, z, w: STEP * 1.06, d: STEP * 1.06, y0: -DOWN, y1: high, round: true });
    }
    return { foot: [0, 0, front] }; // the ground before its steps, well below that at its middle
  },
  stack(b, variant) {
    // Three plain ones, a long slab with a flat green top, one with an arch out to a leg of its own, and a cluster of needles.
    const h = [29, 21, 25, 22, 27, 34][variant], r = [6, 5, 4, 9, 6.5, 4][variant], N = 12, BED = 24, lean = b.random(-0.06, 0.06);
    const isSlab = variant === 3, isArched = variant === STACKS.arched, taper = isSlab ? 0.16 : 0.5, deep = isSlab ? 0.42 : 0.85;
    // Worn in at the waterline, and in courses of its own.
    const pillar = (px: number, pz: number, high: number, wide: number): [Point, number] => {
      const rings: Point[][] = [], twist = b.random(0, 6), dents = Array.from({ length: 13 }, () => b.random(0.78, 1.2));
      let last = 0;
      for (let i = 0; i <= N; i++) {
        const t = i / N, y = -BED + (high + BED) * t, r2 = last = wide * (y < 0 ? 1.3 : y < 3 ? 1 : 1.12 - taper * (y / high) ** 1.4) * b.random(0.9, 1.1);
        const ring: Point[] = dents.map((d, k) => { const a = k / 13 * Math.PI * 2 + twist, q = r2 * d * b.random(0.92, 1.08); return [px + lean * Math.max(0, y) + Math.cos(a) * q, y + (i === N ? 0 : b.random(-0.7, 0.7)), pz - lean * Math.max(0, y) * 0.6 + Math.sin(a) * q * deep]; });
        rings.push([...ring, ring[0]]);
      }
      for (let i = 0; i < N; i++) b.loft([rings[i], rings[i + 1]], CLIFF[(i * 2 + variant) % 3], 0.13);
      const at: Point = [px + lean * high, high, pz - lean * high * 0.6];
      b.loft([rings[N], rings[N].map((): Point => [at[0], high + 0.5, at[2]])], TURF, 0.1);
      return [at, last];
    };
    const lesser = (px: number, pz: number, high: number, wide: number) => { pillar(px, pz, high, wide); b.solid.push({ x: px, z: pz, w: wide * 1.87, d: wide * 1.87, y0: -12, y1: high, round: true }); };
    const [tip, tipR] = pillar(0, 0, h, r), [x, , z] = tip;
    if (isSlab) lesser(r * 1.15, 0.5, h * 0.4, r * 0.5); // where one end of it has come down
    else if (isArched) {
      const LEG = 20, SPRING = 15;
      lesser(LEG, 0, SPRING + 3.5, 3.8);
      // The span between them, thickest where it meets each.
      const rings = Array.from({ length: 11 }, (_, i) => {
        const t = i / 10, thick = 2.1 + 2.6 * (2 * t - 1) ** 2;
        const ring = Array.from({ length: 11 }, (_, k): Point => { const a = k / 11 * Math.PI * 2, q = thick * b.random(0.85, 1.15); return [1 + (LEG - 1) * t + b.random(-0.3, 0.3), SPRING + 2.4 * Math.sin(Math.PI * t) + Math.sin(a) * q, Math.cos(a) * q * 0.95]; });
        return [...ring, ring[0]];
      });
      for (let i = 0; i < 10; i++) b.loft([rings[i], rings[i + 1]], CLIFF[i % 3], 0.13);
      b.solid.push({ x: LEG / 2, z: 0, w: LEG, d: 4.5, y0: SPRING - 1, y1: SPRING + 4.4 });
    } else if (variant === 5) { lesser(7.2, 2.5, 21, 3); lesser(-4.5, 5.6, 13, 2.6); lesser(2.5, -7, 8, 2.4); }
    else { const side = b.random(0, 6.28); lesser(Math.cos(side) * r * 0.85, Math.sin(side) * r * 0.85, h * 0.45, r * 0.75); } // a lower shoulder against one side
    for (let i = 0; i < 12; i++) { const a = b.random(0, 6.28), up = b.random(0.72, 0.97), q = tipR * (isSlab ? 0.75 : 1); b.rock(x * up + Math.cos(a) * q, h * up, z * up + Math.sin(a) * q * (isSlab ? deep : 1), 0.5, 0.3, 0.5, '#d5d2c6', 0.2, 0); } // where seabirds sit
    for (let i = 0; i < 6; i++) { const a = b.random(0, 6.28), d = r + b.random(1, 4), s = b.random(0.7, 1.8), px = Math.cos(a) * d, pz = Math.sin(a) * d; b.limb([[px, -BED, pz], [px, -1.5, pz], [px, s * 0.6, pz]], [s * 1.5, s * 1.2, s * 0.6], CLIFF[3], 7, 0.25); }
    b.solid.push({ x: x / 2, z: z / 2, w: r * 1.9, d: r * (isSlab ? 0.85 : 1.9), y0: -12, y1: h, round: !isSlab });
  },
  falls(b, variant) {
    // Only for the gallery: each in the world is shaped to its own hillside (waterfall.ts).
    const { rock, turf, water, solid } = plainFall(variant), plain = (g: THREE.BufferGeometry, hex?: string) => {
      const all = g.index ? g.toNonIndexed() : g.clone();
      if (hex) { const c = new THREE.Color(hex); all.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: all.getAttribute('position').count }, () => c.toArray()).flat(), 3)); }
      for (const name of Object.keys(all.attributes)) if (!['position', 'normal', 'color'].includes(name)) all.deleteAttribute(name);
      if (!all.getAttribute('normal')) all.computeVertexNormals();
      b.addColored(all);
    };
    plain(rock); plain(turf); plain(water, '#dbe6ea');
    b.solid.push(...solid);
    return { foot: [0, 0, LANDS] };
  },
  giant(b, variant) {
    const h = [58, 64, 52][variant % 3];
    trunk(b, h, 0);
    crown(b, h, variant);
    b.solid.push({ x: 0, z: 0, w: 4.6, d: 4.6, y0: -5, y1: h * 0.6, round: true });
  },
  hollow(b) {
    // Burnt out long ago and still growing: there's room to stand inside.
    const h = 60, WAYS = 16, R = 3.7, GAP = 3, TALL = 5;
    trunk(b, h, TALL);
    crown(b, h, 1);
    for (const [r, hex] of [[R, BARK], [R * 0.72, '#241915']] as const) for (let k = GAP; k < WAYS; k++) {
      const at = (i: number, y: number, k2 = 1): Point => { const a = (i - GAP / 2) / WAYS * Math.PI * 2 + Math.PI / 2; return [Math.cos(a) * r * k2, y, Math.sin(a) * r * k2]; };
      b.loft([[at(k, -4, 1.25), at(k + 1, -4, 1.25)], [at(k, 0, 1.15), at(k + 1, 0, 1.15)], [at(k, TALL + 0.3, 0.8), at(k + 1, TALL + 0.3, 0.8)]], hex, 0.1);
      const a = (k + 0.5 - GAP / 2) / WAYS * Math.PI * 2 + Math.PI / 2;
      if (r === R) b.solid.push({ x: Math.cos(a) * r * 0.92, z: Math.sin(a) * r * 0.92, w: 0.9, d: 0.9, y0: -4, y1: 40, round: true });
    }
    b.solid.push({ x: 0, z: 0, w: 5, d: 5, y0: TALL - 0.3, y1: 40, round: true });
  },
  log(b, variant) {
    const L = 9.2, r0 = variant ? 1.75 : 2.15, r1 = variant ? 1.3 : 1.8;
    const at = (x: number) => r0 + (r1 - r0) * (x + L) / (2 * L);
    b.posed([0, at(0) * 0.72, 0], [0, 0, 0], () => {
      const rings = Array.from({ length: 7 }, (_, i) => { const x = -L + i * L / 3, ring: Point[] = Array.from({ length: 12 }, (_, k) => { const a = k / 12 * Math.PI * 2, q = at(x) * b.random(0.93, 1.07); return [x, Math.cos(a) * q, Math.sin(a) * q]; }); return [...ring, ring[0]]; });
      b.loft(rings, BARK_DARK, 0.18);
      for (const [x, i] of [[-L, 0], [L, 6]]) b.loft([rings[i], rings[i].map((): Point => [x, 0, 0])], '#9a6a48', 0.14);
      if (!variant) for (let k = 0; k < 11; k++) { const a = k / 11 * Math.PI * 2 + 0.2; b.limb([[-L + 0.6, Math.cos(a) * 1.4, Math.sin(a) * 1.4], [-L - 0.4, Math.cos(a) * 2.8, Math.sin(a) * 2.8], [-L - 0.9, Math.cos(a) * 3.9, Math.sin(a) * 3.9]], [0.5, 0.35, 0.1], BARK_DARK, 5, 0.2); }
    });
    for (let i = 0; i < 9; i++) { const x = b.random(-L + 1, L - 1); b.rock(x, at(x) * 1.62, b.random(-0.6, 0.6), b.random(0.6, 1.5), 0.16, b.random(0.4, 0.8), MOSS, 0.2); }
    for (let i = 0; i < 6; i++) { const x = -L + (i + 0.5) * L / 3; b.solid.push({ x, z: 0, w: L / 3 + 0.1, d: at(x) * 1.7, y0: -3, y1: at(x) * 1.68 }); }
  },
  whaleskull: whaleSkull, whalechest: whaleChest, whalefin: whaleFin, whalejoint: whaleJoint,
  mammoth, mammothskull: loneSkull, tusk: loneTusk, bone: looseBone, bonehut: boneHut,
};

function loose(b: Builder, hex: string) {
  b.rock(0, 0.1, 0, 1.3, 0.85, 1, hex, 0.2);
  b.solid.push({ x: 0, z: 0, w: 1.9, d: 1.9, y0: -2, y1: 0.75, round: true });
}

// Rocks that have come to rest on a hill's fallen slopes, clear of the way up.
function boulders(b: Builder, hill: LocalHill, n: number, [from, to]: [number, number], colors: string[], way?: number) {
  for (let i = 0; i < n; i++) {
    const a = b.random(0, 6.28), r = b.random(from, to), s = b.random(0.7, 2.2), x = Math.cos(a) * r, z = Math.sin(a) * r, y = hill.top(x, z);
    if (y === null || y < -3 || (way !== undefined && Math.abs(angle(a - way)) * r < 9)) continue;
    b.rock(x, y + s * 0.2, z, s * 1.2, s * 0.8, s, colors[i % colors.length], 0.24);
    b.solid.push({ x, z, w: s * 1.8, d: s * 1.8, y0: y - 3, y1: y + s * 0.85, round: true });
  }
}

// A giant's trunk, flaring into ridges at the foot, from `from` metres up.
function trunk(b: Builder, h: number, from: number) {
  const SIDES = 14, levels = [-5, 0, 1.6, 5, 14, 30, 45, h - 4].filter(y => !from || y >= from); // from below the ground, unless it's hollow there
  const radius = (y: number) => y < 5 ? 2.15 + 1.5 * (1 - Math.max(0, y) / 5) ** 2.2 : 2.15 * (1 - ((y - 5) / (h - 3)) ** 1.25);
  const rings = levels.map(y => { const ring: Point[] = Array.from({ length: SIDES }, (_, k) => { const a = k / SIDES * Math.PI * 2, r = Math.max(0.1, radius(y)) * (k % 2 ? 1 - 0.14 * Math.max(0.25, 1 - y / 8) : 1.05); return [Math.cos(a) * r, y, Math.sin(a) * r]; }); return [...ring, ring[0]]; });
  b.loft(rings, BARK, 0.14);
}
// Its crown: flat sprays of needles on short boughs, from halfway up to a narrow top.
function crown(b: Builder, h: number, variant: number) {
  const from = h * [0.42, 0.47, 0.38][variant % 3], N = 12;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), low = from + (h - from - 5) * t, r = (6.3 * (1 - t) ** 0.75 + 1.1) * (i ? 1 : 0.7) * b.random(0.85, 1.12), high = 5.5 + 3 * (1 - t), a = i * 2.4 + variant, off = (1 - t) * 0.9;
    const cone = new THREE.ConeGeometry(1, 1, 9, 2).toNonIndexed(), p = cone.getAttribute('position');
    // Its hem hangs unevenly, the same for every face that shares a corner.
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), y = p.getY(k), z = p.getZ(k), w = 1 + 0.2 * Math.sin(Math.atan2(z, x) * 4 + i * 1.9 + variant) * (Math.hypot(x, z) > 0.1 ? 1 : 0), hang = y < -0.4 && Math.hypot(x, z) > 0.1 ? (w - 1) * 5 : 0;
      p.setXYZ(k, x * r * w + Math.cos(a) * off, (y + 0.5) * high + low - hang, z * r * w + Math.sin(a) * off);
    }
    cone.computeVertexNormals();
    b.add(cone, NEEDLES[i % 4], 0.1);
  }
}

const MODELS = new Map<string, WonderModel>();
export function wonderModel(shape: ShapeId, variant: number): WonderModel {
  const key = `${shape}:${variant}`;
  let m = MODELS.get(key);
  if (!m) {
    const b = new Builder(`wonder:${key}`), more = SHAPES[shape](b, variant) ?? {}, { geometry, solid } = b.build();
    geometry.computeBoundingSphere();
    MODELS.set(key, m = { geometry, solid, ...more });
  }
  return m;
}
export const SHAPE_VARIANTS: Record<ShapeId, number> = { giant: 3, hollow: 1, log: 2, mesa: 3, butte: 3, hoodoo: 4, arch: 1, tor: 4, columns: 3, stack: STACKS.kinds, falls: 3, redstone: 3, boulder: 3, prism: 3,
  whaleskull: 1, whalechest: 2, whalefin: 2, whalejoint: 3, mammoth: 3, mammothskull: 2, tusk: 2, bone: 3, bonehut: 1 };
export const SHAPE_WORDS: Record<ShapeId, string> = {
  giant: 'a giant tree', hollow: 'a hollow giant', log: 'a fallen giant’s trunk', mesa: 'a mesa', butte: 'a butte', hoodoo: 'a hoodoo', arch: 'a natural arch',
  tor: 'a tor', columns: 'basalt columns', stack: 'a sea stack', falls: 'a waterfall',
  redstone: 'a loose stone by an arch', boulder: 'a loose boulder by a tor', prism: 'a fallen column',
  whaleskull: 'a whale’s skull', whalechest: 'a whale’s ribs', whalefin: 'a whale’s flipper', whalejoint: 'a joint of a whale’s tail',
  mammoth: 'a mammoth', mammothskull: 'a mammoth’s skull', tusk: 'a tusk', bone: 'a loose bone', bonehut: 'a hut of bones',
};
