import { describe, it, expect } from 'vitest';
import { createStats, MILES_PER_TILE } from '../playerStats';
import { COMPASS, POINT_DEG, bearingOf } from '../ruins';
import { Journey, STRAYS } from './journey';
import { KINDS, Landmarks, describe as describeLandmark, distance, kindOf, type Landmark } from './landmarks';
import { firstSights, isHidden } from './route';
import { createTerrain, findStart } from './terrain';
import { countryAt } from './country';
import { isNatural } from './features';
import { NaturalFinds } from './naturalFinds';
import { ALIKE, APART, WAYMARKS, WONDERS, Wonders } from './wonders';

const worlds = Array.from({ length: 8 }, (_, i) => {
  const seed = i ? `world-${i}` : 'expedition-1';
  const terrain = createTerrain(seed), at = findStart(terrain);
  const start = { tileX: Math.round(at.x), tileY: Math.round(at.y) };
  const journey = new Journey(terrain, createStats(), seed, start);
  const placed = journey.routes.flatMap(r => r?.landmarks ?? []);
  return { seed, terrain, journey, start, placed, landmarks: new Landmarks(terrain, seed, placed, journey.reserved, start) };
});
const legs = worlds.flatMap(world => world.journey.routes.map((route, i) => ({ world, name: `${world.seed} leg ${i}`, route: route! })));
const stages = legs.flatMap(({ world, name, route }) =>
  route.stages.map((stage, i) => ({ world, name: `${name} stage ${i}`, stage, text: route.directions[i] })));
const failing = (test: (s: typeof stages[number]) => boolean) => stages.filter(s => !test(s)).map(s => s.name);

const headingIn = (text: string) => COMPASS.indexOf(text.match(/\b(?:north|south|east|west)[a-z-]*/)![0]) * POINT_DEG;

describe('directions', () => {
  it('exist for every leg, from its start to its goal', () => {
    expect(legs.filter(l => l.route?.directions.length !== l.route?.stages.length).map(l => l.name)).toEqual([]);
    for (const { route, world, name } of legs) {
      const i = Number(name.slice(-1)), stops = world.journey.reserved, { stages } = route;
      expect([stages[0].from.x, stages[0].from.y]).toEqual([stops[i].tileX, stops[i].tileY]);
      expect([stages[stages.length - 1].to.x, stages[stages.length - 1].to.y]).toEqual([stops[i + 1].tileX, stops[i + 1].tileY]);
    }
  });

  // journey.routesNear goes by this to tell which routes matter to a spot.
  it('use nothing far from the straight line of their leg', () => {
    const tooFar = legs.filter(({ route, world: { journey }, name }) => {
      const i = Number(name.slice(-1)), [a, b] = [journey.reserved[i], journey.reserved[i + 1]].map(t => ({ x: t.tileX, y: t.tileY })), long = distance(a, b);
      return [...route.stops, ...route.landmarks].some(({ x, y }) => {
        const k = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / long ** 2));
        return distance({ x, y }, { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }) > STRAYS / 2; // with room to spare
      });
    });
    expect(tooFar.map(l => l.name)).toEqual([]);
  });

  it('are the same each time', () => {
    const { terrain, seed, start, journey } = worlds[0];
    expect(new Journey(terrain, createStats(), seed, start).routes.map(r => r!.directions)).toEqual(journey.routes.map(r => r!.directions));
  });

  it('lead to something you can’t see from where you set out, except where the land is too open', () => {
    // A peak is meant to be seen from afar and made for.
    const isPeak = (route: typeof legs[number]['route'], i: number) => { const stop = route.stops[i]; return !!stop && isNatural(stop) && stop.natural === 'peak'; };
    const exposed = legs.filter(({ route, world }) => route.stages.some((s, i) => !isPeak(route, i) && !isHidden(world.terrain, s.from, s.to)));
    expect(exposed.length).toBeLessThanOrEqual(legs.length * 0.05);
  });

  // Off for the time being, at the user's request: tuning the planner to it cost variety in the landmarks.
  it.skip('bring it into view later for most people who go roughly the right way', () => {
    const finders = ({ stage, world }: typeof stages[number]) => firstSights(world.terrain, stage).filter(Number.isFinite).length;
    expect(failing(s => finders(s) >= 2)).toEqual([]);
    expect(failing(s => finders(s) >= 3).length).toBeLessThanOrEqual(stages.length * 0.03);
  });

  it('are true but rough: sixteen compass points, to the nearest two miles, no times', () => {
    expect(failing(({ stage: { from, to }, text }) => {
      const off = Math.abs(((bearingOf(to.x - from.x, to.y - from.y) - headingIn(text) + 540) % 360) - 180);
      const miles = Number(text.match(/(\d+) miles/)![1]), actual = distance(from, to) * MILES_PER_TILE;
      return off <= POINT_DEG / 2 && miles % 2 === 0 && (miles === 2 ? actual < 3 : Math.abs(miles - actual) <= 1) && !/hour/.test(text);
    })).toEqual([]);
  });

  it('set stops some nine miles apart, but anything from a short walk to a long day’s', () => {
    const miles = legs.flatMap(({ route }) => route.stages.slice(0, -1).map(s => distance(s.from, s.to) * MILES_PER_TILE)).sort((a, b) => a - b);
    const at = (share: number) => miles[Math.floor(share * (miles.length - 1))];
    expect(at(0.5)).toBeGreaterThan(8);
    expect(at(0.5)).toBeLessThan(11);
    expect(at(0.1)).toBeLessThan(6);
    expect(at(0.9)).toBeGreaterThan(13);
    expect(at(1)).toBeLessThan(18);
    // No one distance is what most of the directions say.
    const said = new Map<string, number>();
    for (const { text } of stages) { const n = text.match(/(\d+) miles/)![1]; said.set(n, (said.get(n) ?? 0) + 1); }
    expect(Math.max(...said.values())).toBeLessThan(stages.length * 0.3);
  });

  it('describe landmarks unlike anything else in the area', () => {
    const marks = legs.flatMap(({ world, route }) => route.landmarks.filter(l => l.id.includes('mark')).map(l => ({ world, l })));
    expect(marks.length).toBeGreaterThan(80);
    expect(marks.filter(({ world, l }) =>
      world.landmarks.near(l.x, l.y, 600).some(o => o.id !== l.id && describeLandmark(o) === describeLandmark(l))).map(m => m.l.id)).toEqual([]);
  });
});

