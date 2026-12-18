import { describe, it, expect } from 'vitest';
import { Journey, RUINS_LEG_MILES, CAPITAL_LEG_MILES, PIN_COLORS, UNREAD, labelFor } from './journey';
import { createTerrain, findStart } from './terrain';
import { createStats } from '../playerStats';
import { milesBetween } from '../ruins';

function create(seed = 'expedition-1', save?: ReturnType<Journey['toSave']>) {
  const terrain = createTerrain(seed), stats = { ...createStats(), daysTraveled: 0.4 };
  const at = findStart(terrain), start = { tileX: Math.round(at.x), tileY: Math.round(at.y) };
  return { stats, terrain, start, journey: new Journey(terrain, stats, seed, start, save) };
}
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
      const { journey, terrain } = create(`world-${i}`);
      const stops = journey.reserved; // start, ruins in order, capital
      [...RUINS_LEG_MILES, CAPITAL_LEG_MILES].forEach((miles, leg) => {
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
      expect(journey.letters[0].text).not.toContain(UNREAD);
      const artifact = journey.artifactIn(p.id);
      if (artifact) expect(journey.takeArtifact(p.id)).toBe(artifact);
      expect(journey.artifactIn(p.id)).toBeNull();
    }
    expect(stats.nightBoots + stats.worklightLantern).toBe(2);
    expect(journey.capitalUnlocked).toBe(true);

    const { tileX, tileY } = journey.capital;
    expect(journey.update(tileX + 30, tileY).said[0].text).toMatch(/capital/);
    expect(journey.update(tileX + 5, tileY).arrived?.isCapital).toBe(true);
    expect(journey.activeQuests).toHaveLength(0);
  });

  it('keeps every letter, newest first, under the names places are given', () => {
    const { journey } = create();
    expect(journey.letters.map(l => l.title)).toEqual(['To the first ruins']);
    expect(journey.letters[0].text[0]).toMatch(/^From camp, /);
    const names: string[] = [];
    for (let i = 0; i < 4; i++) {
      const p = ruins(journey, i);
      names.unshift(p.name);
      journey.update(p.tileX, p.tileY);
      for (let k = 0; k < journey.carvings(p.id); k++) journey.readCarving(p.id, k);
    }
    expect(new Set(names).size).toBe(4);
    expect(journey.letters.map(l => l.title)).toEqual(['To the capital', ...names.map(n => `To ${n}`)]);
    expect(journey.letters.map(l => l.isDone)).toEqual([false, true, true, true, true]);
    expect(journey.letters[0].text[0]).toMatch(new RegExp(`^From ${names[0]}, `));
    expect(journey.letters[0].text.join(' ')).toMatch(/The capital is/);
    journey.spot('capital');
    expect(journey.letters[0]).toMatchObject({ title: 'To the capital', isDone: false });
    journey.update(journey.capital.tileX, journey.capital.tileY);
    expect(journey.letters[0]).toMatchObject({ title: `To ${journey.find('capital')!.name}`, isDone: true });
  });

  it('names places the same way each time for a seed', () => {
    expect(ruins(create().journey, 0).name).toBe(ruins(create().journey, 0).name);
  });

  it('pieces each letter together from the carvings read, with gaps for the rest', () => {
    const { journey } = create();
    const total = journey.carvings('ruins_0');
    expect(total).toBeGreaterThan(1);
    expect(journey.letters).toHaveLength(1);
    journey.readCarving('ruins_0', total - 1);
    const letter = journey.letters[0];
    expect(letter.title).toBe('To the next ruins');
    expect(letter.carvings).toMatchObject({ found: 1, total });
    expect(letter.text.slice(0, -1).every(t => t === UNREAD)).toBe(true);
    expect(letter.text[total - 1]).not.toBe(UNREAD);
    journey.readCarving('ruins_0', 0);
    expect(journey.letters[0].text[0]).toMatch(new RegExp(`^From ${ruins(journey, 0).name}, `));
  });

  it('has you seek the ruins you know of, and the capital once a carving at the last ruins tells of it', () => {
    const { journey } = create();
    const ids = () => journey.sought.map(p => p.id);
    expect(ids()).toEqual(['ruins_0']);
    for (let i = 0; i < 4; i++) {
      expect(ids()).toEqual([`ruins_${i}`]);
      journey.spot(`ruins_${i}`);
      expect(ids()).toEqual([]);
      journey.readCarving(`ruins_${i}`, 0);
    }
    expect(journey.sought).toEqual([{ id: 'capital', ...journey.capital }]);
    journey.spot('capital');
    expect(ids()).toEqual([]);
  });

  it('keeps carvings read through a save, and gives old saves their letters whole', () => {
    const { journey } = create();
    journey.readCarving('ruins_0', 0);
    const loaded = create('expedition-1', JSON.parse(JSON.stringify(journey.toSave()))).journey;
    expect(loaded.isRead('ruins_0', 0)).toBe(true);
    expect(loaded.foundAt('ruins_0')).toBe(1);
    const old = { ...loaded.toSave(), read: undefined };
    expect(create('expedition-1', JSON.parse(JSON.stringify(old))).journey.foundAt('ruins_0')).toBe(journey.carvings('ruins_0'));
  });

  it('leaves each working artifact in one of the ruins', () => {
    const { journey } = create();
    const held = [0, 1, 2, 3].map(i => journey.artifactIn(`ruins_${i}`)?.id).filter(Boolean);
    expect(held.sort()).toEqual(['night_boots', 'worklight_lantern']);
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
      const { journey, terrain } = create(`world-${i}`);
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
      const first = journey.letters[0].text;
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
      expect(journey.knownStops.filter(s => s.leg === 1).map(s => s.stage)).toEqual(journey.routes[1]!.stops.length ? [0] : []);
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
      expect(journey.letters[0].struck).toBe(last.stage + 1); // those before it too, though you never saw them
      expect(journey.mark(last.id)).toBe(true);
      expect(journey.mark(last.id)).toBe(false);
      const loaded = create('expedition-1', JSON.parse(JSON.stringify(journey.toSave()))).journey;
      expect(loaded.seenStops.map(s => [s.id, s.marked])).toEqual([[last.id, true]]);
      expect(loaded.letters[0].struck).toBe(last.stage + 1);
      loaded.see(stops[0].id); // going back to an earlier one changes nothing
      expect(loaded.letters[0].struck).toBe(last.stage + 1);
    });

    it('strikes out the whole letter on reaching where it leads', () => {
      const { journey } = create();
      const p = ruins(journey, 0);
      journey.update(p.tileX, p.tileY);
      const letter = journey.letters.find(l => l.isDone)!;
      expect(letter.struck).toBe(letter.text.length);
    });
  });
});
