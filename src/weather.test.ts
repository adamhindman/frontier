import { describe, it, expect } from 'vitest';
import {
  DAYS_PER_SEASON,
  getSeasonLabel,
  seasonTemp,
  weatherLabel,
  getWeatherEffects,
  resolveWeatherForTemp,
  createWeatherSystem,
  type WeatherEvent,
} from './weather';

function ev(type: WeatherEvent['type'], intensity: 1 | 2 | 3 = 1): WeatherEvent {
  return { type, intensity, durationHours: 8, startDays: 0 };
}

describe('getSeasonLabel', () => {
  it('labels day 0 as Early Spring', () => {
    expect(getSeasonLabel(0)).toBe('Early Spring');
  });

  it('labels the last day of a month phase before rollover', () => {
    expect(getSeasonLabel(4)).toBe('Early Spring');
    expect(getSeasonLabel(5)).toBe('Mid Spring');
  });

  it('wraps the year at day 60', () => {
    expect(getSeasonLabel(59)).toBe('Late Winter');
    expect(getSeasonLabel(60)).toBe('Early Spring');
  });

  it('covers all four seasons across a year, 15 days each', () => {
    expect(getSeasonLabel(14)).toBe('Late Spring');
    expect(getSeasonLabel(15)).toBe('Early Summer');
    expect(getSeasonLabel(30)).toBe('Early Fall');
    expect(getSeasonLabel(45)).toBe('Early Winter');
  });
});

describe('seasonTemp', () => {
  const at = (day: number, hour: number) => seasonTemp(day + hour / 24);

  it('warms summer, nights most of all, and makes winter bitter', () => {
    expect(at(22, 12)).toBeCloseTo(10);
    expect(at(22, 24)).toBeGreaterThan(16);
    expect(at(37, 12)).toBeCloseTo(-8);
    expect(at(52, 12)).toBeCloseTo(-41);
    expect(at(52, 24)).toBeLessThan(-45);
    for (let day = 47; day < 58; day++) expect(at(day, 12), `day ${day}`).toBeLessThan(-36); // not just at its middle
  });

  it('starts mild, in a first spring that no winter came before', () => {
    expect(at(0, 9)).toBeGreaterThan(0);
    expect(at(60, 9)).toBeLessThan(-10); // the next one thaws
  });

  it('slides from day to day, without a jump', () => {
    for (let h = 0; h < 130 * 24; h++) expect(Math.abs(seasonTemp((h + 1) / 24) - seasonTemp(h / 24))).toBeLessThan(2);
  });
});

describe('weatherLabel', () => {
  it('labels clear and overcast without intensity variation', () => {
    expect(weatherLabel(ev('clear', 1))).toBe('Clear');
    expect(weatherLabel(ev('overcast', 3))).toBe('Overcast');
  });

  it('labels rain by intensity', () => {
    expect(weatherLabel(ev('rain', 1))).toBe('Light Rain');
    expect(weatherLabel(ev('rain', 2))).toBe('Rain');
    expect(weatherLabel(ev('rain', 3))).toBe('Heavy Rain');
  });

  it('labels thunderstorm by intensity', () => {
    expect(weatherLabel(ev('thunderstorm', 1))).toBe('Light Storm');
    expect(weatherLabel(ev('thunderstorm', 2))).toBe('Storm');
    expect(weatherLabel(ev('thunderstorm', 3))).toBe('Heavy Storm');
  });

  it('labels snow by intensity, and only one kind of blizzard', () => {
    expect(weatherLabel(ev('snow', 1))).toBe('Light Snow');
    expect(weatherLabel(ev('snow', 2))).toBe('Snow');
    expect(weatherLabel(ev('snow', 3))).toBe('Heavy Snow');
    expect(weatherLabel(ev('blizzard', 3))).toBe('Blizzard');
  });

  it('labels fog as Dense Fog only at intensity 3', () => {
    expect(weatherLabel(ev('fog', 1))).toBe('Fog');
    expect(weatherLabel(ev('fog', 2))).toBe('Fog');
    expect(weatherLabel(ev('fog', 3))).toBe('Dense Fog');
  });
});

describe('getWeatherEffects', () => {
  it('clear has no penalties', () => {
    const e = getWeatherEffects(ev('clear'));
    expect(e).toEqual({ moveMult: 1.0, warmthDrainMult: 1.0 });
  });

  it('snow and rain never slow you, though both chill you, but a blizzard is worse than anything', () => {
    for (const i of [1, 2, 3] as const) for (const type of ['snow', 'rain'] as const) { // most of rain's chill is in its wetting you (playerStats.ts)
      const falling = getWeatherEffects(ev(type, i));
      expect(falling.moveMult).toBe(1);
      expect(falling.warmthDrainMult).toBeGreaterThan(1);
    }
    const blizzard = getWeatherEffects(ev('blizzard', 3));
    expect(blizzard).toEqual({ moveMult: 0.25, warmthDrainMult: 5 });
    expect(blizzard.warmthDrainMult).toBeGreaterThan(getWeatherEffects(ev('thunderstorm', 3)).warmthDrainMult);
  });

  it('thunderstorms chill more than rain at matching intensity', () => {
    const rain = getWeatherEffects(ev('rain', 2));
    const storm = getWeatherEffects(ev('thunderstorm', 2));
    expect(storm.warmthDrainMult).toBeGreaterThan(rain.warmthDrainMult);
  });
});

