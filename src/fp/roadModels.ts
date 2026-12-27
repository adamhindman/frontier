// What's left of the old roads, drawn in stretches around you: cobbles close
// by, and under them the worn bed of the road, which carries on further off.
// Beyond that, a map of them painted onto the ground (`roadMapUniforms`),
// so you can make them out from a hill a mile or so away.
// The stones lie nearly flush with the ground; what stands beside the road
// (roadside.ts) is drawn with each stretch's bed, and that you can bump into.

import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';
import { createModelMaterial, roadMapUniforms } from './environment';
import { createModelObject } from './landmarkModels';
import { randomFrom } from './landmarks';
import type { Model } from './modelBuilder';
import { HALF_WIDTH, WASHED, spotAlong, type Road, type Roads } from './roads';
import { STRETCH, stretchesOf, type Roadside, type RoadsidePiece } from './roadside';
import { buildRoadside } from './roadsideShapes';
import { snowless } from './snowfall';
import { turn, type Solids } from './solids';
import { METRES_PER_TILE, drawnHeight, smoothstep, type Terrain } from './terrain';

const STONES_WITHIN = 38;   // tiles: inside the finest ground mesh, which the stones sit on
const BED_WITHIN = 110;     // tiles
const MAP_REACH = 330;      // tiles from the middle of the painted map to its edge; it shows only within a circle
const MAP_PX = 1024;        // its size in pixels: about 4 m each at 6 m a tile
const MAP_SHIFT = 70;       // tiles you walk before it's painted afresh
const PREPARE = MAP_REACH + 10; // tiles within which roads are planned ahead of time
const REFRESH = 4;          // tiles you walk before looking for pieces again
const BUILD_PER_FRAME = 2;

const HALF = HALF_WIDTH * METRES_PER_TILE; // metres
const COBBLE = 0.54;        // metres, from one stone's middle to the next
const KERB = 0.8;           // metres, along each edge

const STONE = new THREE.Color('#6f6b61'), PALE = new THREE.Color('#938b79'), MOSS = new THREE.Color('#6d7350');
const BED = new THREE.Color('#7b7054');

// How plain the bed of a road is, where so much is kept and the ground's this wet.
const plainness = (kept: number, wet: number) => smoothstep(0, 0.4, kept) * smoothstep(0, WASHED * 2, wet);

// A rough many-sided stone, about a metre across and tall, its top edge worn
// round. Lopsided, so that turned about, no two look quite alike.
const stoneShape = (() => {
  const SIDES = 7, out = [1.08, 0.86, 1.02, 0.94, 1.12, 0.84, 1];
  const lathe = new THREE.LatheGeometry([[0.5, 0], [0.49, 0.85], [0.41, 1], [0, 1.02]].map(([x, y]) => new THREE.Vector2(x, y)), SIDES);
  const pos = lathe.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const k = Math.round(Math.atan2(pos.getX(i), pos.getZ(i)) / (Math.PI * 2) * SIDES + SIDES) % SIDES;
    pos.setX(i, pos.getX(i) * out[k]);
    pos.setZ(i, pos.getZ(i) * out[k]);
  }
  const g = lathe.toNonIndexed();
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3));
  return g;
})();

interface Piece {
  road: Road; k: number; from: number; to: number; x: number; y: number;
  bed: THREE.Mesh | null; stones: THREE.InstancedMesh | null | undefined;
  beside: { mesh: THREE.Object3D; id: string } | null;
}

export class RoadModels {
  readonly group = new THREE.Group();
  private pieces = new Map<string, Piece>();
  private looked: { x: number; y: number } | null = null;
  // Snow half covers them in winter, so you can still make out the way. In the desert there's none.
  private stoneMaterial = createModelMaterial(2.2, false, false, 0, false, { from: 0.5, full: 0.95, most: 0.6 }, false, true);
  private bedMaterial = createModelMaterial(1, false, false, 0, false, { from: 0.4, full: 0.8, most: 0.6 }, false, true);
  private desertStone = createModelMaterial(2.2, false, false, 0, false, null, false, true);
  private desertBed = createModelMaterial(1, false, false, 0, false, null, false, true);
  private patches = createNoise2D(randomFrom('road-patches'));
  private map = Object.assign(document.createElement('canvas'), { width: MAP_PX, height: MAP_PX });
  private mapTexture = new THREE.CanvasTexture(this.map);
  private painted: { x: number; y: number; m: number } | null = null;
  private shades = new WeakMap<Road, { plain: Float32Array; kept: Float32Array }>();
  private besideMaterial = createModelMaterial(2.2, true);
  private besideModels = new Map<string, Model>();

