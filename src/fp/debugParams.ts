// Every URL parameter the game takes (they're explained at the top of main.ts),
// for debug.html, which makes a link out of them. A new parameter in main.ts
// needs an entry here: debugParams.test.ts checks. No DOM.

import { ARTIFACTS, type ArtifactId } from './artifacts';
import { BIRDS } from './birds';
import { City } from './city';
import { CONSTELLATIONS } from './constellations';
import { PROJECT_IDS } from './crafting';
import { HERDS } from './herds';
import { ITEMS, type Item } from './inventory';
import { NATIONS, NATION_IDS } from './peoples';
import { RUIN_KINDS } from './ruinKinds';
import { PALETTE_IDS } from './twilight';

export type Option = readonly [value: string, label: string];
export interface Param {
  key: string;
  label: string;
  hint?: string;
  kind: 'flag' | 'number' | 'text' | 'choice' | 'several' | 'near'; // a flag has no value, and several are joined by commas
  options?: readonly Option[];
  range?: readonly [min: number, max: number];
  blank?: string;     // what it is when left out
  needs?: ArtifactId; // does nothing unless you own this, so the link gives you it
}

const plain = (values: readonly string[]): Option[] => values.map(v => [v, v[0].toUpperCase() + v.slice(1)]);
const artifacts = (Object.keys(ARTIFACTS) as ArtifactId[]).map((id): Option => [id, ITEMS[id].name]);
const nations = NATION_IDS.map((id): Option => [id, NATIONS[id].name]);
const weathers: Option[] = [
  ['clear', 'Clear'],
  ...['overcast', 'rain', 'thunderstorm', 'snow', 'fog'].flatMap(type => ['light', 'middling', 'heavy'].map((how, i): Option => [`${type}${i + 1}`, `${plain([type])[0][1]}, ${how}`])),
  ['blizzard', 'Blizzard'],
];

/** Somewhere to start near. `more` is what can follow it after a colon, and `away` how many metres off you start, if you can choose. */
export interface Place {
  value: string;
  label: string;
  group: string;
  more?: { label: string; options?: readonly Option[]; blank?: string };
  away?: string;
  hint?: string;
}
const nation = { label: 'Nation', options: nations, blank: 'Any' };
const views = { label: 'Spot', options: plain(Object.keys(City.VIEWS).filter(v => v !== 'gate')), blank: 'South gate' };
export const PLACES: readonly Place[] = [
  { value: 'camp', label: 'Outside the Commodore’s tent', group: 'The expedition' },
  { value: 'tent', label: 'In the Commodore’s tent', group: 'The expedition' },
  { value: 'citycamp', label: 'The expedition’s camp at the City', group: 'The expedition', hint: 'With your report still to make.' },
  { value: 'ruins_0', label: 'The first ruins', group: 'Ruins and roads', away: '60', more: { label: 'Spot', options: [...[0, 1, 2, 3, 4].map((n): Option => [`${n}`, `Inscription ${n + 1}`]), ['artifact', 'Its artifact']], blank: 'Outside' }, hint: 'Not every world’s first ruins have an artifact, or five inscriptions.' },
  { value: 'city', label: 'The City', group: 'Ruins and roads', more: views },
  { value: 'city2', label: 'The next city', group: 'Ruins and roads', more: views },
  { value: 'road', label: 'An old road', group: 'Ruins and roads', more: { label: 'How much is left, 0 to 1', blank: '1' } },
  { value: 'bridge', label: 'A bridge', group: 'Ruins and roads', away: '25' },
  { value: 'causeway', label: 'A causeway', group: 'Ruins and roads', away: '25' },
  { value: 'stones', label: 'Stepping stones on a road', group: 'Ruins and roads', away: '25' },
  { value: 'village', label: 'A village', group: 'People', more: nation, away: '30' },
  { value: 'homestead', label: 'A homestead', group: 'People', more: nation, away: '30' },
  { value: 'trader', label: 'A trader', group: 'People', more: nation },
  { value: 'chief', label: 'A chief', group: 'People', more: nation },
  { value: 'hunter', label: 'A village’s hunter', group: 'People', more: nation },
  { value: 'elder', label: 'A homestead’s elder', group: 'People', more: nation },
  { value: 'herd', label: 'A herd or animal', group: 'Nature', more: { label: 'Kind', options: plain(Object.keys(HERDS)), blank: 'Any' }, away: '120, or 40 for rabbits' },
  { value: 'birds', label: 'A flock of birds', group: 'Nature', more: { label: 'Kind', options: plain(Object.keys(BIRDS)), blank: 'Duck' }, away: '70' },
  { value: 'berries', label: 'Berry bushes', group: 'Nature', away: '8', hint: 'In fruit from day 20 to about day 40.' },
  { value: 'water', label: 'A bank to fish from', group: 'Nature', hint: 'With a canoe, afloat just off it.' },
  { value: 'ice', label: 'Thin ice on a lake', group: 'Nature', away: '12', hint: 'On day 52, unless you say.' },
  { value: 'flaw', label: 'A weak spot in sound-looking ice', group: 'Nature', away: '20', hint: 'On day 52, unless you say. You face it, but nothing shows.' },
  { value: 'meadow', label: 'A flower meadow', group: 'Rare sights', away: '60', hint: 'In flower till the leaves turn, about day 30.' },
  { value: 'giants', label: 'A grove of giant trees', group: 'Rare sights', away: '170' },
  { value: 'mesas', label: 'Mesas', group: 'Rare sights', away: '260' },
  { value: 'hoodoos', label: 'Hoodoos', group: 'Rare sights', away: '45' },
  { value: 'arch', label: 'A natural arch', group: 'Rare sights', away: '50' },
  { value: 'tors', label: 'Tors', group: 'Rare sights', away: '32' },
  { value: 'columns', label: 'Basalt columns', group: 'Rare sights', away: '40' },
  { value: 'stacks', label: 'Sea stacks', group: 'Rare sights', hint: 'From the shore: you can’t choose how far off.' },
  { value: 'falls', label: 'A waterfall', group: 'Rare sights', away: '62', hint: 'Frozen while snow lies.' },
  { value: 'whale', label: 'A whale’s bones, with no house', group: 'Rare sights', away: '45' },
  { value: 'whalehouse', label: 'A whale’s bones with a house in them', group: 'Rare sights', away: '45' },
  { value: 'mammoths', label: 'A mammoths’ graveyard, with no hut', group: 'Rare sights', away: '50' },
  { value: 'bonehut', label: 'A mammoths’ graveyard with a hut', group: 'Rare sights', away: '50' },
];