describe('natural stops', () => {
  // Bridges are tested with the rest of what the roads offer, in roadStops.test.ts.
  const natural = legs.flatMap(({ world, route }) => route.stops.filter(isNatural).filter(s => s.natural !== 'bridge' && !s.wonder).map(stop => ({ world, stop })));

  it('are some of the stops, where the land has peaks and lakes', () => {
    // About 6% over thirty worlds; these eight have few, so the limit is well below that.
    expect(natural.length).toBeGreaterThanOrEqual(legs.flatMap(l => l.route.stops).length * 0.02);
    expect(natural.some(n => n.stop.natural === 'peak')).toBe(true);
  });

  it('are what the directions say: the highest ground for miles, or open water', () => {
    expect(natural.filter(({ world: { terrain }, stop }) => {
      if (stop.natural === 'lake') return terrain.sample(stop.x, stop.y).wet <= 0;
      // `peakNear` looks round in rings, so a narrow top can slip between them: fine if no one could tell.
      const top = terrain.sample(stop.x, stop.y).height + 2;
      for (let r = 5; r <= 60; r += 5) for (let a = 0; a < 24; a++) {
        if (terrain.sample(stop.x + Math.cos(a / 24 * Math.PI * 2) * r, stop.y + Math.sin(a / 24 * Math.PI * 2) * r).height > top) return true;
      }
      return false;
    }).map(n => n.stop.id)).toEqual([]);
  });

  it('are named in the directions', () => {
    expect(legs.filter(({ route }) => route.stops.some((s, i) => isNatural(s) && !route.directions[i].includes(s.words))).map(l => l.name)).toEqual([]);
  });

  it('are the same finds, for renown, sighted from a slope or the water', () => {
    expect(natural.filter(({ world, stop }) => {
      const finds = new NaturalFinds(world.terrain, () => natural.filter(n => n.world === world).map(n => n.stop));
      const found = stop.natural === 'peak' ? finds.peakAt(stop.x + 3, stop.y - 2) : finds.lakeAt(stop.x, stop.y);
      return found?.id !== stop.id;
    }).map(n => n.stop.id)).toEqual([]);
  });
});

