export type WeatherType = 'clear' | 'overcast' | 'rain' | 'thunderstorm' | 'snow' | 'blizzard' | 'fog';

export interface WeatherEvent {
  type: WeatherType;
  intensity: 1 | 2 | 3; // a blizzard is always 3: there's only the one kind
  durationHours: number;
  startDays: number;
}

export interface WeatherEffects {
  moveMult: number;
  warmthDrainMult: number;
}

function mulberry32(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// What the tables choose between. Some snow turns out a blizzard (BLIZZARDS).
type Spell = Exclude<WeatherType, 'blizzard'>;
const SPELLS: Spell[] = ['clear', 'overcast', 'rain', 'thunderstorm', 'snow', 'fog'];
const BLIZZARDS = 1 / 3; // of all spells of snow

// Transition matrices per season — each row sums to 1.
// Order: clear, overcast, rain, thunderstorm, snow, fog
// Each month of the year uses one of these (MONTH_TRANSITIONS). Fair weather
// is the rule: about half of daylight is clear in early and mid spring, nearly
// three quarters in late spring, nearly four fifths in summer, a third in fall
// and a fifth in winter. Fog is rare (about 3%, and less in late spring and
// summer), since it's hard to find your way in. Check with a run over many
// seeds after changing.
type TransitionTable = Record<Spell, number[]>;

const TRANSITIONS_SPRING: TransitionTable = {
  clear:        [0.38, 0.24, 0.17, 0.06, 0.03, 0.12],
  overcast:     [0.35, 0.22, 0.27, 0.09, 0.03, 0.04],
  rain:         [0.32, 0.30, 0.20, 0.14, 0.02, 0.02],
  thunderstorm: [0.36, 0.30, 0.20, 0.10, 0.02, 0.02],
  snow:         [0.30, 0.30, 0.12, 0.02, 0.22, 0.04],
  fog:          [0.65, 0.20, 0.12, 0.03, 0.00, 0.00],
};

// Late spring is set fair, though a late cold snap can still bring snow.
const TRANSITIONS_LATE_SPRING: TransitionTable = {
  clear:        [0.62, 0.16, 0.09, 0.06, 0.01, 0.06],
  overcast:     [0.56, 0.16, 0.17, 0.07, 0.01, 0.03],
  rain:         [0.54, 0.23, 0.12, 0.08, 0.01, 0.02],
  thunderstorm: [0.60, 0.21, 0.11, 0.06, 0.00, 0.02],
  snow:         [0.45, 0.30, 0.10, 0.02, 0.10, 0.03],
  fog:          [0.80, 0.13, 0.05, 0.02, 0.00, 0.00],
};

// Summer is mostly fair, with now and then a storm that soon blows over.
const TRANSITIONS_SUMMER: TransitionTable = {
  clear:        [0.68, 0.12, 0.06, 0.09, 0.00, 0.05],
  overcast:     [0.62, 0.13, 0.11, 0.11, 0.00, 0.03],
  rain:         [0.60, 0.19, 0.09, 0.10, 0.00, 0.02],
  thunderstorm: [0.68, 0.16, 0.09, 0.06, 0.00, 0.01],
  snow:         [0.60, 0.20, 0.12, 0.08, 0.00, 0.00], // resolveWeatherForTemp converts to rain
  fog:          [0.82, 0.11, 0.05, 0.02, 0.00, 0.00],
};

const TRANSITIONS_FALL: TransitionTable = {
  clear:        [0.30, 0.25, 0.17, 0.04, 0.10, 0.14],
  overcast:     [0.24, 0.22, 0.26, 0.07, 0.16, 0.05],
  rain:         [0.22, 0.28, 0.22, 0.11, 0.14, 0.03],
  thunderstorm: [0.25, 0.28, 0.22, 0.08, 0.14, 0.03],
  snow:         [0.15, 0.20, 0.12, 0.02, 0.47, 0.04],
  fog:          [0.55, 0.25, 0.12, 0.03, 0.05, 0.00],
};

const TRANSITIONS_WINTER: TransitionTable = {
  clear:        [0.26, 0.28, 0.06, 0.00, 0.28, 0.12],
  overcast:     [0.18, 0.24, 0.09, 0.01, 0.43, 0.05],
  rain:         [0.16, 0.27, 0.13, 0.02, 0.39, 0.03],
  thunderstorm: [0.16, 0.27, 0.16, 0.02, 0.36, 0.03],
  snow:         [0.12, 0.18, 0.05, 0.01, 0.60, 0.04],
  fog:          [0.50, 0.28, 0.06, 0.00, 0.16, 0.00],
};

// How long each kind of weather lasts, in hours: a fair spell longest, fog
// lifting in a few hours, like morning mist.
const HOURS: Record<Spell, [number, number]> = {
  clear: [6, 18], overcast: [3, 12], rain: [3, 12], thunderstorm: [3, 10], snow: [4, 16], fog: [2, 5],
};

// Each month's table, early spring to late winter.
const MONTH_TRANSITIONS = [
  TRANSITIONS_SPRING, TRANSITIONS_SPRING, TRANSITIONS_LATE_SPRING,
  TRANSITIONS_SUMMER, TRANSITIONS_SUMMER, TRANSITIONS_SUMMER,
  TRANSITIONS_FALL, TRANSITIONS_FALL, TRANSITIONS_FALL,
  TRANSITIONS_WINTER, TRANSITIONS_WINTER, TRANSITIONS_WINTER,
];

const DAYS_PER_MONTH  = 5;
const MONTHS_PER_SEASON = 3;
export const DAYS_PER_SEASON = DAYS_PER_MONTH * MONTHS_PER_SEASON; // 15
const DAYS_PER_YEAR   = DAYS_PER_SEASON * 4;                      // 60

// What each season adds to the air temperature at its middle, in °F, at noon
// and at midnight. Summer nights are mild; winter is bitter day and night, about
// as cold as a full set of furs can bear by day (expedition.test.ts).
const SEASON_TEMPS = [
  { noon: 3, midnight: 5 },     // spring
  { noon: 10, midnight: 18 },   // summer
  { noon: -8, midnight: -8 },   // fall
  { noon: -41, midnight: -50 }, // winter
];
const WINTER = 3; // in SEASON_TEMPS

// How far the change from one season's middle to the next's has gone, from 0 to
// 1. The cold comes early and goes late, so it holds through most of winter.
function turning(from: number, along: number): number {
  const ease = (a: number, b: number) => { const t = Math.min(1, Math.max(0, (along - a) / (b - a))); return t * t * (3 - 2 * t); };
  return from === WINTER - 1 ? ease(0, 0.7) : from === WINTER ? ease(0.3, 0.9) : along;
}

// What the time of year adds to the air temperature, in °F, sliding from the
// middle of one season to the middle of the next. The game's first spring is
// mild from the start; later ones thaw out of winter.
export function seasonTemp(daysTraveled: number): number {
  const middles = Math.max(0, daysTraveled / DAYS_PER_SEASON - 0.5); // seasons since the first mid-spring
  const season = Math.floor(middles) % 4, from = SEASON_TEMPS[season], to = SEASON_TEMPS[(season + 1) % 4], along = turning(season, middles % 1);
  const noonish = (1 - Math.cos((daysTraveled % 1) * Math.PI * 2)) / 2;
  const at = (s: typeof from) => s.midnight + (s.noon - s.midnight) * noonish;
  return at(from) + (at(to) - at(from)) * along;
}

function transitionsAt(daysTraveled: number): TransitionTable {
  return MONTH_TRANSITIONS[Math.floor((daysTraveled % DAYS_PER_YEAR) / DAYS_PER_MONTH)];
}

export const dayOfYear = (daysTraveled: number) => daysTraveled % DAYS_PER_YEAR; // 0 on the first of spring
export const isWinter = (daysTraveled: number) => dayOfYear(daysTraveled) >= DAYS_PER_SEASON * 3;

export function getSeasonLabel(daysTraveled: number): string {
  const SEASON_NAMES = ['Spring', 'Summer', 'Fall', 'Winter'];
  const PHASE_NAMES  = ['Early', 'Mid', 'Late'];
  const monthOfYear  = Math.floor(dayOfYear(daysTraveled) / DAYS_PER_MONTH);
  const season       = Math.floor(monthOfYear / MONTHS_PER_SEASON);
  const phase        = monthOfYear % MONTHS_PER_SEASON;
  return `${PHASE_NAMES[phase]} ${SEASON_NAMES[season]}`;
}

function pickTransition(probs: number[], rand: number): Spell {
  let sum = 0;
  for (let i = 0; i < probs.length; i++) {
    sum += probs[i];
    if (rand < sum) return SPELLS[i];
  }
  return SPELLS[SPELLS.length - 1];
}

export function weatherLabel(event: WeatherEvent): string {
  switch (event.type) {
    case 'clear':        return 'Clear';
    case 'overcast':     return 'Overcast';
    case 'rain':         return event.intensity === 1 ? 'Light Rain' : event.intensity === 2 ? 'Rain' : 'Heavy Rain';
    case 'thunderstorm': return event.intensity === 1 ? 'Light Storm' : event.intensity === 2 ? 'Storm' : 'Heavy Storm';
    case 'snow':         return event.intensity === 1 ? 'Light Snow' : event.intensity === 2 ? 'Snow' : 'Heavy Snow';
    case 'blizzard':     return 'Blizzard';
    case 'fog':          return event.intensity === 3 ? 'Dense Fog' : 'Fog';
  }
}

export function getWeatherEffects(event: WeatherEvent): WeatherEffects {
  const i = event.intensity;
  switch (event.type) {
    case 'clear':
      return { moveMult: 1.0, warmthDrainMult: 1.0 };
    case 'overcast':
      return { moveMult: 1.0, warmthDrainMult: 1.0 };
    case 'fog':
      return { moveMult: 1.0, warmthDrainMult: 1.0 + i * 0.05 };
    case 'rain': // which mostly chills you by wetting you (playerStats.ts)
      return { moveMult: 1.0, warmthDrainMult: 1.0 + i * 0.1 };
    case 'thunderstorm':
      return { moveMult: 1.0, warmthDrainMult: 1.0 + i * 0.15 };
    case 'snow':
      return { moveMult: 1.0, warmthDrainMult: 1.0 + i * 0.2 };
    case 'blizzard': // something to sit out by a fire, not to walk through
      return { moveMult: 0.25, warmthDrainMult: 5.0 };
  }
}

// Snow and blizzards require freezing temperatures; thunderstorms require warm unstable air.
// This resolves an abstract weather event to what the player actually experiences
// given their local ambient temperature, so a "blizzard" event in a tropical biome
// becomes heavy rain, and a "thunderstorm" in sub-freezing air becomes a blizzard.
export function resolveWeatherForTemp(event: WeatherEvent, ambientTempF: number): WeatherEvent {
  let { type, intensity } = event;

  if ((type === 'snow' || type === 'blizzard') && ambientTempF >= 35) {
    // Too warm for snow — it falls as rain
    type = 'rain';
  } else if (type === 'thunderstorm' && ambientTempF < 40) {
    // Thunderstorms need warm convective air; cold air turns them into a blizzard
    type = ambientTempF < 35 ? 'blizzard' : 'rain';
    if (type === 'blizzard') intensity = 3;
  } else if (type === 'rain' && ambientTempF < 32) {
    // Freezing temperatures turn rain into snow, as heavy as the rain
    type = 'snow';
  }

  return type === event.type && intensity === event.intensity ? event : { ...event, type, intensity };
}

export function createWeatherSystem(weatherSeed: number) {
  const rng = mulberry32(weatherSeed);
  const events: WeatherEvent[] = [];
  let generatedUpToDays = 0;
  let lastSpell: Spell = 'clear';

  function generateNext() {
    const transitions = transitionsAt(generatedUpToDays);
    const spell: Spell = events.length === 0
      ? 'clear'
      : pickTransition(transitions[lastSpell], rng());
    // How hard it is, from 0 to 1: the worst of the snow is a blizzard, and the rest is snow of all three kinds.
    const drawn = rng(), type: WeatherType = spell === 'snow' && drawn >= 1 - BLIZZARDS ? 'blizzard' : spell;
    const r = spell === 'snow' ? drawn / (1 - BLIZZARDS) : drawn;
    // Fog is mostly the light kind: dense fog is a rare thing.
    const intensity: 1 | 2 | 3 = type === 'blizzard' ? 3 : type === 'fog' ? (r < 0.75 ? 1 : r < 0.95 ? 2 : 3) : r < 0.55 ? 1 : r < 0.85 ? 2 : 3;
    const [least, most] = HOURS[spell];
    const durationHours = least + Math.floor(rng() * (most - least + 1));
    events.push({ type, intensity, durationHours, startDays: generatedUpToDays });
    generatedUpToDays += durationHours / 24;
    lastSpell = spell;
  }

  function ensureCoverage(throughDays: number) {
    while (generatedUpToDays < throughDays + 2) generateNext();
  }

  function getCurrentEvent(daysTraveled: number): WeatherEvent {
    ensureCoverage(daysTraveled);
    for (let i = events.length - 1; i >= 0; i--) {
      if (events[i].startDays <= daysTraveled) return events[i];
    }
    return events[0];
  }

  // The weather there was before the present kind began, if there was any.
  function getPrevious(daysTraveled: number): WeatherEvent | null {
    return events[events.indexOf(getCurrentEvent(daysTraveled)) - 1] ?? null;
  }

  function getForecast(daysTraveled: number, count: number): WeatherEvent[] {
    ensureCoverage(daysTraveled + count * (16 / 24) + 2);
    const result: WeatherEvent[] = [];
    for (const ev of events) {
      if (ev.startDays > daysTraveled && result.length < count) result.push(ev);
    }
    return result;
  }

  return { getCurrentEvent, getPrevious, getForecast };
}
