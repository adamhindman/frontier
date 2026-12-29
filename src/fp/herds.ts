// Herds: where they live and what they do. Never saved: the same herds stand
// in the same country each time you pass, wherever they ran off to last time.
//
// Each 60-tile cell may hold a herd, chosen by the country at a spot in it:
// deer at forest edges and in open country near it, moose in swamps and riverside forests, bison and
// horses on the plains, sheep in the hills, goats in the mountains. Only cells
// near you are alive. A herd grazes, drifting slowly, each animal wandering
// about its place in the herd and looking up now and then. Come within its
// wary distance and they stop, heads up, and watch you; closer, or lingering
// near, and they bolt together, away from you and round water, and run some
// way before settling again. Keep your distance and they graze again, still
// watchful. How near they let you, how long they watch and how far they run
// differ by kind (HERDS): deer are the quickest to go, bison the slowest.
// Each animal steers round trunks, water and cliffs, and tilts with the ground.
//
// All those distances stretch and shrink with how plainly each of them can see
// or hear you (stealth.ts, and `sight` for what's in the way). Wary, they grow
// suspicious while they can tell you're there, until they bolt; keep still or
// out of sight and they soon go back to grazing.
//
// A shot puts every herd in earshot to flight (startle). An animal that's hit
// (wound) drops dead, or leaves the others as a herd of its own, slowed and
// perhaps bleeding to death. The dead lie where they fell until you've gone,
// and like the rest are whole again when you come back. Harvested, one's gone
// (take), and remains.ts draws what's left.
//
// Grizzlies turn on you instead (HerdKind.temper, `confront`): too near, they
// warn you, then charge; run and they may come after you; a shot nearby sends
// them at you or off. One that reaches you strikes (`strike`, which main.ts
// answers by knocking you down), stands over you, and is sent off while
// you're out cold (`sendOff`), leaving you be for a while. So do moose, but
// only if you crowd them: otherwise they stand and watch you, then browse again.
//
// Wolves may hunt you (HerdKind.hunt, `hunt`): a pack spreads round you, its
// leader (a bigger wolf, `alpha`) in front, and creeps in; then those you
// aren't facing rush in one at a time and bite (`bite`, which main.ts
// answers), and fall back. By a burning fire you're safe: they circle you out
// at the edge of its light, howling (`circling`), till they tire of it or it
// goes out. Shots, a hit, or staring down the leader drive them off; kill the leader and the pack scatters for good.
//
// A pack that raids a village (errands.ts, `raids`) lies up in one place by day,
// and by night goes to what it has killed outside the village, till something
// scares it off for the night, or its leader's dead (`fell`).
//
// Bears and wolves follow their noses (`forage`) to carcasses, the bones and
// blood of what you've harvested, and meat on racks and in traps.
//
// Rabbits live in warrens instead, on a finer grid and alive only nearer you:
// they feed out from their burrows, up to 20 m by day and 30 m at dusk, the
// turf nearest the burrows kept cropped short (warrenLawns, for grass.ts);
// they sit up to watch you, and close to, each dashes down a burrow
// and stays there until you've gone.

import type { Biome } from '../biomes';
import { STARVING } from '../hunger';
import { DAYS_PER_SEASON, dayOfYear } from '../weather';
import { randomFrom } from './landmarks';
import type { Presence } from './stealth';
import { FIRE_GUARDS } from './smoking';
import { SEA_ELEV, type TerrainSample } from './terrain';
import { buildHoofed, coatFor, type Rig } from './animalShapes';
import { TROT, WALK, advance, motionAt, watch, type Motion } from './animalMotion';

export const CELL = 60; // tiles
export const LIVE = 900; // metres within which herds are alive (and drawn)

export interface HerdKind {
  members: string[];    // the first animal's kind, then the rest's: a stag leads hinds
  size: [number, number];
  home: Partial<Record<Biome, number>>; // the chance of a herd in a cell whose spot is this country
  riverside?: Partial<Record<Biome, number>>; // and the chance of one by a river (byRiver), in a cell that would have no herd otherwise
  spread: number;       // metres between neighbours
  // Temperament.
  wary: number;         // metres at which they stop and watch you
  flight: number;       // and bolt
  pressed: number;      // how much further off they bolt if you come straight at them, at walking pace
  // (These are for when you're seen as plainly as 1 in stealth.ts; walking upright in the open is 2.)
  patience: number;     // seconds they'll put up with you halfway between wary and flight
  settle: number;       // seconds of you keeping your distance before they graze again, watched
  lookout: number;      // the share of a grazing herd with its head up
  run: number;          // metres they run before settling
  bolt: number;         // metres a second they flee at: always more than you can sprint (about 13 down a gentle slope)
  lag: number;          // seconds the slowest is behind the first to bolt
  climber: boolean;     // at home on steep ground
  health: number;       // how much of WOUNDS' damage kills it
  // A hunter's ways, for wolves: lying up through most of the day and
  // travelling from dusk to dawn, in single file, over a wide range, stopping
  // at night to howl together.
  pack?: { roam: number; range: number; gap: number; howlEvery: number };
  // A burrower's ways, for rabbits: they live in warrens, many to the mile
  // (WARREN_CELL), `holes` burrows to each. Put to flight, each runs for the
  // burrow that takes it furthest from you, and goes down it; after `hide`
  // seconds below, and once you're no nearer than `wary`, they come up one
  // by one, sitting up to look about before they feed again.
  // They feed out to `range` metres from a burrow: the first by day, the
  // second at dusk.
  warren?: { holes: [number, number]; hide: [number, number]; range: [number, number] };
  // The ways of one that turns on you, for animals that live alone. It won't be
  // crowded: nearer than `flight` (or, if it `broods`, once it's suspicious
  // enough), it stands its ground and warns you, for `warn` seconds, though a
  // `yields` share of the time it makes off instead; back off and it lets you
  // go, but stand there or come on and it charges at `charge` metres a second,
  // though a `bluff` share of charges stop short. Break into a run near it and
  // it may come after you (`chase`, once each time you do). A shot within
  // `provoke` metres sends it at you (`shot`) or off; hit and not killed, it
  // makes off (`hurt`) or comes on. Once it has knocked you down, or bluffed,
  // it leaves you be for `spent` seconds.
  temper?: { broods: boolean; yields: number; warn: number; charge: number; bluff: number; chase: number; shot: number; hurt: number; provoke: number; spent: number };
  // A grizzly's own ways: it follows its nose, stands up to look at you, dens
  // all winter, and only a ball through the head drops it where it stands.
  bear?: boolean;
  // A hunter's ways, for wolves. Every `think` seconds or so, a pack that's
  // awake and within `from` metres of you may begin to stalk you, with a
  // `chance` that goes up with how bold it is (Herds.boldness). Stalking,
  // they spread round you, the leader in front and the rest out to your
  // flanks, `flank` radians round at the most, keeping `far` metres off at
  // first and creeping in at `creep` metres a second to `near`. Any you face
  // (within `cone` radians of where you look) keep `faced` metres further
  // off. Then, every `between` seconds, one you aren't facing rushes in at
  // `rush` metres a second, bites you within `reach` metres and falls back.
  // Run and they come at once. A shot costs them `shot` of their nerve, which
  // starts at 1 and `bolder` more for a bold pack, and makes them fall back
  // `flinch` metres. Out of nerve, or one of them hit, they scatter and leave
  // you be for `scared` seconds. Kill one and it's the first of `bereft`
  // instead, a second the next, and so on; one more than that, or the leader,
  // and they hunt you no more. Staring down the leader once it's close in,
  // without backing off, takes all of it in `stare` seconds. While you're within `fire` metres
  // of a burning fire they won't come in, but circle you, spread all round, `keep` metres
  // off, give or take `sway`, at `prowl` metres a second, stopping to stare and, every `howl`
  // seconds, to howl; and after `patience` seconds of that they give up. They let you go `lost` metres off.
  hunt?: {
    think: number; chance: number; from: number; flank: number; far: number; near: number; creep: number; cone: number; faced: number;
    between: [number, number]; rush: number; reach: number; shot: number; bolder: number; flinch: number; scared: number; bereft: number[];
    stare: number; fire: number; keep: number; sway: number; prowl: number; howl: [number, number]; patience: number; lost: number;
  };
}
export const HERDS: Record<string, HerdKind> = {
  // Deer are the quickest to go, in great bounds. As many graze in open country as in the woods, where they're hard to see.
  deer:  { members: ['stag', 'doe'], size: [3, 8], home: { forest: 0.35, plains: 0.2, hills: 0.2 }, spread: 6,
    wary: 30, flight: 16, pressed: 1.3, patience: 6, settle: 40, lookout: 0.35, run: 220, bolt: 17, lag: 0.2, climber: false, health: 100 },
  // A moose stands and watches you, and if you leave it be goes back to
  // browsing. Crowd it (within about 25 m, walking up in the open) and it
  // mostly warns you, then charges, and never bluffs. A shot, or a wound, puts it to flight.
  moose: { members: ['moose'], size: [1, 1], home: { swamp: 0.35, forest: 0.1 }, riverside: { forest: 0.35 }, spread: 0,
    wary: 28, flight: 10, pressed: 1.3, patience: 15, settle: 12, lookout: 0.15, run: 120, bolt: 14.5, lag: 0, climber: false, health: 240,
    temper: { broods: false, yields: 0.2, warn: 3, charge: 16, bluff: 0, chase: 0, shot: 0, hurt: 1, provoke: 0, spent: 120 } },
  // Bison hardly mind you: they soon graze again, and lumber off late and not far.
  bison: { members: ['bison'], size: [8, 22], home: { plains: 0.28, hills: 0.08 }, spread: 7,
    wary: 20, flight: 8, pressed: 1.15, patience: 30, settle: 8, lookout: 0.08, run: 120, bolt: 14.5, lag: 1.6, climber: false, health: 300 },
  // Horses are watchful and run far, all together.
  horse: { members: ['horse'], size: [5, 12], home: { plains: 0.16, desert: 0.12, hills: 0.1 }, spread: 6,
    wary: 30, flight: 15, pressed: 1.25, patience: 8, settle: 20, lookout: 0.2, run: 300, bolt: 18, lag: 0.4, climber: false, health: 200 },
  sheep: { members: ['sheep'], size: [4, 10], home: { hills: 0.22, mountains: 0.18 }, spread: 5,
    wary: 27, flight: 13, pressed: 1.2, patience: 10, settle: 15, lookout: 0.2, run: 160, bolt: 14.5, lag: 0.6, climber: true, health: 80 },
  // Goats trust their crags: they bolt late and not far, uphill if they can.
  goat:  { members: ['goat'], size: [3, 7], home: { mountains: 0.28, snow: 0.14 }, spread: 5,
    wary: 25, flight: 11, pressed: 1.2, patience: 10, settle: 12, lookout: 0.3, run: 130, bolt: 14.5, lag: 0.3, climber: true, health: 80 },
  // Wolves keep their distance: they get up and watch you from far off, then
  // run, and soon stop to look back. Unless they're hunting you. A bigger
  // wolf leads them.
  wolf:  { members: ['alpha', 'wolf'], size: [3, 7], home: { forest: 0.03, hills: 0.03, mountains: 0.03, snow: 0.07, plains: 0.015 }, spread: 4,
    wary: 33, flight: 20, pressed: 1, patience: 10, settle: 30, lookout: 0.5, run: 180, bolt: 16, lag: 0.6, climber: false, health: 80,
    pack: { roam: TROT * 0.85, range: 500, gap: 3.2, howlEvery: 150 },
    hunt: { think: 30, chance: 0.6, from: 280, flank: 2.3, far: 80, near: 20, creep: 0.45, cone: 0.6, faced: 14,
      between: [5, 10], rush: 13, reach: 1.7, shot: 0.6, bolder: 0.5, flinch: 25, scared: 180, bereft: [300, 600],
      stare: 20, fire: 12, keep: 28, sway: 4, prowl: 1, howl: [18, 35], patience: 150, lost: 450 } },
  // Rabbits sit tight until you're close, then dash for their burrows.
  rabbit: { members: ['rabbit'], size: [2, 6], home: { plains: 0.3, hills: 0.3, forest: 0.12, desert: 0.12, beach: 0.08 }, spread: 3,
    wary: 15, flight: 7, pressed: 1.4, patience: 8, settle: 20, lookout: 0.3, run: 0, bolt: 15, lag: 0.5, climber: false, health: 15,
    warren: { holes: [2, 5], hide: [20, 60], range: [20, 30] } },
  // Grizzlies live alone, wander slowly foraging, and turn on you. (Last, so
  // that adding them changed no other herd.)
  bear: { members: ['grizzly'], size: [1, 1], home: { forest: 0.035, hills: 0.04, mountains: 0.05, snow: 0.02, swamp: 0.02 }, spread: 0,
    wary: 45, flight: 16, pressed: 1.2, patience: 8, settle: 25, lookout: 0.3, run: 200, bolt: 15, lag: 0, climber: false, health: 400,
    temper: { broods: true, yields: 0, warn: 3.5, charge: 18, bluff: 0.35, chase: 0.45, shot: 0.35, hurt: 0.55, provoke: 160, spent: 600 }, bear: true },
};

