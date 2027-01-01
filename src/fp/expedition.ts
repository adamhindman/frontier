// The survival simulation: clock, stats, weather, campfires and timed actions.
// Runs the shared rules in playerStats.ts and survival.ts on a slower clock. No
// DOM or Three.js, so it can be tested headlessly.

import { BIOMES, type Biome } from '../biomes';
import { afterSnacks, afterSteak, hungerStage, snacksAtOnce, STEAK_HOURS, Stomach, type StomachNoise } from '../hunger';
import {
  createStats, updateStats, fireWarmth, isDaylight, rainChill, WET_PENALTY_ICY, WET_PENALTY_SOAKED, SECONDS_PER_DAY as RULES_SECONDS_PER_DAY, type PlayerStats,
} from '../playerStats';
import {
  CAMPFIRE_BASE_DAYS, campfireBuildDays, campfireBurnHours, createRestAction, getTravel, isBedtime, restUntilDawnDays,
  FREEZING_WARMTH_THRESHOLD, timberMult, TREELINE_ELEV,
} from '../survival';
import { computeAmbientTemp } from '../worldQueries';
import { createWeatherSystem, dayOfYear, getWeatherEffects, isWinter, resolveWeatherForTemp, seasonTemp, type WeatherEvent, type WeatherType } from '../weather';
import { COIL_RECHARGE, CUFF_MENDS, isArtifact } from './artifacts';
import { isUnder, layoutOf, LEAN_TO_DAYS, PITCH_DAYS, shelterOf, windIn, type LeanTo, type Pitched, type Shelter, type Side } from './campShelter';
import { doneness, freePlace, STONE_LEFT, type Doneness, type Steak } from './cooking';
import type { ProjectId, Workshop } from './crafting';
import { FISH_PACE, type Landed } from './fishing';
import { BERRIES_AT, Foliage, type FoliageSave } from './foliage';
import { hindrance, MENDS, MENDS_ABED, type Injury } from './footing';
import { HARVEST, type Carcass } from './harvest';
import { ITEMS } from './inventory';
import type { Raider } from './herds';
import { FIRE_GUARDS, RACK_HOLDS, RACK_TIMBER, RACK_TREES, RACK_WORK_DAYS, raidChance, rackState, SMOKE_DAYS, smeltFrom, type Rack } from './smoking';
import { dawnsBy } from './spoilage';
import { afterNight, TRAP_SMELT, TRAP_WORK_DAYS, TRAPS_CARRIED, TRAPS_LEFT, TRAPS_SEEN, TRAPS_SET, type Trap } from './traps';
import { freezes, frozenOver, SnowCover, type SnowSave } from './snowfall';
import { flawedAt, isOpen, soundIce, stillOpen, thinnessAt, type Hole } from './thinIce';
import { METRES_PER_TILE, type Terrain, type TerrainSample } from './terrain';

// Real seconds per game day. playerStats.ts counts 120; on foot that would put
// several sunsets into one short walk.
export const SECONDS_PER_DAY = 600;

// The shared rest rule sleeps a night away in about two real seconds. Stretch
// that so the sky turning overhead is worth watching.
const REST_PACE = 0.35;
// Building a canoe is a day's work, but you watch it go by like a rest.
const CANOE_SECONDS = 10; // real seconds for a whole canoe
const CANOE_ENERGY = 40;  // a whole canoe's work takes this much out of you, like walking half a day
const RACK_SECONDS = 4;   // and a smoking rack
const RACK_ENERGY = 10;
const TRAP_SECONDS = 3;   // and a rabbit trap
const TRAP_ENERGY = 4;
const LEAN_TO_SECONDS = 2.5; // and a lean-to, for each hour it takes
const LEAN_TO_ENERGY = 5;    // likewise
const PITCH_SECONDS = 3;     // and to pitch a tent
const DOZED_OFF = 0.5 / 24;// days into a rest by which your eyes are shut
const WAKING = 0.005;       // and days after one that they're still opening
const RACK_REACH = 0.7;   // tiles: near enough to a rack to go on building it
const RACKS_WATCHED = 150; // tiles, 900 m: this near one, any bear that comes to it is really there (LIVE in herds.ts)
const HARVEST_ENERGY = 5; // and harvesting an animal, this much for each hour it takes
export const CRAFT_PACE = 4; // how many times faster the day goes by while you sit making something
const FISH_FROM = 0.6;    // metres of water you can still stand and fish from
const TOO_TIRED = 10;    // energy below which you can't work

const TIME_TO_ACT = 3;   // game hours, 75 real seconds: enough to find wood and light a fire, which takes 40 seconds at worst
const TIME_BY_FIRE = 3;  // and by it, in which you'd be over the worst: it takes 2 to dry out, soaked
const REPRIEVE = { health: 75, warmth: 75 };
const FIRE_WARMTH_RADIUS = 1.25; // tiles
const FIRE_NOT_ENOUGH = 'On a night like this a fire isn’t enough without furs to wear or sleep in.';
export const RUN_SPEED  = 1.9;
const RUN_ENERGY = 2.2;          // energy cost per tile, relative to walking
const CANOE_REACH = 0.9;         // tiles: near enough to a canoe to work on it or pick it up
export const CANOE_WORK_DAYS = 8 / 24;  // a day's work, from felling to launch
const CANOE_TIMBER = 3;          // biome timber needed to build one, when trees can't be counted
export const CANOE_TREES = 3;    // or trees within reach (treesNear) to fell for one

// What being swept under costs you. By itself it never takes you below `least`.
const SWEPT = { health: { loss: 25, least: 25 }, warmth: { loss: 25, least: 45 }, hours: 1.5 };
const OVER_BOOTS = 0.35; // metres of water that soaks you in winter; less only wets your feet
// And being mauled by a bear, or trampled by a moose, and left lying: it never kills you outright, but
// you come round badly hurt.
export const MAULED = { health: { loss: 85, least: 10 }, warmth: { loss: 15, least: 50 }, hours: 1 };
export const WOLF_BITE = 12; // health one wolf's bite takes
// Knocked out by a tumble down a slope (footing.ts says what it takes off your health, which can kill you).
const FALLEN = { warmth: { loss: 15, least: 50 }, hours: 1 };
const LIMPING = { slower: 0.15, onSlopes: 0.2, run: 0.5 }; // shares of your pace a bad ankle takes, and of a run's extra pace it takes in a splint
const lose = (value: number, { loss, least }: { loss: number; least: number }) => Math.max(Math.min(value, least), value - loss);

// Your pace wading or swimming, as a share of walking on open ground:
// ankle-deep water barely slows you, and from the waist up it's a third. What a
// river really costs you is getting soaked (see wetPenalty in playerStats.ts).
export function wadingPace(depth: number): number {
  return Math.max(1 / 3, Math.min(0.85, 0.95 - depth * 0.75));
}

export interface Campfire {
  x: number; y: number;      // tiles
  litDays: number | null;    // game days since lit; null while being built
  burnDays: number;
  on?: Ashes;                // while being built, the old fire it's built on, back if you stop
  turned?: number;           // which way from the middle its flat stone lies, in radians from east to south
  steaks?: Steak[];          // cooking on the stone
  layout?: CampLayout;       // how camp was last laid out round it, to put it back the same way
  leanTo?: LeanTo;           // built beside it (campShelter.ts), begun or finished
}

// What's left of a campfire put out or burned out: cold, charred wood, and any
// lean-to beside it, which stands as long as that does. In tiles.
export interface Ashes { x: number; y: number; turned?: number; leanTo?: LeanTo }
const MOST_ASHES = 5;        // the oldest are forgotten after this many
const RELIGHT = 0.5;         // tiles, 3 m: a new fire this near where an old one burned is built in its place

// Where your bedroll, pack and seat are laid out, in tiles. heading is the way
// the bed's head end points, as the player's yaw. See campSite.ts.
export interface CampLayout {
  x: number; y: number; heading: number; packX: number; packY: number; packFacing: number;
  seat?: CampSeat; // absent in saves from before there were seats, or if there was no room
}
// Somewhere to sit and work. facing is your yaw when you sit on it.
export interface CampSeat { x: number; y: number; facing: number; kind: 'log' | 'stone' }
export interface Camp extends CampLayout {
  fire: { x: number; y: number } | null; // the fire it was made with, lit or not
  made: boolean;                         // false while you're still at it
  tent?: Pitched;                        // your tent, over the bed. It's packed up with the rest
}
const CAMP_RADIUS = 10 / 6;  // tiles from your bed: in camp
const CAMP_LEFT = 50 / 6;   // tiles from your bed: beyond it, you've packed up and gone
const CAMP_BY_FIRE = 1;      // tiles: this near a lit fire, you camp by it rather than build another. The bed is up to 3 m beyond it, and must be within CAMP_RADIUS

