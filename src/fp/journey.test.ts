import { describe, it, expect } from 'vitest';
import { Journey, RUINS_LEG_MILES, CAPITAL_LEG_MILES, MOST_CARVINGS, ONWARD_LEG_MILES, PIN_COLORS, UNREAD, labelFor } from './journey';
import { createTerrain, findStart } from './terrain';
import { createStats } from '../playerStats';
import { bearingOf, milesBetween } from '../ruins';

// Planning the routes takes seconds, and they come only of the seed, the start
// and the goals, so journeys alike in those share them. That they're planned
// the same each time is for route.test.ts.
const planned = new Map<string, Journey['routes'][number]>();
class SharedJourney extends Journey {
  protected planLeg(leg: number) {
    const key = JSON.stringify([this['seed'], this.start, this.goals, leg]);
    if (!planned.has(key)) planned.set(key, super.planLeg(leg));
    return planned.get(key)!;
  }
}

function create(seed = 'expedition-1', save?: ReturnType<Journey['toSave']>) {
  const terrain = createTerrain(seed), stats = { ...createStats(), daysTraveled: 0.4 };
  const at = findStart(terrain), start = { tileX: Math.round(at.x), tileY: Math.round(at.y) };
  return { stats, terrain, start, journey: new SharedJourney(terrain, stats, seed, start, save) };
}
// Worlds only looked at, never played in, so that tests can share them.
const worlds = new Map<number, ReturnType<typeof create>>();
const world = (i: number) => { if (!worlds.has(i)) worlds.set(i, create(`world-${i}`)); return worlds.get(i)!; };
const ruins = (j: Journey, i: number) => j.find(`ruins_${i}`)!;