describe('resolveWeatherForTemp', () => {
  it('leaves clear weather untouched and returns the same reference', () => {
    const e = ev('clear');
    expect(resolveWeatherForTemp(e, 10)).toBe(e);
  });

  it('converts snow and blizzards to rain at exactly 35F and above, keeps them just below', () => {
    for (const e of [ev('snow', 2), ev('blizzard', 3)]) {
      expect(resolveWeatherForTemp(e, 34.9)).toBe(e);
      expect(resolveWeatherForTemp(e, 35).type).toBe('rain');
      expect(resolveWeatherForTemp(e, 35).intensity).toBe(e.intensity);
    }
  });

  it('converts thunderstorm to blizzard below 35F and to rain between 35 and 40F', () => {
    const e = ev('thunderstorm', 2);
    expect(resolveWeatherForTemp(e, 34.9)).toMatchObject({ type: 'blizzard', intensity: 3 });
    expect(resolveWeatherForTemp(e, 35).type).toBe('rain');
    expect(resolveWeatherForTemp(e, 39.9).type).toBe('rain');
    expect(resolveWeatherForTemp(e, 40).type).toBe('thunderstorm');
  });

  it('converts rain to snow as heavy below 32F', () => {
    const e = ev('rain', 3);
    expect(resolveWeatherForTemp(e, 31.9)).toMatchObject({ type: 'snow', intensity: 3 });
    expect(resolveWeatherForTemp(e, 32).type).toBe('rain');
  });

  it('returns the original reference when type and intensity are unchanged', () => {
    const e = ev('rain', 1);
    expect(resolveWeatherForTemp(e, 50)).toBe(e);
  });
});

describe('createWeatherSystem', () => {
  it('starts with a clear event at day 0', () => {
    const sys = createWeatherSystem(12345);
    const first = sys.getCurrentEvent(0);
    expect(first.type).toBe('clear');
    expect(first.startDays).toBe(0);
  });

  it('is deterministic for a given seed', () => {
    const a = createWeatherSystem(999);
    const b = createWeatherSystem(999);
    expect(a.getCurrentEvent(10)).toEqual(b.getCurrentEvent(10));
    expect(a.getForecast(5, 4)).toEqual(b.getForecast(5, 4));
  });

  it('getForecast returns events strictly after the given day, in order', () => {
    const sys = createWeatherSystem(42);
    const forecast = sys.getForecast(0, 5);
    expect(forecast.length).toBeGreaterThan(0);
    for (const e of forecast) expect(e.startDays).toBeGreaterThan(0);
    for (let i = 1; i < forecast.length; i++) {
      expect(forecast[i].startDays).toBeGreaterThanOrEqual(forecast[i - 1].startDays);
    }
  });

  it('snows in winter in all three kinds, and about one spell in three is a blizzard', () => {
    const spells = new Set<WeatherEvent>();
    for (let seed = 1; seed <= 60; seed++) {
      const sys = createWeatherSystem(seed * 7919);
      for (let h = 45 * 24; h < 60 * 24; h++) spells.add(sys.getCurrentEvent(h / 24));
    }
    const snow = [...spells].filter(e => e.type === 'snow'), blizzards = [...spells].filter(e => e.type === 'blizzard');
    expect(blizzards.length / (snow.length + blizzards.length)).toBeGreaterThan(0.27);
    expect(blizzards.length / (snow.length + blizzards.length)).toBeLessThan(0.4);
    for (const e of blizzards) expect(e.intensity).toBe(3);
    const count = (i: number) => snow.filter(e => e.intensity === i).length;
    expect(count(1)).toBeGreaterThan(count(2));
    expect(count(2)).toBeGreaterThan(count(3));
    expect(count(3)).toBeGreaterThan(0);
  });

  it('is mostly fair, with fog rare and soon gone', () => {
    // Shares of daylight hours by season, over many games.
    const share = [0, 1, 2, 3].map(() => ({ clear: 0, fog: 0, all: 0 }));
    const lateSpring = { clear: 0, all: 0 };
    const fogSpells: number[] = [];
    for (let seed = 1; seed <= 60; seed++) {
      const sys = createWeatherSystem(seed * 7919);
      for (let h = 0; h < 360 * 24; h++) {
        const day = h / 24, e = sys.getCurrentEvent(day);
        if (e.type === 'fog' && e.startDays === day) fogSpells.push(e.durationHours);
        if (h % 24 < 7 || h % 24 >= 19) continue;
        const s = share[Math.floor(day / DAYS_PER_SEASON) % 4];
        s.all++;
        if (e.type === 'clear') s.clear++;
        if (e.type === 'fog') s.fog++;
        if (day % 60 >= 10 && day % 60 < 15) {
          lateSpring.all++;
          if (e.type === 'clear') lateSpring.clear++;
        }
      }
    }
    const clear = share.map(s => s.clear / s.all), fog = share.map(s => s.fog / s.all);
    expect(clear[0]).toBeGreaterThan(0.42); // spring
    expect(lateSpring.clear / lateSpring.all).toBeGreaterThan(0.65);
    expect(clear[1]).toBeGreaterThan(0.72); // summer
    expect(clear[2]).toBeGreaterThan(0.27); // fall
    expect(clear[3]).toBeGreaterThan(0.17); // winter
    for (const f of fog) expect(f).toBeLessThan(0.05);
    expect(Math.max(...fogSpells)).toBeLessThanOrEqual(5);
  });

  it('getCurrentEvent returns an event whose startDays does not exceed the query day', () => {
    const sys = createWeatherSystem(7);
    const current = sys.getCurrentEvent(15.5);
    expect(current.startDays).toBeLessThanOrEqual(15.5);
  });
});
