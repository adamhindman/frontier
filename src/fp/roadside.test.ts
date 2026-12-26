import { describe, expect, it } from 'vitest';
import { createStats } from '../playerStats';
import { Journey } from './journey';
import { HALF_WIDTH, WASHED, type Road } from './roads';
import { ROADSIDE, Roadside, stretchesOf, type RoadsidePiece } from './roadside';
import { ROADSIDE_HEIGHT, buildRoadside } from './roadsideShapes';
import { createTerrain, findStart } from './terrain';

const worlds = ['expedition-1', 'world-3', 'world-7'].map(seed => {
  const terrain = createTerrain(seed), at = findStart(terrain);
  const journey = new Journey(terrain, createStats(), seed, { tileX: Math.round(at.x), tileY: Math.round(at.y) });
  const roads: Road[] = [...new Set(journey.reserved.flatMap(t => journey.roads.near(t.tileX, t.tileY, 350)))];
  const hasRuin = (x: number, y: number, within: number) => journey.grounds.some(g => Math.hypot(g.x - x, g.y - y) < g.r + within);
  const roadside = new Roadside(terrain, journey.roads, seed, undefined, hasRuin);
  const pieces = roads.flatMap(road => Array.from({ length: stretchesOf(road) }, (_, k) => roadside.piece(road, k)).filter((p): p is RoadsidePiece => !!p));
  return { seed, terrain, journey, roads, roadside, pieces, hasRuin };
});
const all = worlds.flatMap(w => w.pieces.map(p => ({ ...w, p })));
const count = (kind: string) => all.filter(a => a.p.kind === kind).length;