describe('Journey', () => {
  it('starts with one rumoured ruin the planned distance away', () => {
    const { journey, start } = create();
    expect(journey.places.map(p => [p.id, p.known])).toEqual([['start', 'found'], ['ruins_0', 'rumoured']]);
    const miles = milesBetween(start, ruins(journey, 0));
    expect(Math.abs(miles / RUINS_LEG_MILES[0] - 1)).toBeLessThan(0.2);
  });

  it('is the same every time for a seed', () => {
    const a = create().journey, b = create().journey;
    expect(a.capital).toEqual(b.capital);
    expect(ruins(a, 0)).toMatchObject({ tileX: ruins(b, 0).tileX, tileY: ruins(b, 0).tileY });
  });

  it('finds dry sites at sensible distances on many seeds', () => {
    const failed: string[] = [];
    for (let i = 0; i < 15; i++) {
      const { journey, terrain } = world(i);
      const stops = journey.reserved; // start, ruins in order, the City, and the same again
      [...RUINS_LEG_MILES, CAPITAL_LEG_MILES, ...ONWARD_LEG_MILES].forEach((miles, leg) => {
        const site = stops[leg + 1];
        if (Math.abs(milesBetween(stops[leg], site) / miles - 1) > 0.2) failed.push(`${i}:${leg} distance`);
        if (terrain.sample(site.tileX, site.tileY).wet > 0) failed.push(`${i}:${leg} wet`);
      });
    }
    expect(failed).toEqual([]);
  });

  it('runs from the first ruins to the capital', () => {
    const { journey, stats } = create();
    for (let i = 0; i < 4; i++) {
      const p = ruins(journey, i);
      expect(p.name).not.toMatch(/Nameless/);
      expect(journey.update(p.tileX + 60, p.tileY).arrived).toBeNull();
      expect(journey.update(p.tileX + 2, p.tileY)).toMatchObject({ said: [], arrived: { name: p.name, isCapital: false } });
      expect(journey.namedRuins).toBe(i + 1);
      // Arriving tells you nothing of the way on: the carvings do.
      expect(journey.find(`ruins_${i + 1}`)).toBeUndefined();
      const total = journey.carvings(p.id);
      expect(total).toBeGreaterThan(0);
      for (let k = 0; k < total; k++) {
        const read = journey.readCarving(p.id, k)!;
        expect(read).toMatchObject({ first: k === 0, found: k + 1, total, leadsTo: i < 3 ? 'ruins' : 'capital' });
        if (i < 3) expect(journey.find(`ruins_${i + 1}`)?.known).toBe('rumoured');
      }
      expect(journey.directions[0].text).not.toContain(UNREAD);
      const artifact = journey.artifactIn(p.id);
      if (artifact) expect(journey.takeArtifact(p.id)).toBe(artifact);
      expect(journey.artifactIn(p.id)).toBeNull();
    }
    expect(stats.worklightLantern).toBe(stats.artifacts.includes('worklight_lantern') ? 1 : 0);
    expect(journey.capitalUnlocked).toBe(true);

    const { tileX, tileY } = journey.capital;
    expect(journey.update(tileX + 30, tileY).said[0].text).toMatch(/the City/);
    expect(journey.questLog).toEqual([{ title: 'Find the lost city of Aurantium', isDone: false }]);
    expect(journey.update(tileX + 5, tileY).arrived?.isCapital).toBe(true);
    expect(journey.questLog[0].isDone).toBe(true);
    expect(journey.activeQuests).toHaveLength(0);
  });

  it('has you wait in the City for the expedition, then report, and remembers how far you are', () => {
    const { journey } = create(), done = (j: Journey) => j.questLog.map(q => q.isDone);
    const saved = (j: Journey) => create('expedition-1', JSON.parse(JSON.stringify(j.toSave()))).journey;
    journey.expeditionCame(); // not before you've found it
    expect(journey.muster).toBeNull();
    journey.update(journey.capital.tileX, journey.capital.tileY);
    expect(journey.muster).toBe('waiting');
    expect(done(journey)).toEqual([true, false]);
    journey.report(); // nor before they're here
    expect(saved(journey).muster).toBe('waiting');
    journey.expeditionCame();
    expect(done(journey)).toEqual([true, true, false]);
    expect(saved(journey).muster).toBe('arrived');
    journey.report();
    expect(done(journey)).toEqual([true, true, true]);
    expect(saved(journey).muster).toBe('reported');
    // A game from before this, already in the City, is waiting too.
    const { muster: _, ...old } = journey.toSave();
    expect(saved({ toSave: () => old } as unknown as Journey).muster).toBe('waiting');
  });

  it('goes on from the City, by the message there and the ruins after it, to the next city', () => {
    const { journey } = create(), save = () => create('expedition-1', JSON.parse(JSON.stringify(journey.toSave()))).journey;
    journey.update(journey.capital.tileX, journey.capital.tileY);
    expect(journey.directions).toHaveLength(1);
    expect(journey.find('ruins_4')).toBeUndefined();
    const message = journey.readMessage(), [, next] = journey.cities, first = ruins(journey, 4);
    expect(message.first).toBe(true);
    expect(message.from).toBe(journey.find('capital')!.name);
    expect(message.way).toHaveLength(journey.routes[5]!.stages.length);
    expect(message.way[0]).toMatch(new RegExp(`^From ${message.from}, head `));
    expect(message.way.join(' ')).toMatch(new RegExp(`${first.name} is somewhere`));
    expect(message.way.join(' ')).not.toMatch(/[{}]/);
    expect(journey.readMessage()).toEqual({ ...message, first: false });
    expect(journey.ahead?.id).toBe(journey.routes[5]!.stops[0]?.id ?? 'ruins_4');
    expect(journey.directions[0]).toMatchObject({ title: 'To the next ruins', isDone: false });
    expect(journey.directions[0].text).not.toContain(UNREAD);
    expect(save().directions).toEqual(journey.directions);
    for (const i of [4, 5, 6]) {
      const p = ruins(journey, i);
      expect(journey.update(p.tileX, p.tileY).arrived).toMatchObject({ id: p.id, isCapital: false });
      const read = journey.readCarving(p.id, 0)!;
      expect(read).toMatchObject({ first: true, leadsTo: i < 6 ? 'ruins' : 'capital_2' });
      if (i === 6) expect(read.goal).toBe(message.to);
    }
    expect(journey.ahead?.id).toBe(journey.routes[8]!.stops[0]?.id ?? 'capital_2');
    const where = (j: Journey) => j.goals.map(g => [g.id, g.tile.tileX, g.tile.tileY]);
    expect(where(save())).toEqual(where(journey));
    expect(journey.update(next.tile.tileX + 5, next.tile.tileY).arrived).toMatchObject({ id: 'capital_2', name: message.to, isCapital: true });
    expect(journey.carvings('capital_2')).toBe(0);
  });

  it('leads off whichever way you were going, not always the same', () => {
    const headings: number[] = [];
    for (let i = 0; i < 12; i++) {
      const { journey } = world(i), [city] = journey.cities, to = journey.goals[5].tile;
      const turn = (a: number, b: number) => Math.abs((a - b + 540) % 360 - 180);
      const into = bearingOf(city.tile.tileX - city.from.tileX, city.tile.tileY - city.from.tileY), out = bearingOf(to.tileX - city.tile.tileX, to.tileY - city.tile.tileY);
      expect(turn(into, out)).toBeLessThan(31);
      headings.push(Math.floor(out / 90));
    }
    expect(new Set(headings).size).toBeGreaterThan(2);
  });

  it('keeps all directions, newest first, under the names places are given', () => {
    const { journey } = create();
    expect(journey.directions.map(l => l.title)).toEqual(['To the first ruins']);
    expect(journey.directions[0].text[0]).toMatch(/^From camp, /);
    const names: string[] = [];
    for (let i = 0; i < 4; i++) {
      const p = ruins(journey, i);
      names.unshift(p.name);
      journey.update(p.tileX, p.tileY);
      for (let k = 0; k < journey.carvings(p.id); k++) journey.readCarving(p.id, k);
    }
    expect(new Set(names).size).toBe(4);
    expect(journey.directions.map(l => l.title)).toEqual(['To the City', ...names.map(n => `To ${n}`)]);
    expect(journey.directions.map(l => l.isDone)).toEqual([false, true, true, true, true]);
    expect(journey.directions[0].text[0]).toMatch(new RegExp(`^From ${names[0]}, `));
    expect(journey.directions[0].text.join(' ')).toMatch(/The City is/);
    journey.spot('capital');
    expect(journey.directions[0]).toMatchObject({ title: 'To the City', isDone: false });
    journey.update(journey.capital.tileX, journey.capital.tileY);
    expect(journey.directions[0]).toMatchObject({ title: `To ${journey.find('capital')!.name}`, isDone: true });
  });

  it('names places the same way each time for a seed', () => {
    expect(ruins(create().journey, 0).name).toBe(ruins(create().journey, 0).name);
  });

  it('pieces directions together from the carvings read, with gaps for the rest', () => {
    const { journey } = create();
    const total = journey.carvings('ruins_0');
    expect(total).toBeGreaterThan(1);
    expect(journey.directions).toHaveLength(1);
    journey.readCarving('ruins_0', total - 1);
    const given = journey.directions[0];
    expect(given.title).toBe('To the next ruins');
    expect(given.carvings).toMatchObject({ found: 1, total });
    expect(given.text.slice(0, -1).every(t => t === UNREAD)).toBe(true);
    expect(given.text[total - 1]).not.toBe(UNREAD);
    journey.readCarving('ruins_0', 0);
    expect(journey.directions[0].text[0]).toMatch(new RegExp(`^From ${ruins(journey, 0).name}, `));
  });

  it('gives a few stages in a row on each carving where there are more than a ruins has room for', () => {
    const { journey } = create();
    const stages = journey.routes[4]!.directions.length, id = 'ruins_3';
    expect(stages).toBeGreaterThan(MOST_CARVINGS);
    expect(journey.carvings(id)).toBe(MOST_CARVINGS);
    const texts = Array.from({ length: MOST_CARVINGS }, (_, k) => {
      const before = journey.knownStops.filter(s => s.leg === 4).length, { text } = journey.readCarving(id, k)!;
      expect(text).toMatch(/miles/);
      expect(journey.knownStops.filter(s => s.leg === 4).length).toBeGreaterThan(before - (k === MOST_CARVINGS - 1 ? 1 : 0));
      return text;
    });
    expect(journey.directions[0].text).not.toContain(UNREAD);
    expect(texts.join(' ')).toBe(journey.directions[0].text.join(' ')); // each stage once, in order
  });

  it('leaves the City where you found it, whatever the save', () => {
    const { journey } = create();
    journey.spot('capital');
    const save = JSON.parse(JSON.stringify(journey.toSave())), city = save.places.find((p: { id: string }) => p.id === 'capital');
    city.tileX += 500;
    expect(create('expedition-1', save).journey.capital).toEqual({ tileX: city.tileX, tileY: city.tileY });
  });

  it('hints from high ground only at the next place on the way, never past a stop', () => {
    const { journey } = create();
    ['ruins_0', 'ruins_1', 'ruins_2', 'ruins_3', 'capital'].forEach((goal, leg) => {
      for (const s of journey.routes[leg]!.stops) {
        expect(journey.ahead).toEqual({ id: s.id, name: journey.stopName(s), x: s.x, y: s.y, isStop: true });
        journey.see(s.id);
      }
      expect(journey.ahead).toMatchObject({ id: goal, isStop: false });
      journey.spot(goal);
      expect(journey.ahead).toBeNull(); // you've seen where it is
      const { tileX, tileY } = journey.goals[leg].tile;
      journey.update(tileX, tileY);
      expect(journey.ahead).toBeNull(); // till you've read the way on
      for (let k = 0; k < journey.carvings(goal); k++) journey.readCarving(goal, k);
    });
  });

  it('hints at nothing from high ground if you haven’t read the way to the next stop', () => {
    const { journey } = create(), last = journey.carvings('ruins_0') - 1;
    expect(last).toBeGreaterThan(0);
    journey.readCarving('ruins_0', last);
    expect(journey.ahead).toBeNull();
    journey.readCarving('ruins_0', 0);
    expect(journey.ahead?.id).toBe(journey.routes[1]!.stops[0].id);
  });

  it('keeps carvings read through a save, and gives old saves their directions whole', () => {
    const { journey } = create();
    journey.readCarving('ruins_0', 0);
    const loaded = create('expedition-1', JSON.parse(JSON.stringify(journey.toSave()))).journey;
    expect(loaded.isRead('ruins_0', 0)).toBe(true);
    expect(loaded.foundAt('ruins_0')).toBe(1);
    const old = { ...loaded.toSave(), read: undefined };
    expect(create('expedition-1', JSON.parse(JSON.stringify(old))).journey.foundAt('ruins_0')).toBe(journey.carvings('ruins_0'));
  });

  it('never leaves the same artifact in two ruins, nor one you own, and keeps emptied ruins empty', () => {
    const { journey, stats } = create();
    const ids = [0, 1, 2, 3, 4, 5, 6].map(i => `ruins_${i}`), lying = () => ids.map(id => journey.artifactIn(id)).filter(a => a !== null);
    expect(new Set(lying()).size).toBe(lying().length);
    const at = ids.find(id => journey.artifactIn(id));
    if (!at) return;
    const taken = journey.takeArtifact(at)!;
    expect(stats.artifacts).toContain(taken);
    expect(lying()).not.toContain(taken);
    expect(create('expedition-1', JSON.parse(JSON.stringify(journey.toSave()))).journey.artifactIn(at)).toBeNull();
  });

  it('keeps names, knowledge and quests through a save', () => {
    const { journey } = create();
    expect(journey.spot('ruins_0')).toMatch(/spotted/);
    expect(journey.spot('ruins_0')).toBeNull();
    const p = ruins(journey, 0);
    journey.update(p.tileX, p.tileY);
    journey.readCarving('ruins_0', 0);
    const loaded = create('expedition-1', JSON.parse(JSON.stringify(journey.toSave()))).journey;
    expect(ruins(loaded, 0).name).toBe(p.name);
    expect(loaded.activeQuests.map(q => q.id)).toEqual(['quest_ruins_1']);
    expect(loaded.capital).toEqual(journey.capital);
  });

  it('names ruins left unnamed in old saves, and finishes quests for ruins reached there', () => {
    const { journey } = create();
    const save = JSON.parse(JSON.stringify(journey.toSave()));
    const old = save.places.find((p: { id: string }) => p.id === 'ruins_0');
    old.name = 'Nameless ruins'; old.known = 'found';
    const loaded = create('expedition-1', save).journey;
    expect(ruins(loaded, 0).name).toBe(ruins(journey, 0).name);
    expect(loaded.namedRuins).toBe(1);
  });

  it('colours pins in turn, keeping each colour when others are deleted', () => {
    const { journey } = create();
    const pins = [0, 1, 2, 3, 4].map(i => journey.addLandmark(i * 10, 0, `Pin ${i}`, 1));
    expect(pins.map(p => p.color)).toEqual([...PIN_COLORS, PIN_COLORS[0]]);
    expect(new Set(pins.map(p => p.id)).size).toBe(5);
    expect(journey.removePin(pins[1].id)).toBe(true);
    expect(journey.find(pins[1].id)).toBeUndefined();
    expect(journey.find(pins[2].id)?.color).toBe(PIN_COLORS[2]);
    expect(journey.addLandmark(60, 0, 'Pin 5', 1).color).toBe(PIN_COLORS[1]); // after the last one's
  });

  it('only deletes pins', () => {
    const { journey } = create();
    expect(journey.removePin('start')).toBe(false);
    expect(journey.removePin('ruins_0')).toBe(false);
    expect(journey.find('ruins_0')).toBeDefined();
  });

  it('colours pins saved before pins had colours, by age', () => {
    const first = create();
    const a = first.journey.addLandmark(0, 0, 'A', 1), b = first.journey.addLandmark(10, 0, 'B', 1);
    a.color = b.color = '#000';
    const again = create('expedition-1', first.journey.toSave()).journey;
    expect([again.find(a.id)?.color, again.find(b.id)?.color]).toEqual([PIN_COLORS[0], PIN_COLORS[1]]);
  });

  it('labels only ruins with something unusual about where they stand, and says what', () => {
    const labels: string[] = [];
    for (let i = 0; i < 6; i++) {
      const { journey, terrain } = world(i);
      for (const site of journey.reserved.slice(1, 5)) {
        const label = labelFor(terrain, site);
        if (label) labels.push(label);
        if (label?.includes('Sands')) expect(terrain.biomeOf(terrain.sample(site.tileX, site.tileY))).toBe('desert');
      }
    }
    expect(labels.length).toBeLessThan(24 * 0.4);
    expect(labels.every(l => /^(in the|on the|by the) [A-Z]/.test(l))).toBe(true);
  });

  describe('stops on the way', () => {
    it('names each stop in the directions, and no two places alike', () => {
      const { journey } = create();
      const stops = journey.routes.flatMap(r => r?.stops ?? []);
      expect(stops.length).toBeGreaterThan(3);
      const names = stops.map(s => journey.stopName(s));
      const ruinNames = [0, 1, 2, 3].map(i => journey['nameFor'](`ruins_${i}`));
      expect(new Set([...names, ...ruinNames]).size).toBe(names.length + 4);
      const first = journey.directions[0].text;
      journey.routes[0]!.stops.forEach((s, k) => {
        expect(first[k]).toContain(journey.stopName(s));
        if (k + 1 < first.length) expect(first[k + 1]).toContain(journey.stopName(s)); // the next stage starts from it
      });
      expect(first.join(' ')).not.toMatch(/\{stop/);
    });

    it('knows only stops whose directions you have read', () => {
      const { journey } = create();
      expect(journey.knownStops.every(s => s.leg === 0)).toBe(true);
      journey.readCarving('ruins_0', 0);
      expect(journey.knownStops.filter(s => s.leg === 1).map(s => s.stage)).toEqual(journey.routes[1]!.stops.length ? [0] : []); // few enough stages for a carving each
    });

    it('finds the stop you stand at, and strikes out the directions up to the furthest one on your map', () => {
      const { journey } = create();
      const stops = journey.knownStops.filter(s => s.leg === 0);
      const last = stops[stops.length - 1], water = () => true;
      expect(journey.stopAt(last.x + last.reach + 5, last.y, water)).toBeNull();
      expect(journey.stopAt(last.x, last.y, water)?.id).toBe(last.id);
      expect(journey.seenStops).toEqual([]);
      expect(journey.see(last.id)).toBe(true);
      expect(journey.see(last.id)).toBe(false);
      expect(journey.seenStops.map(s => [s.id, s.marked])).toEqual([[last.id, false]]);
      expect(journey.directions[0].struck).toBe(last.stage + 1); // those before it too, though you never saw them
      expect(journey.mark(last.id)).toBe(true);
      expect(journey.mark(last.id)).toBe(false);
      const loaded = create('expedition-1', JSON.parse(JSON.stringify(journey.toSave()))).journey;
      expect(loaded.seenStops.map(s => [s.id, s.marked])).toEqual([[last.id, true]]);
      expect(loaded.directions[0].struck).toBe(last.stage + 1);
      loaded.see(stops[0].id); // going back to an earlier one changes nothing
      expect(loaded.directions[0].struck).toBe(last.stage + 1);
    });

    it('has a next waypoint for as far as you have read', () => {
      const { journey } = create();
      for (const s of journey.knownStops.filter(s => s.leg === 0)) {
        expect(journey.nextWaypoint).toMatchObject({ id: s.id, isStop: true });
        journey.see(s.id);
      }
      const end = journey.nextWaypoint!;
      expect(end).toMatchObject({ id: 'ruins_0', isStop: false });
      journey.update(end.x + end.reach, end.y); // near enough to find it
      expect(journey.nextWaypoint).toBeNull();  // till you've read the way on
      journey.readCarving('ruins_0', 0);
      expect(journey.nextWaypoint?.id).toBe(journey.routes[1]!.stops[0]?.id ?? 'ruins_1');
    });

    it('strikes out all the directions on reaching where they lead', () => {
      const { journey } = create();
      const p = ruins(journey, 0);
      journey.update(p.tileX, p.tileY);
      const given = journey.directions.find(l => l.isDone)!;
      expect(given.struck).toBe(given.text.length);
    });
  });
});
