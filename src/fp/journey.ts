// The quest for the capital in the first-person version: where the ruins are,
// which places the player knows about, and what naming them leads to. No DOM or
// Three.js.

import { ARTIFACTS, type ArtifactDef } from '../artifacts';
import type { PlayerStats } from '../playerStats';
import { QuestManager, type Quest } from '../quests';
import {
  CAPITAL_REVEAL_RADIUS_TILES, RUINS_IN_CHAIN, bearingOf, milesBetween, planCapital, planRuinsChain, randomRuinName, type Tile,
} from '../ruins';
import { formatApproxLocation, formatApproxLocationCompact } from '../worldQueries';
import { Scatter, clearing, describe, kindOf, randomFrom, type Landmark } from './landmarks';
import { isNatural, type NaturalStop } from './features';
import { GATE, GROUND, ruinKind, siteRandom, townFacing, type RuinKind } from './ruinKinds';
import { Roads, type Disc } from './roads';
import { currentAt } from './current';
import { GOOD_SCORE, hasCover, planRoute, sightline, type Route, type Stop } from './route';
import { METRES_PER_TILE, type Terrain } from './terrain';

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

// Miles from start to ruins 0, then ruin to ruin, then on to the capital: short
// enough to walk, long enough to need the directions.
export const RUINS_LEG_MILES   = [10, 25, 35, 50];
export const CAPITAL_LEG_MILES = 80;

const ROUTE_TRIALS = 25; // sites for the first ruins to try writing directions to

const FIND_RADIUS_TILES = 7;    // close enough to have found the ruins
const CAPITAL_FIND_TILES = 14;  // the capital: anywhere in its sprawl

// Artifacts whose effects exist in first person so far.
const WORKING_ARTIFACTS = ['night_boots', 'worklight_lantern'];

// A pin plus how well the player knows it. Ruins start out only rumoured.
export interface Place extends MapPin {
  known: 'rumoured' | 'spotted' | 'found';
  label?: string;  // what you call it once you've seen it, if something about it stands out
}

// Stops you've come up to (seen: sketched on the map, the directions to them
// struck through) and touched (marked: filled in on the map), by id.
export interface JourneySave { places: Place[]; quests: Quest[]; read?: string[]; stops?: { seen: string[]; marked: string[] } }

// A stop on the way that you know of from the directions.
export interface KnownStop { id: string; name: string; words: string; x: number; y: number; reach: number; natural?: NaturalStop['natural']; leg: number; stage: number }

// Directions to the next place. Title and wording use the names you've given.
// Directions from ruins are pieced together from carvings found there: `found`
// of `total`, with a gap in `text` for each one not yet read.
// `struck`: how many stages from the start are behind you: all those up to the
// furthest stop on your map, whether or not you came by the ones before it.
export interface Letter { title: string; text: string[]; isDone: boolean; struck: number; carvings?: { found: number; total: number; at: string } }

// What reaching a place on the quest comes to.
export interface Arrival { id: string; name: string; label?: string; isCapital: boolean }

// What reading a carving tells you.
export interface Reading {
  text: string;            // the stage of directions it gives
  first: boolean;          // the first read at these ruins: the next place is now known
  found: number; total: number;
  leadsTo: 'ruins' | 'capital';
}

// Shown in a letter for a carving not yet read.
export const UNREAD = '[Part of the inscription you haven’t found yet.]';

export class Journey {
  readonly capital: Tile;
  readonly places: Place[];
  readonly roads: Roads; // the old roads: round the ruins and landmarks, with one from each town's gate
  private ruins: Tile[];
  private quests = new QuestManager({ onComplete: q => { this.completed = q; } });
  private completed: Quest | null = null;
  private allRoutes: (Route | null)[] | null = null;
  private read: Set<string>; // carvings read, as `${ruinsId}:${stage}`
  private seen: Set<string>;   // stops come up to
  private marked: Set<string>; // stops touched
  private stopNames: Map<string, string> | null = null;

