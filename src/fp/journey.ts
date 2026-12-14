// The quest for the capital in the first-person version: where the ruins are,
// which places the player knows about, and what naming them leads to. No DOM or
// Three.js.

import { ARTIFACTS, type ArtifactDef } from '../artifacts';
import type { PlayerStats } from '../playerStats';
import { QuestManager, type Quest } from '../quests';
import {
  CAPITAL_REVEAL_RADIUS_TILES, RUINS_IN_CHAIN, bearingOf, milesBetween, planCapital, planRuinsChain, type Tile,
} from '../ruins';
import { formatApproxLocation, formatApproxLocationCompact } from '../worldQueries';
import type { Landmark } from './landmarks';
import { GOOD_SCORE, hasCover, planRoute, sightline, type Route } from './route';
import type { Terrain } from './terrain';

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

// Miles from start to ruins 0, then ruin to ruin, then on to the capital. The
// 2D game's legs (25, 125, 150, 200, 500) would take over five hours on foot.
export const RUINS_LEG_MILES   = [10, 25, 35, 50];
export const CAPITAL_LEG_MILES = 80;

const ROUTE_TRIALS = 25; // sites for the first ruins to try writing directions to

const FIND_RADIUS_TILES = 7;    // close enough to have found the ruins
const NAME_RADIUS_TILES = 14;   // capital: anywhere in its sprawl

// Artifacts whose effects exist in first person so far.
const WORKING_ARTIFACTS = ['night_boots', 'worklight_lantern'];

// A pin plus how well the player knows it. Ruins start out only rumoured.
export interface Place extends MapPin {
  known: 'rumoured' | 'spotted' | 'found';
}

export interface JourneySave { places: Place[]; quests: Quest[] }

// Directions to the next place. Title and wording use the names you've given.
export interface Letter { title: string; text: string[]; isDone: boolean }

export interface Completion {
  title: string;
  name: string;
  clue: string[];
  artifact: ArtifactDef | null;
  isCapital: boolean;
}

export class Journey {
  readonly capital: Tile;
  readonly places: Place[];
  private ruins: Tile[];
  private quests = new QuestManager({ onComplete: q => { this.completed = q; } });
  private completed: Quest | null = null;
  private allRoutes: (Route | null)[] | null = null;

  constructor(
    private terrain: Terrain,
    private stats: PlayerStats,
    private seed: string,
    readonly start: Tile,
    save?: JourneySave,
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
    if (save) {
      this.quests.restore(save.quests);
    } else {
      this.addPlace('start', start, 'Starting camp', 'found', true);
      this.reveal(0);
    }
  }

  toSave(): JourneySave { return { places: this.places, quests: this.quests.getSaveData() }; }

  get activeQuests() { return this.quests.getAll().filter(q => q.status === 'active'); }
  get namedRuins() { return this.quests.getAll().filter(q => q.id.startsWith('quest_ruins_') && q.status === 'complete').length; }
  get capitalUnlocked() { return this.namedRuins >= RUINS_IN_CHAIN; }

  // The way to each ruin in turn and then the capital. Null where the land
  // can't be described. Worked out together, so no two legs' features clash.
  get routes(): (Route | null)[] {
    if (this.allRoutes) return this.allRoutes;
    const stops = [this.start, ...this.ruins, this.capital], taken: Landmark[] = [];
    return this.allRoutes = stops.slice(1).map((goal, i) => {
      const route = planRoute(this.terrain, this.seed, {
        id: `leg${i}`, start: stops[i], goal, taken, avoid: stops.filter((_, k) => k !== i && k !== i + 1),
        goalName: goal === this.capital ? 'The capital' : undefined,
      });
      if (route) taken.push(...route.landmarks);
      return route;
    });
  }

  // Every letter found so far, newest first.
  get letters(): Letter[] {
    return this.routes.slice(0, this.namedRuins + 1).map((_, i) => this.letter(i)).reverse();
  }

  private letter(leg: number): Letter {
    const isCapital = leg === RUINS_IN_CHAIN;
    const from = leg ? this.find(`ruins_${leg - 1}`)! : null, to = this.find(isCapital ? 'capital' : `ruins_${leg}`);
    const isDone = to !== undefined && !this.activeQuests.some(q => q.data.pinId === to.id);
    const goal = isCapital ? this.capital : this.ruins[leg], origin = from ?? this.start;
    const text = this.routes[leg]?.directions ?? [
      `${isCapital ? 'The capital is' : 'The ruins are'} ${formatApproxLocation(milesBetween(origin, goal), bearingOf(goal.tileX - origin.tileX, goal.tileY - origin.tileY)).replace('About', 'about')} of {from}.`,
    ];
    return {
      title: isDone ? `To ${to.name}` : isCapital ? 'To the capital' : leg ? 'To the next ruins' : 'To the first ruins',
      text: text.map(t => t.replace('{from}', from?.name ?? 'camp')), isDone,
    };
  }

