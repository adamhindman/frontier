// The quest for the City ('capital' in ids and saves) in the first-person version: where the ruins are,
// which places the player knows about, and what naming them leads to. No DOM or
// Three.js.

import type { PlayerStats } from '../playerStats';
import { QuestManager, type Quest } from '../quests';
import {
  CAPITAL_REVEAL_RADIUS_TILES, CITY_NAME, RUINS_IN_CHAIN, bearingOf, milesBetween, planCapital, planOnward, planRuinsChain, randomRuinName, type Tile,
} from '../ruins';
import { formatApproxLocation, formatApproxLocationCompact } from '../worldQueries';
import { artifactsLeft, own, type ArtifactId } from './artifacts';
import { Scatter, clearing, describe, kindOf, randomFrom, type Landmark } from './landmarks';
import { isNatural, type NaturalStop } from './features';
import { GATE, GROUND, ruinKind, siteRandom, townFacing, type RuinKind } from './ruinKinds';
import { Roads, type Disc } from './roads';
import { currentAt } from './current';
import { GOOD_SCORE, hasCover, planRoute, sightline, type Route, type Stop } from './route';
import { METRES_PER_TILE, type Terrain } from './terrain';
import { Wonders, type Wonder, type WonderKind } from './wonders';

/** The colours pins take in turn: red, green, blue, purple. */
export const PIN_COLORS = ['#ff5544', '#4fe36b', '#4f9dff', '#b46bff'];

// A named place on the map.
export interface MapPin {
  id: string;
  tileX: number;
  tileY: number;
  name: string;
  color: string;
  fixed?: boolean;        // auto-placed, non-editable (settlements, villages)
  suggestName?: () => string; // if set, shows a "random name" button in the edit UI
  dayPlaced: number;      // game-days elapsed when the pin was created
  elevationFt: number;    // approximate feet above sea level
  biome: string;          // biome name at the tile
  distanceMiles: number;  // straight-line miles from the start tile
  bearing: string;        // 16-point compass from start, or 'at start'
  notes: string;          // user-editable freeform text
}

// Miles from start to ruins 0, then ruin to ruin, then on to the City: short
// enough to walk, long enough to need the directions.
export const RUINS_LEG_MILES   = [20, 50, 70, 100];
export const CAPITAL_LEG_MILES = 160;
// The second chapter, from the City to ruins 4, on through the rest, and to the
// next city: each leg a bit longer than its like in the first.
export const ONWARD_LEG_MILES = [55, 80, 110, 180];

/** Whether a place is a city: 'capital' is the City, 'capital_2' the next. */
export const isCity = (id: string) => id.startsWith('capital');
const NEXT_CITY = 'capital_2';

// The most carvings a ruins holds (every kind has room for this many, and an artifact: testCarvings).
// Where the way on has more stages, each carving gives a few in a row.
export const MOST_CARVINGS = 8;
const ROUTE_TRIALS = 25; // sites for the first ruins to try writing directions to
// Tiles: nothing a route uses is further than this from the straight line between its ends. Over 18 worlds
// the furthest was 360 (route.test.ts checks), so there's plenty to spare.
export const STRAYS = 1000;

/** Every route in a world, planned elsewhere, and the bridges they rely on. */
export interface Planned { routes: (Route | null)[]; bridges: string[] }

const FIND_RADIUS_TILES = 7;    // close enough to have found the ruins
const CAPITAL_FIND_TILES = 21;  // the City: just outside its walls

const CITY_QUEST = 'Reach the City';

// A pin plus how well the player knows it. Ruins start out only rumoured.
export interface Place extends MapPin {
  known: 'rumoured' | 'spotted' | 'found';
  label?: string;  // what you call it once you've seen it, if something about it stands out
}

// Stops you've come up to (seen: sketched on the map, the directions to them
// struck through) and touched (marked: filled in on the map), by id. emptied are the ruins you've had an artifact from.
export interface JourneySave { places: Place[]; quests: Quest[]; read?: string[]; stops?: { seen: string[]; marked: string[] }; muster?: Muster; emptied?: string[] }

/**
 * How far along the end of the first chapter is, once you've come to the City: you're to wait there for
 * the expedition, it has come, or you've reported to the Commodore. Only the last two are saved.
 */
export type Muster = 'waiting' | 'arrived' | 'reported';

// A stop on the way that you know of from the directions.
export interface KnownStop { id: string; name: string; words: string; x: number; y: number; reach: number; natural?: NaturalStop['natural']; wonder?: WonderKind; leg: number; stage: number }

// Directions to the next place. Title and wording use the names you've given.
// Directions from ruins are pieced together from carvings found there: `found`
// of `total`, with a gap in `text` for each one not yet read.
// `struck`: how many stages from the start are behind you: all those up to the
// furthest stop on your map, whether or not you came by the ones before it.
export interface Directions { title: string; text: string[]; isDone: boolean; struck: number; carvings?: { found: number; total: number; at: string } }

// What reaching a place on the quest comes to.
export interface Arrival { id: string; name: string; label?: string; isCapital: boolean }

