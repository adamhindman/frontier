import { describe, it, expect } from 'vitest';
import { Journey, RUINS_LEG_MILES, CAPITAL_LEG_MILES, PIN_COLORS, UNREAD } from './journey';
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
      expect(journey.nameableAt(p.tileX + 60, p.tileY)).toBeNull();
      expect(journey.nameableAt(p.tileX + 2, p.tileY)).toBe(p);
      expect(journey.update(p.tileX + 2, p.tileY)).toEqual(['You’ve reached the nameless ruins.']);
      const done = journey.name(p.id, `City ${i}`)!;
      expect(done.isCapital).toBe(false);
      expect(journey.namedRuins).toBe(i + 1);
      // Naming tells you nothing of the way on: the carvings do.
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
    expect(journey.update(tileX + 30, tileY)[0]).toMatch(/capital/);
    expect(journey.nameableAt(tileX + 5, tileY)?.id).toBe('capital');
    expect(journey.name('capital', 'Home')!.isCapital).toBe(true);
    expect(journey.activeQuests).toHaveLength(0);
  });

  it('keeps every letter, newest first, under the names you give places', () => {
    const { journey } = create();
    expect(journey.letters.map(l => l.title)).toEqual(['To the first ruins']);
    expect(journey.letters[0].text[0]).toMatch(/^From camp, /);
    for (const [i, name] of ['Aya', 'Bel', 'Cor', 'Dun'].entries()) {
      journey.name(`ruins_${i}`, name);
      for (let k = 0; k < journey.carvings(`ruins_${i}`); k++) journey.readCarving(`ruins_${i}`, k);
    }
    expect(journey.letters.map(l => l.title)).toEqual(['To the capital', 'To Dun', 'To Cor', 'To Bel', 'To Aya']);
    expect(journey.letters.map(l => l.isDone)).toEqual([false, true, true, true, true]);
    expect(journey.letters[0].text[0]).toMatch(/^From Dun, /);
    expect(journey.letters[0].text.join(' ')).toMatch(/The capital is/);
    journey.spot('capital');
    expect(journey.letters[0]).toMatchObject({ title: 'To the capital', isDone: false });
    journey.name('capital', 'Home');
    expect(journey.letters[0]).toMatchObject({ title: 'To Home', isDone: true });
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
    expect(journey.letters[0].text[0]).toMatch(/^From these ruins, /);
    journey.name('ruins_0', 'Aya');
    expect(journey.letters[0].text[0]).toMatch(/^From Aya, /);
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
    journey.name('ruins_0', 'Qoripampa');
    journey.readCarving('ruins_0', 0);
    const loaded = create('expedition-1', JSON.parse(JSON.stringify(journey.toSave()))).journey;
    expect(ruins(loaded, 0).name).toBe('Qoripampa');
    expect(loaded.activeQuests.map(q => q.id)).toEqual(['quest_ruins_1']);
    expect(loaded.capital).toEqual(journey.capital);
  });

  it('never renames the starting camp', () => {
    const { journey } = create();
    journey.name('start', 'Nope');
    expect(journey.find('start')!.name).toBe('Starting camp');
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
});