// A canoe on land: pulled up on a bank, set down, or still being built.
export interface Canoe {
  x: number; y: number;      // tiles
  heading: number;           // radians, as the player's yaw: the way its bow points
  built: number;             // share of the work done, 0 to 1
}

export interface ExpeditionSave {
  weatherSeed: number;
  stats: PlayerStats;
  fires: Campfire[];
  ashes?: Ashes[];           // absent in saves from before fires could be put out
  canoes?: Canoe[];
  racks?: Rack[];            // absent in saves from before there were smoking racks
  traps?: Trap[];            // and from before there were traps
  trapWork?: number;
  landed?: Landed[];         // and from before fish you caught lay on the bank
  camp?: Camp | null;        // absent in saves from before there were camps
  snow?: SnowSave;           // absent in saves from before snow lay in winter
  foliage?: FoliageSave;     // and from before the leaves turned
  picked?: Record<string, number>; // and from before you could pick mushrooms
  injury?: Injury | null;    // and from before you could fall
  holes?: Hole[];            // and from before you could go through the ice
}

interface Taken { raw: number[]; cooked: number }

const REGROW_DAYS = 10; // before mushrooms come up again where you picked them

// What the canoe key would do here.
export type CanoeOption = 'build' | 'resume' | 'carry' | 'set_down' | 'paddling';

export class Expedition {
  readonly stats: PlayerStats;
  readonly weatherSeed: number;
  readonly snow: SnowCover;
  readonly foliage: Foliage;
  fires: Campfire[];
  ashes: Ashes[];
  camp: Camp | null;         // one at a time: you have one pack
  canoes: Canoe[];          // on land; the one carried or paddled is stats.canoes
  racks: Rack[];            // for smoking meat (smoking.ts)
  traps: Trap[];            // for rabbits (traps.ts), where you've set them
  landed: Landed[];         // fish lying on the bank where you caught them (fishing.ts)
  injury: Injury | null;    // from a bad tumble (footing.ts), one at a time
  holes: Hole[];            // where you've gone through the ice (thinIce.ts), till they freeze over
  iceOverride: number | null = null; // cm of sound ice, for testing
  private trapWork: { built: number }; // the one you're making: there's nothing to see of it till it's in your pack
  private dawns: number;    // as of the last step (dawnsBy)
  private woke = -Infinity; // when you last finished a rest, in days
  private picked: Record<string, number>; // the day you picked each patch of mushrooms, by its tile, and each berry bush
  weatherOverride: WeatherEvent | null = null;

  private weatherSystem: ReturnType<typeof createWeatherSystem>;
  private actionOrigin = { x: 0, y: 0 };
  private building: { built: number } | null = null;
  private harvesting: Carcass | null = null;
  private making: { id: ProjectId; workshop: Workshop } | null = null;
  private stomach: Stomach;

  // Trees standing within reach of (x, y), for building a canoe. Set by the
  // game; without it, or when it returns null, the biome's timber decides.
  treesNear: ((x: number, y: number) => number | null) | null = null;
  // Whether a bear, or wolves, live near enough to smell something from `reach` metres. Without it, none do.
  raidersAbout: ((who: Raider, at: { x: number; y: number }, reach: number) => boolean) | null = null;
  // Whether rabbits feed at a spot. Without it, they do nowhere.
  rabbitsFeed: ((x: number, y: number) => boolean) | null = null;
  // Whether you stand on stonework here, such as a ford, dry above any water.
  dryFooting: ((x: number, y: number) => boolean) | null = null;
  // Whether the Water Striders are holding you up (striders.ts), when it's all open going.
  skimming: (() => boolean) | null = null;

  // How much warmer your clothes make the air feel, in °F, and your bedding too
  // if you're asleep in camp, being as wet as `wet` (playerStats.ts). Set by the game, which has your pack.
  insulation: ((sleepingInCamp: boolean, wet: number) => number) | null = null;
  // How much of the rain and snow is kept off you where you are, or off another
  // spot, by trees or a roof, from 0 to 1. Without it, none is.
  rainCover: ((at?: { x: number; y: number }) => number) | null = null;
  // How worn your tent is, from 0 to 1. Without it, not at all.
  tentWear: (() => number) | null = null;
  // Whether somebody else's fire, in a village or homestead, burns within `reach` tiles of a spot.
  hearthNear: ((x: number, y: number, reach: number) => boolean) | null = null;

  // Called when you've finished making something, or run out of what it's made of.
  onWorkStopped: ((id: ProjectId, why: 'done' | 'short') => void) | null = null;
  // Called when your stomach makes itself heard.
  onStomach: ((noise: StomachNoise) => void) | null = null;
  // Called when you've made a trap, to put in your pack.
  onTrapMade: (() => void) | null = null;
  // Called when an animal has been harvested.
  onHarvested: ((carcass: Carcass) => void) | null = null;
  // Called when you take up what was cooking, because its fire is out or
  // you've left it. Burnt steaks are left behind. raw is the day you got each piece.
  onStoneCleared: ((left: Taken & { fish: Taken }) => void) | null = null;

  constructor(private terrain: Terrain, save?: ExpeditionSave) {
    // Only the fields stats have now: saves from older builds carry extra ones.
    const fresh = createStats(), saved = (save?.stats ?? {}) as unknown as Record<string, unknown>;
    for (const key of Object.keys(fresh) as (keyof PlayerStats)[]) {
      if (key in saved) (fresh as unknown as Record<string, unknown>)[key] = saved[key];
    }
    this.stats = { ...fresh, activeAction: null };
    // The Night Lenses were once boots, and the Landmark Gem a needle, then a lodestone. Anything else unknown is from older still.
    const renamed: Record<string, string> = { night_boots: 'night_lenses', homing_needle: 'landmark_gem', aurenni_lodestone: 'landmark_gem' };
    this.stats.artifacts = [...new Set(this.stats.artifacts.map(id => renamed[id] ?? id))].filter(isArtifact);
    this.stomach = new Stomach(this.stats.hunger);
    this.fires = (save?.fires ?? []).filter(f => f.litDays !== null);
    this.ashes = (save?.ashes ?? []).slice(-MOST_ASHES);
    this.camp = save?.camp ?? null;
    if (this.camp?.tent && this.camp.tent.built < 1) delete this.camp.tent; // saved while it was going up
    this.canoes = save?.canoes ?? [];
    this.racks = save?.racks ?? [];
    this.traps = save?.traps ?? [];
    this.landed = save?.landed ?? [];
    this.injury = save?.injury ?? null;
    this.holes = save?.holes ?? [];
    this.trapWork = { built: save?.trapWork ?? 0 };
    this.dawns = dawnsBy(this.stats.daysTraveled);
    this.picked = { ...save?.picked };
    this.stats.canoes = Math.min(1, this.stats.canoes);
    this.snow = new SnowCover(save?.snow);
    this.foliage = new Foliage(save?.foliage, this.snow.lying);
    this.weatherSeed = save?.weatherSeed ?? Math.floor(Math.random() * 0x100000000);
    this.weatherSystem = createWeatherSystem(this.weatherSeed);
  }

  toSave(): ExpeditionSave {
    return {
      weatherSeed: this.weatherSeed,
      stats: { ...this.stats, activeAction: null },
      fires: this.fires.filter(f => f.litDays !== null),
      ashes: this.ashes,
      canoes: this.canoes,
      racks: this.racks,
      traps: this.traps,
      trapWork: this.trapWork.built,
      landed: this.landed,
      injury: this.injury,
      holes: stillOpen(this.holes, this.stats.daysTraveled),
      camp: this.camp?.made ? this.camp : null,
      snow: this.snow.toSave(),
      foliage: this.foliage.toSave(),
      picked: Object.fromEntries(Object.entries(this.picked).filter(([tile]) => this.isPicked(tile))),
    };
  }

  get hour() { return (this.stats.daysTraveled % 1) * 24; }
  set hour(h: number) { this.stats.daysTraveled = Math.floor(this.stats.daysTraveled) + Math.min(h, 23.99) / 24; }
  get dead() { return this.stats.health <= 0; }
  get action() { return this.stats.activeAction; }
  get hasCanoe() { return this.stats.canoes > 0; }

  // The ground as it is now: while the lakes are frozen, their ice is dry ground at the water's level.
  ground(x: number, y: number): TerrainSample {
    const s = this.terrain.sample(x, y);
    return this.snow.lying && !this.inHole(x, y) ? frozenOver(this.terrain, s) : s;
  }

  // Whether there's ice at a spot, over what's a lake the rest of the year.
  isIce(x: number, y: number): boolean {
    return this.snow.lying && !this.inHole(x, y) && freezes(this.terrain, this.terrain.sample(x, y));
  }