// What reading a carving tells you.
export interface Reading {
  text: string;            // the stages of directions it gives
  first: boolean;          // the first read at these ruins: the next place is now known
  found: number; total: number;
  leadsTo: 'ruins' | 'capital' | 'capital_2';
  goal: string;            // the next place's name
}

// What the last to leave the City painted on its wall, put into words.
export interface Message { from: string; to: string; way: string[]; first: boolean }

// Shown in the directions for a carving not yet read.
export const UNREAD = '[Part of the inscription you haven’t found yet.]';

export class Journey {
  readonly capital: Tile;
  readonly places: Place[];
  readonly roads: Roads; // the old roads: round the ruins and landmarks, with one from each town's gate
  // Where each leg ends: ruins 0 to 3, the City, ruins 4 to 6, and the next city.
  readonly goals: { id: string; tile: Tile }[];
  private quests = new QuestManager({ onComplete: q => { this.completed = q; } });
  private completed: Quest | null = null;
  private planned: (Route | null)[] = []; // the routes planned so far, from the first leg on
  private awaiting: (() => void)[] = [];  // to call once they all are
  private read: Set<string>; // carvings read, as `${ruinsId}:${carving}`
  private seen: Set<string>;   // stops come up to
  private marked: Set<string>; // stops touched
  private emptied: Set<string>; // ruins you've taken the artifact from
  private stopNames = new Map<string, string>();
  private namesTaken: Set<string> | null = null; // the goals' names, and the stops' named so far
  private legsNamed = 0;                         // how many legs' stops have names

  constructor(
    private terrain: Terrain,
    private stats: PlayerStats,
    private seed: string,
    readonly start: Tile,
    save?: JourneySave,
    private kind?: RuinKind, // makes every ruins this kind, for testing
    private camp?: Disc,     // the expedition's camp at the start (landing.ts), which no road goes through
  ) {
    this.places = save?.places ?? [];
    this.places.filter(p => p.id.startsWith('pin_')).forEach((p, i) => {
      if (!PIN_COLORS.includes(p.color)) p.color = PIN_COLORS[i % PIN_COLORS.length];
    });
    const saved = (i: number) => this.places.find(p => p.id === `ruins_${i}`);
    // Directions lead to the first ruins, so prefer a spot they can describe well.
    let routesToTry = save ? 0 : ROUTE_TRIALS;
    const suitsDirections = (tileX: number, tileY: number) =>
      routesToTry-- <= 0 || (planRoute(terrain, seed, { id: 'trial', start, goal: { tileX, tileY } })?.score ?? 0) >= GOOD_SCORE;
    const plan = planRuinsChain({
      seed, start, legMiles: RUINS_LEG_MILES, known: saved,
      isBlocked: (x, y, from, urgency) =>
        !this.suitsRuins(x, y, from, urgency) || (from === start && !suitsDirections(x, y)),
    });
    const known = this.places.find(p => p.id === 'capital'); // where you've seen it to be
    this.capital = known ? { tileX: known.tileX, tileY: known.tileY } : planCapital({
      seed, lastRuins: plan.sites[RUINS_IN_CHAIN - 1], headingDeg: plan.headingDeg, legMiles: CAPITAL_LEG_MILES,
      isBlocked: (x, y, from, urgency) => !this.suitsRuins(x, y, from, urgency),
    }).site;
    // On into the next chapter, the way you were going when you came to the City.
    const last = plan.sites[RUINS_IN_CHAIN - 1], ids = ONWARD_LEG_MILES.map((_, i) => i + 1 < ONWARD_LEG_MILES.length ? `ruins_${RUINS_IN_CHAIN + i}` : NEXT_CITY);
    const onward = planOnward({
      seed, from: this.capital, headingDeg: bearingOf(this.capital.tileX - last.tileX, this.capital.tileY - last.tileY), legMiles: ONWARD_LEG_MILES,
      known: i => this.places.find(p => p.id === ids[i]),
      isBlocked: (x, y, from, urgency) => !this.suitsRuins(x, y, from, urgency),
    });
    this.goals = [
      ...plan.sites.map((tile, i) => ({ id: `ruins_${i}`, tile })), { id: 'capital', tile: this.capital }, ...onward.map((tile, i) => ({ id: ids[i], tile })),
    ];
    this.roads = this.layRoads();
    this.read = new Set(save?.read ?? []);
    this.seen = new Set(save?.stops?.seen ?? []);
    this.marked = new Set(save?.stops?.marked ?? []);
    this.emptied = new Set(save?.emptied ?? []);
    this.mustered = save?.muster;
    if (save) {
      this.quests.restore(save.quests.map(q => q.id === 'quest_capital' ? { ...q, title: CITY_QUEST } : q)); // it was once called the capital
      // Places from when you named them by hand, left unnamed, and the City from when its name differed with each seed.
      for (const p of this.places) {
        if (p.name === 'Nameless ruins' || p.id === 'capital') p.name = this.nameFor(p.id);
      }
      // Places reached but never named, from when naming finished a quest.
      for (const p of this.places) if (p.known === 'found') this.quests.notify('place_reached', { pinId: p.id });
      // Games saved before carvings had all directions handed over whole.
      if (!save.read) {
        for (let i = 0; i < RUINS_IN_CHAIN; i++) {
          const handedOver = i + 1 < RUINS_IN_CHAIN ? !!this.find(`ruins_${i + 1}`) : this.namedRuins >= RUINS_IN_CHAIN;
          if (handedOver) for (let k = 0; k < this.carvings(`ruins_${i}`); k++) this.read.add(`ruins_${i}:${k}`);
        }
      }
    } else {
      this.addPlace('start', start, 'Starting camp', 'found', true);
      this.reveal(0);
    }
  }