// All fall the stags are in rut, bellowing (herdSound.ts), and their herds have
// other things on their minds than you: they notice you later, and run later.
export const inRut = (daysTraveled: number) => Math.floor(dayOfYear(daysTraveled) / DAYS_PER_SEASON) === 2;
export const RUTTING: HerdKind = { ...HERDS.deer, wary: HERDS.deer.wary * 0.75, flight: HERDS.deer.flight * 0.7, patience: HERDS.deer.patience * 1.7 };

// A pack that raids a village has lost its fear of people. It's as bold as can
// be whatever the season, comes for you once you're in reach at night, and at
// any hour if it notices you or you shoot, instead of running; it closes in
// and rushes you faster, and takes more shots or staring to break.
export const RAIDERS: HerdKind = { ...HERDS.wolf, hunt: { ...HERDS.wolf.hunt!, think: 8, chance: 1, creep: 0.9, between: [3, 6], bolder: 1, stare: 30, scared: 90, patience: 300 } };

// Where a ball strikes an animal (animalHits.ts), and what it does there: the
// damage at once, then what it loses each second from bleeding, until it
// drops. One lamed goes on at about half its pace. Through the lungs, most
// run a little way first.
export type Zone = 'head' | 'heart' | 'neck' | 'lungs' | 'body' | 'leg';
export const WOUNDS: Record<Zone, { damage: number; bleed: number; lames?: boolean }> = {
  head:  { damage: Infinity, bleed: 0 },
  heart: { damage: Infinity, bleed: 0 },
  neck:  { damage: 120, bleed: 5 },
  lungs: { damage: 75, bleed: 6 },
  body:  { damage: 45, bleed: 1.2 },
  leg:   { damage: 25, bleed: 0, lames: true },
};
// A bear shot through the heart still has some seconds in it.
const BEAR_HEART: (typeof WOUNDS)[Zone] = { damage: 160, bleed: 30 };
export const MAUL_REACH = 2.2; // metres from you at which a charging bear or moose strikes
const BLUFFED = 45;            // seconds it leaves you be after a charge that didn't reach you
// The noses of bears and wolves: how far off they smell a carcass, or the bones
// and blood of one, metres; how long they take to eat one, seconds; and how
// much more a bear minds you at a kill, and how much sooner it comes at you there.
export const carcassSmell = (kind: string) => kind === 'rabbit' ? 400 : 700;
export const EATING = 300;
export const RAIDING = 90; // seconds to strip a smoking rack
export const GNAWING = 60; // or pick over the bones of what you've harvested
export const BROWSING = 40; // and a bear, a berry bush
const HURRY = 2; // metres a second at which a bear makes for meat (a pack goes at its usual trot)
export const BERRY_SMELL = 180; // how far off it smells one, metres
// How far off it prowls round a rack that a fire keeps it from, metres, give or
// take: near enough to see you by the fire and stop to look, but too far to
// come at you for it. (Less than one piece of meat is smelt from: smeltFrom.)
export const PROWL = { from: 110, sway: 10 };
export const CARCASS_DAYS = 1; // a kill nobody harvests or eats is gone after this
const GUARDING = { flight: 2.2, warn: 0.4 };
const guards = ({ meal }: Herd) => meal !== null && !('key' in meal && meal.berries); // whether a bear is at a meal it won't share
const REARING = 3; // seconds a bear stands up to look at you, as it first notices you

// How far from its burrows a warren feeds at this hour: its day's range,
// widening through the evening to its dusk range from 7 to 9 p.m., and
// narrowing again by 10.
export function rangeAt(warren: NonNullable<HerdKind['warren']>, hour: number): number {
  const ramp = (a: number, b: number) => Math.min(1, Math.max(0, (hour - a) / (b - a)));
  const dusk = ramp(17, 19) * (1 - ramp(21, 22));
  return warren.range[0] + (warren.range[1] - warren.range[0]) * dusk;
}

export const WARREN_CELL = 12; // tiles
const WARREN_LIVE = 160;       // metres within which warrens are alive

// When a pack is on the move: from dusk to dawn, and for a while now and then
// through the day (`offset`, hours, is each pack's own).
export const packAwake = (hour: number, offset: number) => hour >= 19 || hour < 6.5 || (hour + offset) % 6 < 1.5;
export const isNight = (hour: number) => hour >= 20 || hour < 5.5;
export const HOWL = 9; // seconds a pack's howl lasts

// How bold packs are about hunting you, 0 to 1: hungriest in winter, hardly
// at all in summer, and bolder the weaker you are, from wounds or hunger.
export const PACK_SEASONS = [0.3, 0.12, 0.35, 0.8]; // spring, summer, fall, winter
export function packBoldness(season: number, health: number, hunger: number): number {
  const weak = Math.max(0, 1 - health / 100) * 0.4 + (hunger >= STARVING ? 0.2 : 0);
  return Math.min(1, (PACK_SEASONS[season] ?? 0) + weak);
}

export interface HerdTerrain {
  sample(x: number, y: number): TerrainSample;
  biomeOf(s: TerrainSample): Biome;
}

// Where a cell's herd lives, if it has one: its kind, home (tiles) and members.
// A warren's burrows too, metres from its middle.
export interface HerdPlan {
  id: string; kind: string; x: number; y: number;
  members: { kind: string; dx: number; dy: number; coat: number; shade: number }[];
  holes?: { dx: number; dy: number }[];
}

export function herdIn(terrain: HerdTerrain, seed: string, cx: number, cy: number): HerdPlan | null {
  return planIn(terrain, `herd:${seed}:${cx},${cy}`, `${cx},${cy}`, cx, cy, CELL, false);
}
// A warren, in the finer grid of WARREN_CELL.
export function warrenIn(terrain: HerdTerrain, seed: string, cx: number, cy: number): HerdPlan | null {
  return planIn(terrain, `warren:${seed}:${cx},${cy}`, `w${cx},${cy}`, cx, cy, WARREN_CELL, true);
}

// Whether a bear, or a pack of wolves, has its home within `reach` metres of (x, y) tiles.
export function livesNear(kind: 'bear' | 'wolf', terrain: HerdTerrain, seed: string, x: number, y: number, m: number, reach: number): boolean {
  const span = Math.ceil(reach / m / CELL), pcx = Math.floor(x / CELL), pcy = Math.floor(y / CELL);
  for (let cy = pcy - span; cy <= pcy + span; cy++) for (let cx = pcx - span; cx <= pcx + span; cx++) {
    const plan = herdIn(terrain, seed, cx, cy);
    if (plan?.kind === kind && Math.hypot(plan.x - x, plan.y - y) * m <= reach) return true;
  }
  return false;
}

// Whether rabbits feed at (x, y) tiles: within their widest range of a burrow.
// gone says which warrens aren't there after all, by their middles (Herds.shuns).
export function rabbitsFeed(terrain: HerdTerrain, seed: string, x: number, y: number, m: number, gone: (x: number, y: number) => boolean = () => false): boolean {
  const span = Math.ceil(50 / m / WARREN_CELL), pcx = Math.floor(x / WARREN_CELL), pcy = Math.floor(y / WARREN_CELL);
  for (let cy = pcy - span; cy <= pcy + span; cy++) for (let cx = pcx - span; cx <= pcx + span; cx++) {
    const plan = warrenIn(terrain, seed, cx, cy), out = plan ? HERDS[plan.kind].warren!.range[1] : 0;
    if (plan?.holes?.some(h => Math.hypot((plan.x - x) * m + h.dx, (plan.y - y) * m + h.dy) <= out) && !gone(plan.x, plan.y)) return true;
  }
  return false;
}

// How freely grass grows at (x, y) tiles: rabbits keep it cropped short about
// their warrens, so they're seen there, and grass grows back further off.
// m is metres to a tile. Remembers warrens it has looked up, but not too many.
export function warrenLawns(terrain: HerdTerrain, seed: string, m: () => number): (x: number, y: number) => number {
  // Each warren's middle (tiles) and how far its lawn reaches (metres).
  const lawns = new Map<string, { x: number; y: number; lawn: number } | null>();
  const warren = (cx: number, cy: number) => {
    const key = `${cx},${cy}`;
    let found = lawns.get(key);
    if (found === undefined) {
      if (lawns.size > 4000) lawns.clear();
      const plan = warrenIn(terrain, seed, cx, cy);
      found = plan?.holes ? { x: plan.x, y: plan.y, lawn: Math.max(...plan.holes.map(h => Math.hypot(h.dx, h.dy))) + 5 } : null;
      lawns.set(key, found);
    }
    return found;
  };
  return (x, y) => {
    const cx = Math.floor(x / WARREN_CELL), cy = Math.floor(y / WARREN_CELL), metres = m();
    let growth = 1;
    for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
      const plan = warren(i, j);
      if (!plan) continue;
      const { lawn } = plan, d = Math.hypot(x - plan.x, y - plan.y) * metres;
      if (d < lawn) growth = Math.min(growth, 0.3 + 0.7 * Math.max(0, (d - lawn * 0.6) / (lawn * 0.4)));
    }
    return growth;
  };
}

// Whether there's a river (not a lake or the sea) within about 120 m of (x, y) tiles.
const RIVERSIDE = [7, 14, 20]; // tiles off at which to look
export function byRiver(terrain: HerdTerrain, x: number, y: number): boolean {
  return RIVERSIDE.some(off => Array.from({ length: 8 }, (_, i) => i * Math.PI / 4).some(a => {
    const s = terrain.sample(x + Math.cos(a) * off, y + Math.sin(a) * off);
    return s.wet > 0 && s.lake <= 0 && s.elev > SEA_ELEV;
  }));
}

function planIn(terrain: HerdTerrain, key: string, id: string, cx: number, cy: number, cell: number, warrens: boolean): HerdPlan | null {
  const rand = randomFrom(key);
  const x = (cx + rand()) * cell, y = (cy + rand()) * cell, s = terrain.sample(x, y);
  if (s.wet > -0.3) return null;
  const biome = terrain.biomeOf(s), roll = rand();
  let at = 0;
  const kinds = Object.entries(HERDS).filter(([, herd]) => !!herd.warren === warrens);
  // (Those by rivers come last, so they never take another herd's place.)
  const chances = [...kinds.map(k => ({ k, chance: k[1].home[biome] ?? 0, river: false })), ...kinds.map(k => ({ k, chance: k[1].riverside?.[biome] ?? 0, river: true }))];
  for (const { k: [kind, herd], chance, river } of chances) {
    if (roll >= (at += chance)) continue;
    if (river && !byRiver(terrain, x, y)) return null;
    const [least, most] = herd.size, n = least + Math.floor(rand() * (most - least + 1));
    const reach = herd.spread * Math.sqrt(n) * 0.6;
    const members = Array.from({ length: n }, (_, i) => {
      const a = rand() * Math.PI * 2, d = i === 0 ? 0 : reach * Math.sqrt(rand());
      return { kind: herd.members[Math.min(i, herd.members.length - 1)], dx: Math.cos(a) * d, dy: Math.sin(a) * d, coat: rand(), shade: rand() };
    });
    if (!herd.warren) return { id, kind, x, y, members };
    const [few, many] = herd.warren.holes, holes = Array.from({ length: few + Math.floor(rand() * (many - few + 1)) }, (_, i) => {
      const a = rand() * Math.PI * 2, d = i === 0 ? 0 : 1.5 + reach * 1.2 * Math.sqrt(rand());
      return { dx: Math.cos(a) * d, dy: Math.sin(a) * d };
    });
    return { id, kind, x, y, members, holes };
  }
  return null;
}

