// The quest for the capital in the first-person version: where the ruins are,
// which places the player knows about, and what naming them leads to. No DOM or
// Three.js.

import { ARTIFACTS, type ArtifactDef } from '../artifacts';
import type { MapPin } from '../mapPins';
import type { PlayerStats } from '../playerStats';
import { QuestManager, type Quest } from '../quests';
import {
  CAPITAL_REVEAL_RADIUS_TILES, RUINS_IN_CHAIN, bearingOf, jitteredBearingDeg, milesBetween, planCapital,
  planRuinsChain, ruinsClue, type Tile,
} from '../ruins';
import { formatApproxLocation, formatApproxLocationCompact } from '../worldQueries';
import { GOOD_SCORE, planRoute, sightline, type Route } from './route';
import type { Terrain } from './terrain';

// Miles from start to ruins 0, then ruin to ruin, then on to the capital. The
// 2D game's legs (25, 125, 150, 200, 500) would take over five hours on foot.
export const RUINS_LEG_MILES   = [10, 25, 35, 50];
export const CAPITAL_LEG_MILES = 80;

const ROUTE_TRIALS = 60; // sites for the first ruins to try writing directions to

const FIND_RADIUS_TILES = 7;    // close enough to have found the ruins
const NAME_RADIUS_TILES = 14;   // capital: anywhere in its sprawl

// Height above the surrounding land, in metres, for a survey to fix a bearing.
const VANTAGE_MIN = 8, VANTAGE_BEST = 80;
const VANTAGE_RING_TILES = 40;

// Artifacts whose effects exist in first person so far.
const WORKING_ARTIFACTS = ['night_boots', 'worklight_lantern'];

// A pin plus how well the player knows it. Ruins start out only rumoured.
export interface Place extends MapPin {
  known: 'rumoured' | 'spotted' | 'found';
}

export interface JourneySave { places: Place[]; quests: Quest[] }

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
  private firstRoute: Route | null | undefined;

  constructor(
    private terrain: Terrain,
    private stats: PlayerStats,
    private seed: string,
    readonly start: Tile,
    save?: JourneySave,
  ) {
    this.places = save?.places ?? [];
    const saved = (i: number) => this.places.find(p => p.id === `ruins_${i}`);
    // Directions lead to the first ruins, so prefer a spot they can describe well.
    let routesToTry = save ? 0 : ROUTE_TRIALS;
    const suitsDirections = (tileX: number, tileY: number) =>
      routesToTry-- <= 0 || (planRoute(terrain, seed, start, { tileX, tileY })?.score ?? 0) >= GOOD_SCORE;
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

  // The way from camp to the first ruins, or null if it can't be described.
  get route(): Route | null {
    if (this.firstRoute === undefined) this.firstRoute = planRoute(this.terrain, this.seed, this.start, this.ruins[0]);
    return this.firstRoute;
  }

  // Written directions to follow, while there are any. Only the first leg has
  // them so far; the rest still uses bearings from surveying.
  get directions(): string[] | null {
    return this.activeQuests.some(q => q.id === 'quest_ruins_0') ? this.route?.directions ?? null : null;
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

  // Where the player is ultimately headed right now.
  get destination(): Tile | null {
    const quest = this.activeQuests[0];
    return (quest && this.find(quest.data.pinId as string)) ?? (this.capitalUnlocked ? this.capital : null);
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

  addLandmark(x: number, y: number, name: string, day: number): Place {
    return this.addPlace(`pin_${Date.now()}`, { tileX: Math.round(x), tileY: Math.round(y) }, name, 'found', false, day);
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
    const next = index + 1 < RUINS_IN_CHAIN ? this.reveal(index + 1) : undefined;
    if (!next) this.stats.lodestone = 1;
    return {
      title: quest.title, name, isCapital: false, artifact: this.awardArtifact(),
      clue: ruinsClue({
        index, start: this.start, next,
        finalHint: 'Among the rubble you find a lodestone. It now points toward the ancient capital.',
      }),
    };
  }

  // ── Surveying ──

  // How good a viewpoint this is, from 0 to 1, or null if it's too low. Takes
  // the observer's real height, so climbing a pyramid counts.
  vantage(x: number, y: number, heightMetres: number): number | null {
    let sum = 0;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const s = this.terrain.sample(x + Math.cos(a) * VANTAGE_RING_TILES, y + Math.sin(a) * VANTAGE_RING_TILES);
      sum += s.wet > 0 ? s.waterLevel : s.height;
    }
    const rise = heightMetres - sum / 16;
    return rise < VANTAGE_MIN ? null : Math.min(1, (rise - VANTAGE_MIN) / (VANTAGE_BEST - VANTAGE_MIN));
  }

  // Records the player's position and takes a rough bearing on the destination.
  // While following directions there's neither: you work out where you are.
  survey(x: number, y: number, heightMetres: number, hazy: boolean): string {
    if (this.directions) return '';
    const here = { tileX: x, tileY: y };
    this.stats.hasSurveyed = true;
    this.stats.lastSurveyMiles = milesBetween(this.start, here);
    this.stats.lastSurveyBearingDeg = bearingOf(x - this.start.tileX, y - this.start.tileY);
    this.stats.lastSurveyDaysTraveled = this.stats.daysTraveled;

    const target = this.destination;
    if (!target) return 'Nothing left to find.';
    const vantage = this.vantage(x, y, heightMetres);
    if (vantage === null) return 'Too low to locate the ruins. Find higher ground.';
    if (hazy) return 'The weather hides the horizon. Wait for it to clear.';
    const miles = milesBetween(here, target);
    const what = target === this.capital || (target as Place).id === 'capital' ? 'The capital is' : 'The ruins are';
    if (miles < 1) return `${what} very close.`;
    return `${what} ${formatApproxLocation(miles, jitteredBearingDeg(here, target, vantage)).replace('About', 'about')} of here.`;
  }

  // Exact bearing to the capital, once the lodestone is found.
  lodestoneReading(x: number, y: number): string | null {
    if (this.stats.lodestone <= 0 || this.find('capital')?.known === 'found') return null;
    const here = { tileX: x, tileY: y };
    return `Lodestone: ${formatApproxLocationCompact(milesBetween(here, this.capital), bearingOf(this.capital.tileX - x, this.capital.tileY - y)).toLowerCase().replace(/ (\w+)$/, (_, d) => ` ${d.toUpperCase()}`)}`;
  }

  // ── Internals ──

  private reveal(index: number): Tile {
    const place = this.addPlace(`ruins_${index}`, this.ruins[index], 'Nameless ruins', 'rumoured');
    this.addQuest(`quest_ruins_${index}`, 'Find and name the ruins', place);
    return this.ruins[index];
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