  // Ground other features should keep clear of.
  get reserved(): Tile[] { return [this.start, ...this.ruins, this.capital]; }

  // Ruin sites to draw. The capital is always out there; ruins appear with their quest.
  get sites(): { id: string; tile: Tile; isCapital: boolean }[] {
    return [
      ...this.places.filter(p => p.id.startsWith('ruins_')).map(p => ({ id: p.id, tile: p as Tile, isCapital: false })),
      { id: 'capital', tile: this.capital, isCapital: true },
    ];
  }

  find(id: string): Place | undefined { return this.places.find(p => p.id === id); }

  // Notices ruins the player has walked up to. Returns messages.
  update(x: number, y: number): string[] {
    const here = { tileX: x, tileY: y };
    const tilesTo = (t: Tile) => Math.hypot(t.tileX - here.tileX, t.tileY - here.tileY);
    const messages: string[] = [];
    if (!this.find('capital') && tilesTo(this.capital) <= CAPITAL_REVEAL_RADIUS_TILES) {
      messages.push(this.spot('capital')!);
    }
    for (const place of this.places) {
      if (place.known === 'found' || tilesTo(place) > this.nameRadius(place)) continue;
      place.known = 'found';
      if (place.id !== 'capital') messages.push('You’ve reached the nameless ruins.');
    }
    return messages;
  }

  private nameRadius(place: Place) { return place.id === 'capital' ? NAME_RADIUS_TILES : FIND_RADIUS_TILES; }

  // An unnamed ruin the player is standing in, if any.
  nameableAt(x: number, y: number): Place | null {
    return this.activeQuests
      .map(q => this.find(q.data.pinId as string))
      .find(p => p && Math.hypot(p.tileX - x, p.tileY - y) <= this.nameRadius(p)) ?? null;
  }

  // The player has seen a site from afar. Returns a message the first time.
  spot(id: string): string | null {
    const place = this.find(id);
    if (id === 'capital' && !place) {
      this.addQuest('quest_capital', 'Name the ancient capital', this.addPlace(id, this.capital, 'Nameless capital', 'spotted'));
      return 'A vast ruined city. The ancient capital!';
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

  // Names a place. If that finishes a quest, returns what to show for it.
  name(id: string, name: string): Completion | null {
    const place = this.find(id);
    if (!place || place.fixed) return null;
    place.name = name;
    this.completed = null;
    this.quests.notify('pin_renamed', { pinId: id, newName: name });
    const quest = this.completed as Quest | null;
    if (!quest) return null;

    const index = Number(quest.id.match(/^quest_ruins_(\d+)$/)?.[1] ?? -1);
    if (index < 0) return { title: quest.title, name, clue: [], artifact: null, isCapital: true };
    if (index + 1 < RUINS_IN_CHAIN) this.reveal(index + 1);
    return {
      title: quest.title, name, isCapital: false, artifact: this.awardArtifact(),
      clue: [
        index + 1 < RUINS_IN_CHAIN ? 'Among the stones you find a letter, in the same hand as the first.'
          : 'Among the stones you find one last letter. It tells the way to the capital.',
        ...this.letter(index + 1).text,
      ],
    };
  }

  // ── Internals ──

  private reveal(index: number) {
    const place = this.addPlace(`ruins_${index}`, this.ruins[index], 'Nameless ruins', 'rumoured');
    this.addQuest(`quest_ruins_${index}`, 'Find and name the ruins', place);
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

  private awardArtifact(): ArtifactDef | null {
    const available = ARTIFACTS.filter(a => WORKING_ARTIFACTS.includes(a.id) && !this.stats.artifacts.includes(a.id));
    const picked = available[Math.floor(Math.random() * available.length)];
    if (!picked) return null;
    this.stats.artifacts.push(picked.id);
    if (picked.id === 'night_boots') this.stats.nightBoots = 1;
    if (picked.id === 'worklight_lantern') this.stats.worklightLantern = 1;
    return picked;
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
