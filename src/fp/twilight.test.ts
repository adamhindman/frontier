import { expect, it } from 'vitest';
import { createWeatherSystem, type WeatherType } from '../weather';
import { HEIGHTS, PALETTES, PALETTE_IDS, dayAhead, twilightAt } from './twilight';

const weatherOf = (seed: number) => { const w = createWeatherSystem(seed); return (days: number) => w.getCurrentEvent(days).type; };
const DAWN = 5.2 / 24, DUSK = 19.8 / 24, DAYS = 240; // four years

it('has whole palettes', () => {
  for (const id of PALETTE_IDS) {
    expect(PALETTES[id]).toHaveLength(HEIGHTS.length);
    for (const row of PALETTES[id]) for (const c of row) expect(c).toMatch(/^#[0-9a-f]{6}$/);
  }
});

it('changes only at noon and midnight, and differs from day to day and world to world', () => {
  const weather = weatherOf(1), at = (hours: number, seed = 'a') => JSON.stringify(twilightAt(seed, 10 + hours / 24, weather));
  expect(at(0.1)).toBe(at(11.9));
  expect(at(12.1)).toBe(at(23.9));
  expect(at(6)).not.toBe(at(18));
  expect(at(18, 'b')).not.toBe(at(18));
  expect(new Set(Array.from({ length: 40 }, (_, d) => twilightAt('a', d + DUSK, weather).main)).size).toBeGreaterThanOrEqual(4);
});

it('is red only before weather that a red sky foretells, and often enough to be noticed', () => {
  let dusks = 0, dawns = 0;
  for (let seed = 1; seed <= 5; seed++) {
    const weather = weatherOf(seed);
    for (let day = 0; day < DAYS; day++) {
      const dusk = twilightAt(`${seed}`, day + DUSK, weather), dawn = twilightAt(`${seed}`, day + DAWN, weather);
      for (const t of [dusk, dawn]) { expect(t.other).not.toBe('crimson'); expect(t.other).not.toBe(t.main); }
      if (dusk.main === 'crimson') { dusks++; expect(dayAhead(day + 1, weather)).toBe('fair'); }
      if (dawn.main === 'crimson') { dawns++; expect(dayAhead(day, weather)).toBe('wet'); }
    }
  }
  for (const n of [dusks, dawns]) {
    expect(n / (5 * DAYS)).toBeGreaterThan(0.06);
    expect(n / (5 * DAYS)).toBeLessThan(0.35);
  }
});

it('looks ahead without changing what weather is to come', () => {
  const looked = weatherOf(7), plain = weatherOf(7);
  for (let day = 0; day < 30; day++) twilightAt('a', day + DUSK, looked);
  for (let h = 0; h < 30 * 24; h++) expect(looked(h / 24)).toBe(plain(h / 24));
});

it('tells a fair day from a wet one', () => {
  const always = (type: WeatherType) => () => type;
  expect(dayAhead(3, always('clear'))).toBe('fair');
  expect(dayAhead(3, always('snow'))).toBe('wet');
  expect(dayAhead(3, always('overcast'))).toBe('mixed');
});