describe('beside the roads', () => {
  it('stand cairns, niches, footings and way stations, the same every time', () => {
    expect(count('cairn')).toBeGreaterThan(10);
    expect(count('niche')).toBeGreaterThan(2);
    expect(count('footings')).toBeGreaterThan(5);
    expect(count('station')).toBeGreaterThan(3);
    for (const [kind, { variants }] of Object.entries(ROADSIDE)) {
      for (const v of variants) expect(all.some(a => a.p.kind === kind && a.p.variant === v), `${kind}.${v}`).toBe(true);
    }
    for (const w of worlds) {
      const again = new Roadside(w.terrain, w.journey.roads, w.seed, undefined, w.hasRuin);
      expect(w.roads.flatMap(road => Array.from({ length: stretchesOf(road) }, (_, k) => again.piece(road, k)).filter(p => p))).toEqual(w.pieces);
    }
  });

  it('are now and then: half a mile of road or more to each, on average', () => {
    const tiles = worlds.reduce((s, w) => s + w.roads.reduce((t, r) => t + r.along[r.along.length - 1], 0), 0);
    expect(tiles / all.length).toBeGreaterThan(130);
  });

  it('put cairns mostly where the road tops a rise, and footings mostly near crossroads and towns', () => {
    const heightAt = (a: typeof all[number], dx: number, dy: number) => a.terrain.sample(a.p.x + dx, a.p.y + dy).height;
    // A cairn on a rise stands higher than the ground a few tiles either way along the road.
    const onRise = all.filter(a => a.p.kind === 'cairn' && [[-6, 0], [6, 0], [0, -6], [0, 6]].filter(([dx, dy]) => heightAt(a, dx, dy) < heightAt(a, 0, 0)).length >= 2);
    expect(onRise.length / count('cairn')).toBeGreaterThan(0.5);
    const gathered = all.filter(a => a.p.kind === 'footings' && (a.journey.roads.crossroads(a.p.x, a.p.y, 36).length > 0
      || a.journey.goals.some(g => Math.hypot(g.tile.tileX - a.p.x, g.tile.tileY - a.p.y) < 45))); // towns not yet known of too
    expect(gathered.length / count('footings')).toBeGreaterThan(0.4);
  });

  it('put a way station by most crossroads with no ruin near, and by none with one', () => {
    // Further afield than the rest, as crossroads are few.
    const crossroads = worlds.flatMap(w => [...new Map(w.journey.reserved.flatMap(t => w.journey.roads.crossroads(t.tileX, t.tileY, 900)).map(c => [c.id, c])).values()]
      .map(c => {
        const pieces = w.journey.roads.near(c.x, c.y, 20).flatMap(road => Array.from({ length: stretchesOf(road) }, (_, k) => w.roadside.piece(road, k)));
        return { c, ruin: w.hasRuin(c.x, c.y, 30), station: pieces.some(p => p?.id === `roadside:station:${c.id}`) };
      }));
    const open = crossroads.filter(x => !x.ruin);
    expect(open.length).toBeGreaterThan(5);
    expect(open.filter(x => x.station).length / open.length, open.map(x => `${x.c.id} ${x.station}`).join(', ')).toBeGreaterThan(0.6);
    for (const { c, station } of crossroads.filter(x => x.ruin)) expect(station, c.id).toBe(false);
    // Out on the road they're rare, and keep away from crossroads.
    const out = all.filter(a => a.p.kind === 'station' && !a.p.id.startsWith('roadside:station:'));
    for (const { p, journey } of out) expect(journey.roads.crossroads(p.x, p.y, 40), p.id).toEqual([]);
  });

  it('never overlap one another', () => {
    for (const w of worlds) for (const [i, p] of w.pieces.entries()) for (const q of w.pieces.slice(i + 1)) {
      expect(Math.hypot(p.x - q.x, p.y - q.y), `${p.id} ${q.id}`).toBeGreaterThan(ROADSIDE[p.kind].r + ROADSIDE[q.kind].r);
    }
  });

  it('stand off the road, on dry and fairly level ground, facing it', () => {
    for (const { p, journey, terrain, seed } of all) {
      const { r, level } = ROADSIDE[p.kind];
      expect(journey.roads.at(p.x, p.y, r + HALF_WIDTH).length, `${seed} ${p.id}`).toBe(0);
      const spots = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].map(([dx, dy]) => terrain.sample(p.x + dx, p.y + dy));
      expect(spots.every(s => s.wet < WASHED), p.id).toBe(true);
      const heights = spots.map(s => s.height);
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(level);
      // Facing the road: a step forward is nearer it.
      const nearest = (x: number, y: number) => Math.min(...journey.roads.near(x, y, 4).flatMap(road => road.line.map(q => Math.hypot(q.x - x, q.y - y))));
      expect(nearest(p.x + Math.sin(p.rot) * 0.3, p.y + Math.cos(p.rot) * 0.3), p.id).toBeLessThan(nearest(p.x, p.y));
    }
  });

  it('leave crossroads and the ends of roads clear, where milestones stand', () => {
    for (const { p, journey } of all) {
      expect(journey.roads.crossroads(p.x, p.y, 6), p.id).toEqual([]);
      expect(journey.roads.deadEnds(p.x, p.y, 6), p.id).toEqual([]);
    }
  });

  it('keep off whatever else asks for the ground', () => {
    const w = worlds[0], clear = new Roadside(w.terrain, w.journey.roads, w.seed, (x, y) => x > w.pieces[0].x + 50 || x < w.pieces[0].x - 50);
    const kept = w.roads.flatMap(road => Array.from({ length: stretchesOf(road) }, (_, k) => clear.piece(road, k)).filter((p): p is RoadsidePiece => !!p));
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.filter(p => Math.abs(p.x - w.pieces[0].x) <= 50)).toEqual([]);
  });

  it('can be found by spot, for trees to keep off', () => {
    for (const { p, roadside } of all.slice(0, 40)) expect(roadside.covers(p.x, p.y), p.id).toBe(true);
  });
});

describe('roadside models', () => {
  const models = Object.entries(ROADSIDE).flatMap(([kind, k]) => k.variants.flatMap(variant => [0, 1, 2].map(look => {
    const model = buildRoadside(kind as RoadsidePiece['kind'], variant, look);
    model.geometry.computeBoundingBox();
    return { name: `${kind}.${variant}`, look, model, box: model.geometry.boundingBox! };
  })));

  it('are about as tall as they should be, and low: nothing to mistake for a landmark', () => {
    for (const { name, look, box } of models) {
      expect(box.max.y / ROADSIDE_HEIGHT[name], `${name} ${look}: ${box.max.y.toFixed(2)} m`).toBeGreaterThan(0.8);
      expect(box.max.y / ROADSIDE_HEIGHT[name], `${name} ${look}: ${box.max.y.toFixed(2)} m`).toBeLessThan(1.2);
      expect(box.max.y).toBeLessThan(3.1);
    }
  });

  it('reach below the ground, fit beside the road, and have no broken geometry', () => {
    for (const { name, model, box } of models) {
      expect(box.min.y, name).toBeLessThan(-0.2);
      const [kind] = name.split('.') as [RoadsidePiece['kind']];
      expect(Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) / 6, name).toBeLessThan(ROADSIDE[kind].r * 1.5 + 0.2);
      expect([...model.geometry.getAttribute('position').array].every(Number.isFinite), name).toBe(true);
    }
  });

  it('can be bumped into', () => {
    for (const { name, model } of models) expect(model.solid.length, name).toBeGreaterThan(0);
  });
});