const count = (key: Item, label: string = ITEMS[key].name): Param => ({ key, label, kind: 'number', range: [1, 999], blank: '0' });
const START = 'Where you start';
export const GROUPS: readonly { title: string; params: readonly Param[] }[] = [
  { title: 'Game', params: [
    { key: 'run', label: 'Leave my save alone', kind: 'flag', hint: 'Starts at once, neither loading nor saving.' },
    { key: 'seed', label: 'World', kind: 'text', blank: 'as in your save', hint: 'Any text, such as expedition-1.' },
    { key: 'brief', label: 'Open with the briefing', kind: 'flag' },
    { key: 'ruin', label: 'Every ruins is a', kind: 'choice', options: plain(RUIN_KINDS), blank: 'Mixed' },
  ] },
  { title: START, params: [
    { key: 'near', label: 'Near', kind: 'near' },
    { key: 'away', label: 'Metres away', kind: 'number', range: [0, 5000] },
    { key: 'x', label: 'X, in tiles', kind: 'number', hint: 'With a place or a slope, the nearest to here.' },
    { key: 'y', label: 'Y, in tiles', kind: 'number', hint: 'Southward.' },
    { key: 'slope', label: 'At the top of a slope', kind: 'number', range: [31, 80], hint: 'The nearest at least this many degrees steep.' },
    { key: 'yaw', label: 'Facing', kind: 'number', range: [-360, 360], hint: 'A compass bearing: 90 is east.' },
    { key: 'pitch', label: 'Looking up or down', kind: 'number', range: [-89, 89], blank: '0', hint: 'Degrees, down if negative.' },
    { key: 'fly', label: 'Flying', kind: 'number', range: [0, 5000], hint: 'Metres up.' },
    { key: 'camp', label: 'Make camp', kind: 'flag' },
    { key: 'shelter', label: 'With a shelter', kind: 'choice', options: [['leanTo', 'Lean-to'], ['tent', 'Tent']], blank: 'None', hint: 'If you make camp. A lean-to needs wood.' },
  ] },
  { title: 'Time and weather', params: [
    { key: 'day', label: 'Day', kind: 'number', range: [0, 9999], blank: '0', hint: 'Spring 0, summer 15, fall 30, winter 45, spring again 60.' },
    { key: 'hour', label: 'Hour', kind: 'number', range: [0, 24], hint: '18.5 is half past six in the evening.' },
    { key: 'weather', label: 'Weather', kind: 'choice', options: weathers, blank: 'Natural' },
    { key: 'snow', label: 'Lying snow', kind: 'choice', options: [['1', 'Yes'], ['0', 'No']], blank: 'By the season' },
    { key: 'ice', label: 'Ice on lakes, in cm', kind: 'number', range: [1, 20], blank: 'By the season', hint: 'Where it’s sound, while snow lies. 8 holds you walking.' },
    { key: 'leaves', label: 'Leaves', kind: 'choice', options: plain(['green', 'turned', 'bare']), blank: 'By the season' },
    { key: 'frost', label: 'Frost', kind: 'number', range: [0, 1], hint: '0 to 1. It goes as the morning warms.' },
    { key: 'mist', label: 'Mist', kind: 'number', range: [0, 1], hint: '0 to 1. It goes as the morning warms.' },
    { key: 'twilight', label: 'Sunrises and sunsets', kind: 'choice', options: plain(PALETTE_IDS), blank: 'Natural', hint: 'Try hour 19.8 facing 246, or 5.2 facing 114.' },
    { key: 'stars', label: 'Facing the constellation', kind: 'choice', options: plain(CONSTELLATIONS.map(c => c.id)), blank: 'None', hint: 'On the night it’s highest. Hold still to see it joined up.' },
    { key: 'rainbow', label: 'Rainbow', kind: 'choice', options: [['1', 'Single'], ['2', 'Double']], blank: 'Natural', hint: 'Needs a low sun: try hour 18, clear, facing 90.' },
  ] },
  { title: 'Artifacts', params: [
    { key: 'own', label: 'You have', kind: 'several', options: artifacts },
    { key: 'lenses', label: 'Night Lenses on', kind: 'flag', needs: 'night_lenses' },
    { key: 'gem', label: 'Landmark Gem out', kind: 'flag', needs: 'landmark_gem' },
    { key: 'sells', label: 'Every trader sells', kind: 'choice', options: artifacts, blank: 'As usual' },
  ] },
  { title: 'You', params: [
    { key: 'injury', label: 'Injury', kind: 'choice', options: plain(['ankle', 'wrist']), blank: 'None' },
    { key: 'hungry', label: 'Hours since you were full', kind: 'number', range: [0, 200], hint: 'Hungry from 8, starving from 24.' },
    { key: 'wet', label: 'How wet you are', kind: 'number', range: [0, 100], hint: '30 is soaked by rain or a swim, 100 by icy water.' },
    { key: 'rifle', label: 'Rifle in hand', kind: 'flag' },
    { key: 'canoe', label: 'Carrying a canoe', kind: 'flag' },
  ] },
  { title: 'In your pack', params: [
    ...(['pelts', 'goods', 'meat', 'cooked', 'smoked', 'fish', 'cookedFish', 'smokedFish', 'berries', 'trap'] as const).map(item => count(item)),
    { key: 'fishing', label: ITEMS.fishing.name, kind: 'flag' },
    ...PROJECT_IDS.map((key): Param => ({ key, label: ITEMS[key].name, kind: 'flag' })),
    { key: 'worn', label: 'How worn those are', kind: 'number', range: [0, 1], blank: '0', hint: '0 to 1, which is worn out.' },
  ] },
  { title: 'Animals and hunting', params: [
    { key: 'bold', label: 'Wolves’ boldness', kind: 'number', range: [0, 4], hint: '0 to 1, or 4 to have the nearest pack hunt you at once.' },
    { key: 'kill', label: 'Nearest animal dead before you', kind: 'flag' },
    { key: 'rack', label: 'Smoking rack, with this much meat', kind: 'number', range: [1, 50] },
    { key: 'traps', label: 'A rabbit trap in each state', kind: 'flag' },
  ] },
  { title: 'People', params: [
    { key: 'regard', label: 'Every nation’s regard', kind: 'number', range: [-1, 1], hint: '-1 to 1.' },
    { key: 'fluency', label: 'Fluency in every tongue', kind: 'number', range: [0, 1], hint: '0 to 1.' },
    { key: 'errand', label: 'Every village’s errand', kind: 'choice', options: [['wolves', 'Chiefs: wolves'], ['carry', 'Chiefs: a bundle'], ['meat', 'Hunters: meat'], ['fish', 'Hunters: fish']], blank: 'As usual', hint: 'A chief wants a gift first: press G.' },
  ] },
  { title: 'Drawing', params: [
    { key: 'perf', label: 'Frame profiler', kind: 'flag' },
    { key: 'pr', label: 'Pixel ratio', kind: 'number', range: [0.25, 4], blank: '1' },
    { key: 'mpt', label: 'Metres per tile', kind: 'number', range: [1, 50], blank: '6' },
    { key: 'vs', label: 'Vertical scale', kind: 'number', range: [0.1, 10], blank: '1' },
  ] },
];
export const PARAMS = GROUPS.flatMap(g => g.params);

export type Values = Map<string, string>; // by key, with '' for a flag that's on; what's left out isn't there

/** What's in a link's query, less anything the game doesn't take. */
export function read(query: string): Values {
  const given = new URLSearchParams(query);
  return new Map(PARAMS.filter(p => given.has(p.key) && (p.kind === 'flag' || given.get(p.key))).map(p => [p.key, p.kind === 'flag' ? '' : given.get(p.key)!]));
}

/** The query for a link, without its question mark. */
export function write(values: Values): string {
  const all = new Map(values), own = new Set((all.get('own') ?? '').split(',').filter(Boolean));
  for (const p of PARAMS) if (p.needs && all.has(p.key)) own.add(p.needs);
  if (own.size) all.set('own', [...own].join(','));
  return PARAMS.filter(p => all.has(p.key))
    .map(({ key, kind }) => kind === 'flag' ? key : `${key}=${encodeURIComponent(all.get(key)!).replace(/%3A/g, ':').replace(/%2C/g, ',')}`).join('&');
}