  constructor(private terrain: Terrain, private roads: Roads, private roadside: Roadside, private solids: Solids) {
    for (const bed of [this.bedMaterial, this.desertBed]) Object.assign(bed, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
    for (const stone of [this.stoneMaterial, this.desertStone]) stone.transparent = true; // solid, but drawn after the bed, which would otherwise cover them
    Object.assign(this.mapTexture, { flipY: false, anisotropy: 8, colorSpace: THREE.NoColorSpace });
  }

  // Keeps the roads around (x, y), in tiles, planned and drawn.
  update(x: number, y: number, metresPerTile: number, verticalScale: number) {
    const ready = this.roads.prepare(x, y, PREPARE);
    if (ready && (!this.looked || Math.hypot(x - this.looked.x, y - this.looked.y) > REFRESH)) {
      this.looked = { x, y };
      this.look(x, y);
    }
    if (ready && (!this.painted || this.painted.m !== metresPerTile || Math.hypot(x - this.painted.x, y - this.painted.y) > MAP_SHIFT)) {
      // Each road's shades are worked out a few at a frame first, then it's painted all at once.
      const around = this.roads.near(x, y, MAP_REACH), start = performance.now();
      const waiting = around.filter(road => !this.shades.has(road));
      for (const road of waiting) { this.shadesOf(road); if (performance.now() - start > 3) break; }
      if (around.every(road => this.shades.has(road))) this.paint(x, y, metresPerTile, around);
    }
    const away = (p: Piece) => Math.hypot(p.x - x, p.y - y);
    const wanted: { piece: Piece; d: number; stones: boolean }[] = [];
    for (const piece of this.pieces.values()) {
      const d = away(piece);
      if (!piece.bed) wanted.push({ piece, d: d + STONES_WITHIN, stones: false });
      if (piece.stones === undefined && d < STONES_WITHIN) wanted.push({ piece, d, stones: true });
      else if (piece.stones && d > STONES_WITHIN + STRETCH) this.dropStones(piece);
    }
    wanted.sort((a, b) => a.d - b.d);
    for (const { piece, stones } of wanted.slice(0, BUILD_PER_FRAME)) {
      if (stones) piece.stones = this.layStones(piece, metresPerTile, verticalScale);
      else {
        piece.bed = this.layBed(piece, metresPerTile, verticalScale);
        const beside = this.roadside.piece(piece.road, piece.k);
        if (beside) piece.beside = this.setBeside(beside, metresPerTile, verticalScale);
      }
    }
  }

  clear() {
    for (const [key, piece] of this.pieces) this.drop(key, piece);
    this.looked = null;
    this.painted = null;
  }

  // Paints the roads within MAP_REACH of (x, y) onto the map the ground reads,
  // a line per stretch, grouped by shade so it's a few dozen strokes in all.
  private paint(x: number, y: number, m: number, around: Road[]) {
    this.painted = { x, y, m };    const ctx = this.map.getContext('2d')!, scale = MAP_PX / (2 * MAP_REACH), x0 = x - MAP_REACH, y0 = y - MAP_REACH;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, MAP_PX, MAP_PX);
    const paths = new Map<number, Path2D>();    for (const road of around) {
      const { plain, kept } = this.shadesOf(road);
      for (let i = 0; i + 1 < road.line.length; i++) {
        const shown = (plain[i] + plain[i + 1]) / 2;
        if (shown < 0.03) continue;
        const a = road.line[i], b = road.line[i + 1];
        if (Math.max(Math.abs(a.x - x), Math.abs(a.y - y)) > MAP_REACH + 2) continue;
        const key = Math.round(shown * 15) * 8 + Math.round((kept[i] + kept[i + 1]) * 3.5);
        let path = paths.get(key);
        if (!path) paths.set(key, path = new Path2D());
        path.moveTo((a.x - x0) * scale, (a.y - y0) * scale);
        path.lineTo((b.x - x0) * scale, (b.y - y0) * scale);
      }
    }    // Faintest first, so where roads cross or share the ground the plainer shows.
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.8, HALF_WIDTH * 2 * scale); // a little wider than the road, or far off it's lost
    for (const [key, path] of [...paths].sort((a, b) => a[0] - b[0])) {
      ctx.strokeStyle = `rgb(${(key >> 3) * 17}, ${(key & 7) * 36}, 0)`;
      ctx.stroke(path);
    }    this.mapTexture.needsUpdate = true;
    roadMapUniforms.uRoadMap.value = this.mapTexture;
    roadMapUniforms.uRoadArea.value.set(x0 * m, y0 * m, 2 * MAP_REACH * m, (BED_WITHIN - 4) * m);
  }

  // How plain and how stony a road is at each point of its line, worked out once.
  private shadesOf(road: Road) {
    let shades = this.shades.get(road);
    if (!shades) {
      const n = road.line.length, plain = new Float32Array(n), kept = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        kept[i] = this.roads.kept(road, road.along[i]);
        plain[i] = plainness(kept[i], this.terrain.sample(road.line[i].x, road.line[i].y).wet);
      }
      this.shades.set(road, shades = { plain, kept });
    }
    return shades;
  }

  // Finds the pieces of road in range, and drops those left behind.
  private look(x: number, y: number) {
    for (const [key, p] of this.pieces) if (Math.hypot(p.x - x, p.y - y) > BED_WITHIN + STRETCH * 2) this.drop(key, p);
    for (const road of this.roads.near(x, y, BED_WITHIN + STRETCH)) {
      const length = road.along[road.along.length - 1], n = stretchesOf(road);
      for (let k = 0; k < n; k++) {
        const key = `${road.id}:${k}`, from = length * k / n, to = length * (k + 1) / n, mid = spotAlong(road, (from + to) / 2);
        if (this.pieces.has(key) || Math.hypot(mid.x - x, mid.y - y) > BED_WITHIN) continue;
        this.pieces.set(key, { road, k, from, to, x: mid.x, y: mid.y, bed: null, stones: undefined, beside: null });
      }
    }
  }

  private isSnowless(x: number, y: number) { return snowless(this.terrain, this.terrain.sample(x, y)) > 0.5; }

  // The bed of the road: a strip of bare, trodden ground, soft at its edges,
  // as plain as the road is well kept.
  private layBed({ road, from, to, x, y }: Piece, m: number, vs: number): THREE.Mesh {
    const height = drawnHeight(this.terrain), n = Math.ceil((to - from) / 0.5), across = [-1.25, -0.8, 0, 0.8, 1.25];
    const pos: number[] = [], color: number[] = [], index: number[] = [];
    for (let i = 0; i <= n; i++) {
      const along = from + (to - from) * i / n, p = spotAlong(road, along);
      const kept = this.roads.kept(road, along), c = BED.clone().lerp(STONE, kept * 0.6); // greyer with stone, for where the stones are too far to draw
      const left = plainness(kept, this.terrain.sample(p.x, p.y).wet);
      across.forEach((a, k) => {
        const wx = p.x - p.dy * a * HALF / m, wy = p.y + p.dx * a * HALF / m;
        pos.push((wx - x) * m, height(wx, wy) * vs + 0.02, (wy - y) * m);
        color.push(c.r, c.g, c.b,Math.abs(a) > 1 ? 0 : left * 0.75);
        if (i < n && k < across.length - 1) {
          const o = i * across.length + k, q = o + across.length;
          index.push(o, o + 1, q, o + 1, q + 1, q);
        }
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.isSnowless(x, y) ? this.desertBed : this.bedMaterial);
    mesh.position.set(x * m, 0, y * m);
    mesh.renderOrder = -1;
    this.group.add(mesh);
    return mesh;
  }

  // The stones still there: rows of cobbles between two lines of kerb. They
  // survive in patches, fewer the worse the road is kept, the odd one
  // shifted off where it was laid.
  private layStones({ road, from, to, x, y }: Piece, m: number, vs: number): THREE.InstancedMesh | null {
    const rand = randomFrom(`${road.id}:${from.toFixed(1)}`), jitter = (n: number) => (rand() - 0.5) * 2 * n;
    const height = drawnHeight(this.terrain), laid: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
    const up = new THREE.Vector3(0, 1, 0), normal = new THREE.Vector3(), tilt = new THREE.Quaternion(), turn = new THREE.Quaternion();

    const lay = (p: ReturnType<typeof spotAlong>, side: number, kept: number, w: number, d: number, slack: number, askew: number) => {
      let wx = p.x - p.dy * side / m, wy = p.y + p.dx * side / m;
      // Patches a few metres across, broken up stone by stone.
      const loss = (this.patches(wx * 1.9, wy * 1.9) + 1) / 2 * 0.65 + rand() * 0.35;
      const size = 0.85 + rand() * 0.3, angle = jitter(askew), lift = rand(), shade = rand(), moss = rand(), astray = rand() < 0.06;
      if (loss > kept * slack || this.roads.isPavedBy(road, wx, wy)) return;
      if (astray) { wx += jitter(1.2) / m; wy += jitter(1.2) / m; }
      if (this.terrain.sample(wx, wy).wet > WASHED) return;
      const h = height(wx, wy) * vs, e = 0.25;
      normal.set((height(wx - e / m, wy) - height(wx + e / m, wy)) * vs + jitter(0.03), 2 * e, (height(wx, wy - e / m) - height(wx, wy + e / m)) * vs + jitter(0.03)).normalize();
      tilt.setFromUnitVectors(up, normal);
      turn.setFromAxisAngle(up, Math.atan2(p.dx, p.dy) + angle);
      const tall = 0.25, proud = 0.025 + lift * 0.05 + (astray ? 0.06 : 0);
      laid.push({
        matrix: new THREE.Matrix4().compose(
          new THREE.Vector3((wx - x) * m, h + proud - tall, (wy - y) * m), tilt.clone().multiply(turn), new THREE.Vector3(w * size, tall, d * size)),
        color: STONE.clone().lerp(PALE, shade * 0.6).lerp(MOSS, moss * (0.15 + 0.45 * (1 - kept))).multiplyScalar(0.8 + lift * 0.35),
      });
    };

    const length = (to - from) * m, rows = Math.round(length / COBBLE), columns = Math.floor(2 * (HALF - 0.2) / COBBLE);
    for (let r = 0; r < rows; r++) {
      const along = from + (to - from) * (r + 0.5) / rows, kept = this.roads.kept(road, along);
      if (kept < 0.02) continue;
      for (let c = 0; c < columns; c++) {
        const side = (c + 0.5 - columns / 2) * COBBLE + (r % 2 ? 0.13 : -0.13) + jitter(0.06);
        lay(spotAlong(road, along + jitter(0.06) / m), side, kept, 0.66, 0.6, 1.05, Math.PI);
      }
    }
    const kerbs = Math.round(length / KERB);
    for (let r = 0; r < kerbs; r++) for (const edge of [-1, 1]) {
      const along = from + (to - from) * (r + 0.5) / kerbs;
      lay(spotAlong(road, along), edge * HALF, this.roads.kept(road, along), 0.42, 0.9, 1.3, 0.12);
    }
    if (!laid.length) return null;
    const mesh = new THREE.InstancedMesh(stoneShape, this.isSnowless(x, y) ? this.desertStone : this.stoneMaterial, laid.length);
    laid.forEach(({ matrix, color }, i) => { mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, color); });
    mesh.position.set(x * m, 0, y * m);
    this.group.add(mesh);
    return mesh;
  }

  private dropStones(piece: Piece) {
    if (piece.stones) { this.group.remove(piece.stones); piece.stones.dispose(); }
    piece.stones = undefined;
  }

  private drop(key: string, piece: Piece) {
    this.dropStones(piece);
    if (piece.bed) { this.group.remove(piece.bed); piece.bed.geometry.dispose(); }
    if (piece.beside) { this.group.remove(piece.beside.mesh); this.solids.remove(piece.beside.id); }
    this.pieces.delete(key);
  }

  // A cairn, niche or footings beside the road, standing on the ground as drawn
  // at its middle, with its collision.
  private setBeside(p: RoadsidePiece, m: number, vs: number) {
    const key = `${p.kind}:${p.variant}:${p.look}`;
    let model = this.besideModels.get(key);
    if (!model) this.besideModels.set(key, model = buildRoadside(p.kind, p.variant, p.look));
    const x = p.x * m, z = p.y * m, y = drawnHeight(this.terrain)(p.x, p.y) * vs;
    const mesh = createModelObject(model, this.besideMaterial);
    mesh.position.set(x, y, z);
    mesh.rotation.y = p.rot;
    this.group.add(mesh);
    this.solids.add(p.id, x, z, model.solid.map(b => {
      const [ox, oz] = turn(b.x, b.z, p.rot);
      return { ...b, x: x + ox, z: z + oz, rot: (b.rot ?? 0) + p.rot, y0: y + b.y0, y1: y + b.y1 };
    }));
    return { mesh, id: p.id };
  }
}
