// What a waterfall looks like, over the headland waterfall.ts shapes for it: the
// turf on top, the broken rock below, the brook and its fall, and the
// boulders about it. Metres, in its own frame, from the water's surface.

import * as THREE from 'three';
import { randomFrom } from './landmarks';
import { Builder, type LocalBlock, type Point } from './modelBuilder';
import { turn } from './solids';
import { METRES_PER_TILE as M, smoothstep, type TerrainSample } from './terrain';
import { headland, LANDS, smooth, type Headland } from './waterfall';

const ROCK = ['#77756f', '#6c6a65', '#827e76', '#625f5b', '#8a857b', '#716b63'], WET = '#3b3d3c', MOSS = '#56683a', TURF = '#64783c', WET_MOSS = '#3f5a2e';

export interface Fall {
  rock: THREE.BufferGeometry;
  turf: THREE.BufferGeometry;      // for the ground's material
  water: THREE.BufferGeometry;     // with `run`: across from -1 to 1, metres along, and how white it is
  foam: THREE.BufferGeometry;      // on the pool, with `run`: metres from where the water lands
  solid: LocalBlock[];
  lands: Point[];                  // where the water strikes, the pool last
}

const G = 9.8, LEAVES = 2.4; // m/s, how fast the brook comes to the edge

// The way the water goes, from where it rises to the pool: along the brook, then falling free, struck out by any ledge.
function course(h: Headland): { path: { u: number; v: number; y: number; run: number; fell: number }[]; lands: Point[] } {
  const path: ReturnType<typeof course>['path'] = [], lands: Point[] = [], { brook } = h;
  const under = (v: number) => Math.max(-9, ...[-1, -0.5, 0, 0.5, 1].map(k => h.top(k * h.wide * 0.9, v)?.y ?? -9));
  let run = 0;
  for (let v = brook.from; v < h.edge - 0.4; v += 0.8) { path.push({ u: brook.at(v), v, y: brook.level(v), run, fell: 0 }); run += 0.8; }
  let v = h.edge - 0.4, y = brook.level(v), out = LEAVES, down = 0, fell = 0;
  for (let i = 0; i < 2000 && y > -0.4; i++) {
    const dt = 0.02, floor = under(v) + 0.22;
    down += G * dt; v += out * dt; y -= down * dt;
    if (y < floor && floor > 0.3) {
      if (down > 4) { lands.push([0, floor, v]); fell = Math.min(1, fell + 0.25); }
      y = floor; down = Math.min(down, 1); out = LEAVES;
    } else if (down > 3) out *= 0.995;
    fell = Math.min(1, fell + dt * down * 0.035);
    run += Math.hypot(out, down * 0.55) * dt; // so that it draws out as it gathers speed
    if (i % 4 === 0) path.push({ u: 0, v, y, run, fell });
  }
  path.push({ u: 0, v, y: -0.5, run: run + 0.3, fell });
  lands.push([0, 0, Math.max(v, LANDS - 0.5)]);
  return { path, lands };
}