  // Whether a spot is in a hole in the ice, that you or its broken edge fell through.
  inHole(x: number, y: number): boolean {
    return this.snow.lying && this.holes.some(h => Math.hypot(h.x - x, h.y - y) < h.r && isOpen(h, this.stats.daysTraveled));
  }
  breakIce(x: number, y: number, r: number) {
    const day = this.stats.daysTraveled;
    this.holes = [...stillOpen(this.holes, day), { x, y, r, day }];
  }

  // How thick the ice is, in cm: where it's sound, and at a spot, wherever there's any.
  get soundIce(): number { return this.iceOverride ?? soundIce(this.stats.daysTraveled, this.snow.since); }
  iceThickness(x: number, y: number): number {
    return this.soundIce * (1 - thinnessAt(this.terrain.sample(x, y), x, y));
  }
  // And as good as how thick, for any weak spot there that doesn't show.
  iceFlawed(x: number, y: number): number {
    return flawedAt(x, y, this.stats.daysTraveled, thinnessAt(this.terrain.sample(x, y), x, y));
  }

  conditions(x: number, y: number) {
    let sample = this.ground(x, y);
    const open = this.isIce(x, y) || (sample.wet > 0 && !!this.skimming?.()); // open going, whatever the shore's like
    // On stones over water, you go as on the land around.
    if (sample.wet > 0 && this.dryFooting?.(x, y)) sample = { ...sample, wet: -0.01, elev: Math.max(sample.elev, 0.28) };
    const biome = open ? 'plains' : this.terrain.biomeOf(sample);
    const tempF = computeAmbientTemp(biome, sample.elev, this.stats.daysTraveled % 1) + seasonTemp(this.stats.daysTraveled);
    const event = this.weatherOverride ?? this.weatherSystem.getCurrentEvent(this.stats.daysTraveled);
    const weather = resolveWeatherForTemp(event, tempF);
    return { sample, biome, tempF, weather, effects: getWeatherEffects(weather), byFire: this.isByFire(x, y) };
  }

  // The weather before this, as it would have felt at the given temperature.
  weatherBefore(tempF: number): WeatherEvent | null {
    const before = this.weatherOverride ? null : this.weatherSystem.getPrevious(this.stats.daysTraveled);
    return before && resolveWeatherForTemp(before, tempF);
  }

  /** The kind of weather at any time, even yet to come, whatever it would feel like. */
  weatherAt = (daysTraveled: number): WeatherType => (this.weatherOverride ?? this.weatherSystem.getCurrentEvent(daysTraveled)).type;

  // The next change of weather, as it would feel at the given temperature.
  forecast(tempF: number): WeatherEvent {
    return resolveWeatherForTemp(this.weatherSystem.getForecast(this.stats.daysTraveled, 1)[0], tempF);
  }

  // Whether a fire warms you there: yours, or a village's or homestead's.
  isByFire(x: number, y: number): boolean {
    return this.fires.some(f => f.litDays !== null && Math.hypot(f.x - x, f.y - y) <= FIRE_WARMTH_RADIUS)
      || !!this.hearthNear?.(x, y, FIRE_WARMTH_RADIUS);
  }

  // Speed multiplier for moving from (x, y); rise is the gradient ahead.
  travel(x: number, y: number, rise: number, wantsToRun: boolean) {
    const { sample, biome, effects } = this.conditions(x, y);
    // Uphill is slow going. Gentle descents carry you along a little. Steep
    // ones slow you only somewhat: how fast you dare take them is up to you
    // (footing.ts). The slope of a river's bed doesn't matter.
    const slopeMult = sample.wet > 0 ? 1 : rise >= 0
      ? Math.max(0.15, 1 - rise * 0.9)
      : Math.max(0.6, 1 + 0.15 * Math.min(1, -rise / 0.25) - Math.max(0, -rise - 0.5) * 0.45);
    const t = getTravel(this.stats, biome, effects, { slopeMult });
    const lame = t.usingCanoe ? 0 : hindrance(this.injury, 'ankle');
    const running = wantsToRun && this.stats.energy > 0 && !t.inWater && lame < 1;
    let speed = t.speed * (running ? 1 + (RUN_SPEED - 1) * (lame ? LIMPING.run : 1) : 1)
      * (1 - lame * (LIMPING.slower + LIMPING.onSlopes * Math.min(1, Math.abs(sample.wet > 0 ? 0 : rise))));
    if (t.inWater && !t.usingCanoe) speed *= wadingPace(sample.waterLevel - sample.height) / BIOMES[biome].speedMultiplier;
    return { ...t, running, speed };
  }

  // ── Actions. Each returns a message to show, or null. ──

  // Why you can't rest or make camp here, or null if you can.
  restRefusal(x: number, y: number): string | null {
    return this.campBlocked(x, y, 'rest') ?? this.tooColdToSleep(x, y);
  }

  campRefusal(x: number, y: number): string | null {
    return this.campBlocked(x, y, 'camp')
      ?? (this.isInCamp(x, y) && this.fireToCampBy(x, y) ? 'Your camp is already made.' : null);
  }

  // The nearest lit fire close enough to make camp by, if any.
  fireToCampBy(x: number, y: number): Campfire | null {
    let found: Campfire | null = null, nearest = CAMP_BY_FIRE;
    for (const f of this.fires) {
      const d = Math.hypot(f.x - x, f.y - y);
      if (f.litDays !== null && d <= nearest) { found = f; nearest = d; }
    }
    return found;
  }

  // Whether there's wood here for a fire. Without it, you camp without one.
  hasFirewood(x: number, y: number): boolean {
    const { biome, weather } = this.conditions(x, y);
    return campfireBuildDays(biome, weather) !== null;
  }

  // Whether you're in your camp, so you'd rest in your bedroll.
  isInCamp(x: number, y: number): boolean {
    return !!this.camp?.made && Math.hypot(this.camp.x - x, this.camp.y - y) <= CAMP_RADIUS;
  }

  startRest(x: number, y: number): string | null {
    const refusal = this.restRefusal(x, y);
    if (refusal) return refusal;
    // In the evening or at night, sleep until morning. By day, take a two-hour break.
    const night = isBedtime(this.stats.daysTraveled);
    this.begin(x, y, createRestAction(night ? restUntilDawnDays(this.stats.daysTraveled) : 2 / 24, this.isInCamp(x, y) ? 'bedroll' : 'ground'));
    return null;
  }

  // A meal from your hosts in a village: you're full.
  beFed() { this.stats.hunger = 0; }

  // The cold remains of a fire near (fx, fy), where a new fire would be built
  // instead: the nearest within RELIGHT, if any.
  ashesNear(fx: number, fy: number): Ashes | null {
    let found: Ashes | null = null, nearest = RELIGHT;
    for (const a of this.ashes) {
      const d = Math.hypot(a.x - fx, a.y - fy);
      if (d <= nearest) { found = a; nearest = d; }
    }
    return found;
  }

  // Makes camp, with a fire if there's wood. (fx, fy) is where the fire goes,
  // or the old fire near it if there is one; (x, y) is where the player
  // stands. By a fire that's already lit, only the bed and pack are laid out.
  // Any camp you had is packed up first.
  startCamp(x: number, y: number, fx: number, fy: number, layout: CampLayout): string | null {
    const refusal = this.campRefusal(x, y);
    if (refusal) return refusal;
    const lit = this.fireToCampBy(x, y);
    if (lit) {
      if (lit.leanTo) layout = layoutOf(lit.leanTo);
      this.begin(x, y, { id: 'build_campfire', label: 'Making camp', durationDays: CAMPFIRE_BASE_DAYS, progressDays: 0 });
      this.camp = { ...layout, fire: { x: lit.x, y: lit.y }, made: false };
      lit.layout = layout;
      return null;
    }
    const { biome, weather } = this.conditions(x, y);
    const on = campfireBuildDays(biome, weather) === null ? null : this.ashesNear(fx, fy);
    if (on) ({ x: fx, y: fy } = on);
    if (on?.leanTo) layout = layoutOf(on.leanTo);
    const fireDays = campfireBuildDays(biome, weather, this.rainCover?.({ x: fx, y: fy }));
    if (fireDays !== null && this.terrain.sample(fx, fy).wet > 0) return `You can’t build a fire ${this.isIce(fx, fy) ? 'on the ice' : 'in the water'}.`;
    this.begin(x, y, { id: 'build_campfire', label: 'Making camp', durationDays: fireDays ?? CAMPFIRE_BASE_DAYS, progressDays: 0 });
    this.camp = { ...layout, fire: fireDays === null ? null : { x: fx, y: fy }, made: false };
    if (fireDays === null) return null;
    // Its flat stone is on your side, or where the old fire's was.
    const turned = on ? on.turned : Math.atan2(y - fy, x - fx);
    this.fires.push({ x: fx, y: fy, litDays: null, burnDays: campfireBurnHours(this.stats.daysTraveled) / 24, turned, layout, ...(on ? { on } : {}), ...(on?.leanTo && { leanTo: on.leanTo }) });
    if (on) this.ashes = this.ashes.filter(a => a !== on);
    return null;
  }