// What a herd is doing now. Only bears and moose warn, charge, and maul (stand
// over you, knocked down), and only wolves stalk you.
export type Mode = 'calm' | 'wary' | 'flee' | 'warn' | 'charge' | 'maul' | 'stalk';

export interface Animal {
  kind: string;
  rig: Rig;
  coat: ReturnType<typeof coatFor>;
  x: number; z: number; y: number; // metres
  heading: number;                 // radians, 0 facing +z (south), + turning towards +x
  m: Motion;
  slot: [number, number];          // its place in the herd, metres from the middle
  until: number;                   // seconds before it next changes its mind
  looking: number;                 // where it's glancing while grazing, + to its left
  leg: number;                     // its natural pace: walking or trotting speed = gait * leg
  lag: number;                     // seconds it takes to bolt after the first
  rank: number;                    // its place in the herd's order: 0 leads a pack's file
  body: number;                    // metres from its middle that it keeps off tree trunks
  pitch: number; roll: number;     // tilted with the ground: nose up, left side up (radians)
  // A burrower's: seconds it's been underground, or -1 if it's above; the
  // burrow it's running for; and how long it'll stay down.
  under: number; hole: number; hide: number;
  health: number;                  // it dies at 0
  bleed: number;                   // and loses this much of it a second
  lame: boolean;
  fall: number;                    // seconds since it dropped dead
  died: number;                    // and the day it did
  side: number;                    // which way it falls: 1 onto its right, -1 onto its left
  harvested: number;               // the share of the work of harvesting it done (harvest.ts)
  sees: number;                    // how much of you it can see past what's in the way, 0 to 1
  glance: number;                  // seconds until that's looked into again
  back: number;                    // a hunter's: seconds it's still falling back after rushing in at you
}

export interface Herd {
  plan: HerdPlan;
  kind: HerdKind;
  x: number; z: number;            // the middle, metres
  homeX: number; homeZ: number;
  drift: number;                   // which way it's drifting, radians
  mode: Mode;
  since: number;                   // seconds in this mode
  away: [number, number];          // which way it's running, a unit vector
  ran: number;                     // metres run
  near: number;                    // how far you are from the nearest of them, metres
  closing: number;                 // how fast you're coming nearer, metres a second (smoothed)
  still: number;                   // seconds since you last came nearer
  suffer: number;                  // metres within which they no longer graze: `wary`, or nearer once they've settled with you about
  suspicion: number;               // 0 to 1, when they bolt: grows while they're wary and can tell you're there, and fades while they graze
  lost: number;                    // seconds since they could last tell you were there
  animals: Animal[];               // the living
  fallen: Animal[];                // the dead, where they lie
  // A pack's: when it's on the move through the day (hours, its own), and its howling.
  offset: number;
  howling: number;                 // seconds of the howl so far, or -1 if not howling
  nextHowl: number;                // seconds until it next howls, if it's night and they're at ease
  holes: [number, number, number][]; // a warren's burrows: where each is, metres
  // A bear's, moose's or pack's: seconds it'll leave you be. A bear's or moose's: metres short of you a bluff charge
  // stops (0 for a real one); how near you were when it began to warn you;
  // and whether you were running from it last time it looked.
  spent: number; bluff: number; stand: number; chased: boolean;
  // And a bear's or pack's nose: what it's making for (a carcass, or, for a bear,
  // meat on you), or only prowling round, the one it's eating, seconds spent on
  // it, and seconds till it sniffs the air again.
  scent: { x: number; z: number; food: Animal | Larder | null; prowl?: boolean } | null; meal: Animal | Larder | null; fed: number; nose: number;
  // A pack's hunt (HerdKind.hunt): seconds till it next thinks of hunting
  // you; metres it keeps off you; which way round you it came from (a
  // heading from you); its nerve; the one rushing in at you, seconds till the
  // next does, and seconds this one has been at it; whether they're circling
  // you by your fire, and seconds they've been at that, once close; whether it has lost its leader, or too many others, when it hunts
  // you no more; how many of the others are dead; and, for a wounded wolf gone
  // off by itself, the pack it left, which minds if it dies.
  think: number; hold: number; ring: number; nerve: number; rusher: Animal | null; lunge: number; rushed: number; circling: boolean; warmed: number; broken: boolean;
  dead: number; left: Herd | null;
  // And that raids a village: what it comes back to at night, which night it was last scared off it (nightOf), and the village.
  bait: Animal | null; scaredOn: number; village: Round | null;
}

// A pack that raids a village: its plan, whose home is where it lies up, the
// carcass it comes to at night, and the village's own ground, where you're safe from it.
export interface RaidingPack { plan: HerdPlan; bait: Animal; village: Round }
interface Round { x: number; z: number; r: number } // metres
const amongPeople = ({ village: v }: Herd, x: number, z: number) => !!v && Math.hypot(x - v.x, z - v.z) < v.r;
const LAIRED = 20; // metres from where it lies up that it's as good as home
const nightOf = (day: number) => Math.floor(day + 0.5); // a number for each night, the same from noon to noon

// What a bear can smell besides carcasses: meat you're carrying, say. Metres.
export interface Scent { x: number; z: number; reach: number }
// And meat hung up on a smoking rack, a rabbit in a trap, or what's left of a kill you've harvested (`bones`, of
// that kind of animal): `key` is whose it is. If it's `guarded`, by a burning fire, a bear or pack that smells it
// only prowls round, waiting. A berry bush (`berries`) is one too, but only for bears, comes after any meat, and
// isn't worth prowling round or fighting you for.
export interface Larder extends Scent { key: object; guarded?: boolean; berries?: boolean; bones?: string }
export type Raider = 'bear' | 'wolves';
const sameFood = (p: Animal | Larder, q: Animal | Larder) => p === q || ('key' in p && 'key' in q && p.key === q.key);
const isWolf = (kind?: string) => kind === 'wolf' || kind === 'alpha'; // (they won't eat their own)
// Bears through the year: about, hungry, or asleep in their dens.
export type BearTime = 'about' | 'hungry' | 'denned';
const HUNGRY = { smell: 1.6, flight: 1.3 };

// Trunks to keep off, if the herds are told of them: whether something `body`
// metres round at (x, z) metres would touch one.
export type Blocked = (x: number, z: number, body: number) => boolean;

const rigs = new Map<string, Rig>();
const rigOf = (kind: string) => { let r = rigs.get(kind); if (!r) rigs.set(kind, r = buildHoofed(kind).rig); return r; };

const PLAIN: Presence = { seen: 1, heard: 1 }; // noticed at just the distances in HERDS
const HEAD_DOWN = 0.75; // how far off a grazing or resting animal sees you, as a share of one that's looking up
const LEAST = 0.25;     // the share of `flight` within which they always bolt, however well you're hidden
const NOTICED = 0.35;   // how suspicious they are as they look up
const SHAKEN = 0.6;    // how suspicious they still are after bolting

const STRAY = '#'; // in the key of a wounded animal gone off by itself, after its herd's

// Herds come to life in one grid, warrens in a finer one, nearer you.
const LAYERS = [
  { cell: CELL, live: LIVE, plan: herdIn, prefix: '' },
  { cell: WARREN_CELL, live: WARREN_LIVE, plan: warrenIn, prefix: 'w' },
];

export class Herds {
  readonly live = new Map<string, Herd>();
  blocked: Blocked = () => false;
  shuns: (x: number, y: number) => boolean = () => false; // where, in tiles, none has its home
  // The height of the ground as drawn at (x, z) metres, scaled, if the herds
  // are told of it, so that small animals stand on it rather than in or over it.
  surface: ((x: number, z: number) => number) | null = null;
  // The ground as drawn at (x, y) tiles, and how wet, if the herds are told of
  // it (terrain.ts drawnGround): quicker than the terrain's own samples.
  drawn: ((x: number, y: number) => { height: number; wet: number }) | null = null;
  // How much of you shows from an eye at (x, y, z) metres, 0 to 1, if the
  // herds are told of what's in the way.
  sight: (x: number, y: number, z: number) => number = () => 1;
  // A charging bear or moose has reached you: true if it knocked you down, false if
  // it couldn't get at you (asleep in camp, say, or out on the water), when
  // it breaks off as if it had bluffed. Without it, every charge is a bluff.
  strike: ((herd: Herd, a: Animal) => boolean) | null = null;
  // What else bears can smell, if the herds are told (Scent); and a carcass a
  // bear or pack has finished eating, gone like a harvested one.
  scents: () => Scent[] = () => [];
  eaten: ((a: Animal) => void) | null = null;
  // The racks with meat on them, bones, and bushes with berries, and one of those that's been emptied.
  larders: () => Larder[] = () => [];
  raided: ((l: Larder, by: Raider) => void) | null = null;
  // The time, in days, if the herds are told: the dead lie for CARCASS_DAYS of it.
  day = 0;
  // Packs that raid the villages near you, which are in no cell of the grid; and an animal that has just died.
  raids: () => RaidingPack[] = () => [];
  fell: ((herd: Herd, a: Animal) => void) | null = null;
  // How bold packs are about hunting you, 0 to 1 (packBoldness). At 0, as
  // here unless told otherwise, they never do. (For testing, more than 1
  // makes them likelier to begin, but no bolder once they have.)
  boldness: () => number = () => 0;
  // Burning fires, metres, if the herds are told of them: wolves keep off you by one.
  fires: () => { x: number; z: number }[] = () => [];
  // A wolf rushing in has reached you: true if it bit you. Either way it falls back.
  bite: ((herd: Herd, a: Animal) => boolean) | null = null;
  private bears: BearTime = 'about';
  private rutting = false;
  private hour = 12;
  private you: Presence = PLAIN;
  private empty = new Set<string>(); // cells near you with nothing in them
  private strays = 0; // wounded animals gone off by themselves, so far

  constructor(private terrain: HerdTerrain, private seed: string) {}

  clear() { this.live.clear(); this.empty.clear(); }

  // The time of year, for bears. Denned, none wake, and those far from you go;
  // hungry (fattening in the fall, or just out of their dens), they smell food
  // from further off, and mind you more.
  bearTime(time: BearTime) {
    if (time === this.bears) return;
    const denned = (t: BearTime) => t === 'denned';
    if (denned(time) !== denned(this.bears)) this.empty.clear(); // cells passed over may have a bear now, or none
    this.bears = time;
    if (denned(time)) for (const [key, herd] of this.live) if (herd.kind.bear && herd.mode === 'calm') this.live.delete(key);
  }

  // Whether the deer are in rut (inRut).
  get rut() { return this.rutting; }
  set rut(on: boolean) {
    if (on === this.rutting) return;
    this.rutting = on;
    for (const herd of this.live.values()) if (herd.plan.kind === 'deer') {
      herd.kind = this.kindOf('deer');
      herd.suffer = Math.min(herd.suffer, herd.kind.wary);
    }
  }
  private kindOf(kind: string): HerdKind { return this.rutting && kind === 'deer' ? RUTTING : HERDS[kind]; }