describe('rare sights as stops', () => {
  const sightsOf = (route: typeof legs[number]['route']) => route.stops.filter(isNatural).filter(s => s.wonder);
  // As main.ts has them, but for what else they keep off.
  const shown = worlds.map(world => ({ ...world, sights: world.journey.routes.flatMap(r => sightsOf(r!)),
    wonders: new Wonders(world.terrain, world.seed, () => false, (x, y, r) => world.journey.wondersNear(x, y, r)) }));

  it('are a few of them, at most one to a leg and one of each kind to a journey', () => {
    expect(legs.filter(({ route }) => sightsOf(route).length > 1).map(l => l.name)).toEqual([]);
    for (const { sights, seed } of shown) expect(new Set(sights.map(s => s.wonder!.kind)).size, seed).toBe(sights.length);
    const all = shown.flatMap(w => w.sights);
    expect(all.length / shown.length).toBeGreaterThan(2);
    expect(all.length).toBeLessThan(legs.flatMap(l => l.route.stops).length * 0.1);
    expect(all.filter(s => !WAYMARKS.has(s.wonder!.kind))).toEqual([]);
    // Every kind, or very nearly, turns up in eight worlds.
    expect(new Set(all.map(s => s.wonder!.kind)).size).toBeGreaterThanOrEqual(WAYMARKS.size - 1);
  });

  it('always stand, with no other like them near enough to be mistaken for them', () => {
    for (const { sights, wonders, seed } of shown) for (const { wonder } of sights) {
      const w = wonder!, about = wonders.near(w.x, w.y, ALIKE).filter(o => o.id !== w.id);
      expect(wonders.near(w.x, w.y, 1), `${seed} ${w.id}`).toEqual([w]);
      expect(about.filter(o => o.kind === w.kind || distance(o, w) < APART), `${seed} ${w.id}`).toEqual([]);
    }
  });

  it('have no landmark, ruins or road in them', () => {
    for (const { sights, seed, journey, landmarks } of shown) for (const { wonder } of sights) {
      const w = wonder!, { radius } = WONDERS[w.kind];
      expect(landmarks.near(w.x, w.y, radius).map(l => l.id), `${seed} ${w.id}`).toEqual([]);
      expect(journey.grounds.filter(g => distance(g, w) < g.r + radius), `${seed} ${w.id}`).toEqual([]);
      expect(journey.roads.passes(w.x, w.y, radius), `${seed} ${w.id}`).toBe(false);
    }
  });

  it('can be come to from dry land, sea stacks from the shore', () => {
    for (const { sights, seed, terrain, journey } of shown) for (const s of sights) {
      const isWater = (x: number, y: number) => terrain.sample(x, y).wet > 0;
      const known = { ...s, wonder: s.wonder!.kind, name: '', leg: 0, stage: 0 };
      const at = Object.create(journey, { knownStops: { value: [known] } }) as Journey;
      const spots = Array.from({ length: 200 }, (_, i) => ({ x: s.x + Math.cos(i * 2.4) * s.reach * i / 200, y: s.y + Math.sin(i * 2.4) * s.reach * i / 200 }));
      expect(spots.some(p => !isWater(p.x, p.y) && at.stopAt(p.x, p.y, isWater)?.id === s.id), `${seed} ${s.id}`).toBe(true);
    }
  });
});