  // Whether you're in a camp whose fire has burned out, with no other to hand,
  // so you'd light it again rather than make camp afresh.
  canRelight(x: number, y: number): boolean {
    return this.isInCamp(x, y) && this.campFireOut() && !this.fireToCampBy(x, y);
  }

  // Lights your camp's fire again where it burned out. The bed, pack and seat
  // stay as they are, even if you stop.
  relight(x: number, y: number): string | null {
    const refusal = this.campRefusal(x, y);
    if (refusal) return refusal;
    const { camp } = this;
    if (!camp?.fire || !this.canRelight(x, y)) return 'There’s no fire here to light.';
    const { fire } = camp, layout = layoutOf(camp);
    // Wood from by the fire, or from where you are if it's just over the edge of the trees.
    const cover = this.rainCover?.(fire), there = this.conditions(fire.x, fire.y), here = this.conditions(x, y);
    const fireDays = campfireBuildDays(there.biome, there.weather, cover) ?? campfireBuildDays(here.biome, here.weather, cover);
    if (fireDays === null) return 'There’s nothing here to burn for a fire.';
    this.begin(x, y, { id: 'build_campfire', label: 'Lighting the fire', durationDays: fireDays, progressDays: 0 });
    const on = this.ashes.find(a => a.x === fire.x && a.y === fire.y);
    this.fires.push({ ...fire, litDays: null, burnDays: campfireBurnHours(this.stats.daysTraveled) / 24, turned: on?.turned, layout, ...(on ? { on } : {}), ...(on?.leanTo && { leanTo: on.leanTo }) });
    if (on) this.ashes = this.ashes.filter(a => a !== on);
    return null;
  }

  // Puts out a lit fire, leaving its ashes, and packs up the camp made round
  // it. False if it wasn't lit.
  douse(fire: Campfire): boolean {
    if (!this.goOut(fire)) return false;
    const own = this.camp?.fire;
    if (own && own.x === fire.x && own.y === fire.y) {
      if (!this.camp?.made) this.cancelAction(); // you were still laying it out
      this.camp = null;
    }
    return true;
  }

  // Whether your camp was made by a fire that has since gone out, leaving
  // the bed and pack. A camp made without a fire never had one to lose.
  campFireOut(): boolean {
    const own = this.camp?.made ? this.camp.fire : null;
    return !!own && !this.fires.some(f => f.litDays !== null && f.x === own.x && f.y === own.y);
  }

  // Rolls up the bed and shoulders the pack.
  packUp() {
    if (this.camp?.made) this.camp = null;
  }

  private goOut(fire: Campfire): boolean {
    if (fire.litDays === null || !this.fires.includes(fire)) return false;
    this.clearStone(fire);
    this.fires = this.fires.filter(f => f !== fire);
    this.ashes = [...this.ashes, { x: fire.x, y: fire.y, turned: fire.turned, ...(fire.leanTo && { leanTo: fire.leanTo }) }].slice(-MOST_ASHES);
    return true;
  }

  // ── Lean-tos and the tent (campShelter.ts) ──

  // Every lean-to there is, begun or finished, each with the fire or ashes it's by.
  get leanTos(): { ring: Campfire | Ashes; leanTo: LeanTo }[] {
    return [...this.fires, ...this.ashes].flatMap(ring => ring.leanTo ? [{ ring, leanTo: ring.leanTo }] : []);
  }

  // The finished shelter over a spot, if any.
  shelterAt(x: number, y: number): Shelter | null {
    const { camp } = this;
    if (camp?.tent && camp.tent.built >= 1 && isUnder(camp, camp.tent.open, x, y)) return shelterOf('tent', this.tentWear?.() ?? 0);
    return this.leanTos.some(({ leanTo: l }) => l.built >= 1 && isUnder(l, l.open, x, y)) ? shelterOf('leanTo') : null;
  }

  // Which side of your bed is open, if there's a finished shelter over it.
  get bedOpens(): Side | null {
    const { camp } = this, tent = camp?.tent;
    if (!camp?.made) return null;
    if (tent && tent.built >= 1) return tent.open;
    const own = this.campRing()?.leanTo;
    return own && own.built >= 1 ? own.open : null;
  }

  // The fire your camp was made by, or its ashes.
  private campRing(): Campfire | Ashes | null {
    const own = this.camp?.fire;
    return own ? [...this.fires, ...this.ashes].find(r => r.x === own.x && r.y === own.y) ?? null : null;
  }

  // The lean-to you've begun by this camp and not finished, if any.
  unfinishedLeanTo(x: number, y: number): LeanTo | null {
    const own = this.isInCamp(x, y) ? this.campRing()?.leanTo : null;
    return own && own.built < 1 ? own : null;
  }

  // How long one takes here, in days, or null where there's no wood.
  leanToDays(x: number, y: number): number | null {
    const by = this.camp?.fire ?? { x, y }, scarce = timberMult(this.conditions(by.x, by.y).biome) ?? timberMult(this.conditions(x, y).biome);
    return scarce === null ? null : LEAN_TO_DAYS * scarce;
  }

  // Why you can't build a lean-to here, or go on with one, or null.
  leanToRefusal(x: number, y: number): string | null {
    if (this.hasCanoe) return 'You need both hands for the canoe.';
    if (!this.isInCamp(x, y)) return 'Make camp first. A lean-to goes beside the fire.';
    if (this.camp?.tent) return 'Your tent is pitched here.';
    const ring = this.campRing();
    if (ring?.leanTo && ring.leanTo.built >= 1) return 'There’s a lean-to here already.';
    if (this.leanToDays(x, y) === null) return 'There’s no wood here for a lean-to.';
    if (!ring) return 'A lean-to goes beside a fire, and there isn’t one.';
    if (!isDaylight(this.stats.daysTraveled) && !this.stats.worklightOn && !this.isByFire(x, y)) return `It’s too dark to work. Light a fire${this.stats.worklightLantern > 0 ? ' or your lantern' : ''}.`;
    return this.unfitToWork(x, y);
  }

  // Builds one over your bed, which goes where `layout` says, or goes on with the one you've begun.
  startLeanTo(x: number, y: number, layout: CampLayout, open: Side): string | null {
    const refusal = this.leanToRefusal(x, y), ring = this.campRing(), days = this.leanToDays(x, y);
    if (refusal || !ring || days === null || !this.camp) return refusal;
    const leanTo = ring.leanTo ??= { ...layoutOf(layout), open, built: 0 };
    this.begin(x, y, { id: 'build_shelter', label: 'Building lean-to', durationDays: days, progressDays: leanTo.built * days });
    Object.assign(this.camp, layoutOf(leanTo));
    if ('burnDays' in ring) ring.layout = layoutOf(leanTo);
    this.building = leanTo;
    return null;
  }

  // Why you can't pitch your tent here, or null. The game sees to whether you have one.
  tentRefusal(x: number, y: number): string | null {
    if (this.hasCanoe) return 'You need both hands for the canoe.';
    if (!this.isInCamp(x, y)) return 'Make camp first. The tent goes over your bed.';
    if (this.camp?.tent) return 'Your tent is pitched already.';
    return this.campRing()?.leanTo ? 'There’s a lean-to here already.' : null;
  }

  pitchTent(x: number, y: number, layout: CampLayout, open: Side): string | null {
    const refusal = this.tentRefusal(x, y);
    if (refusal || !this.camp) return refusal;
    this.begin(x, y, { id: 'pitch_tent', label: 'Pitching tent', durationDays: PITCH_DAYS, progressDays: 0 });
    this.camp = { ...layoutOf(layout), fire: this.camp.fire, made: true, tent: { open, built: 0 } };
    const ring = this.campRing();
    if (ring && 'burnDays' in ring) ring.layout = layoutOf(layout);
    this.building = this.camp.tent!;
    return null;
  }

  // Lays out your bed in a lean-to without lighting its fire.
  campIn(x: number, y: number, ring: Campfire | Ashes): string | null {
    if (this.hasCanoe) return 'You need both hands for the canoe.';
    const refusal = this.campBlocked(x, y, 'camp');
    if (refusal || !ring.leanTo) return refusal;
    this.begin(x, y, { id: 'build_campfire', label: 'Making camp', durationDays: CAMPFIRE_BASE_DAYS, progressDays: 0 });
    this.camp = { ...layoutOf(ring.leanTo), fire: { x: ring.x, y: ring.y }, made: false };
    return null;
  }

  // How much of the rain and snow is kept off you at a spot, by whatever does it best.
  private keptOff(x: number, y: number): number { return Math.max(this.rainCover?.() ?? 0, this.shelterAt(x, y)?.keepsOff ?? 0); }