  constructor(
    private terrain: Terrain,
    private stats: PlayerStats,
    private seed: string,
    readonly start: Tile,
    save?: JourneySave,
    private kind?: RuinKind, // makes every ruins this kind, for testing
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
    this.ruins = plan.sites;
    this.capital = planCapital({
      seed, lastRuins: plan.sites[RUINS_IN_CHAIN - 1], headingDeg: plan.headingDeg, legMiles: CAPITAL_LEG_MILES,
      isBlocked: (x, y, from, urgency) => !this.suitsRuins(x, y, from, urgency),
    }).site;
    this.roads = this.layRoads();
    this.read= new Set(save?.read ?? []);
    this.seen = new Set(save?.stops?.seen ?? []);
    this.marked = new Set(save?.stops?.marked ?? []);
    if (save) {
      this.quests.restore(save.quests);
      // Places from when you named them by hand, left unnamed.
      for (const p of this.places) {
        if (p.name === 'Nameless ruins' || p.name === 'Nameless capital') p.name = this.nameFor(p.id);
      }
      // Places reached but never named, from when naming finished a quest.
      for (const p of this.places) if (p.known === 'found') this.quests.notify('place_reached', { pinId: p.id });
      // Games saved before carvings had every letter handed over whole.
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
    return { places: this.places, quests: this.quests.getSaveData(), read: [...this.read], stops: { seen: [...this.seen], marked: [...this.marked] } };
  }

  get activeQuests() { return this.quests.getAll().filter(q => q.status === 'active'); }
  get namedRuins() { return this.quests.getAll().filter(q => q.id.startsWith('quest_ruins_') && q.status === 'complete').length; }
  get capitalUnlocked() { return this.namedRuins >= RUINS_IN_CHAIN; }

  kindOf(ruinsId: string): RuinKind { return this.kind ?? ruinKind(this.seed, ruinsId); }

  // The ruins stand first, then the roads are laid round them and round
  // whatever is scattered about, and the directions come last.
  private layRoads(): Roads {
    const sites = this.ruins.map((t, i) => ({ id: `ruins_${i}`, x: t.tileX, y: t.tileY, r: GROUND[this.kindOf(`ruins_${i}`)] }));
    const discs = this.grounds;
    const scatter = new Scatter(this.terrain, this.seed, this.reserved), MOST = 12;
    return new Roads(this.terrain, this.seed, {
      towns: sites.flatMap(({ id, x, y, r }) => {
        const gate = GATE[this.kindOf(id)];
        return gate ? [{ id, x, y, facing: townFacing(siteRandom(this.seed, id)), gate: gate / METRES_PER_TILE, ground: r }] : [];
      }),
      obstacles: (x, y, r) => [
        ...discs, ...scatter.near(x, y, r + MOST).map(l => ({ x: l.x, y: l.y, r: clearing(l.kind) - 1 })),
      ].filter(d => Math.hypot(d.x - x, d.y - y) < d.r + r),
    });
  }

  // The way to each ruin in turn and then the capital. Null where the land
  // can't be described. Worked out together, so no two legs' features clash.
  get routes(): (Route | null)[] {
    if (this.allRoutes) return this.allRoutes;
    const stops = [this.start, ...this.ruins, this.capital], taken: Landmark[] = [];
    return this.allRoutes = stops.slice(1).map((goal, i) => {
      const route = planRoute(this.terrain, this.seed, {
        id: `leg${i}`, start: stops[i], goal, taken, avoid: stops.filter((_, k) => k !== i && k !== i + 1),
        goalName: goal === this.capital ? 'The capital' : undefined,
        roads: this.roads, startTown: `ruins_${i - 1}`, goalTown: `ruins_${i}`,
      });
      if (route) taken.push(...route.landmarks);
      return route;
    });
  }

  // Every letter found so far, newest first: the first, then the way on from
  // each ruins where you've read at least one carving.
  get letters(): Letter[] {
    return this.routes.map((_, i) => i).filter(leg => leg === 0 || this.foundAt(`ruins_${leg - 1}`) > 0)
      .map(leg => this.letter(leg)).reverse();
  }

  // The directions for a leg, one entry per stage, '{from}' filled in.
  private stages(leg: number): string[] {
    const isCapital = leg === RUINS_IN_CHAIN;
    const from = leg ? this.find(`ruins_${leg - 1}`) : null;
    const goal = isCapital ? this.capital : this.ruins[leg], origin = from ?? this.start;
    const text = this.routes[leg]?.directions ?? [
      `${isCapital ? 'The capital is' : 'The ruins are'} ${formatApproxLocation(milesBetween(origin, goal), bearingOf(goal.tileX - origin.tileX, goal.tileY - origin.tileY)).replace('About', 'about')} of {from}.`,
    ];
    const fromName = from?.name ?? 'camp', stops = this.routes[leg]?.stops ?? [];
    return text.map((t, k) => t.replace('{from}', fromName)
      .replace('{stop.prev}', stops[k - 1] ? this.stopName(stops[k - 1]) : fromName)
      .replace('{stop}', stops[k] ? this.stopName(stops[k]) : ''));
  }

  private letter(leg: number): Letter {
    const isCapital = leg === RUINS_IN_CHAIN;
    const to = this.find(isCapital ? 'capital' : `ruins_${leg}`);
    const isDone = to !== undefined && !this.activeQuests.some(q => q.data.pinId === to.id);
    const title = isDone ? `To ${to.name}` : isCapital ? 'To the capital' : leg ? 'To the next ruins' : 'To the first ruins';
    const stops = this.routes[leg]?.stops ?? [];
    const struck = isDone ? this.stages(leg).length : stops.reduce((n, s, k) => this.seen.has(s.id) ? k + 1 : n, 0);
    if (!leg) return { title, text: this.stages(0), isDone, struck };
    const at = `ruins_${leg - 1}`, total = this.carvings(at);
    return {
      title, isDone, struck,
      text: this.stages(leg).map((t, k) => this.read.has(`${at}:${k}`) ? t : UNREAD),
      carvings: { found: this.foundAt(at), total, at: this.find(at)?.name ?? 'the ruins' },
    };
  }

  // ── Stops on the way ──

  // A stop's name, the same every game with this seed, and no other place's.
  stopName(stop: Pick<Stop, 'id'>): string {
    if (!this.stopNames) {
      const names = new Map<string, string>();
      const taken = new Set([...Array(RUINS_IN_CHAIN).keys()].map(i => this.nameFor(`ruins_${i}`)).concat(this.nameFor('capital')));
      for (const route of this.routes) for (const s of route?.stops ?? []) {
        let name = '';
        for (let n = 0; !name || taken.has(name); n++) name = randomRuinName(randomFrom(`${this.seed}:${s.id}:name:${n}`));
        taken.add(name);
        names.set(s.id, name);
      }
      this.stopNames = names;
    }
    return this.stopNames.get(stop.id) ?? '';
  }

  // The stops whose part of the directions you've read.
  get knownStops(): KnownStop[] {
    const known: KnownStop[] = [];
    this.routes.forEach((route, leg) => route?.stops.forEach((s, stage) => {
      const readable = leg === 0 || this.read.has(`ruins_${leg - 1}:${stage}`);
      if (!readable) return;
      const reach = isNatural(s) ? s.reach : (kindOf(s.kind).radius ?? 0) + 3;
      known.push({
        id: s.id, name: this.stopName(s), words: isNatural(s) ? s.words : describe(s), x: s.x, y: s.y, reach,
        natural: isNatural(s) ? s.natural : undefined, leg, stage,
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
      if (s.natural !== 'lake') return s;
      // On the lake's shore: water within a few tiles.
      for (let r = 0; r <= 3; r += 1.5) for (let a = 0; a < 8; a++) {
        if (isWater(x + Math.cos(a * Math.PI / 4) * r, y + Math.sin(a * Math.PI / 4) * r)) return s;
      }
    }
    return null;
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

  // How many carvings a ruins holds: one for each stage of the way on.
  carvings(ruinsId: string): number {
    const i = Number(ruinsId.match(/^ruins_(\d+)$/)?.[1] ?? -1);
    return i < 0 ? 0 : this.routes[i + 1]?.directions.length ?? 1;
  }

  foundAt(ruinsId: string): number {
    let n = 0;
    for (let k = 0; k < this.carvings(ruinsId); k++) if (this.read.has(`${ruinsId}:${k}`)) n++;
    return n;
  }

  isRead(ruinsId: string, stage: number) { return this.read.has(`${ruinsId}:${stage}`); }

  // Reads a carving. The first read at a ruins makes the next place known.
  readCarving(ruinsId: string, stage: number): Reading | null {
    const i = Number(ruinsId.match(/^ruins_(\d+)$/)?.[1] ?? -1);
    if (i < 0 || stage < 0 || stage >= this.carvings(ruinsId)) return null;
    const first = this.foundAt(ruinsId) === 0;
    this.read.add(`${ruinsId}:${stage}`);
    if (first && i + 1 < RUINS_IN_CHAIN && !this.find(`ruins_${i + 1}`)) this.reveal(i + 1);
    return {
      text: this.stages(i + 1)[stage], first, found: this.foundAt(ruinsId), total: this.carvings(ruinsId),
      leadsTo: i + 1 < RUINS_IN_CHAIN ? 'ruins' : 'capital',
    };
  }

  // The artifact lying in a ruins, if one was left there and you haven't taken
  // it. Each artifact that works lies in one of the ruins, the same every game
  // with this seed.
  artifactIn(ruinsId: string): ArtifactDef | null {
    const order = [...Array(RUINS_IN_CHAIN).keys()], rand = randomFrom(`${this.seed}:artifacts`);
    for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(rand() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
    const slot = WORKING_ARTIFACTS.findIndex((_, n) => `ruins_${order[n]}` === ruinsId);
    const artifact = slot < 0 ? undefined : ARTIFACTS.find(a => a.id === WORKING_ARTIFACTS[slot]);
    return artifact && !this.stats.artifacts.includes(artifact.id) ? artifact : null;
  }

  takeArtifact(ruinsId: string): ArtifactDef | null {
    const picked = this.artifactIn(ruinsId);
    if (!picked) return null;
    this.stats.artifacts.push(picked.id);
    if (picked.id === 'night_boots') this.stats.nightBoots = 1;
    if (picked.id === 'worklight_lantern') this.stats.worklightLantern = 1;
    return picked;
  }

  // Ground other features should keep clear of.
  get reserved(): Tile[] { return [this.start, ...this.ruins, this.capital]; }

  // The ground every ruin covers, known of yet or not, and the capital's.
  get grounds(): Disc[] {
    return [
      ...this.ruins.map((t, i) => ({ x: t.tileX, y: t.tileY, r: GROUND[this.kindOf(`ruins_${i}`)] })),
      { x: this.capital.tileX, y: this.capital.tileY, r: GROUND.capital },
    ];
  }

  // Ruin sites to draw. The capital is always out there; ruins appear with their quest.
  get sites(): { id: string; tile: Tile; isCapital: boolean; carvings: number }[] {
    return [
      ...this.places.filter(p => p.id.startsWith('ruins_')).map(p => ({ id: p.id, tile: p as Tile, isCapital: false, carvings: this.carvings(p.id) })),
      { id: 'capital', tile: this.capital, isCapital: true, carvings: 0 },
    ];
  }

  // What you've been told of but haven't seen: ruins, and the capital once a
  // carving at the last ruins has told you something of the way to it.
  get sought(): { id: string; tileX: number; tileY: number }[] {
    const sought: { id: string; tileX: number; tileY: number }[] = this.places.filter(p => p.known === 'rumoured');
    if (!this.find('capital') && this.foundAt(`ruins_${RUINS_IN_CHAIN - 1}`) > 0) sought.push({ id: 'capital', ...this.capital });
    return sought;
  }

  find(id: string): Place | undefined { return this.places.find(p => p.id === id); }

  // Notices places the player has walked up to: messages to show, each with
  // the place it's about, and the quest place reached, if any.
  update(x: number, y: number): { said: { id: string; text: string }[]; arrived: Arrival | null } {
    const here = { tileX: x, tileY: y };
    const tilesTo = (t: Tile) => Math.hypot(t.tileX - here.tileX, t.tileY - here.tileY);
    const said: { id: string; text: string }[] = [];
    let arrived: Arrival | null = null;
    if (!this.find('capital') && tilesTo(this.capital) <= CAPITAL_REVEAL_RADIUS_TILES) said.push({ id: 'capital', text: this.spot('capital')! });
    for (const place of this.places) {
      if (place.known === 'found' || tilesTo(place) > (place.id === 'capital' ? CAPITAL_FIND_TILES : FIND_RADIUS_TILES)) continue;
      place.known = 'found';
      const questFor = this.activeQuests.some(q => q.data.pinId === place.id);
      this.quests.notify('place_reached', { pinId: place.id });
      if (place.id.startsWith('ruins_')) place.label = labelFor(this.terrain, place) ?? undefined;
      if (questFor) arrived = { id: place.id, name: place.name, label: place.label, isCapital: place.id === 'capital' };
      else if (place.id !== 'capital') said.push({ id: place.id, text: `You’ve reached ${place.name}.` });
    }
    return { said, arrived };
  }

  // The player has seen a site from afar. Returns a message the first time.
  spot(id: string): string | null {
    const place = this.find(id);
    if (id === 'capital' && !place) {
      const name = this.nameFor(id);
      this.addQuest('quest_capital', 'Reach the ancient capital', this.addPlace(id, this.capital, name, 'spotted'));
      return `A vast ruined city. The ancient capital! You call it ${name}.`;
    }
    if (place?.known !== 'rumoured') return null;
    place.known = 'spotted';
    return 'You’ve spotted the ruins!';
  }

  // A pin the player drops. Each takes the next colour after the last one's.
  addLandmark(x: number, y: number, name: string, day: number): Place {
    const pins = this.places.filter(p => p.id.startsWith('pin_')), last = pins[pins.length - 1];
    let id = `pin_${Date.now()}`;
    for (let n = 2; this.find(id); n++) id = `pin_${Date.now()}_${n}`;
    const place = this.addPlace(id, { tileX: Math.round(x), tileY: Math.round(y) }, name, 'found', false, day);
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

  private reveal(index: number) {
    const place = this.addPlace(`ruins_${index}`, this.ruins[index], this.nameFor(`ruins_${index}`), 'rumoured');
    this.addQuest(`quest_ruins_${index}`, `Find ${place.name}`, place);
  }

  // A name for a place on the quest, the same every game with this seed and
  // never one already used.
  private nameFor(id: string): string {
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