  toSave(): JourneySave {
    return { places: this.places, quests: this.quests.getSaveData(), read: [...this.read], stops: { seen: [...this.seen], marked: [...this.marked] }, emptied: [...this.emptied], ...this.mustered && { muster: this.mustered } };
  }

  get activeQuests() { return this.quests.getAll().filter(q => q.status === 'active'); }
  /** What the journal's Quests tab lists. The quests above only track places, under names you may not know yet. */
  get questLog(): { title: string; isDone: boolean }[] {
    const { muster } = this;
    return [
      { title: `Find the lost city of ${CITY_NAME}`, isDone: !!muster },
      ...muster ? [{ title: 'Wait in the City for the expedition', isDone: muster !== 'waiting' }] : [],
      ...muster && muster !== 'waiting' ? [{ title: 'Report to the Commodore’s tent', isDone: muster === 'reported' }] : [],
    ];
  }

  private mustered: Muster | undefined;
  /** Null until you've come to the City. */
  get muster(): Muster | null { return this.find('capital')?.known === 'found' ? this.mustered ?? 'waiting' : null; }
  /** You've spent a night in the City, and the expedition has caught up with you. */
  expeditionCame() { if (this.muster === 'waiting') this.mustered = 'arrived'; }
  report() { if (this.muster === 'arrived') this.mustered = 'reported'; }

  get namedRuins() { return this.quests.getAll().filter(q => q.id.startsWith('quest_ruins_') && q.status === 'complete').length; }
  get capitalUnlocked() { return this.namedRuins >= RUINS_IN_CHAIN; }

  kindOf(ruinsId: string): RuinKind { return this.kind ?? ruinKind(this.seed, ruinsId); }

  // The ruins stand first, then the roads are laid round them and round
  // whatever is scattered about, and the directions come last.
  private layRoads(): Roads {
    const sites = this.goals.filter(g => !isCity(g.id)).map(({ id, tile }) => ({ id, x: tile.tileX, y: tile.tileY, r: GROUND[this.kindOf(id)] }));
    const discs = this.grounds;
    const scatter = new Scatter(this.terrain, this.seed, this.reserved), MOST = 12;
    return new Roads(this.terrain, this.seed, {
      towns: sites.flatMap(({ id, x, y, r }) => {
        const gate = GATE[this.kindOf(id)];
        return gate ? [{ id, x, y, facing: townFacing(siteRandom(this.seed, id)), gate: gate / METRES_PER_TILE, ground: r }] : [];
      }),
      obstacles: (x, y, r) => [
        ...discs, ...(this.camp ? [this.camp] : []), ...scatter.near(x, y, r + MOST).map(l => ({ x: l.x, y: l.y, r: clearing(l.kind) - 1 })),
      ].filter(d => Math.hypot(d.x - x, d.y - y) < d.r + r),
    });
  }

  // The way to each goal in turn. Null where the land
  // can't be described. Planned in order, each keeping clear of what the ones
  // before it use, so no two legs' features clash. Working them all out takes
  // seconds, so a new game plans only the first few before it starts, and a web
  // worker the rest (routesAhead.ts, `adopt`). Whatever asks for one that isn't
  // planned yet has it planned on the spot: ask with `routesNear` or `route`,
  // and for all of them only if you need all.
  get routes(): (Route | null)[] {
    this.planLegs(this.goals.length);
    return this.planned;
  }

  /** The routes planned so far: every one that comes anywhere near ground that's been asked about. */
  get routesSoFar(): readonly (Route | null)[] { return this.planned; }

  /** Whether every route is planned. */
  get isPlanned(): boolean { return this.planned.length >= this.goals.length; }

  /** The routes planned so far, with every one that could have anything within `r` tiles of (x, y) among them. */
  routesNear(x: number, y: number, r: number): readonly (Route | null)[] {
    for (let leg = this.goals.length - 1; leg >= this.planned.length; leg--) {
      if (this.offLeg(leg, x, y) < r + STRAYS) { this.planLegs(leg + 1); break; }
    }
    return this.planned;
  }

  /** The landmarks of the routes planned so far, with any within `r` tiles of (x, y) among them. */
  landmarksNear(x: number, y: number, r: number): readonly Landmark[] {
    const { length } = this.routesNear(x, y, r);
    if (length !== this.gathered.legs) this.gathered = { legs: length, landmarks: this.planned.flatMap(route => route?.landmarks ?? []) };
    return this.gathered.landmarks;
  }
  private gathered: { legs: number; landmarks: Landmark[] } = { legs: 0, landmarks: [] };

  /** Plans the first `count` legs, if they aren't yet. */
  planLegs(count: number): void {
    if (this.planned.length >= count) return;
    while (this.planned.length < count) this.planned.push(this.planLeg(this.planned.length));
    this.tellPlanned();
  }