  // What you wear and sleep in, and any shelter over you, in °F warmer.
  private kept(x: number, y: number, asleep: boolean, wet: number): number {
    return (this.insulation?.(asleep && this.isInCamp(x, y), wet) ?? 0) + (this.shelterAt(x, y)?.warms ?? 0);
  }

  // ── Cooking ──

  cookRefusal(fire: Campfire): string | null {
    if (fire.litDays === null || !this.fires.includes(fire)) return 'There’s no fire here to cook on.';
    if (this.hasCanoe) return 'You need both hands for the canoe.';
    if (this.action) return 'Your hands are busy.';
    return freePlace(fire.steaks ?? []) === null ? 'There’s no more room on the stone.' : null;
  }

  // Lays a raw steak on a fire's stone, as near as there's room to the place wanted.
  // got is the day you got the meat, and fish whether it's a fish instead.
  cook(fire: Campfire, place = 0, got = this.stats.daysTraveled, fish = false): string | null {
    const refusal = this.cookRefusal(fire);
    if (refusal) return refusal;
    const steaks = fire.steaks ?? [];
    fire.steaks = [...steaks, { place: freePlace(steaks, place)!, days: 0, got, ...(fish ? { fish } : {}) }];
    return null;
  }

  // Takes a steak off the stone, and says how it was done. Raw, it stays there.
  // Null if it's already gone: it's still drawn until the next frame.
  takeSteak(fire: Campfire, steak: Steak): Doneness | null {
    if (!fire.steaks?.includes(steak)) return null;
    const done = doneness(steak);
    if (done !== 'raw') fire.steaks = fire.steaks?.filter(s => s !== steak);
    return done;
  }

  private clearStone(fire: Campfire) {
    if (!fire.steaks?.length) return;
    const { steaks } = fire, those = (d: Doneness, fish: boolean) => steaks.filter(s => doneness(s) === d && !!s.fish === fish);
    const left = (fish: boolean) => ({ raw: those('raw', fish).map(s => s.got ?? this.stats.daysTraveled), cooked: those('cooked', fish).length });
    fire.steaks = [];
    this.onStoneCleared?.({ ...left(false), fish: left(true) });
  }

  // ── Fishing (fishing.ts) ──

  fishRefusal(x: number, y: number): string | null {
    const { wet, waterLevel, height } = this.ground(x, y), inWater = wet > 0 && !this.dryFooting?.(x, y);
    if (this.hasCanoe && !inWater) return 'You need both hands for the canoe.';
    if (this.action) return 'Your hands are busy.';
    return inWater && !this.hasCanoe && waterLevel - height > FISH_FROM ? 'You’re too deep in to fish. Do it from the bank.' : null;
  }

  // The line's out until you pull it in, walk off or paddle, and the clock runs FISH_PACE times faster. Nothing else comes of it here.
  startFishing(x: number, y: number): string | null {
    const refusal = this.fishRefusal(x, y);
    if (!refusal) this.begin(x, y, { id: 'fish', label: 'Fishing', durationDays: Infinity, progressDays: 0 });
    return refusal;
  }
  get isFishing() { return this.action?.id === 'fish'; }

  // Picks a fish up off the bank. False if it's already gone.
  takeLanded(fish: Landed): boolean {
    if (!this.landed.includes(fish)) return false;
    this.landed = this.landed.filter(f => f !== fish);
    return true;
  }

  // ── Eating ──

  eatRefusal(): string | null {
    if (this.action) return 'Your hands are busy.';
    return hungerStage(this.stats.hunger) === 'fed' ? 'You’re not hungry.' : null;
  }

  // Eats a cooked steak, or something else worth `hours`. The game takes it from your pack.
  eat(hours = STEAK_HOURS): string | null {
    const refusal = this.eatRefusal();
    if (!refusal) this.stats.hunger = afterSteak(this.stats.hunger, hours);
    return refusal;
  }

  // Eats mushrooms or berries, each worth so many hours, of those you have, and says how many. The game takes them from your pack.
  eatSnacks(have: number, each: number): number {
    if (this.eatRefusal()) return 0;
    const n = snacksAtOnce(this.stats.hunger, have, each);
    this.stats.hunger = afterSnacks(this.stats.hunger, n, each);
    return n;
  }

  // What's been picked, by where it grew (debris.ts), and whether it's yet to
  // grow back: mushrooms in days, but a bush fruits only once a year.
  pick(patch: string) { this.picked[patch] = this.stats.daysTraveled; }
  isPicked(patch: string): boolean {
    const day = this.picked[patch], today = this.stats.daysTraveled;
    if (day === undefined) return false;
    return patch.startsWith(BERRIES_AT) ? day >= today - dayOfYear(today) : today - day < REGROW_DAYS;
  }

  // Time passing at the fires and smoking racks, and for whatever you've hurt.
  private burn(days: number) {
    this.mend(days);
    for (const r of this.racks) if (r.hung.length) r.days = Math.min(SMOKE_DAYS, r.days + days);
    for (const f of this.fires) {
      if (f.litDays === null) continue;
      f.litDays += days;
      for (const s of f.steaks ?? []) s.days += days;
    }
  }

  // A river swept you under, and you come round on its bank some time later.
  sweepUnder() {
    this.cancelAction();
    for (const f of this.fires) this.clearStone(f);
    const { stats } = this, days = SWEPT.hours / 24, icy = isWinter(stats.daysTraveled);
    stats.health = lose(stats.health, SWEPT.health);
    stats.warmth = icy ? 0 : lose(stats.warmth, SWEPT.warmth);
    stats.wetPenalty = icy ? WET_PENALTY_ICY : WET_PENALTY_SOAKED;
    stats.daysTraveled += days;
    stats.hunger += SWEPT.hours;
    this.burn(days);
  }

  // A bear or moose knocked you down and mauled you, and you come round some time later.
  maul() {
    this.cancelAction();
    for (const f of this.fires) this.clearStone(f);
    const { stats } = this, days = MAULED.hours / 24;
    stats.health = lose(stats.health, MAULED.health);
    stats.warmth = lose(stats.warmth, MAULED.warmth);
    stats.daysTraveled += days;
    stats.hunger += MAULED.hours;
    this.burn(days);
  }

  // You hit the ground as you tumble down a slope. It may kill you, but only
  // once you've `landed`, never while you're still rolling, nor if you catch
  // hold and stop yourself. Returns the health
  // it took, which is less than `lost` if you hadn't that much to lose.
  thump(lost: number, landed: boolean): number {
    const { stats } = this, took = Math.min(lost, Math.max(0, stats.health - (landed ? 0 : 1)));
    stats.health -= took;
    return took;
  }

  // A bad tumble leaves you hurt: your wrist if you went headlong, or else your ankle.
  injure(headlong: boolean): Injury {
    return this.injury = { kind: headlong ? 'wrist' : 'ankle', left: MENDS, splinted: false };
  }

  // And out cold for a while, unless you stopped yourself.
  knockOut(headlong: boolean): Injury {
    this.cancelAction();
    const { stats } = this, days = FALLEN.hours / 24;
    for (const f of this.fires) this.clearStone(f);
    stats.warmth = lose(stats.warmth, FALLEN.warmth);
    stats.daysTraveled += days;
    stats.hunger += FALLEN.hours;
    this.burn(days);
    return this.injure(headlong);
  }

  private mend(days: number) {
    if (this.injury && (this.injury.left -= days * (this.stats.artifacts.includes('mending_cuff') ? CUFF_MENDS : 1)) <= 0) this.injury = null;
  }

  // Sets off the Shrieking Coil. Whether it went: it takes a day to gather itself again.
  soundCoil(): boolean {
    if (!this.stats.artifacts.includes('shrieking_coil') || !this.isCoilReady) return false;
    this.stats.coilReady = this.stats.daysTraveled + COIL_RECHARGE;
    return true;
  }
  get isCoilReady() { return this.stats.daysTraveled >= this.stats.coilReady; }

  // A wolf bit you. Unlike a bear's mauling, enough of these will kill you.
  bitten() {
    this.cancelAction();
    this.stats.health = Math.max(0, this.stats.health - WOLF_BITE);
  }

  // Surveying stops the clock.
  surveyRefusal(): string | null {
    return isDaylight(this.stats.daysTraveled) || this.stats.worklightOn ? null : 'It’s too dark to survey.';
  }

  startSurvey(x: number, y: number): string | null {
    const refusal = this.surveyRefusal();
    if (refusal) return refusal;
    this.begin(x, y, { id: 'survey', label: 'Surveying', durationDays: Infinity, progressDays: 0 });
    return null;
  }

  // ── Canoes ──

  // The nearest canoe on land within reach, if any.
  canoeNear(x: number, y: number): Canoe | null {
    let best: Canoe | null = null, bestD = CANOE_REACH;
    for (const c of this.canoes) {
      const d = Math.hypot(c.x - x, c.y - y);
      if (d <= bestD) { best = c; bestD = d; }
    }
    return best;
  }