describe('remarks on the country', () => {
  // Points along the straight line, leaving out the ends.
  const line = (stage: typeof stages[number]['stage'], step: number) => {
    const { from, to } = stage, n = Math.floor(distance(from, to) / step);
    return Array.from({ length: n - 1 }, (_, i) => ({ x: from.x + (to.x - from.x) * (i + 1) / n, y: from.y + (to.y - from.y) * (i + 1) / n }));
  };

  it('come with many stages: rivers crossed and country passed', () => {
    expect(stages.filter(s => /cross/.test(s.text)).length).toBeGreaterThan(stages.length * 0.3);
    expect(stages.filter(s => /way leads through|most of the way/.test(s.text)).length).toBeGreaterThan(stages.length * 0.3);
  });

  it('only mention water that’s really on the way', () => {
    expect(failing(s => !/cross|lake|open water/.test(s.text) ||
      line(s.stage, 1).some(p => s.world.terrain.sample(p.x, p.y).wet > 0))).toEqual([]);
  });

  it('only call it one kind of country most of the way when it mostly is', () => {
    const WORDS: Record<string, string> = { woods: 'forest', 'open grassland': 'plains', desert: 'desert', marsh: 'swamp', hills: 'hills', mountains: 'mountains', snowfields: 'snow' };
    expect(failing(s => {
      const said = s.text.match(/It’s ([a-z ]+) most of the way/);
      if (!said) return true;
      const points = line(s.stage, 4);
      return points.filter(p => countryAt(s.world.terrain, p) === WORDS[said[1]]).length >= points.length * 0.45;
    })).toEqual([]);
  });

  it('never repeat a kind of country back to back', () => {
    expect(failing(s => !/(\b[a-z ]+), then \1\b/.test(s.text.match(/leads through ([^.]*)\./)?.[1] ?? ''))).toEqual([]);
  });
});

describe('Landmarks', () => {
  it('appear in directions whatever their size, and in variety', () => {
    const marks = legs.flatMap(l => l.route.landmarks).filter(l => l.id.includes('mark'));
    const share = (reach: string) => marks.filter(l => kindOf(l.kind).reach === reach).length / marks.length;
    expect(share('far')).toBeGreaterThan(0.08); // only one kind is seen from far off
    expect(share('mid')).toBeGreaterThan(0.2);
    expect(share('near')).toBeGreaterThan(0.18);
    // Small ones on long stages too, not only the big ones that are easy to see.
    const long = legs.flatMap(({ route }) => route.stops.filter((s, i): s is Landmark => !isNatural(s) && distance(route.stages[i].from, s) * MILES_PER_TILE > 10));
    expect(long.filter(l => kindOf(l.kind).reach === 'near').length / long.length).toBeGreaterThan(0.12);
    expect(long.filter(l => kindOf(l.kind).reach === 'far').length / long.length).toBeLessThan(0.3);
    // Most kinds: with some 120 landmarks over eight worlds and thirty kinds, a few will miss out.
    expect(new Set(marks.map(l => l.kind)).size).toBeGreaterThanOrEqual(Math.ceil(KINDS.length * 0.8));
  });

  it('stand all over, not just along the route, on land or in water as suits them', () => {
    const { landmarks, terrain } = worlds[0];
    const far = landmarks.near(3000, -2000, 1000);
    expect(far.length).toBeGreaterThan(30);
    expect(far.filter(l => terrain.sample(l.x, l.y).wet > 0 !== !!kindOf(l.kind).water)).toEqual([]);
  });

  it('are few besides the stops, which are all there', () => {
    let spots = 0, kept = 0;
    for (const { landmarks, journey, placed } of worlds) {
      spots += landmarks.spots(3000, -2000, 800).length;
      kept += landmarks.near(3000, -2000, 800).length;
      const there = (l: Landmark) => landmarks.near(l.x, l.y, 1).some(o => o.id === l.id);
      const stops = placed.filter(l => !l.id.includes('decoy'));
      expect(stops.filter(l => !there(l))).toEqual([]);
      expect(journey.routes.flatMap(r => r!.stops).filter(s => !isNatural(s) && placed.some(l => l.id === s.id) && !there(s as Landmark))).toEqual([]);
      const lookalikes = placed.filter(l => l.id.includes('decoy'));
      expect(lookalikes.filter(there).length).toBeLessThan(lookalikes.length);
    }
    expect(kept / spots).toBeGreaterThan(0.2);
    expect(kept / spots).toBeLessThan(0.4);
  });

  it('are the same whichever way you come across them', () => {
    const { landmarks, terrain, seed, placed, journey, start } = worlds[0];
    const again = new Landmarks(terrain, seed, placed, journey.reserved, start);
    const ids = (l: Landmark[]) => l.map(o => `${o.id} ${describeLandmark(o)} ${o.x}`).sort();
    again.near(900, 300, 100);
    expect(ids(again.near(1000, 300, 300))).toEqual(ids(landmarks.near(1000, 300, 300)));
  });
});