  // Packs of wolves whose homes are within `radius` metres of (px, pz), alive
  // or not, for their howls to be heard from far off: where each is, metres.
  packsNear(px: number, pz: number, m: number, radius: number): { id: string; x: number; z: number }[] {
    const span = Math.ceil(radius / m / CELL), pcx = Math.floor(px / m / CELL), pcy = Math.floor(pz / m / CELL), found = [];
    for (let cy = pcy - span; cy <= pcy + span; cy++) for (let cx = pcx - span; cx <= pcx + span; cx++) {
      const plan = herdIn(this.terrain, this.seed, cx, cy);
      if (!plan || !HERDS[plan.kind].pack) continue;
      const herd = this.live.get(plan.id), x = herd?.x ?? plan.x * m, z = herd?.z ?? plan.y * m;
      if (Math.hypot(x - px, z - pz) <= radius) found.push({ id: plan.id, x, z });
    }
    return found;
  }

  // Brings herds near (px, pz) to life, drops far ones, and moves them on by
  // dt seconds. Positions are metres; m metres to a tile, vs the vertical
  // scale; `hour` the time of day, which wolves go by; `you`, how plainly you
  // can be seen and heard (stealth.ts).
  update(dt: number, px: number, pz: number, m: number, vs: number, hour = 12, you = PLAIN) {
    this.hour = hour;
    this.you = you;
    const near = new Set<string>();
    for (const { cell, live, plan: planOf, prefix } of LAYERS) {
      const span = Math.ceil(live / m / cell), pcx = Math.floor(px / m / cell), pcy = Math.floor(pz / m / cell);
      for (let cy = pcy - span; cy <= pcy + span; cy++) for (let cx = pcx - span; cx <= pcx + span; cx++) {
        const mx = Math.max(cx * cell * m - px, 0, px - (cx + 1) * cell * m), mz = Math.max(cy * cell * m - pz, 0, pz - (cy + 1) * cell * m);
        if (Math.hypot(mx, mz) > live) continue;
        const key = `${prefix}${cx},${cy}`; // the id of a plan there
        near.add(key);
        if (this.empty.has(key) || this.live.has(key)) continue;
        const plan = planOf(this.terrain, this.seed, cx, cy);
        if (plan && !this.shuns(plan.x, plan.y) && !(this.bears === 'denned' && HERDS[plan.kind].bear)) this.live.set(key, this.wake(plan, m, vs));
        else this.empty.add(key);
      }
    }
    for (const { plan, bait, village } of this.raids()) {
      if (Math.hypot(plan.x * m - px, plan.y * m - pz) > LIVE) continue;
      near.add(plan.id);
      if (!this.live.has(plan.id)) this.live.set(plan.id, { ...this.wake(plan, m, vs), kind: RAIDERS, bait, village });
    }
    for (const [key, herd] of this.live) {
      // Not while it's still about, however far from home it has run.
      const far = Math.hypot(herd.x - px, herd.z - pz) > (herd.kind.warren ? WARREN_LIVE : LIVE);
      if (far && !near.has(key)) this.live.delete(key);
    }
    for (const key of this.empty) if (!near.has(key)) this.empty.delete(key);
    if (dt > 0) for (const herd of this.live.values()) this.step(herd, dt, px, pz, m, vs);
  }

  // A shot, heard from (x, z) metres: every herd within `radius` bolts from it.
  // A bear, unless it's already coming, may come at it instead; a pack
  // hunting you falls back, unless it has lost its nerve, and one that raids a
  // village comes for whoever fired.
  startle(x: number, z: number, radius: number) {
    for (const herd of this.live.values()) {
      if (!herd.animals.some(a => a.under < 0 && Math.hypot(a.x - x, a.z - z) < radius)) continue;
      const b = herd.kind.temper;
      if (herd.kind === RAIDERS && herd.mode !== 'stalk') {
        const near = Math.min(...herd.animals.map(a => Math.hypot(a.x - x, a.z - z)));
        if (this.mayHunt(herd, near, x, z)) this.hunt(herd, near, x, z);
      }
      if (herd.mode === 'stalk') this.unnerve(herd, herd.kind.hunt!.shot, x, z);
      else if (!b) this.bolt(herd, x, z);
      else if (herd.mode === 'charge' || herd.mode === 'maul') continue;
      else if (herd.spent <= 0 && Math.hypot(herd.x - x, herd.z - z) < b.provoke && Math.random() < b.shot) this.charge(herd, !guards(herd) && Math.random() < b.bluff);
      else this.bolt(herd, x, z);
    }
  }

  // The Shrieking Coil, set off at (x, z) metres: everything within `radius` runs,
  // whatever it was about, even a bear at its kill or in mid-charge, and what
  // was hunting you or coming at you leaves you be for a while.
  rout(x: number, z: number, radius: number) {
    for (const herd of this.live.values()) {
      if (!herd.animals.some(a => a.under < 0 && Math.hypot(a.x - x, a.z - z) < radius)) continue;
      const { hunt, temper } = herd.kind;
      if (herd.mode === 'maul') continue; // it has you down already
      if (hunt) { this.scatter(herd, x, z, hunt.scared); continue; }
      if (temper) { herd.meal = herd.scent = null; herd.fed = 0; herd.spent = Math.max(herd.spent, temper.spent); }
      this.bolt(herd, x, z);
    }
  }

  // A pack hunting you loses `cost` of its nerve to something at (x, z): it
  // falls back, or with no nerve left scatters, and leaves you be.
  private unnerve(herd: Herd, cost: number, x: number, z: number) {
    const h = herd.kind.hunt!;
    if ((herd.nerve -= cost) <= 0) { this.scatter(herd, x, z, h.scared); return; }
    herd.hold = Math.min(h.far, herd.hold + h.flinch);
    if (herd.rusher) this.fallBack(herd, herd.rusher);
  }

  // A pack runs off from (x, z), and leaves you be for at least `spent` seconds.
  private scatter(herd: Herd, x: number, z: number, spent: number) {
    herd.rusher = null;
    if (herd.mode === 'stalk') herd.mode = 'calm';
    this.bolt(herd, x, z);
    herd.spent = Math.max(herd.spent, spent);
  }

  // A wolf that has rushed in at you goes back to its place, and another comes in a while.
  private fallBack(herd: Herd, a: Animal) {
    const [least, most] = herd.kind.hunt!.between;
    if (herd.rusher === a) herd.rusher = null;
    a.back = 2.5 + Math.random();
    herd.lunge = least + Math.random() * (most - least);
  }

  // A bear or moose comes at you; a bluff stops some metres short.
  private charge(herd: Herd, bluff: boolean) {
    herd.mode = 'charge';
    herd.since = 0;
    herd.bluff = bluff ? 4 + Math.random() * 4 : 0;
  }

  // One that's done with you ambles off, away from (x, z), and leaves you be for a while.
  private leave(herd: Herd, x: number, z: number, spent: number) {
    const a = herd.animals[0];
    if (a) { herd.x = a.x; herd.z = a.z; a.slot = [0, 0]; a.m.speed = Math.min(a.m.speed, 2); }
    herd.mode = 'calm';
    herd.since = 0;
    herd.spent = spent;
    herd.suspicion = 0;
    herd.suffer = herd.kind.wary;
    herd.drift = Math.atan2(herd.x - x, herd.z - z);
  }