  /** Takes on the routes, and the bridges they rely on, planned elsewhere for the same world. Those already planned here stay. */
  adopt({ routes, bridges }: Planned): void {
    if (this.isPlanned || routes.length !== this.goals.length) return;
    this.planned.push(...routes.slice(this.planned.length));
    for (const id of bridges) this.roads.bridges.add(id);
    this.tellPlanned();
  }

  /** Calls back once every route is planned: at once, if they are. */
  whenPlanned(then: () => void): void {
    if (this.isPlanned) then(); else this.awaiting.push(then);
  }
  private tellPlanned() { if (this.isPlanned) for (const then of this.awaiting.splice(0)) then(); }

  private route(leg: number): Route | null { this.planLegs(leg + 1); return this.planned[leg]; }

  // Plans a leg, once all before it are.
  protected planLeg(leg: number): Route | null {
    const stops = this.reserved;
    return planRoute(this.terrain, this.seed, {
      id: `leg${leg}`, start: stops[leg], goal: stops[leg + 1], taken: this.planned.flatMap(r => r?.landmarks ?? []),
      avoid: stops.filter((_, k) => k !== leg && k !== leg + 1),
      goalName: this.goalName(leg),
      wonders: this.prospects, sights: this.planned.flatMap(r => r?.stops ?? []).filter(isNatural).filter(s => s.wonder),
      roads: this.roads, startTown: this.fromId(leg), goalTown: this.goals[leg].id,
    });
  }

  // The rare sights the directions could use: those that keep off what's there before any
  // directions are. The ones they do use stand for certain (`wondersNear`), and others give way.
  private get prospects(): Wonders { return this.found ??= this.findProspects(); }
  private found: Wonders | null = null;
  private findProspects(): Wonders {
    const KEEP_OFF = 25, scatter = new Scatter(this.terrain, this.seed, this.reserved);
    const discs = [...this.grounds, { x: this.start.tileX, y: this.start.tileY, r: 10 }, ...this.camp ? [this.camp] : []];
    return new Wonders(this.terrain, this.seed, (x, y, r) => discs.some(d => Math.hypot(d.x - x, d.y - y) < d.r + r + KEEP_OFF)
      || scatter.near(x, y, r + 8).length > 0 || this.roads.passes(x, y, r + 2));
  }

  /** The rare sights the directions stop at, with any within `r` tiles of (x, y) among them. */
  wondersNear(x: number, y: number, r: number): readonly Wonder[] {
    const { length } = this.routesNear(x, y, r);
    if (length !== this.sighted.legs) {
      this.sighted = { legs: length, wonders: this.planned.flatMap(route => route?.stops ?? []).flatMap(s => isNatural(s) && s.wonder ? [s.wonder] : []) };
    }
    return this.sighted.wonders;
  }
  private sighted: { legs: number; wonders: Wonder[] } = { legs: 0, wonders: [] };