  canoeOption(x: number, y: number): CanoeOption {
    if (this.hasCanoe) return this.ground(x, y).wet > 0 ? 'paddling' : 'set_down';
    const near = this.canoeNear(x, y);
    return !near ? 'build' : near.built < 1 ? 'resume' : 'carry';
  }

  canoeRefusal(x: number, y: number): string | null {
    const option = this.canoeOption(x, y);
    if (option === 'paddling') return 'Paddle ashore to get out.';
    if (option === 'carry' && this.inHole(x, y)) return 'Get out of the water first.';
    if (option === 'carry' || option === 'set_down') return null;
    return this.cantWorkWood(x, y) ?? (option === 'resume' ? null : this.cantBuild(x, y, 'canoe', CANOE_TREES, CANOE_TIMBER));
  }

  // Why you can't work on a canoe, a rack or a trap now, whether or not you've begun it.
  private cantWorkWood(x: number, y: number): string | null {
    if (!isDaylight(this.stats.daysTraveled) && !this.stats.worklightOn) return 'It’s too dark to work.';
    return this.unfitToWork(x, y);
  }

  // Why you can't begin one here.
  private cantBuild(x: number, y: number, what: string, trees: number, timber: number): string | null {
    const blocked = this.campBlocked(x, y, `build a ${what}`);
    if (blocked) return blocked;
    const counted = this.treesNear?.(x, y) ?? null;
    const enough = counted !== null ? counted >= trees : BIOMES[this.conditions(x, y).biome].baseResources.timber >= timber;
    return enough ? null : `There are no trees near enough to build a ${what}.`;
  }

  // Build, carry or set down a canoe. (x, y) is where the player stands, and
  // (fx, fy) just in front, where a canoe is set down; heading is the way its bow points.
  startCanoe(x: number, y: number, fx: number, fy: number, heading: number): string | null {
    const refusal = this.canoeRefusal(x, y);
    if (refusal) return refusal;
    const option = this.canoeOption(x, y);
    if (option === 'set_down') {
      this.cancelAction();
      this.stats.canoes = 0;
      this.canoes.push({ x: fx, y: fy, heading, built: 1 });
      return null;
    }
    const near = this.canoeNear(x, y);
    if (option === 'carry' && near) {
      this.cancelAction();
      this.canoes = this.canoes.filter(c => c !== near);
      this.stats.canoes = 1;
      return 'You shoulder the canoe. Walk into the water to launch it.';
    }
    const canoe = near ?? { x: fx, y: fy, heading, built: 0 };
    if (!near) this.canoes.push(canoe);
    this.begin(x, y, {
      id: 'build_canoe', label: 'Building canoe',
      durationDays: CANOE_WORK_DAYS, progressDays: canoe.built * CANOE_WORK_DAYS,
    });
    this.building = canoe;
    return null;
  }

  // Stepping into a finished canoe at the water's edge: it's yours to paddle.
  board(canoe: Canoe) {
    if (canoe.built < 1 || this.hasCanoe || !this.canoes.includes(canoe)) return;
    this.cancelAction();
    this.canoes = this.canoes.filter(c => c !== canoe);
    this.stats.canoes = 1;
  }

  // Paddling onto dry land: the canoe is pulled up where the water ends.
  beach(x: number, y: number, heading: number) {
    if (!this.hasCanoe) return;
    this.stats.canoes = 0;
    this.canoes.push({ x, y, heading, built: 1 });
  }

  // ── Smoking racks (smoking.ts) ──

  // The nearest rack you've begun and not finished, within reach.
  unfinishedRack(x: number, y: number): Rack | null {
    let best: Rack | null = null, bestD = RACK_REACH;
    for (const r of this.racks) {
      const d = Math.hypot(r.x - x, r.y - y);
      if (r.built < 1 && d <= bestD) { best = r; bestD = d; }
    }
    return best;
  }

  rackRefusal(x: number, y: number): string | null {
    if (this.hasCanoe) return 'You need both hands for the canoe.';
    const cant = this.cantWorkWood(x, y);
    if (cant || this.unfinishedRack(x, y)) return cant;
    if (this.isInCamp(x, y)) return 'There’s no room for a rack in camp. Build it a little way off.';
    return this.cantBuild(x, y, 'smoking rack', RACK_TREES, RACK_TIMBER);
  }

  // Builds a rack at (fx, fy), or goes on with one you've begun nearby.
  startRack(x: number, y: number, fx: number, fy: number, heading: number): string | null {
    const refusal = this.rackRefusal(x, y);
    if (refusal) return refusal;
    const begun = this.unfinishedRack(x, y), rack: Rack = begun ?? { x: fx, y: fy, heading, built: 0, hung: [], days: 0 };
    if (!begun) this.racks.push(rack);
    this.begin(x, y, { id: 'build_rack', label: 'Building smoking rack', durationDays: RACK_WORK_DAYS, progressDays: rack.built * RACK_WORK_DAYS });
    this.building = rack;
    return null;
  }

  hangRefusal(rack: Rack): string | null {
    if (rackState(rack) !== 'empty') return 'The rack isn’t empty.';
    if (this.hasCanoe) return 'You need both hands for the canoe.';
    return this.action ? 'Your hands are busy.' : null;
  }

  // Hangs raw meat and fish on an empty rack to smoke: the day you got each piece, RACK_HOLDS at most in all, the fish first.
  hang(rack: Rack, got: number[], fish: number[] = []): string | null {
    const refusal = this.hangRefusal(rack);
    if (refusal) return refusal;
    const fishes = fish.slice(0, RACK_HOLDS);
    rack.hung = [...got.slice(0, RACK_HOLDS - fishes.length), ...fishes];
    if (fishes.length) rack.fish = fishes.length; else delete rack.fish;
    rack.days = 0;
    delete rack.raided;
    return null;
  }

  // Takes down what's on a rack: smoked, or if it isn't done, still raw, with the day you got each piece.
  takeDown(rack: Rack): { smoked: number; raw: number[]; fish?: { smoked: number; raw: number[] } } {
    const { hung, fish = 0 } = rack, done = rackState(rack) === 'done';
    const down = (got: number[]) => done ? { smoked: got.length, raw: [] } : { smoked: 0, raw: got };
    rack.hung = [];
    rack.days = 0;
    delete rack.fish;
    return { ...down(hung.slice(0, hung.length - fish)), ...(fish ? { fish: down(hung.slice(-fish)) } : {}) };
  }

  // A bear or wolves have eaten everything on it.
  raid(rack: Rack, by: Raider) {
    rack.hung = [];
    rack.days = 0;
    delete rack.fish;
    rack.raided = this.stats.daysTraveled;
    rack.raider = by;
  }

  // Whether a campfire burns near enough to a rack or a trap to keep bears and wolves off it. metresPerTile is the world's.
  isGuarded(at: { x: number; y: number }, metresPerTile = METRES_PER_TILE): boolean {
    return this.fires.some(f => f.litDays !== null && Math.hypot(f.x - at.x, f.y - at.y) * metresPerTile < FIRE_GUARDS);
  }

  // Bears and wolves finding racks while you're too far off for herds.ts to have any near them, or asleep.
  private leaveToRaiders(days: number, x: number, y: number, asleep: boolean) {
    const unwatched = (at: { x: number; y: number }) => asleep || Math.hypot(at.x - x, at.y - y) >= RACKS_WATCHED;
    for (const r of this.racks) {
      const by = r.hung.length && unwatched(r) ? this.finder(r, smeltFrom(r), days) : null;
      if (by) this.raid(r, by);
    }
    for (const t of this.traps) {
      const by = t.state === 'caught' && unwatched(t) ? this.finder(t, TRAP_SMELT, days) : null;
      if (by) this.raidTrap(t, by);
    }
  }

  // What finds meat that's smelt from `reach` metres, in so many days that you
  // don't see, if anything does. Bears are in their dens all winter.
  private finder(at: { x: number; y: number }, reach: number, days: number): Raider | null {
    if (this.isGuarded(at) || Math.random() >= raidChance(days)) return null;
    const bear = !isWinter(this.stats.daysTraveled) && !!this.raidersAbout?.('bear', at, reach), wolves = !!this.raidersAbout?.('wolves', at, reach);
    return bear && wolves ? (Math.random() < 0.5 ? 'bear' : 'wolves') : bear ? 'bear' : wolves ? 'wolves' : null;
  }

  // ── Rabbit traps (traps.ts) ──

  // How far along the trap you're making is, 0 to 1.
  get trapBegun() { return this.trapWork.built; }

  // Why you can't make a trap here, or null. carried is how many you have.
  trapRefusal(x: number, y: number, carried: number): string | null {
    if (carried >= TRAPS_CARRIED) return `You’re already carrying ${carried} traps. Set those before you make more.`;
    if (this.hasCanoe) return 'You need both hands for the canoe.';
    return this.cantWorkWood(x, y) ?? this.campBlocked(x, y, 'make a trap');
  }