  // One that knocked you down is gone some way by the time you come round,
  // `metres` from you at (x, z), wherever it can stand.
  sendOff(herd: Herd, x: number, z: number, m: number, metres: number) {
    const a = herd.animals[0];
    if (!a) return;
    const away = Math.atan2(a.x - x, a.z - z);
    for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 2, -2, Math.PI]) {
      const tx = x + Math.sin(away + turn) * metres, tz = z + Math.cos(away + turn) * metres;
      if (this.footing(tx, tz, m, false)) { a.x = tx; a.z = tz; break; }
    }
    a.m.speed = 0;
    this.leave(herd, x, z, herd.kind.temper?.spent ?? 0);
    herd.near = Infinity;
    herd.closing = 0;
  }

  private bolt(herd: Herd, x: number, z: number) {
    if (!herd.animals.length) return;
    herd.away = norm([herd.x - x, herd.z - z]);
    herd.ran = 0;
    herd.howling = -1;
    herd.suffer = herd.kind.wary;
    herd.suspicion = SHAKEN;
    if (herd.mode === 'flee') return;
    herd.mode = 'flee';
    herd.since = 0;
    herd.scaredOn = nightOf(this.day);
    if (herd.kind.warren) for (const a of herd.animals) if (a.under < 0) this.chooseHole(herd, a, x, z);
  }

  // Wounds an animal with a ball travelling along (dx, dz), fired from (x, z).
  // It drops, or goes off by itself, as hurt animals do, while the rest bolt.
  // A bear that lives through it makes off, or comes on at whoever shot it; a moose makes off.
  wound(herd: Herd, a: Animal, zone: Zone, dx: number, dz: number, x: number, z: number) {
    const b = herd.kind.temper;
    const { damage, bleed, lames } = herd.kind.bear && zone === 'heart' ? BEAR_HEART : WOUNDS[zone];
    a.health -= damage;
    a.bleed += bleed;
    a.lame ||= !!lames;
    a.side = dx * Math.cos(a.heading) - dz * Math.sin(a.heading) > 0 ? -1 : 1; // over, the way the ball was going
    if (b) {
      if (a.health <= 0) this.drop(herd, a);
      else if (Math.random() < b.hurt) { herd.mode = 'calm'; this.bolt(herd, x, z); }
      else this.charge(herd, false);
      return;
    }
    const hunting = herd.mode === 'stalk';
    if (a.health <= 0) this.drop(herd, a);
    else if (herd.animals.length > 1 && !herd.kind.warren) {
      herd.animals = herd.animals.filter(o => o !== a);
      Object.assign(a, { slot: [0, 0], lag: 0, rank: 0 });
      const alone: Herd = { ...herd, x: a.x, z: a.z, homeX: a.x, homeZ: a.z, mode: 'calm', near: Infinity, closing: 0, animals: [a], fallen: [], nextHowl: Infinity, holes: [],
        scent: null, meal: null, rusher: null, broken: true, spent: Infinity, left: herd, bait: null }; // (a wolf alone hunts nobody)
      this.live.set(`${herd.plan.id}${STRAY}${this.strays++}`, alone);
      this.bolt(alone, x, z);
    }
    // Shoot a pack's leader, and it's done with you; any other, and it leaves
    // you be a while (longer if it's dead: see drop).
    const h = herd.kind.hunt;
    if (h && a.kind === 'alpha') { herd.broken = true; this.scatter(herd, x, z, Infinity); }
    else if (h && hunting) this.scatter(herd, x, z, h.scared);
    else this.bolt(herd, x, z);
  }

  private drop(herd: Herd, a: Animal) {
    herd.animals = herd.animals.filter(o => o !== a);
    herd.fallen.push(a);
    a.health = a.bleed = a.fall = 0;
    a.died = this.day;
    // Each wolf dead, at once or later of its wounds, keeps its pack off you longer.
    const pack = herd.left ?? herd, h = herd.kind.hunt;
    if (h && a.kind !== 'alpha') {
      const spent = h.bereft[pack.dead++];
      if (spent === undefined) pack.broken = true;
      else pack.spent = Math.max(pack.spent, spent);
    }
    if (!herd.animals.length) { herd.mode = 'calm'; herd.howling = -1; }
    if (a.kind === 'alpha') pack.bait = null; // without it, the rest don't come back
    this.fell?.(herd, a);
  }

  // Takes away one of the dead, harvested. False if it isn't there any more.
  take(a: Animal): boolean {
    for (const herd of this.live.values()) if (herd.fallen.includes(a)) {
      herd.fallen = herd.fallen.filter(o => o !== a);
      return true;
    }
    return false;
  }

  // Takes away the dead that have lain for CARCASS_DAYS, but only those you wouldn't see go.
  clearOld(unseen: (a: Animal) => boolean) {
    for (const herd of this.live.values()) for (const a of herd.fallen) if (this.day - a.died >= CARCASS_DAYS && unseen(a)) this.take(a);
  }

  // Falling: its legs give, it topples onto its side, sliding on a little if it was running.
  private topple(a: Animal, dt: number, m: number, vs: number) {
    const takes = 0.3 + 0.45 * Math.sqrt(a.rig.shoulder); // seconds: longer for a bigger animal
    if (a.fall > takes + 1.5) return;
    a.fall += dt;
    a.m.speed *= Math.exp(-dt * 3.5);
    const fx = Math.sin(a.heading), fz = Math.cos(a.heading), nx = a.x + fx * a.m.speed * dt, nz = a.z + fz * a.m.speed * dt;
    if (!this.blocked(nx, nz, a.body)) { a.x = nx; a.z = nz; }
    a.m.limp = Math.min(1, a.fall / takes);
    const over = a.m.limp ** 2, high = a.rig.leg;
    const along = this.grade(a.x, a.z, fx, fz, m, vs), across = Math.atan(this.grade(a.x, a.z, fz, -fx, m, vs));
    a.pitch = -Math.atan(along);
    a.roll = a.side * over * Math.PI / 2 + across * (0.4 + 0.6 * over);
    // It turns about its feet, so once it's down its middle is off to that side.
    const off = high * Math.sin(a.roll), lies = this.standAt(a.x - off * fz, a.z + off * fx, m, vs) + a.rig.width * 0.42 - high * Math.cos(a.roll);
    const stood = this.standAt(a.x, a.z, m, vs);
    a.y = stood + (lies - stood) * over;
  }

  // (Which may be the same object each time: read it before asking again.)
  private ground(x: number, z: number, m: number): { height: number; wet: number } {
    return this.drawn ? this.drawn(x / m, z / m) : this.terrain.sample(x / m, z / m);
  }
  // Where something stands at (x, z): on the ground as drawn, if known.
  private standAt(x: number, z: number, m: number, vs: number) { return this.surface?.(x, z) ?? this.ground(x, z, m).height * vs; }

  // Somewhere an animal can stand: dry, and for all but goats and sheep not too steep.
  private footing(x: number, z: number, m: number, climber: boolean): boolean {
    const s = this.ground(x, z, m);
    if (s.wet > -0.15) return false;
    if (climber) return true;
    const h = s.height, east = this.ground(x + 4, z, m).height, south = this.ground(x, z + 4, m).height;
    return Math.hypot(east - h, south - h) / 4 < 0.6;
  }

  // How steeply the ground rises going (fx, fz) from (x, z): metres up per metre.
  private grade(x: number, z: number, fx: number, fz: number, m: number, vs: number) {
    return (this.ground(x + fx * 1.5, z + fz * 1.5, m).height - this.ground(x - fx * 1.5, z - fz * 1.5, m).height) * vs / 3;
  }

  // An animal lying dead that never was in a herd, such as a rabbit in a trap, and that nothing here knows of.
  layDead(kind: string, x: number, z: number, heading: number, m: number, vs: number): Animal {
    const rig = rigOf(kind), rand = randomFrom(`dead:${x}:${z}`);
    const a: Animal = {
      kind, rig, coat: coatFor(kind, rand(), rand()), x, z, y: 0, heading, m: motionAt(), slot: [0, 0], until: 0, looking: 0, leg: 1, lag: 0, rank: 0, body: 0, pitch: 0, roll: 0,
      under: -1, hole: 0, hide: 0, health: 0, bleed: 0, lame: false, fall: 0, died: this.day, side: rand() < 0.5 ? 1 : -1, harvested: 0, sees: 0, glance: 0, back: 0,
    };
    this.topple(a, 10, m, vs);
    return a;
  }

  private wake(plan: HerdPlan, m: number, vs: number): Herd {
    const rand = randomFrom(`herd-life:${this.seed}:${plan.id}`);
    const x = plan.x * m, z = plan.y * m;
    const kind = this.kindOf(plan.kind);
    const animals = plan.members.map((a, i): Animal => {
      const rig = rigOf(a.kind);
      let ax = x + a.dx, az = z + a.dy;
      // Rabbits are found already out feeding, anywhere they range at this hour.
      if (kind.warren && plan.holes?.length) {
        const hole = plan.holes[Math.floor(rand() * plan.holes.length)], t = rand() * Math.PI * 2;
        const out = rangeAt(kind.warren, this.hour) * Math.sqrt(rand()), fx = x + hole.dx + Math.cos(t) * out, fz = z + hole.dy + Math.sin(t) * out;
        if (this.footing(fx, fz, m, false)) { ax = fx; az = fz; }
      }
      const motion = motionAt(rand());
      motion.graze = 1;
      motion.time = rand() * 100;
      return {
        kind: a.kind, rig, coat: coatFor(a.kind, a.coat, a.shade), x: ax, z: az, y: this.standAt(ax, az, m, vs),
        heading: rand() * Math.PI * 2, m: motion, slot: [ax - x, az - z], until: rand() * 20, looking: 0,
        leg: Math.sqrt(9.8 * rig.leg), lag: i === 0 ? 0 : rand() * kind.lag, rank: i, body: Math.max(0.35, rig.shoulder * 0.3), pitch: 0, roll: 0,
        under: -1, hole: 0, hide: 0, health: kind.health, bleed: 0, lame: false, fall: 0, died: 0, side: 1, harvested: 0, sees: 1, glance: i % 6 * 0.07, back: 0, // (staggered, without drawing on rand, which would move them all)
      };
    });
    const holes = (plan.holes ?? []).map(({ dx, dy }): [number, number, number] => [x + dx, this.standAt(x + dx, z + dy, m, vs), z + dy]);
    // A pack found lying up wakes lying down.
    const offset = rand() * 6;
    if (kind.pack && !packAwake(this.hour, offset)) for (const a of animals) a.m.rest = 1, a.m.graze = 0;
    else if (kind.pack) for (const a of animals) a.m.graze = 0;
    return {
      plan, kind, x, z, homeX: x, homeZ: z, drift: rand() * Math.PI * 2, mode: 'calm', since: 0, away: [1, 0], ran: 0,
      near: Infinity, closing: 0, still: 0, suffer: kind.wary, suspicion: 0, lost: 0, animals, fallen: [],
      offset, howling: -1, nextHowl: rand() * (kind.pack?.howlEvery ?? 0), holes,
      spent: 0, bluff: 0, stand: 0, chased: false, scent: null, meal: null, fed: 0, nose: rand() * 2,
      think: (kind.hunt?.think ?? 0) * 0.5, hold: 0, ring: 0, nerve: 1, rusher: null, lunge: 0, rushed: 0, circling: false, warmed: 0, broken: false, dead: 0, left: null, bait: null, scaredOn: -1, village: null,
    };
  }

  // How near you seem to whichever of them notices you most: its distance in
  // metres, over how plainly (`reach`) it sees or hears you.
  private sense(herd: Herd, above: Animal[], dt: number, px: number, pz: number): { felt: number; reach: number } {
    let felt = Infinity, reach = 0;
    for (const a of above) {
      const d = Math.hypot(a.x - px, a.z - pz);
      if (d < herd.kind.wary * 4 && (a.glance -= dt) < 0) {
        a.sees = this.sight(a.x, a.y + Math.max(0.5, a.rig.shoulder * 1.2), a.z);
        a.glance = 0.25 + Math.random() * 0.2;
      }
      const down = a.m.graze > 0.5 || a.m.rest > 0.5;
      const plain = Math.max(0.01, this.you.heard, this.you.seen * a.sees * (down ? HEAD_DOWN : 1));
      if (d / plain < felt) { felt = d / plain; reach = plain; }
    }
    return { felt, reach };
  }

  private step(herd: Herd, dt: number, px: number, pz: number, m: number, vs: number) {
    const k = herd.kind, climber = k.climber, warren = k.warren;
    for (const a of herd.fallen) this.topple(a, dt, m, vs);
    for (const a of herd.animals) if (a.bleed && (a.health -= a.bleed * dt) <= 0) this.drop(herd, a);
    if (!herd.animals.length) return;
    // (Those underground don't see you; if all are, how near you are to the warren.)
    const above = herd.animals.filter(a => a.under < 0);
    const near = above.length ? Math.min(...above.map(a => Math.hypot(a.x - px, a.z - pz))) : Math.hypot(herd.x - px, herd.z - pz);
    // How you're moving: coming nearer, or keeping your distance.
    if (herd.near < Infinity) herd.closing += ((herd.near - near) / dt - herd.closing) * (1 - Math.exp(-dt * 2));
    herd.near = near;
    herd.still = herd.closing > 0.25 ? 0 : herd.still + dt;
    herd.since += dt;
    const become = (mode: Mode) => { herd.mode = mode; herd.since = 0; };

    // What the herd as a whole does. Coming straight at them puts them to flight
    // from further off; keeping your distance lets them settle, watchfully.
    // Run at them and they go sooner still, to have got up speed before you arrive.
    // All of it goes by how near you seem, so the stealthier you are, the nearer you get.
    const { felt, reach } = this.sense(herd, above, dt, px, pz);
    const pressed = k.flight * (1 + (k.pressed - 1) * Math.min(1.6, Math.max(0, herd.closing / 1.4))) + 2 * Math.max(0, herd.closing - 6);
    const flight = Math.max(k.flight * LEAST, pressed * reach ** 0.75);
    herd.lost = felt > k.wary * 1.25 ? herd.lost + dt : 0;
    if (k.hunt && this.stalk(herd, near, dt, px, pz, m, vs)) return;
    if (k.temper) {
      this.confront(herd, felt, flight, near, dt, px, pz);
      // Warning, charging or standing over you, it goes its own way, and the herd's middle with it.
      if (herd.mode === 'warn' || herd.mode === 'charge' || herd.mode === 'maul') {
        const a = herd.animals[0];
        this.stepAnimal(herd, a, dt, px, pz, m, vs, herd.mode === 'charge' ? k.temper.charge * vigour(a, k) : 0, climber);
        herd.x = a.x; herd.z = a.z;
        return;
      }
    } else if (herd.mode === 'calm') {
      if (herd.bait) herd.scent = isNight(this.hour) && herd.scaredOn !== nightOf(this.day) ? { x: herd.bait.x, z: herd.bait.z, food: herd.bait } : null;
      else if (k.hunt) this.forage(herd, dt);
      herd.suspicion = Math.max(0, herd.suspicion - dt / (k.settle * 1.5));
      if (above.length && (felt < Math.min(herd.suffer, k.wary) || near < k.flight * LEAST)) {
        become('wary');
        herd.suspicion = Math.max(NOTICED, herd.suspicion);
      }
      if (felt > k.wary * 1.3) herd.suffer = k.wary; // you've gone: they forget you
    } else if (herd.mode === 'wary') {
      // Hardly growing at the edge of what they notice, fast close to.
      const sure = Math.min(2, Math.max(0, (k.wary - felt) / ((k.wary - k.flight) / 2)));
      herd.suspicion += sure ** 3 * dt / k.patience;
      if (above.length && (near < flight || herd.suspicion >= 1)) {
        become('flee');
        herd.ran = 0;
        herd.suspicion = SHAKEN;
        if (!amongPeople(herd, px, pz)) herd.scaredOn = nightOf(this.day); // seeing you in the village isn't enough to end a raid
        if (warren) for (const a of above) this.chooseHole(herd, a, px, pz);
      }
      else if (herd.still > k.settle && herd.since > k.settle && near > flight * 1.2) { herd.suffer = felt * 0.85; become('calm'); }
      // Nothing there after all: the jumpier the kind, the longer it takes to be sure.
      else if (herd.lost > 3 + k.settle * 0.12 && herd.since > 5) become('calm');
    } else if (warren) {
      // Gone to ground: they stay down while you're about.
      if (!above.length && near > k.wary) { herd.suffer = k.wary; become('calm'); }
    } else if (herd.ran > k.run && near > k.wary * 1.4) { herd.suffer = k.wary; become(felt < k.wary ? 'wary' : 'calm'); } // looking back, if you still show
    // Down below, they wait a while, and longer if you're near, then come up
    // one at a time; one put to flight while up runs for a burrow too.
    if (warren) for (const a of herd.animals) {
      if (a.under >= 0) {
        // Each waits its own while, counted from when you've gone, so they come up one by one.
        const [hx, , hz] = herd.holes[a.hole], clear = Math.hypot(hx - px, hz - pz) > k.wary * 1.2;
        if (clear) a.under += dt;
        if (a.under > a.hide && herd.mode === 'calm' && clear) this.emerge(herd, a);
      } else if (herd.mode === 'flee' && herd.since > 20) this.goUnder(herd, a); // couldn't get there: as good as hidden
    }

    // A pack at ease at night howls now and then, all stopping for it.
    // (One that raids a village goes straight home once it's scared off, and lies up till the next night.)
    const strayed = Math.hypot(herd.homeX - herd.x, herd.homeZ - herd.z);
    const pack = k.pack, awake = !pack || (herd.bait ? strayed > LAIRED : packAwake(this.hour, herd.offset));
    if (pack) {
      if (herd.howling >= 0) { herd.howling += dt; if (herd.howling > HOWL || herd.mode !== 'calm') herd.howling = -1; }
      else if (herd.mode === 'calm' && !herd.scent && isNight(this.hour) && (herd.nextHowl -= dt) < 0) {
        herd.howling = 0;
        herd.nextHowl = pack.howlEvery * (0.5 + Math.random());
      }
    }

    // Its middle: drifting while calm, staying put while wary, running when fleeing.
    // A pack lies up, or travels far and briskly. A warren stays where it is;
    // each rabbit runs for its own burrow.
    let speed = 0, dir: [number, number] = [Math.sin(herd.drift), Math.cos(herd.drift)];
    if (warren) {
      const dash = herd.mode === 'flee' ? k.bolt : 0;
      for (const a of herd.animals) this.stepAnimal(herd, a, dt, px, pz, m, vs, dash, climber);
      return;
    }
    if (herd.mode === 'calm' && herd.scent?.prowl) {
      // A bear or pack kept off meat by a fire, circling it slowly, with stops to stand and sniff.
      const dx = herd.scent.x - herd.x, dz = herd.scent.z - herd.z, d = Math.hypot(dx, dz) || 1;
      const off = d - PROWL.from - PROWL.sway * Math.sin(herd.since * 0.03);
      const inward = Math.max(-1, Math.min(1, off / 25)), round = 1 - Math.abs(inward);
      dir = norm([dx / d * inward + dz / d * round, dz / d * inward - dx / d * round]);
      herd.drift = Math.atan2(dir[0], dir[1]);
      speed = round === 0 ? 1.1 : Math.sin(herd.since * 0.11) > -0.4 ? 0.7 : 0;
    } else if (herd.mode === 'calm' && herd.scent) {
      // Following its nose, to stand over what it smelt: at a hurry for meat that's
      // there for the taking, but a steady walk for what you're carrying. The smell
      // gets a pack up whatever the hour.
      const dx = herd.scent.x - herd.x, dz = herd.scent.z - herd.z, d = Math.hypot(dx, dz);
      herd.drift = Math.atan2(dx, dz);
      dir = [Math.sin(herd.drift), Math.cos(herd.drift)];
      const { food } = herd.scent, short = food && 'key' in food && !food.bones ? 2.4 : 1.5; // beside a rack, not in it
      const pace = pack ? Math.min(...herd.animals.map(a => a.leg)) * pack.roam : food && !('key' in food && food.berries) ? HURRY : 1.1;
      speed = d < short ? 0 : Math.min(pace, d);
    } else if (herd.mode === 'calm' && awake && herd.howling < 0) {
      // Wandering, and back towards home if it has strayed far.
      herd.drift += Math.sin(herd.since * 0.05 + herd.x * 0.01) * (pack ? 0.25 : 0.1) * dt;
      if (herd.bait || strayed > (pack?.range ?? 150)) herd.drift = Math.atan2(herd.homeX - herd.x, herd.homeZ - herd.z);
      dir = [Math.sin(herd.drift), Math.cos(herd.drift)];
      // A bear forages on slowly. It or a moose ambles off from you, done with you.
      const done = !!k.temper && herd.spent > 0 && herd.since < 60;
      speed = pack ? Math.min(...herd.animals.map(a => a.leg)) * pack.roam : done ? 1 : k.bear ? 0.3 : 0.12;
    } else if (herd.mode === 'flee') {
      const fx = herd.x - px, fz = herd.z - pz, d = Math.hypot(fx, fz) || 1;
      if (near < k.wary * 1.2) { // still close: away from you
        const ease = 1 - Math.exp(-dt * 2);
        herd.away = norm([herd.away[0] + (fx / d - herd.away[0]) * ease, herd.away[1] + (fz / d - herd.away[1]) * ease]);
      }
      dir = herd.away;
      if (climber) { // up into the crags, if they can
        const ux = this.grade(herd.x, herd.z, 1, 0, m, vs), uz = this.grade(herd.x, herd.z, 0, 1, m, vs);
        if (Math.hypot(ux, uz) > 0.1) dir = norm([dir[0] + ux / Math.hypot(ux, uz) * 0.6, dir[1] + uz / Math.hypot(ux, uz) * 0.6]);
      }
      // Once they've run their distance they ease off, unless you're still close behind.
      speed = Math.min(...herd.animals.map(a => vigour(a, k))) * k.bolt * (herd.ran > k.run && near > k.wary ? 0.5 : 1);
      herd.ran += speed * dt;
    }
    if (speed > 0) {
      // Round water and cliffs: the nearest clear way within a half-turn.
      const look = Math.max(12, speed * 1.2);
      let clear: [number, number] | null = null;
      for (const turn of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6]) {
        const c = Math.cos(turn), s = Math.sin(turn), d: [number, number] = [dir[0] * c + dir[1] * s, -dir[0] * s + dir[1] * c];
        if (this.footing(herd.x + d[0] * look, herd.z + d[1] * look, m, climber)) { clear = d; break; }
      }
      if (clear) {
        if (herd.mode === 'flee') herd.away = clear; else herd.drift = Math.atan2(clear[0], clear[1]);
        herd.x += clear[0] * speed * dt;
        herd.z += clear[1] * speed * dt;
      } else if (herd.mode === 'calm') herd.drift += Math.PI * 0.5; // hemmed in: try elsewhere
    }

    for (const a of herd.animals) this.stepAnimal(herd, a, dt, px, pz, m, vs, speed, climber);
  }

  private boldnessOf(herd: Herd) { return herd.kind === RAIDERS ? 1 : this.boldness(); }

  // Whether a pack `near` metres off could begin to hunt you, at (px, pz).
  private mayHunt(herd: Herd, near: number, px: number, pz: number): boolean {
    return this.boldnessOf(herd) > 0 && !herd.broken && herd.spent <= 0 && herd.mode !== 'flee' && near <= herd.kind.hunt!.from && !amongPeople(herd, px, pz);
  }

  private hunt(herd: Herd, near: number, px: number, pz: number) {
    const h = herd.kind.hunt!;
    herd.mode = 'stalk';
    herd.since = 0;
    herd.howling = -1;
    herd.hold = Math.max(h.near + 20, Math.min(h.far, near));
    herd.ring = Math.atan2(herd.x - px, herd.z - pz);
    herd.nerve = 1 + Math.min(1, this.boldnessOf(herd)) * h.bolder;
    herd.rusher = null;
    herd.warmed = 0;
    herd.lunge = h.between[0] + Math.random() * (h.between[1] - h.between[0]);
  }

  // A pack hunting you, or thinking of it (HerdKind.hunt). True while it's
  // stalking you, when it moves its wolves itself.
  private stalk(herd: Herd, near: number, dt: number, px: number, pz: number, m: number, vs: number): boolean {
    const k = herd.kind, h = k.hunt!;
    herd.spent = Math.max(0, herd.spent - dt);
    const byFire = this.fires().some(f => Math.hypot(f.x - px, f.z - pz) < h.fire);
    if (herd.mode !== 'stalk') {
      herd.circling = false;
      // One that raids a village comes at you as soon as it notices you, even by day.
      const roused = k === RAIDERS && herd.mode === 'wary';
      if ((herd.think -= dt) > 0 && !roused) return false;
      herd.think = h.think * (0.5 + Math.random());
      if (!roused && !(k === RAIDERS ? isNight(this.hour) : packAwake(this.hour, herd.offset))) return false;
      if (!this.mayHunt(herd, near, px, pz) || (!roused && Math.random() >= this.boldnessOf(herd) * h.chance)) return false;
      this.hunt(herd, near, px, pz);
    }

    // They won't follow you in among the people of a village.
    if (amongPeople(herd, px, pz)) {
      herd.mode = 'calm';
      herd.since = 0;
      herd.howling = -1;
      herd.rusher = null;
      return false;
    }

    // One they left wounded has died meanwhile.
    if (herd.broken || herd.spent > 0) { this.scatter(herd, px, pz, herd.spent); return false; }

    // By your fire, they circle you, howling, first within a few seconds of getting there.
    if (byFire && !herd.circling) herd.nextHowl = 4 + Math.random() * 6;
    herd.circling = byFire;
    const close = herd.hold < h.keep + h.sway * 2;
    if (herd.howling >= 0) { herd.howling += dt; if (herd.howling > HOWL || !byFire) herd.howling = -1; }
    else if (byFire && close && (herd.nextHowl -= dt) < 0) {
      herd.howling = 0;
      herd.nextHowl = h.howl[0] + Math.random() * (h.howl[1] - h.howl[0]);
    }

    // Left far behind, or kept off by your fire long enough, they give up on you.
    herd.warmed = !byFire ? Math.max(0, herd.warmed - dt) : close ? herd.warmed + dt : herd.warmed;
    if (Math.hypot(herd.x - px, herd.z - pz) > h.lost || herd.warmed > h.patience) {
      herd.mode = 'calm';
      herd.circling = false;
      herd.howling = -1;
      herd.since = 0;
      herd.rusher = null;
      herd.spent = h.scared;
      herd.drift = Math.atan2(herd.x - px, herd.z - pz);
      return false;
    }

    // Creeping in, faster if you run; by a fire, no nearer than it lets them.
    const least = byFire ? h.keep + h.sway * Math.sin(herd.since * 0.09) : h.near, running = !!this.you.running;
    herd.hold = herd.hold > least ? Math.max(least, herd.hold - h.creep * (running ? 4 : byFire ? 2 : 1) * dt) : herd.hold + (least - herd.hold) * (1 - Math.exp(-dt));
    // Round and round you, each pack its own way, though all stop to howl.
    if (byFire && herd.howling < 0) herd.ring = wrap(herd.ring + (herd.offset < 3 ? 1 : -1) * h.prowl / herd.hold * dt);

    // Stand and face their leader down once it's close, and their nerve goes (but not that of a pack your fire's already keeping off).
    const leader = herd.animals[0];
    if (!byFire && leader?.kind === 'alpha' && this.faces(leader, px, pz, h.cone) && herd.closing > -0.5 && !running && Math.hypot(leader.x - px, leader.z - pz) < h.near + h.faced + 6)
      herd.nerve -= dt / h.stare;
    if (herd.nerve <= 0) { this.scatter(herd, px, pz, h.scared); return false; }

    // One at a time they rush in, bite, and fall back.
    herd.lunge -= dt;
    const r = herd.rusher;
    if (r && !herd.animals.includes(r)) herd.rusher = null;
    else if (r) {
      herd.rushed += dt;
      if (Math.hypot(r.x - px, r.z - pz) < h.reach) { this.bite?.(herd, r); this.fallBack(herd, r); }
      else if (byFire || herd.rushed > 6) this.fallBack(herd, r);
    } else if (!byFire && herd.lunge <= 0 && (herd.hold <= h.near + 3 || (running && herd.hold < h.near + 25))) {
      // One you aren't facing; if you face them all for long, or run, any but the leader.
      const ready = herd.animals.filter(a => a.back <= 0 && (a.kind !== 'alpha' || herd.animals.length === 1));
      const behind = ready.filter(a => !this.faces(a, px, pz, h.cone));
      const from = behind.length ? behind : running || herd.lunge < -12 ? ready : [];
      let best = Infinity;
      for (const a of from) {
        const d = Math.hypot(a.x - px, a.z - pz);
        if (d < best) { best = d; herd.rusher = a; herd.rushed = 0; }
      }
    }

    for (const a of herd.animals) {
      a.back = Math.max(0, a.back - dt);
      this.stepAnimal(herd, a, dt, px, pz, m, vs, 0, k.climber);
    }
    herd.x = herd.animals.reduce((s, a) => s + a.x, 0) / herd.animals.length;
    herd.z = herd.animals.reduce((s, a) => s + a.z, 0) / herd.animals.length;
    return true;
  }

  // Whether you're facing a, within `cone` radians.
  private faces(a: Animal, px: number, pz: number, cone: number): boolean {
    const facing = this.you.facing;
    return facing !== undefined && Math.abs(wrap(Math.atan2(a.x - px, a.z - pz) - facing)) < cone;
  }

  // What a bear or moose does about you (its herd is one animal). Like any
  // other, it notices you and watches, a bear growing suspicious; but then it
  // warns you, and if you don't back off, it charges.
  private confront(herd: Herd, felt: number, flight: number, near: number, dt: number, px: number, pz: number) {
    const k = herd.kind, b = k.temper!, a = herd.animals[0];
    const become = (mode: Mode) => { herd.mode = mode; herd.since = 0; };
    herd.spent = Math.max(0, herd.spent - dt);
    // At a kill it won't share, a bear minds you from further off, warns you
    // briefly, and never bluffs; hungry, it minds you more.
    const guarding = guards(herd);
    flight *= (guarding ? GUARDING.flight : 1) * (k.bear && this.bears === 'hungry' ? HUNGRY.flight : 1);
    const warn = b.warn * (guarding ? GUARDING.warn : 1), bluffs = guarding ? 0 : b.bluff;
    // Breaking into a run near it, away or past, may set it after you: once each time.
    const running = !!this.you.running && herd.closing < 2, broke = running && !herd.chased;
    herd.chased = running;
    const aware = herd.mode === 'wary' || herd.mode === 'warn' || (herd.mode === 'calm' && felt < k.wary);
    if (broke && aware && herd.spent <= 0 && Math.random() < b.chase) { this.charge(herd, false); return; }

    switch (herd.mode) {
      case 'calm':
        herd.suspicion = Math.max(0, herd.suspicion - dt / (k.settle * 1.5));
        if (k.bear) this.forage(herd, dt);
        if (herd.spent > 0) return; // done with you, it pays you no mind
        if (felt < Math.min(herd.suffer, k.wary) || near < Math.max(k.flight * LEAST, guarding ? flight : 0)) { become('wary'); herd.suspicion = Math.max(NOTICED, herd.suspicion); }
        if (felt > k.wary * 1.3) herd.suffer = k.wary;
        return;
      case 'wary': {
        // Up on its hind legs at first, a bear takes a good look before making up its mind.
        const sure = Math.min(2, Math.max(0, (k.wary - felt) / ((k.wary - k.flight) / 2)));
        if (b.broods && herd.since > REARING) herd.suspicion += sure ** 3 * dt / k.patience;
        if (near < flight || herd.suspicion >= 1) {
          if (Math.random() < b.yields) this.bolt(herd, px, pz);
          else { become('warn'); herd.stand = near; }
        }
        else if (herd.still > k.settle && herd.since > k.settle && near > flight * 1.2) { herd.suffer = felt * 0.85; become('calm'); }
        else if (herd.lost > 3 + k.settle * 0.12 && herd.since > 5) become('calm');
        return;
      }
      case 'warn':
        // Back off and it lets you go; stand there or come on and it comes for you.
        if (near < flight * 0.5) this.charge(herd, Math.random() < bluffs);
        else if (near > Math.max(herd.stand + 6, flight * 1.3)) { become('wary'); herd.suspicion = SHAKEN; }
        else if (herd.since > warn) {
          if (near < herd.stand + 2) this.charge(herd, Math.random() < bluffs);
          else { become('wary'); herd.suspicion = SHAKEN; }
        }
        return;
      case 'charge':
        // A bluff stops short and turns away; so does one that can't get at you, or that you got away from.
        if (herd.bluff > 0 && (near < herd.bluff || (near < herd.bluff + 1.5 && a.m.speed < 1))) this.leave(herd, px, pz, BLUFFED);
        else if (herd.bluff === 0 && near < MAUL_REACH) {
          if (this.strike?.(herd, a)) { become('maul'); a.m.speed = Math.min(a.m.speed, 2); return; }
          this.leave(herd, px, pz, BLUFFED);
        }
        else if (herd.since > 14 || near > k.wary * 2.5) this.leave(herd, px, pz, BLUFFED);
        return;
      case 'maul':
        if (herd.since > 40) this.leave(herd, px, pz, b.spent); // (if nothing sends it off)
        return;
      case 'flee':
        if (herd.ran > k.run && near > k.wary * 1.4) { herd.suffer = k.wary; herd.spent = b.spent * 0.3; become('calm'); }
        return;
    }
  }

  // A bear's nose, or a pack's. Now and then it sniffs the air for a carcass, or
  // for a bear failing that meat on you, and makes for the nearest it smells. At
  // a carcass it eats, for EATING seconds, and then there's nothing left but the
  // bones. A smoking rack with meat on it (Larder), or the bones of what you've
  // harvested, it treats the same, but sooner done; if a fire guards that, and
  // there's nothing better, it prowls round it. With no meat to be had, a bear
  // goes from berry bush to berry bush. Wolves leave a bear to its meal, keep
  // off anything by a fire, and forget their hunger while they're scared of you.
  private forage(herd: Herd, dt: number) {
    const a = herd.animals[0], pack = !!herd.kind.hunt, keen = !pack && this.bears === 'hungry' ? HUNGRY.smell : 1;
    if (pack && herd.spent > 0) { herd.meal = herd.scent = null; return; }
    const taken = (food: Animal | Larder) => [...this.live.values()].some(h => h !== herd && h.kind.bear && h.meal && sameFood(h.meal, food));
    const byFire = (food: Animal) => pack && this.fires().some(f => Math.hypot(f.x - food.x, f.z - food.z) < FIRE_GUARDS);
    const meal = herd.meal;
    if (meal) {
      const there = 'key' in meal ? this.larders().some(l => l.key === meal.key && !l.guarded)
        : !byFire(meal) && [...this.live.values()].some(h => h.fallen.includes(meal));
      if (!there || (pack && taken(meal))) { herd.meal = herd.scent = null; return; } // you've taken it, or lit a fire by it
      if (Math.hypot(meal.x - a.x, meal.z - a.z) < 5) herd.fed += dt;
      if (herd.fed > ('key' in meal ? meal.berries ? BROWSING : meal.bones ? GNAWING : RAIDING : EATING)) {
        if ('key' in meal) this.raided?.(meal, pack ? 'wolves' : 'bear');
        else { this.take(meal); this.eaten?.(meal); }
        herd.meal = herd.scent = null;
        herd.fed = 0;
      }
      return;
    }
    if ((herd.nose -= dt) > 0) return;
    herd.nose = 2 + Math.random();
    let best = Infinity;
    herd.scent = null;
    for (const other of this.live.values()) for (const c of other.fallen) {
      const d = Math.hypot(c.x - a.x, c.z - a.z);
      if (c.m.limp >= 1 && d < carcassSmell(c.kind) * keen && d < best && !(pack && isWolf(c.kind)) && !byFire(c) && !taken(c)) { best = d; herd.scent = { x: c.x, z: c.z, food: c }; }
    }
    const all = this.larders(), larders = all.filter(l => !l.berries && !(pack && isWolf(l.bones)));
    for (const l of larders) {
      const d = Math.hypot(l.x - a.x, l.z - a.z);
      if (!l.guarded && d < l.reach * keen && d < best && !taken(l)) { best = d; herd.scent = { x: l.x, z: l.z, food: l }; }
    }
    if (!pack && !herd.scent && herd.spent <= 0) for (const s of this.scents()) {
      const d = Math.hypot(s.x - a.x, s.z - a.z);
      if (d < s.reach * keen && d < best) { best = d; herd.scent = { x: s.x, z: s.z, food: null }; }
    }
    if (!pack && !herd.scent && herd.spent <= 0) for (const l of all) if (l.berries && !l.guarded) {
      const d = Math.hypot(l.x - a.x, l.z - a.z);
      if (d < l.reach * keen && d < best) { best = d; herd.scent = { x: l.x, z: l.z, food: l }; }
    }
    if (!herd.scent && herd.spent <= 0) for (const l of larders) if (l.guarded) {
      const d = Math.hypot(l.x - a.x, l.z - a.z);
      if (d < l.reach * keen && d < best) { best = d; herd.scent = { x: l.x, z: l.z, food: null, prowl: true }; }
    }
    if (herd.scent?.food && best < 4) { herd.meal = herd.scent.food; herd.fed = 0; }
  }

  // The burrow that's nearest without taking it towards you.
  private chooseHole(herd: Herd, a: Animal, px: number, pz: number) {
    const you = Math.hypot(a.x - px, a.z - pz);
    let best = Infinity;
    herd.holes.forEach(([x, , z], i) => {
      const cost = Math.hypot(x - a.x, z - a.z) + 1.5 * Math.max(0, you - Math.hypot(x - px, z - pz));
      if (cost < best) { best = cost; a.hole = i; }
    });
  }

  private goUnder(herd: Herd, a: Animal) {
    const [x, y, z] = herd.holes[a.hole], [least, most] = herd.kind.warren!.hide;
    Object.assign(a, { under: 0, x, y, z, hide: least + Math.random() * (most - least) });
    a.m.speed = 0;
  }

  // Up out of its burrow, sitting up to look about a while before it feeds.
  private emerge(herd: Herd, a: Animal) {
    const [x, y, z] = herd.holes[a.hole];
    Object.assign(a, { under: -1, x, y, z, heading: Math.random() * Math.PI * 2, looking: 0.01, until: 4 + Math.random() * 6 });
    a.slot = [x - herd.x, z - herd.z];
    a.m.alert = 1;
    a.m.graze = 0;
  }

  private stepAnimal(herd: Herd, a: Animal, dt: number, px: number, pz: number, m: number, vs: number, herdSpeed: number, climber: boolean) {
    if (a.under >= 0) return;
    const k = herd.kind, ease = (rate: number) => 1 - Math.exp(-dt * rate);
    // The slow to react keep watching a moment after the rest have gone, unless you're nearly on them.
    const mode: Mode = herd.mode === 'flee' && herd.since < a.lag && Math.hypot(a.x - px, a.z - pz) > k.flight * 1.5 ? 'wary' : herd.mode;
    a.until -= dt;
    let tx = herd.x + a.slot[0], tz = herd.z + a.slot[1];
    let want = 0, graze = 0, alert = 0, lookAt = a.looking, rest = 0, howl = 0, short = Infinity, rear = 0;
    const food = mode === 'calm' ? herd.scent?.food : null;

    if (mode === 'calm' && k.pack && herdSpeed > 0) {
      // Travelling in single file behind the leader, each keeping its place.
      const fx = Math.sin(herd.drift), fz = Math.cos(herd.drift), back = a.rank * k.pack.gap - 6;
      tx = herd.x - fx * back; tz = herd.z - fz * back;
      const behind = (tx - a.x) * fx + (tz - a.z) * fz - 6;
      want = Math.max(0, herdSpeed + Math.max(-2, Math.min(3, behind * 0.5)));
      lookAt = 0;
    } else if (food && k.pack) {
      // Round what they're eating, heads down, one or another looking up.
      if (a.until < 0) {
        a.looking = Math.random() < k.lookout * 0.5 ? (Math.random() - 0.5) * 1.7 : 0;
        a.until = 3 + Math.random() * 8;
      }
      const round = a.rank * 2.4, off = 'key' in food && !food.bones ? 2.3 : 1.5;
      tx = food.x + Math.sin(round) * off; tz = food.z + Math.cos(round) * off;
      want = Math.hypot(tx - a.x, tz - a.z) > 0.7 ? WALK * a.leg : 0;
      graze = want === 0 && a.looking === 0 ? 1 : 0;
      lookAt = a.looking;
      if (want === 0) a.heading = wrap(a.heading + Math.max(-1.6 * dt, Math.min(1.6 * dt, wrap(Math.atan2(food.x - a.x, food.z - a.z) - a.heading))));
    } else if (mode === 'calm' && k.pack) {
      // Lying up about its place, heads lifting now and then; or standing to
      // howl, each joining in a little after the last and leaving off in turn.
      if (a.until < 0) {
        a.looking = Math.random() < k.lookout ? (Math.random() - 0.5) * 1.7 : 0;
        a.until = 6 + Math.random() * 20;
      }
      want = Math.hypot(tx - a.x, tz - a.z) > 3 ? WALK * a.leg : 0;
      if (herd.howling >= 0) howl = herd.howling > a.rank * 0.5 + a.lag && herd.howling < HOWL - 1 - a.rank * 0.3 ? 1 : 0;
      else rest = want === 0 && !herd.scent ? 1 : 0; // (kept off meat by a fire, they stand)
      lookAt = howl ? 0 : a.looking;
    } else if (mode === 'calm') {
      // Now and then it moves to a new place in the herd, or lifts its head to look about.
      if (a.until < 0) {
        const r = Math.random();
        if (r < 0.35 && k.spread > 0) {
          const reach = k.spread * Math.sqrt(herd.animals.length) * 0.6, t = Math.random() * Math.PI * 2, d = reach * Math.sqrt(Math.random());
          a.slot = [Math.cos(t) * d, Math.sin(t) * d];
          // Rabbits feed out from the burrows, as far as the hour lets them,
          // spread evenly over the ground they range (but not into water).
          const hole = herd.holes[Math.floor(Math.random() * herd.holes.length)];
          if (hole && k.warren) {
            const out = rangeAt(k.warren, this.hour) * Math.sqrt(Math.random());
            const x = hole[0] + Math.cos(t) * out, z = hole[2] + Math.sin(t) * out;
            a.slot = this.footing(x, z, m, false) ? [x - herd.x, z - herd.z] : [hole[0] - herd.x, hole[2] - herd.z];
          }
        }
        // Some always keep watch: more of a deer herd than of bison.
        a.looking = Math.random() < k.lookout ? (Math.random() - 0.5) * 1.7 : 0; // within what the neck turns, so it doesn't shuffle round
        a.until = 6 + Math.random() * 20;
      }
      const off = Math.hypot(tx - a.x, tz - a.z);
      want = off > Math.max(2, k.spread * 0.5) ? WALK * a.leg : 0;
      if (k.warren && off > 6) want = TROT * a.leg; // a rabbit going some way hops along briskly
      if (food && k.bear && off > 2.5) want = Math.min(TROT * 0.8, WALK * off / 2.5) * a.leg; // and a bear keeps up with its nose
      graze = a.looking === 0 && want === 0 ? 1 : 0;
      lookAt = a.looking;
      if (k.warren && a.looking !== 0) alert = 1; // a rabbit sits up to look about
    } else if (mode === 'wary') {
      alert = 1;
      // A bear first stands up on its hind legs, to see and smell you better.
      if (k.bear && herd.since < REARING) rear = 1;
    } else if (mode === 'warn') {
      // Facing you, head low and swinging from side to side.
      graze = 0.35;
    } else if (mode === 'charge') {
      // Flat out, unless it's bluffing: then it pulls up short, skidding.
      tx = px; tz = pz;
      short = herd.bluff > 0 ? Math.hypot(px - a.x, pz - a.z) - herd.bluff : Infinity;
      want = herdSpeed * Math.min(1, Math.max(0, short) / 6);
    } else if (mode === 'maul') {
      // Over you, nosing at you.
      tx = px; tz = pz;
      want = Math.hypot(tx - a.x, tz - a.z) > 2 ? WALK * a.leg : 0;
      graze = want ? 0 : 1;
    } else if (mode === 'stalk' && herd.rusher === a) {
      // Rushing in at you.
      tx = px; tz = pz;
      want = k.hunt!.rush * vigour(a, k);
    } else if (mode === 'stalk' && herd.circling) {
      // Circling you by your fire, spread evenly all round, each stopping now and
      // then to stare, and all of them to howl, one after another. It goes round
      // to its place, never across, and if there's water in the way waits on the shore.
      const h = k.hunt!, i = herd.animals.indexOf(a);
      const place = herd.ring + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI * 2 / herd.animals.length;
      const at = Math.atan2(a.x - px, a.z - pz), left = wrap(place - at), next = at + Math.max(-0.5, Math.min(0.5, left));
      tx = px + Math.sin(next) * herd.hold; tz = pz + Math.cos(next) * herd.hold;
      const gap = Math.abs(left) * herd.hold + Math.abs(Math.hypot(a.x - px, a.z - pz) - herd.hold);
      const staring = gap < 15 && Math.sin(herd.since * 0.2 + i * 2.1) > 0.6;
      want = gap < 0.5 || staring || herd.howling >= 0 || !this.footing(tx, tz, m, true) ? 0 : Math.min(TROT * a.leg, gap * 0.7);
      if (herd.howling > i * 0.8 + a.lag && herd.howling < HOWL - 1) howl = 1;
      graze = howl ? 0 : 0.25;
    } else if (mode === 'stalk') {
      // Spread round you, head low, the leader in front and the rest out
      // either side of it, keeping off while you face them or after a rush.
      const h = k.hunt!, i = herd.animals.indexOf(a), wide = Math.max(1, Math.ceil((herd.animals.length - 1) / 2));
      const round = herd.ring + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * h.flank / wide;
      const off = herd.hold + (a.back > 0 || this.faces(a, px, pz, h.cone) ? h.faced : 0);
      tx = px + Math.sin(round) * off; tz = pz + Math.cos(round) * off;
      const gap = Math.hypot(tx - a.x, tz - a.z);
      want = gap < 1.5 ? 0 : Math.min(h.rush * 0.75, 0.5 + gap * 0.5);
      graze = 0.25;
    } else if (k.warren) {
      // Straight for its burrow, and down it.
      [tx, , tz] = herd.holes[a.hole];
      if (Math.hypot(tx - a.x, tz - a.z) < Math.max(0.5, a.m.speed * dt)) { this.goUnder(herd, a); return; }
      want = herdSpeed;
    } else {
      // Keep up with the herd, catching up on its place in it, aiming a little ahead.
      tx += herd.away[0] * 10; tz += herd.away[1] * 10;
      const behind = (tx - a.x) * herd.away[0] + (tz - a.z) * herd.away[1] - 10;
      want = Math.max(0, herdSpeed + Math.max(-2, Math.min(3, behind * 0.4)));
    }

    if (a.bleed || a.lame) want = Math.min(want, k.bolt * vigour(a, k));
    // A bear or moose coming for you comes up or down any slope, and so does a pack hunting you.
    if (mode === 'charge' || mode === 'maul' || mode === 'stalk') climber = true;
    const rushing = mode === 'charge' || (mode === 'stalk' && herd.rusher === a);

    // Turn towards where it's going, round any trunk, water or drop in the way;
    // then go, slower while still turning, and slower uphill.
    const dx = tx - a.x, dz = tz - a.z, moving = want > 0.1 && Math.hypot(dx, dz) > 0.5;
    if (moving) {
      const ahead = Math.max(1.5, a.m.speed * 0.7);
      const clear = (h: number) => {
        const x = a.x + Math.sin(h) * ahead, z = a.z + Math.cos(h) * ahead;
        return !this.blocked(x, z, a.body) && !this.blocked(a.x + Math.sin(h) * 0.7, a.z + Math.cos(h) * 0.7, a.body * 0.8)
          && this.footing(x, z, m, climber);
      };
      let goal = Math.atan2(dx, dz);
      // Which side to try first: the way it's already turning.
      const side = wrap(goal - a.heading) >= 0 ? 1 : -1;
      for (const swerve of [0, 0.4, 0.8, 1.2, 1.7, 2.3]) {
        const h = [goal + side * swerve, goal - side * swerve].find(clear);
        if (h !== undefined) { goal = h; break; }
      }
      const hurried = mode === 'flee' || rushing;
      const turn = wrap(goal - a.heading), most = (hurried ? 6 : 1.6) * dt;
      a.heading = wrap(a.heading + Math.max(-most, Math.min(most, turn)));
      want *= Math.max(0.2, Math.cos(Math.min(Math.PI / 2, Math.abs(turn))));
      const up = this.grade(a.x, a.z, Math.sin(a.heading), Math.cos(a.heading), m, vs);
      // (Fleeing, a slope slows them no more than it does you.)
      if (up > 0) want *= Math.max(0.35, 1 - up * (climber ? 0.5 : hurried ? 0.9 : 1.5));
    } else want = 0;
    a.m.speed += (want - a.m.speed) * ease(short < 6 ? 8 : mode === 'flee' || rushing ? 3 : 2);
    const fx = Math.sin(a.heading), fz = Math.cos(a.heading);
    // Into a trunk: it slips round it, or failing that stops (though one that
    // woke up on a trunk may step off). Bolting, water and drops don't stop it
    // (it's steering round them); grazing, they do.
    const stuck = this.blocked(a.x, a.z, a.body * 0.7), step = a.m.speed * dt;
    let moved = false;
    for (const slip of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
      const h = a.heading + slip, nx = a.x + Math.sin(h) * step * Math.cos(slip), nz = a.z + Math.cos(h) * step * Math.cos(slip);
      if (!stuck && this.blocked(nx, nz, a.body * 0.7)) continue;
      if (mode !== 'flee' && !this.footing(nx, nz, m, climber)) break;
      a.x = nx; a.z = nz; moved = true;
      if (slip) a.heading = wrap(a.heading + slip * Math.min(1, dt * 4));
      break;
    }
    if (!moved) a.m.speed *= 0.5;
    a.y = this.standAt(a.x, a.z, m, vs);
    // Its body follows the lie of the ground, nose up a rise, a little across a slope.
    const along = this.grade(a.x, a.z, fx, fz, m, vs), across = this.grade(a.x, a.z, fz, -fx, m, vs);
    a.pitch += (-Math.atan(along) * 0.85 - a.pitch) * ease(6);
    a.roll += (Math.atan(across) * 0.4 - a.roll) * ease(6);

    // Where it looks: at you if wary or stalking you, about if grazing, ahead
    // if running. A bear or moose warning you swings its head.
    const facing = mode === 'wary' || mode === 'warn' || (mode === 'stalk' && !rushing);
    if (facing) {
      const ox = px - a.x, oz = pz - a.z;
      lookAt = wrap(Math.atan2(ox * Math.cos(a.heading) - oz * Math.sin(a.heading), ox * Math.sin(a.heading) + oz * Math.cos(a.heading)));
      if (mode === 'warn') lookAt += Math.sin(a.m.time * 2.6) * 0.35;
    }
    if (howl || (a.m.speed > 0.3 && !(facing && herd.circling))) lookAt = 0; // (circling you, they keep their eyes on you as they go)
    watch(a.m, lookAt, dt);
    if (facing) a.heading = wrap(a.heading + a.m.turn * dt); // turning on the spot to face you
    a.m.graze += (graze - a.m.graze) * ease(1.5);
    a.m.alert += (alert - a.m.alert) * ease(4);
    a.m.rest += (rest - a.m.rest) * ease(rest ? 0.8 : 3); // slow to lie down, quick to get up
    a.m.howl += (howl - a.m.howl) * ease(2.5);
    a.m.rear += (rear - a.m.rear) * ease(rear ? 2 : 4);
    advance(a.m, a.rig, dt);
  }
}

// The share of its pace a wounded animal can still manage.
const vigour = (a: Animal, k: HerdKind) => (0.5 + 0.5 * a.health / k.health) * (a.lame ? 0.55 : 1);

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const norm = ([x, z]: [number, number]): [number, number] => { const d = Math.hypot(x, z) || 1; return [x / d, z / d]; };