/** groundColor: the ground's own colour, for the turf. */
export function buildFall(h: Headland, name: string, groundColor: (s: TerrainSample) => THREE.Color): Fall {
  const b = new Builder(`fall:${name}`), rand = randomFrom(`fall:${name}:colours`), { us, rows, tops, wide } = h;
  const { path, lands } = course(h), pool = lands[lands.length - 1][2];
  const at = (j: number, i: number): Point => [us[j], rows[j][i].y, rows[j][i].v];

  // ── The turf, as smooth as the ground it runs out of. ──
  const tPos: number[] = [], tNormal: number[] = [], tColor: number[] = [], tIndex: number[] = [], c = new THREE.Color(), back = new THREE.Color();
  const sampleAt = (u: number, v: number) => { const [x, z] = turn(u, v, h.at.rot), s = h.land.sample(h.at.x + x / M, h.at.y + z / M); return s.wet > -0.3 ? { ...s, wet: -0.3 } : s; };
  const n1 = new THREE.Vector3(), n2 = new THREE.Vector3();
  for (let j = 0; j < us.length; j++) for (let i = 0; i < tops; i++) {
    const [u, y, v] = at(j, i), lift = y - h.ground(u, v);
    tPos.push(u, y, v);
    const [l, r, f, n] = [at(Math.max(0, j - 2), i), at(Math.min(us.length - 1, j + 2), i), at(j, Math.max(0, i - 1)), at(j, Math.min(tops - 1, i + 1))];
    n1.set(n[0] - f[0], n[1] - f[1], n[2] - f[2]); n2.set(r[0] - l[0], r[1] - l[1], r[2] - l[2]);
    n1.cross(n2).normalize();
    tNormal.push(n1.x, n1.y, n1.z);
    // The hill's own colour where it leaves the hill, and further on that of the ground behind, not of the shore beneath.
    c.copy(groundColor(sampleAt(u, v)));
    if (lift > 1) c.lerp(back.copy(groundColor(sampleAt(u, Math.min(v, h.brook.from)))), smoothstep(1, 5, lift));
    // Darker and mossier along the brook.
    if (v > h.brook.from - 2) c.lerp(back.set(MOSS), 0.6 * smoothstep(2.4, 1.2, Math.abs(u - h.brook.at(v)) / (1.2 + wide * 0.3)));
    tColor.push(c.r, c.g, c.b);
  }

  // ── The rock, in flat faces. Its colours drift across it, whatever the faces, with dark streaks where water seeps
  // down, darker still where it's wet, and moss only where there's something to hold it. ──
  const pos: number[] = [], col: number[] = [], e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), seed = Math.floor(rand() * 1e9);
  const [cool, warm, pale, wet, moss, turf, wetMoss] = ['#66676a', '#837a6c', '#99948a', WET, MOSS, TURF, WET_MOSS].map(hex => new THREE.Color(hex));
  const dampAt = ([u, y]: Point) => smoothstep(wide + 4, wide * 0.7, Math.abs(u) + 2 * (smooth(seed, u * 0.4, y * 0.3) - 0.5));
  const face = (corners: Point[], own: number, dry: number) => {
    e1.set(corners[1][0] - corners[0][0], corners[1][1] - corners[0][1], corners[1][2] - corners[0][2]);
    e2.set(corners[2][0] - corners[0][0], corners[2][1] - corners[0][1], corners[2][2] - corners[0][2]);
    if (e1.cross(e2).length() < 0.002) return;
    const [u, y] = corners[0], flat = Math.abs(e1.normalize().y), damp = dampAt(corners[0]);
    // Turf where it's flat enough, and a stain of moss by the falls and in patches elsewhere.
    const green = dry === 1 ? Math.max(smoothstep(0.62, 0.82, flat) * 0.9, smoothstep(0.55, 0.8, smooth(seed + 1, u * 0.16, y * 0.2)) * smoothstep(0.15, 0.55, flat) * 0.55, damp * smoothstep(0.1, 0.5, flat) * 0.6) : 0;
    for (const p of corners) {
      const [pu, py] = p;
      c.copy(cool).lerp(warm, smooth(seed + 2, pu * 0.09, py * 0.17 + pu * 0.02)).lerp(pale, 0.6 * smoothstep(0.5, 0.9, smooth(seed + 3, pu * 0.21, py * 0.26)));
      c.multiplyScalar((0.88 + own * 0.24) * (1 - 0.3 * smoothstep(0.62, 0.85, smooth(seed + 4, pu * 0.8, py * 0.07))));
      c.lerp(wet, Math.min(0.72, dampAt(p) * 0.75 * dry + 0.45 * smoothstep(1.3, 0.2, py + smooth(seed + 5, pu * 0.7, 0) * 0.6)));
      c.lerp(damp > 0.4 ? wetMoss : flat > 0.7 ? turf : moss, green);
      pos.push(...p); col.push(c.r, c.g, c.b);
    }
  };
  // The face's own corners are shifted a little to either side, so that no line runs straight down it.
  const shift = rows.map((r, j) => r.map((_, i) => i < tops || i === r.length - 1 || j === 0 || j === rows.length - 1 ? 0 : (rand() - 0.5) * 0.65 * Math.min(us[j] - us[j - 1], us[j + 1] - us[j])));
  const rockAt = (j: number, i: number): Point => [us[j] + shift[j][i], rows[j][i].y, rows[j][i].v];
  const turfTo = us.map(() => tops - 1 - Math.floor(rand() * 2.99)); // how near the edge the turf comes in each column
  for (let j = 0; j + 1 < us.length; j++) for (let i = 0; i + 1 < rows[0].length; i++) {
    const p = rockAt(j, i), q = rockAt(j + 1, i), s = rockAt(j, i + 1), t = rockAt(j + 1, i + 1), u = (p[0] + q[0]) / 2, v = (p[2] + t[2]) / 2, y = (p[1] + q[1] + s[1] + t[1]) / 4;
    if (Math.max(p[1] - h.ground(p[0], p[2]), q[1] - h.ground(q[0], q[2]), s[1] - h.ground(s[0], s[2]), t[1] - h.ground(t[0], t[2])) < -0.3 || Math.max(p[1], q[1]) < -8) continue; // underground
    const inBed = i < tops && v > h.brook.from - 1 && Math.abs(u - h.brook.at(v)) < (v > h.edge - 6 ? wide : 1.4);
    const low = Math.max(p[1] - h.ground(p[0], p[2]), q[1] - h.ground(q[0], q[2])) < 1.2; // where it's hardly clear of the hill, turf to the edge
    if (i + 1 < tops && (i < turfTo[j] || low) && !inBed) { const a = j * tops + i; tIndex.push(a, a + 1, a + tops, a + tops, a + 1, a + tops + 1); continue; }
    // Split across the shorter way, so that its edges follow the slabs'.
    const own = h.shade(u, y) * 0.75 + rand() * 0.25, dry = i >= tops ? 1 : inBed ? 0.99 : 0.3;
    if (Math.hypot(t[0] - p[0], t[1] - p[1], t[2] - p[2]) < Math.hypot(s[0] - q[0], s[1] - q[1], s[2] - q[2])) { face([p, s, t], own, dry); face([p, t, q], own, dry); }
    else { face([p, s, q], own, dry); face([q, s, t], own, dry); }
  }
  const cliff = new THREE.BufferGeometry();
  cliff.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  cliff.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  cliff.computeVertexNormals();
  b.addColored(cliff);

  // ── Boulders: round the spring, along the brook, in the pool and at the cliff's foot, each on what's under it. ──
  const boulder = (u: number, v: number, size: number, hex: string, sunk = 0.3) => {
    const y = Math.max(h.top(u, v)?.y ?? -99, h.ground(u, v)), tall = size * b.random(0.7, 0.95), up = y + tall * (1 - 2 * sunk);
    b.posed([u, up, v], [b.random(-0.2, 0.2), b.random(0, 6.28), b.random(-0.2, 0.2)], () => b.rock(0, 0, 0, size * b.random(0.95, 1.3), tall, size * b.random(0.8, 1.05), hex, 0.16, size < 0.8 ? 0 : 1));
    if (size > 0.45) b.solid.push({ x: u, z: v, w: size * 1.75, d: size * 1.75, y0: y - 3, y1: up + tall * 0.8, round: true });
  };
  const pick = () => ROCK[Math.floor(b.random(0, ROCK.length))], { from } = h.brook;
  for (let i = 0; i < 9; i++) { const a = Math.PI + (i / 8) * Math.PI, r = b.random(1.5, 2.5); boulder(h.brook.at(from) + Math.cos(a) * r, from + 0.3 + Math.sin(a) * r * 0.8, b.random(0.6, 1.35), pick()); }
  for (let v = from + 2.5; v < h.edge - 1.5; v += b.random(0.9, 2)) for (const side of [-1, 1]) {
    if (b.random() < 0.35) continue;
    const off = 1.45 + (wide - 0.9) * smoothstep(h.edge - 9, h.edge, v) + b.random(0, 0.6);
    boulder(h.brook.at(v) + side * off, v, b.random(0.2, 0.6), b.random() < 0.25 ? MOSS : pick(), 0.4);
  }
  // Up through the pool, where it's shallow enough, clear of where the water lands.
  const stand = (u: number, v: number, size: number, hex: string) => {
    const bed = h.ground(u, v);
    if ([[0, 0], [size, 0], [-size, 0], [0, -size * 0.5]].some(([a, c]) => (h.top(u + a, v + c)?.y ?? -9) > Math.max(bed, 0) + 0.5)) return; // that's up on the face
    if (bed < -size * 1.3) { if (bed > -7) { b.limb([[u, bed - 1, v], [u, -0.4, v], [u, size * 0.45, v]], [size * 1.5, size * 1.15, size * 0.65], hex, 7, 0.3, { cap: 0.25 }); b.solid.push({ x: u, z: v, w: size * 1.9, d: size * 1.9, y0: bed - 1, y1: size * 0.55, round: true }); } }
    else boulder(u, v, size, hex, 0.25);
  };
  for (const side of [-1, 1]) for (let i = 0; i < 6; i++) stand(side * (wide + b.random(1.6, 6.5)), h.edge + b.random(3, 9), b.random(0.5, 1.5), b.random() < 0.3 ? '#50524f' : pick());
  // And come down from the face.
  for (let i = 0; i < 34; i++) {
    const u = b.random(-40, 40), j = us.findIndex(x => x > u), base = j > 0 && rows[j].find((p, k) => k >= tops && p.y < Math.max(0, h.ground(us[j], p.v)));
    if (!base || Math.abs(u) < wide + 5 || h.top(u, base.v - 2.5) === null) continue;
    stand(u, base.v + b.random(0.4, 4) * b.random(0.5, 1), b.random(0.4, 1) ** 1.6 * 2.3, pick());
  }

  // ── The water: a sheet with strands standing off it, and a thread to one side. ──
  const wPos: number[] = [], wRun: number[] = [], wIndex: number[] = [];
  const sheet = (across: number, wideAt: (p: (typeof path)[number], share: number) => [number, number], off: number, shift: number, keep = path) => {
    const first = wPos.length / 3;
    keep.forEach((p, i) => {
      const [middle, half] = wideAt(p, i / (keep.length - 1));
      for (let k = 0; k <= across; k++) {
        const e = k / across * 2 - 1, belly = p.fell ? (1 - e * e) * 0.45 + 0.16 * Math.sin(e * 7 + shift) : 0;
        wPos.push(p.u + middle + e * half, p.y + (p.fell ? 0 : off * 0.05), p.v + belly + off * Math.min(1, p.fell * 4));
        wRun.push(e + (shift ? 0.0001 : 0), p.run + shift, p.fell);
        if (i && k) { const n = first + i * (across + 1) + k; wIndex.push(n - across - 2, n - 1, n - across - 1, n - across - 1, n - 1, n); }
      }
    });
  };
  const brim = (p: (typeof path)[number]) => lerp(1.25, wide * 0.92, smoothstep(h.edge - 9, h.edge - 0.5, p.v)) * (1 + 0.32 * p.fell);
  const falling = path.filter(p => p.v > h.edge - 1);
  sheet(14, p => [0, brim(p)], 0, 0);
  sheet(8, (p, t) => [-wide * 0.3, brim(p) * lerp(0.42, 0.6, t)], 0.4, 31, falling);
  sheet(8, (p, t) => [wide * 0.36, brim(p) * lerp(0.36, 0.56, t)], 0.62, 67, falling);

  // ── Churned white where it lands. ──
  const R = 8.5 + wide, fPos: number[] = [], fRun: number[] = [], fIndex: number[] = [], SECTORS = 32;
  for (const [i, r] of [0, 0.2, 0.4, 0.6, 0.8, 1].entries()) for (let k = 0; k <= SECTORS; k++) {
    const a = k / SECTORS * Math.PI * 2, x = Math.cos(a) * r * R * 1.15, z = Math.sin(a) * r * R * 0.85;
    fPos.push(x, 0.07, pool + 0.6 + z); fRun.push(x, z, r);
    if (i && k) { const n = i * (SECTORS + 1) + k; fIndex.push(n - SECTORS - 2, n - SECTORS - 1, n - 1, n - SECTORS - 1, n, n - 1); }
  }
  const geometry = (p: number[], index: number[], more: Record<string, [number[], number]>) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    for (const [name, [values, size]] of Object.entries(more)) g.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
    g.setIndex(index);
    return g;
  };
  return {
    rock: b.build().geometry, solid: b.solid, lands,
    turf: geometry(tPos, tIndex, { normal: [tNormal, 3], color: [tColor, 3], snowless: [new Array(tPos.length / 3).fill(0), 1] }),
    water: geometry(wPos, wIndex, { run: [wRun, 3] }), foam: geometry(fPos, fIndex, { run: [fRun, 3] }),
  };
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// One on an even slope, for the gallery and to go by where there's no land.
export function plainFall(variant: number): Fall & { headland: Headland } {
  const land = { sample: (_: number, y: number): TerrainSample => { const v = y * M, height = v > LANDS - 1 ? -2 : (LANDS - 1 - v) * 0.62 - 0.4; return { height, waterLevel: 0, wet: v > LANDS - 1 ? 0.5 : -1, elev: 0.5, moist: 0.5, lake: 0 }; } };
  const h = headland(land, { id: `plain:${variant}`, x: 0, y: 0, rot: 0, variant }), green = new THREE.Color('#5f7439');
  return { ...buildFall(h, `plain:${variant}`, () => green), headland: h };
}
