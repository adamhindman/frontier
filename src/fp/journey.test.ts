import { describe, it, expect } from 'vitest';
import { Journey, RUINS_LEG_MILES, CAPITAL_LEG_MILES } from './journey';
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
      const { journey, terrain, start } = create(`world-${i}`);
      let prev: { tileX: number; tileY: number } = start;
      for (let r = 0; r < 4; r++) {
        const p = ruins(journey, r);
        if (Math.abs(milesBetween(prev, p) / RUINS_LEG_MILES[r] - 1) > 0.2 || terrain.sample(p.tileX, p.tileY).wet > 0) failed.push(`${i}:${r}`);
        prev = p;
        journey.name(p.id, 'x');
      }
      if (Math.abs(milesBetween(prev, journey.capital) / CAPITAL_LEG_MILES - 1) > 0.2) failed.push(`${i}:far`);
      if (terrain.sample(journey.capital.tileX, journey.capital.tileY).wet > 0) failed.push(`${i}:wet`);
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
      expect(done.clue).toHaveLength(2);
      expect(journey.namedRuins).toBe(i + 1);
    }
    expect(stats.nightBoots + stats.worklightLantern).toBe(2);
    expect(journey.capitalUnlocked).toBe(true);
    expect(journey.lodestoneReading(0, 0)).toMatch(/^Lodestone: about \d+ mi [NESW]+$/);

    const { tileX, tileY } = journey.capital;
    expect(journey.update(tileX + 30, tileY)[0]).toMatch(/capital/);
    expect(journey.nameableAt(tileX + 5, tileY)?.id).toBe('capital');
    expect(journey.name('capital', 'Home')!.isCapital).toBe(true);
    expect(journey.activeQuests).toHaveLength(0);
  });

  it('gives a survey fix only from high ground in clear weather', () => {
    const { journey, stats, terrain } = create();
    const ground = terrain.sample(50, 0).height;
    expect(journey.survey(50, 0, ground + 60, false)).toBe(''); // you have directions to follow instead
    expect(stats.hasSurveyed).toBe(false);
    journey.name('ruins_0', 'x');
    expect(journey.survey(50, 0, ground - 20, false)).toMatch(/Too low/);
    expect(journey.survey(50, 0, ground + 60, true)).toMatch(/weather/);
    expect(journey.survey(50, 0, ground + 60, false)).toMatch(/^The ruins are about \d+ mi [NESW]+ of here/);
    expect(stats.lastSurveyMiles).toBeGreaterThan(3);
  });

  it('keeps names, knowledge and quests through a save', () => {
    const { journey } = create();
    expect(journey.spot('ruins_0')).toMatch(/spotted/);
    expect(journey.spot('ruins_0')).toBeNull();
    journey.name('ruins_0', 'Qoripampa');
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
});