  // Tiles from a spot to the straight line of a leg.
  private offLeg(leg: number, x: number, y: number): number {
    const from = leg ? this.goals[leg - 1].tile : this.start, to = this.goals[leg].tile;
    const dx = to.tileX - from.tileX, dy = to.tileY - from.tileY;
    const k = Math.max(0, Math.min(1, ((x - from.tileX) * dx + (y - from.tileY) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(from.tileX + dx * k - x, from.tileY + dy * k - y);
  }

  // Where a leg sets out from.
  private fromId(leg: number): string { return leg ? this.goals[leg - 1].id : 'start'; }

  /** Whether you've come as far as the first waypoint on the way, or the first ruins. */
  get isUnderWay(): boolean { return this.seen.size > 0 || this.places.some(p => p.id.startsWith('ruins_') && p.known === 'found'); }

  // What the directions call where a leg ends. Those who left the City name
  // where they were going, as do the carvings after that of the next city.
  private goalName(leg: number): string {
    const { id } = this.goals[leg];
    return id === 'capital' ? 'The City' : id === NEXT_CITY || this.fromId(leg) === 'capital' ? this.nameFor(id) : 'The ruins';
  }

  // The directions found so far, leg by leg, newest first: the first, then the way on from
  // each ruins where you've read at least one carving, and from the City once
  // you've read what's painted there.
  get directions(): Directions[] {
    return this.goals.map((_, i) => i).filter(leg => leg === 0 || this.foundAt(this.fromId(leg)) > 0)
      .map(leg => this.directionsFor(leg)).reverse();
  }

  // Whether you've read a stage of a leg's directions. The message in the City gives them all.
  private hasRead(leg: number, stage: number): boolean {
    const from = this.fromId(leg);
    return leg === 0 || this.read.has(`${from}:${isCity(from) ? 0 : this.carvingFor(from, leg, stage)}`);
  }

  // The directions for a leg, one entry per stage, '{from}' filled in. brief: without the country on the way.
  private stages(leg: number, brief = false): string[] {
    const from = leg ? this.find(this.fromId(leg)) : null;
    const goal = this.goals[leg].tile, origin = this.reserved[leg], called = this.goalName(leg);
    const text = this.route(leg)?.[brief ? 'brief' : 'directions'] ?? [
      `${called} ${called === 'The ruins' ? 'are' : 'is'} ${formatApproxLocation(milesBetween(origin, goal), bearingOf(goal.tileX - origin.tileX, goal.tileY - origin.tileY)).replace('About', 'about')} of {from}.`,
    ];
    const fromName = from?.name ?? (leg ? this.nameFor(this.fromId(leg)) : 'camp'), stops = this.route(leg)?.stops ?? [];
    return text.map((t, k) => t.replace('{from}', fromName)
      .replace('{stop.prev}', stops[k - 1] ? this.stopName(stops[k - 1]) : fromName)
      .replace('{stop}', stops[k] ? this.stopName(stops[k]) : ''));
  }

  private directionsFor(leg: number): Directions {
    const { id } = this.goals[leg], to = this.find(id);
    const isDone = to !== undefined && !this.activeQuests.some(q => q.data.pinId === to.id);
    const title = isDone ? `To ${to.name}` : id === 'capital' ? 'To the City' : id === NEXT_CITY ? `To ${this.nameFor(id)}` : leg ? 'To the next ruins' : 'To the first ruins';
    const struck = isDone ? this.stages(leg).length : this.reachedOn(leg);
    const at = this.fromId(leg), total = this.carvings(at);
    if (!leg || isCity(at)) return { title, text: this.stages(leg), isDone, struck };
    return {
      title, isDone, struck,
      text: this.stages(leg).map((t, k) => this.hasRead(leg, k) ? t : UNREAD),
      carvings: { found: this.foundAt(at), total, at: this.find(at)?.name ?? 'the ruins' },
    };
  }

  // ── Stops on the way ──

  // A stop's name, the same every game with this seed, and no other place's: they're
  // named in order, leg by leg as each is planned. Empty for anything else.
  stopName(stop: Pick<Stop, 'id'>): string {
    const taken = this.namesTaken ??= new Set(this.goals.map(g => this.nameFor(g.id)));
    for (; this.legsNamed < this.planned.length; this.legsNamed++) for (const s of this.planned[this.legsNamed]?.stops ?? []) {
      let name = '';
      for (let n = 0; !name || taken.has(name); n++) name = randomRuinName(randomFrom(`${this.seed}:${s.id}:name:${n}`));
      taken.add(name);
      this.stopNames.set(s.id, name);
    }
    return this.stopNames.get(stop.id) ?? '';
  }

  // The stops whose part of the directions you've read.
  get knownStops(): KnownStop[] {
    const known: KnownStop[] = [];
    this.goals.forEach((_, leg) => (leg === 0 || this.foundAt(this.fromId(leg)) > 0) && this.route(leg)?.stops.forEach((s, stage) => {
      if (!this.hasRead(leg, stage)) return;
      const reach = isNatural(s) ? s.reach : (kindOf(s.kind).radius ?? 0) + 3;
      known.push({
        id: s.id, name: this.stopName(s), words: isNatural(s) ? s.words : describe(s), x: s.x, y: s.y, reach,
        natural: isNatural(s) ? s.natural : undefined, wonder: isNatural(s) ? s.wonder?.kind : undefined, leg, stage,
      });
    }));
    return known;
  }

  // Stops you've come up to, for the map, and whether you've touched each.
  get seenStops(): (KnownStop & { marked: boolean })[] {
    return this.knownStops.filter(s => this.seen.has(s.id)).map(s => ({ ...s, marked: this.marked.has(s.id) }));
  }

  // The known stop you're close enough to touch, if any. isWater says whether
  // a point is water, for telling a lake's shore.
  stopAt(x: number, y: number, isWater: (x: number, y: number) => boolean): KnownStop | null {
    for (const s of this.knownStops) {
      if (Math.hypot(s.x - x, s.y - y) > s.reach) continue;
      if (s.natural !== 'lake' && s.wonder !== 'stacks') return s;
      // On the shore of the lake, or by the sea stacks: water within a few tiles.
      for (let r = 0; r <= 3; r += 1.5) for (let a = 0; a < 8; a++) {
        if (isWater(x + Math.cos(a * Math.PI / 4) * r, y + Math.sin(a * Math.PI / 4) * r)) return s;
      }
    }
    return null;
  }

  // Where the newest directions send you next, for testing: the stop after the
  // furthest you've come to, or the leg's end. Only what you've read of, so
  // null where the directions you have run out.
  get nextWaypoint(): { id: string; x: number; y: number; reach: number; isStop: boolean } | null {
    const leg = this.latestLeg, { id, tile } = this.goals[leg];
    if (this.find(id)?.known === 'found') return null;
    const reached = this.reachedOn(leg);
    const next = this.knownStops.find(s => s.leg === leg && s.stage >= reached);
    if (next) return { id: next.id, x: next.x, y: next.y, reach: next.reach, isStop: true };
    if (!this.hasRead(leg, this.stageCount(leg) - 1)) return null;
    return { id, x: tile.tileX, y: tile.tileY, reach: (isCity(id) ? CAPITAL_FIND_TILES : FIND_RADIUS_TILES) - 0.5, isStop: false };
  }

  // What high ground hints at: the very next stop, or where the leg ends once
  // you're past them all. Never anything beyond it, so null if you haven't read
  // the directions to it, or have already seen the ruins or city that's next.
  get ahead(): { id: string; name: string; x: number; y: number; isStop: boolean } | null {
    const leg = this.latestLeg, { id, tile } = this.goals[leg], place = this.find(id);
    if (place?.known === 'found') return null;
    const reached = this.reachedOn(leg), stop = this.route(leg)?.stops[reached];
    if (!this.hasRead(leg, reached)) return null;
    if (stop) return { id: stop.id, name: this.stopName(stop), x: stop.x, y: stop.y, isStop: true };
    return place?.known === 'spotted' ? null : { id, name: this.nameFor(id), x: tile.tileX, y: tile.tileY, isStop: false };
  }

  // The furthest leg you've read any directions for.
  private get latestLeg(): number {
    let leg = this.goals.length - 1;
    while (leg > 0 && this.foundAt(this.fromId(leg)) === 0) leg--;
    return leg;
  }

  // How many of a leg's stops are behind you: all up to the furthest you've come to.
  private reachedOn(leg: number): number {
    return (this.route(leg)?.stops ?? []).reduce((n, s, k) => this.seen.has(s.id) ? k + 1 : n, 0);
  }

  // Notes that you've come up to a stop, which strikes out the directions that
  // far: true the first time.
  see(id: string): boolean {
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    return true;
  }

  // Touches a stop, filling it in on the map. True the first time.
  mark(id: string): boolean {
    this.seen.add(id);
    if (this.marked.has(id)) return false;
    this.marked.add(id);
    return true;
  }

  // ── Carvings and artifacts among the ruins ──

  // The leg that sets out from a place, if one does.
  private legFrom(id: string): number | null {
    const i = this.goals.findIndex(g => g.id === id);
    return i < 0 || i + 1 >= this.goals.length ? null : i + 1;
  }

  private stageCount(leg: number): number { return this.route(leg)?.directions.length ?? 1; }

  // Which of a ruins' carvings gives a stage of the way on.
  private carvingFor(ruinsId: string, leg: number, stage: number): number {
    return Math.floor(stage * this.carvings(ruinsId) / this.stageCount(leg));
  }

  // How many carvings a ruins holds: one for each stage of the way on, up to a limit. In the City it's the one message.
  carvings(id: string): number {
    const leg = this.legFrom(id);
    return leg === null ? 0 : isCity(id) ? 1 : Math.min(MOST_CARVINGS, this.stageCount(leg));
  }

  foundAt(ruinsId: string): number {
    if (![...this.read].some(r => r.startsWith(`${ruinsId}:`))) return 0; // without planning the way on from there to count them
    let n = 0;
    for (let k = 0; k < this.carvings(ruinsId); k++) if (this.read.has(`${ruinsId}:${k}`)) n++;
    return n;
  }

  isRead(ruinsId: string, carving: number) { return this.read.has(`${ruinsId}:${carving}`); }

  // Reads a carving. The first read at a ruins makes the next place known.
  readCarving(ruinsId: string, carving: number): Reading | null {
    const leg = this.legFrom(ruinsId);
    if (leg === null || isCity(ruinsId) || carving < 0 || carving >= this.carvings(ruinsId)) return null;
    const first = this.foundAt(ruinsId) === 0, { id } = this.goals[leg];
    this.read.add(`${ruinsId}:${carving}`);
    if (first && !isCity(id) && !this.find(id)) this.reveal(leg);
    return {
      text: this.stages(leg).filter((_, k) => this.carvingFor(ruinsId, leg, k) === carving).join(' '), first, found: this.foundAt(ruinsId), total: this.carvings(ruinsId),
      leadsTo: id === 'capital' || id === NEXT_CITY ? id : 'ruins', goal: this.nameFor(id),
    };
  }

  // Reads what's painted on the City's wall, which makes the next ruins known.
  readMessage(): Message {
    const leg = this.legFrom('capital')!, first = this.foundAt('capital') === 0;
    this.read.add('capital:0');
    if (!this.find(this.goals[leg].id)) this.reveal(leg);
    return { from: this.nameFor('capital'), to: this.nameFor(NEXT_CITY), way: this.stages(leg, true), first };
  }

  // The artifact lying in a ruins, if one was left there and you haven't taken
  // it (artifacts.ts). It changes only if you get the same one elsewhere first.
  artifactIn(ruinsId: string): ArtifactId | null {
    return artifactsLeft(this.seed, this.goals.filter(g => !isCity(g.id)).map(g => g.id), this.stats.artifacts, this.emptied).get(ruinsId) ?? null;
  }

  takeArtifact(ruinsId: string): ArtifactId | null {
    const picked = this.artifactIn(ruinsId);
    if (!picked) return null;
    this.emptied.add(ruinsId);
    own(this.stats, picked);
    return picked;
  }

  // Ground other features should keep clear of.
  get reserved(): Tile[] { return [this.start, ...this.goals.map(g => g.tile)]; }

  // The ground every ruin and city covers, known of yet or not.
  get grounds(): Disc[] {
    return this.goals.map(({ id, tile }) => ({ x: tile.tileX, y: tile.tileY, r: isCity(id) ? GROUND.capital : GROUND[this.kindOf(id)] }));
  }

  // The cities, and where you come to each from.
  get cities(): { id: string; tile: Tile; from: Tile }[] {
    return this.goals.flatMap(({ id, tile }, i) => isCity(id) ? [{ id, tile, from: this.goals[i - 1].tile }] : []);
  }

  // Ruin sites to draw. The cities are always out there; ruins appear with their quest.
  get sites(): { id: string; tile: Tile; isCapital: boolean; carvings: number; name: string }[] {
    return [
      ...this.places.filter(p => p.id.startsWith('ruins_')).map(p => ({ id: p.id, tile: p as Tile, isCapital: false, carvings: this.carvings(p.id), name: this.nameFor(p.id) })),
      ...this.cities.map(({ id, tile }) => ({ id, tile, isCapital: true, carvings: 0, name: this.nameFor(id) })),
    ];
  }

  find(id: string): Place | undefined { return this.places.find(p => p.id === id); }

  // Notices places the player has walked up to: messages to show, each with
  // the place it's about, and the quest place reached, if any.
  update(x: number, y: number): { said: { id: string; text: string }[]; arrived: Arrival | null } {
    const here = { tileX: x, tileY: y };
    const tilesTo = (t: Tile) => Math.hypot(t.tileX - here.tileX, t.tileY - here.tileY);
    const said: { id: string; text: string }[] = [];
    let arrived: Arrival | null = null;
    for (const { id, tile } of this.cities) if (!this.find(id) && tilesTo(tile) <= CAPITAL_REVEAL_RADIUS_TILES) said.push({ id, text: this.spot(id)! });
    for (const place of this.places) {
      if (place.known === 'found' || tilesTo(place) > (isCity(place.id) ?CAPITAL_FIND_TILES : FIND_RADIUS_TILES)) continue;
      place.known = 'found';
      const questFor = this.activeQuests.some(q => q.data.pinId === place.id);
      this.quests.notify('place_reached', { pinId: place.id });
      if (place.id.startsWith('ruins_')) place.label = labelFor(this.terrain, place) ?? undefined;
      if (questFor) arrived = { id: place.id, name: place.name, label: place.label, isCapital: isCity(place.id) };
      else if (!isCity(place.id)) said.push({ id: place.id, text: `You’ve reached ${place.name}.` });
    }
    return { said, arrived };
  }

  // The player has seen a site from afar. Returns a message the first time.
  spot(id: string): string | null {
    const place = this.find(id);
    const city = place ? undefined : this.cities.find(c => c.id === id);
    if (city) {
      const name = this.nameFor(id), isNext = id === NEXT_CITY;
      this.addQuest(`quest_${id}`, isNext ? `Reach ${name}` : CITY_QUEST, this.addPlace(id, city.tile, name, 'spotted'));
      if (isNext) return `Walls, towers, and a great broken dome over them. It’s a city! It must be ${name}.`;
      return `Walls, towers, and a great broken dome over them. It’s the City! It can only be ${name}.`;
    }
    if (place?.known !== 'rumoured') return null;
    place.known = 'spotted';
    return 'You’ve spotted the ruins!';
  }

  // A pin the player drops, just where they put it, not at the middle of a tile. Each takes the next colour after the last one's.
  addLandmark(x: number, y: number, name: string, day: number): Place {
    const pins = this.places.filter(p => p.id.startsWith('pin_')), last = pins[pins.length - 1];
    let id = `pin_${Date.now()}`;
    for (let n = 2; this.find(id); n++) id = `pin_${Date.now()}_${n}`;
    const place = this.addPlace(id, { tileX: x, tileY: y }, name, 'found', false, day);
    place.color = PIN_COLORS[(PIN_COLORS.indexOf(last?.color ?? '') + 1) % PIN_COLORS.length];
    return place;
  }

  // Forgets a pin. Other places can't be removed.
  removePin(id: string): boolean {
    const i = this.places.findIndex(p => p.id === id && p.id.startsWith('pin_'));
    if (i < 0) return false;
    this.places.splice(i, 1);
    return true;
  }

  // ── Internals ──

  // Makes the ruins a leg ends at known.
  private reveal(leg: number) {
    const { id, tile } = this.goals[leg], place = this.addPlace(id, tile, this.nameFor(id), 'rumoured');
    this.addQuest(`quest_${id}`,`Find ${place.name}`, place);
  }

  // A name for a place on the quest, the same every game with this seed and
  // never one already used. The City's is the same in every game.
  private nameFor(id: string): string {
    if (id === 'capital') return CITY_NAME;
    const taken = new Set(this.places.filter(p => p.id !== id).map(p => p.name));
    for (let n = 0; ; n++) {
      const name = randomRuinName(randomFrom(`${this.seed}:${id}:name:${n}`));
      if (!taken.has(name)) return name;
    }
  }

  private addQuest(id: string, title: string, place: Place) {
    this.quests.add({
      id, title, type: 'find_and_name', status: 'active', data: { pinId: place.id },
      description: `${place.bearing} of your starting camp`,
    });
  }

  private addPlace(id: string, tile: Tile, name: string, known: Place['known'], fixed = false, day = this.stats.daysTraveled): Place {
    const s = this.terrain.sample(tile.tileX, tile.tileY);
    const miles = milesBetween(this.start, tile);
    const place: Place = {
      id, tileX: tile.tileX, tileY: tile.tileY, name, known, fixed, color: '#000', dayPlaced: day, notes: '',
      elevationFt: Math.round(Math.max(0, (s.elev - 0.42) / 0.58 * 14400)),
      biome: this.terrain.biomeOf(s), distanceMiles: miles,
      bearing: miles < 0.1 ? 'at start'
        : formatApproxLocationCompact(miles, bearingOf(tile.tileX - this.start.tileX, tile.tileY - this.start.tileY)),
    };
    this.places.push(place);
    return place;
  }

  // Ruins need dry, fairly level ground that stands proud enough to be seen
  // from afar, without a long swim on the straight line from the last stop.
  // As urgency rises, longer swims are allowed, then rougher ground.
  private suitsRuins(x: number, y: number, from: Tile, urgency: number): boolean {
    const maxSwim = urgency < 0.5 ? 40 : urgency < 0.75 ? 150 : Infinity; // tiles
    const fussy = urgency < 0.9;
    const s = this.terrain.sample(x, y);
    if (s.wet > -0.3 || s.elev < 0.42) return false;
    if (!fussy) return true;
    if (s.wet > -1 || s.elev < 0.43 || s.elev > 0.74) return false;
    let around = 0;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, cx = Math.cos(a), sy = Math.sin(a);
      if (Math.abs(this.terrain.sample(x + cx * 3, y + sy * 3).height - s.height) > 4) return false;
      const far = this.terrain.sample(x + cx * 25, y + sy * 25);
      around += far.wet > 0 ? far.waterLevel : far.height;
    }
    if (s.height - around / 8 < 2) return false;
    // Ruins in plain view of the last stop would make directions pointless.
    if (urgency < 0.7 && Math.hypot(x - from.tileX, y - from.tileY) < 500
      && sightline(this.terrain, { x: from.tileX, y: from.tileY }, { x, y }, 24)) return false;
    if (urgency < 0.9 && !hasCover(this.terrain, { tileX: x, tileY: y }, from)) return false;

    const dist = Math.hypot(x - from.tileX, y - from.tileY), STEP = 4;
    let swim = 0;
    for (let d = 0; d < dist; d += STEP) {
      const p = this.terrain.sample(from.tileX + (x - from.tileX) * d / dist, from.tileY + (y - from.tileY) * d / dist);
      swim = p.wet > 0 ? swim + STEP * (p.elev < 0.28 ? 4 : 1) : 0; // deep water is far slower to cross
      if (swim > maxSwim) return false;
    }
    return true;
  }
}

// What you'd call ruins for something unusual about where they stand: in snow
// or desert or marsh, on an island, by rapids, on a lake shore, or on the
// highest ground for miles, as in "by the Rapids". Nothing, if nothing stands out.
export function labelFor(terrain: Terrain, at: Tile): string | null {
  const { tileX: x, tileY: y } = at;
  const here = terrain.sample(x, y), biome = terrain.biomeOf(here);
  const ring = (r: number, n = 16) => [...Array(n)].map((_, i) => terrain.sample(x + Math.cos(i / n * Math.PI * 2) * r, y + Math.sin(i / n * Math.PI * 2) * r));
  const place = (() => {
    if (biome === 'snow') return 'in the Snows';
    if (biome === 'desert') return 'in the Sands';
    if (biome === 'swamp') return 'in the Marsh';
    // Water every way you look, not far off.
    const shore = [...Array(16)].every((_, i) => {
      for (let r = 4; r <= 25; r += 1.5) if (terrain.sample(x + Math.cos(i / 8 * Math.PI) * r, y + Math.sin(i / 8 * Math.PI) * r).wet > 0) return true;
      return false;
    });
    if (shore) return 'on the Island';
    for (let r = 4; r <= 16; r += 4) {
      for (let i = 0; i < 16; i++) {
        const px = x + Math.cos(i / 8 * Math.PI) * r, py = y + Math.sin(i / 8 * Math.PI) * r;
        if (currentAt(terrain, px, py, 6, 6, 1).rough > 0.5) return 'by the Rapids';
      }
    }
    // Lake water close by: still, and not the sea.
    const still = [4, 8, 12].some(r => [...Array(16)].some((_, i) => {
      const px = x + Math.cos(i / 8 * Math.PI) * r, py = y + Math.sin(i / 8 * Math.PI) * r, s = terrain.sample(px, py);
      if (s.wet <= 0 || s.elev < 0.33) return false;
      const f = terrain.flow(px, py);
      return !f.x && !f.y;
    }));
    if (still) return 'by the Lake';
    // The highest ground for two miles, well above the country round.
    const top = here.height;
    const around = [10, 20, 30, 40].flatMap(r => ring(r, 24));
    if (around.every(s => s.height < top) && top - ring(40, 24).reduce((a, s) => a + s.height, 0) / 24 > 30) return 'on the Heights';
    return null;
  })();
  return place;
}