  // Makes a trap, or goes on with one you'd begun.
  startTrap(x: number, y: number, carried: number): string | null {
    const refusal = this.trapRefusal(x, y, carried);
    if (refusal) return refusal;
    this.begin(x, y, { id: 'build_trap', label: 'Making a rabbit trap', durationDays: TRAP_WORK_DAYS, progressDays: this.trapWork.built * TRAP_WORK_DAYS });
    this.building = this.trapWork;
    return null;
  }

  // Why you can't set a trap at (x, y), or null.
  setRefusal(x: number, y: number): string | null {
    if (this.hasCanoe) return 'You need both hands for the canoe.';
    if (this.traps.filter(t => t.state === 'set').length >= TRAPS_SET) return `You have ${TRAPS_SET} traps set already.`;
    return this.rabbitsFeed?.(x, y) ? null : 'No rabbits feed here. Set it near their burrows.';
  }

  // Sets one. The game takes it from your pack.
  setTrap(x: number, y: number, heading: number): string | null {
    const refusal = this.setRefusal(x, y);
    if (refusal) return refusal;
    this.cancelAction();
    this.traps.push({ x, y, heading, state: 'set', due: false });
    return null;
  }

  // Takes up one that's still set, for the game to put back in your pack, or
  // says why not. carried is how many you have.
  takeUpTrap(trap: Trap, carried: number): string | null {
    if (this.hasCanoe) return 'You need both hands for the canoe.';
    if (this.action) return 'Your hands are busy.';
    if (carried >= TRAPS_CARRIED) return `You’re already carrying ${carried} traps.`;
    if (trap.state === 'set') this.traps = this.traps.filter(t => t !== trap);
    return null;
  }

  // A bear or wolves have got at the rabbit in one.
  raidTrap(trap: Trap, by: Raider) { if (trap.state === 'caught') Object.assign(trap, { state: 'raided', raider: by }); }

  // Each dawn, a trap that's set may have caught something, and one that was
  // already sprung is gone; but not while you'd see it happen.
  private tendTraps(x: number, y: number, eyesShut: boolean) {
    const dawns = dawnsBy(this.stats.daysTraveled);
    if (dawns > this.dawns) for (const t of this.traps) t.due = true;
    this.dawns = dawns;
    this.traps = this.traps.filter(t => {
      const away = Math.hypot(t.x - x, t.y - y);
      if (away > TRAPS_LEFT) return false;
      if (!t.due || (!eyesShut && away < TRAPS_SEEN)) return true;
      t.due = false;
      if (t.state !== 'set') return false;
      t.state = afterNight(Math.random());
      const by = t.state === 'caught' ? this.finder(t, TRAP_SMELT, 8 / 24) : null;
      if (by) this.raidTrap(t, by); // already, in the night
      return true;
    });
  }

  // ── Harvesting ──

  // Sets to work on an animal you've killed, or takes it up again.
  startHarvest(x: number, y: number, carcass: Carcass): string | null {
    if (this.harvesting === carcass) return null;
    const refusal = this.hasCanoe ? 'You need both hands for the canoe.' : this.unfitToWork(x, y);
    if (refusal) return refusal;
    const days = HARVEST[carcass.kind].hours / 24;
    this.begin(x, y, { id: 'harvest', label: 'Harvesting', durationDays: days, progressDays: carcass.harvested * days });
    this.harvesting = carcass;
    return null;
  }

  // ── Making things (crafting.ts) ──

  // Why you can't sit and work here, or null. Firelight or your lantern will do after dark.
  craftRefusal(x: number, y: number): string | null {
    if (this.hasCanoe) return 'You need both hands for the canoe.';
    const unfit = this.unfitToWork(x, y);
    if (unfit) return unfit;
    return isDaylight(this.stats.daysTraveled) || this.stats.worklightOn || this.isByFire(x, y) ? null
      : `It’s too dark to work. Light a fire${this.stats.worklightLantern > 0 ? ' or your lantern' : ''}.`;
  }

  // Begins making or mending something, or takes it up again. The clock runs CRAFT_PACE times faster until you stop.
  startCraft(x: number, y: number, id: ProjectId, workshop: Workshop): string | null {
    const refusal = this.craftRefusal(x, y), task = workshop.task(id);
    if (refusal) return refusal;
    if (!task) return 'It doesn’t need mending.';
    if (workshop.isShort(id)) return 'You don’t have the pelts for it.';
    this.begin(x, y, {
      id: 'craft', label: task.mending ? `Mending your ${ITEMS[id].name.toLowerCase()}` : ITEMS[id].name,
      durationDays: task.hours / 24, progressDays: workshop.progress(id).hours / 24,
    });
    this.making = { id, workshop };
    return null;
  }

  // What you're making now, if anything.
  get craft(): ProjectId | null { return this.making?.id ?? null; }

  cancelAction() {
    this.making = null; // the work done is kept as it's done
    const work = this.stats.activeAction;
    if (work?.id === 'harvest' && this.harvesting) this.harvesting.harvested = Math.min(1, work.progressDays / work.durationDays);
    this.harvesting = null;
    if (work && this.building) {
      this.building.built = Math.min(1, work.progressDays / work.durationDays);
    }
    this.building = null;
    this.stats.activeAction = null;
    for (const f of this.fires) if (f.litDays === null && f.on) this.ashes = [...this.ashes, f.on].slice(-MOST_ASHES);
    this.fires = this.fires.filter(f => f.litDays !== null);
    if (!this.camp?.made) this.camp = null;
    if (this.camp?.tent && this.camp.tent.built < 1) delete this.camp.tent; // half up, it comes down again
  }

  // Carried along in the canoe, by the current or its own way: you haven't
  // walked off, so what you're doing goes along with you.
  carried(dx: number, dy: number) {
    this.actionOrigin.x += dx;
    this.actionOrigin.y += dy;
  }

  private begin(x: number, y: number, action: NonNullable<PlayerStats['activeAction']>) {
    this.cancelAction();
    this.stats.activeAction = action;
    this.actionOrigin = { x, y };
  }

  private campBlocked(x: number, y: number, verb: string): string | null {
    const { sample } = this.conditions(x, y);
    if (sample.wet > 0) return `You can’t ${verb} in the water.`;
    if (this.isIce(x, y)) return `You can’t ${verb} on the ice.`; // it may thaw while you sleep
    if (sample.elev >= TREELINE_ELEV) return `You can’t ${verb} above the treeline.`;
    return null;
  }

  private unfitToWork(x: number, y: number): string | null {
    if (this.stats.energy < TOO_TIRED) return 'Too tired to work. Rest first.';
    if (this.stats.warmth < FREEZING_WARMTH_THRESHOLD && !this.isByFire(x, y)) return 'Too cold to work. Warm up by a fire first.';
    return null;
  }

  private tooColdToSleep(x: number, y: number): string | null {
    if (this.stats.warmth >= FREEZING_WARMTH_THRESHOLD) return null;
    if (!this.isByFire(x, y)) return 'Too cold to sleep. Build a fire first.';
    // Even by one, on the coldest nights. However wet you are, it'll dry you.
    const { tempF, weather } = this.conditions(x, y);
    const felt = tempF - rainChill(weather, this.keptOff(x, y)) + this.kept(x, y, true, 0);
    return fireWarmth(felt) < FREEZING_WARMTH_THRESHOLD ? `Too cold to sleep. ${FIRE_NOT_ENOUGH}` : null;
  }

  // ── Simulation step ──

  // What the weather is to you at a spot: how much of it is kept off, how warm it feels, and its wind.
  private exposure(at: { x: number; y: number }, { tempF, weather, effects }: ReturnType<Expedition['conditions']>, asleep: boolean) {
    const cover = this.keptOff(at.x, at.y);
    return {
      cover,
      felt: tempF - rainChill(weather, cover) + this.kept(at.x, at.y, asleep, this.stats.wetPenalty),
      effects: { ...effects, warmthDrainMult: windIn(effects.warmthDrainMult, this.shelterAt(at.x, at.y)) },
    };
  }

  // What the water you're standing in does to you: soaks you, or in winter, over your boots, freezes you.
  private waterAt(x: number, y: number, { waterLevel, height }: TerrainSample): true | 'icy' {
    return (isWinter(this.stats.daysTraveled) || this.inHole(x, y)) && waterLevel - height > OVER_BOOTS ? 'icy' : true;
  }

  // Whether you're as good as dead: going on as you are for as long as it takes
  // to light a fire, and then sitting by it, you'd die all the same. The game
  // isn't saved then (`persist` in main.ts), or loading it would only be to die
  // again.
  isPastSaving(x: number, y: number): boolean {
    const here = this.conditions(x, y), { inWater, usingCanoe, effectiveBiome } = this.travel(x, y, 0, false);
    const { cover, felt, effects } = this.exposure({ x, y }, here, this.action?.id === 'rest');
    const water = inWater && !usingCanoe && this.waterAt(x, y, here.sample);
    const stats = { ...this.stats, activeAction: null }, STEPS_PER_HOUR = 12;
    for (let i = 0; i < (TIME_TO_ACT + TIME_BY_FIRE) * STEPS_PER_HOUR && stats.health > 0; i++) {
      const lit = i >= TIME_TO_ACT * STEPS_PER_HOUR;
      updateStats(stats, RULES_SECONDS_PER_DAY / 24 / STEPS_PER_HOUR, 0, effectiveBiome, felt, lit || here.byFire ? 'campfire' : false, effects, false, here.weather, !lit && water, { cover, airF: here.tempF });
    }
    return stats.health <= 0;
  }

  // Gives you a fighting chance, in a game that was saved when you were past saving.
  reprieve() {
    const { stats } = this;
    stats.health = Math.max(stats.health, REPRIEVE.health);
    stats.warmth = Math.max(stats.warmth, REPRIEVE.warmth);
    stats.wetPenalty = 0;
  }

  // dt is real seconds. Returns messages to show.
  update(dt: number, x: number, y: number, tilesMoved: number, rise = 0, running = false): string[] {
    const { stats } = this;
    const messages: string[] = [];
    if (dt <= 0 || this.dead) return messages;

    // Walking off abandons whatever you were doing.
    if (stats.activeAction && Math.hypot(x - this.actionOrigin.x, y - this.actionOrigin.y) > 0.25) this.cancelAction();

    if (this.camp?.made && Math.hypot(this.camp.x - x, this.camp.y - y) > CAMP_LEFT) this.camp = null;
    for (const f of this.fires) if (Math.hypot(f.x - x, f.y - y) > STONE_LEFT) this.clearStone(f);

    if (stats.activeAction?.id === 'rest' && this.tooColdToSleep(x, y)) {
      this.cancelAction();
      messages.push(this.isByFire(x, y) ? `You wake up freezing. ${FIRE_NOT_ENOUGH}` : 'Too cold to sleep. You wake up freezing.');
    }
    const unfit = stats.activeAction?.id === 'build_canoe' || stats.activeAction?.id === 'build_rack' || stats.activeAction?.id === 'build_trap' || stats.activeAction?.id === 'harvest' ? this.unfitToWork(x, y) : null;
    if (unfit) {
      this.cancelAction();
      messages.push(unfit.replace(' to work.', ' to keep working.'));
    }
    const unlit = stats.activeAction?.id === 'craft' ? this.craftRefusal(x, y) : stats.activeAction?.id === 'build_shelter' ? this.leanToRefusal(x, y) : null;
    if (unlit) {
      this.cancelAction();
      messages.push(unlit.replace(' to work.', ' to keep working.'));
    }

    const here = this.conditions(x, y);
    this.snow.feel(stats.daysTraveled, here.weather);
    this.foliage.feel(stats.daysTraveled, here.weather);
    const { inWater, usingCanoe, effectiveBiome } = this.travel(x, y, rise, false);
    const biome = running
      ? { ...effectiveBiome, energyDrainPerTile: effectiveBiome.energyDrainPerTile * RUN_ENERGY }
      : effectiveBiome;

    const before = stats.activeAction;
    const startDays = stats.daysTraveled;
    // updateStats() converts real time using its own day length, except while
    // resting, when it sets its own pace, and building something or harvesting,
    // when the day speeds by. Making things hurries it by CRAFT_PACE.
    const harvest = before?.id === 'harvest' && this.harvesting ? HARVEST[this.harvesting.kind] : null;
    const ruleDelta = before?.id === 'rest' ? dt * REST_PACE
      : before?.id === 'build_canoe' ? dt * CANOE_WORK_DAYS * RULES_SECONDS_PER_DAY / CANOE_SECONDS
      : before?.id === 'build_rack' ? dt * RACK_WORK_DAYS * RULES_SECONDS_PER_DAY / RACK_SECONDS
      : before?.id === 'build_trap' ? dt * TRAP_WORK_DAYS * RULES_SECONDS_PER_DAY / TRAP_SECONDS
      : before?.id === 'build_shelter' ? dt / 24 * RULES_SECONDS_PER_DAY / LEAN_TO_SECONDS
      : before?.id === 'pitch_tent' ? dt * PITCH_DAYS * RULES_SECONDS_PER_DAY / PITCH_SECONDS
      : harvest ? dt * harvest.hours / 24 * RULES_SECONDS_PER_DAY / harvest.seconds
      : dt * (before?.id === 'craft' ? CRAFT_PACE : before?.id === 'fish' ? FISH_PACE : 1) * RULES_SECONDS_PER_DAY / SECONDS_PER_DAY;
    // Working at something, you're on your seat, which may be under a shelter though you stood outside it.
    const at = before?.id === 'craft' && this.camp?.seat || { x, y };
    const { cover, felt, effects } = this.exposure(at, here, before?.id === 'rest');
    updateStats(
      stats, ruleDelta, tilesMoved, biome, felt, here.byFire ? 'campfire' : false, effects, false, here.weather,
      inWater && !usingCanoe && this.waterAt(x, y, here.sample),
      { cover, airF: here.tempF },
    );

    const days = stats.daysTraveled - startDays;
    if (before?.id === 'build_canoe') stats.energy = Math.max(0, stats.energy - days / CANOE_WORK_DAYS * CANOE_ENERGY);
    if (before?.id === 'build_rack') stats.energy = Math.max(0, stats.energy - days / RACK_WORK_DAYS * RACK_ENERGY);
    if (before?.id === 'build_trap') stats.energy = Math.max(0, stats.energy - days / TRAP_WORK_DAYS * TRAP_ENERGY);
    if (before?.id === 'build_shelter') stats.energy = Math.max(0, stats.energy - days * 24 * LEAN_TO_ENERGY);
    if (harvest) stats.energy = Math.max(0, stats.energy - days * 24 * HARVEST_ENERGY);
    if (before?.id === 'craft' && this.making) {
      const { id, workshop } = this.making, stopped = workshop.work(id, days * 24);
      before.progressDays = workshop.progress(id).hours / 24;
      if (stopped) { this.cancelAction(); this.onWorkStopped?.(id, stopped); }
    }
    const noise = this.stomach.update(stats.hunger, days, dt, stats.activeAction?.id === 'rest');
    if (noise) this.onStomach?.(noise);
    this.burn(days);
    if (before?.id === 'rest' && this.isInCamp(x, y)) this.mend(days * (MENDS_ABED - 1));
    this.leaveToRaiders(days, x, y, before?.id === 'rest');
    if (before?.id === 'rest' && !stats.activeAction) this.woke = stats.daysTraveled;
    const eyesShut = before?.id === 'rest' ? before.progressDays > DOZED_OFF : stats.daysTraveled - this.woke < WAKING;
    this.tendTraps(x, y, eyesShut);
    // Fires burn out quietly, and the camp stays.
    for (const f of this.fires) if (f.litDays !== null && f.litDays >= f.burnDays) this.goOut(f);

    if (before && !stats.activeAction && !this.dead) {
      if (before.id === 'build_canoe' && this.building) {
        this.building.built = Math.min(1, before.progressDays / before.durationDays);
        messages.push(this.building.built >= 1
          ? 'The canoe is finished. Press B to carry it.'
          : 'It’s too dark to work. The canoe will wait for morning.');
        this.building = null;
      } else if (before.id === 'build_rack' && this.building) {
        this.building.built = Math.min(1, before.progressDays / before.durationDays);
        if (this.building.built < 1) messages.push('It’s too dark to work. The rack will wait for morning.');
        this.building = null;
      } else if ((before.id === 'build_shelter' || before.id === 'pitch_tent') && this.building) {
        this.building.built = 1;
        this.building = null;
      } else if (before.id === 'build_trap' && this.building) {
        if (before.progressDays >= before.durationDays) {
          this.trapWork.built = 0;
          this.onTrapMade?.();
          messages.push('The trap is finished. Press B to set it, where rabbits feed.');
        } else {
          this.trapWork.built = before.progressDays / before.durationDays;
          messages.push('It’s too dark to work. The trap will wait for morning.');
        }
        this.building = null;
      } else if (before.id === 'harvest' && this.harvesting) {
        const carcass = this.harvesting;
        this.harvesting = null;
        carcass.harvested = 1;
        this.onHarvested?.(carcass);
      } else if (before.id === 'build_campfire') {
        for (const f of this.fires) { f.litDays ??= 0; delete f.on; }
        if (this.camp) this.camp.made = true;
        if (!this.camp?.fire) messages.push('There’s nothing here to burn for a fire.');
      }
    }
    return messages;
  }
}
