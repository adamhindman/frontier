// A single autosave. Saving any world
// replaces whatever was saved before, so there is only ever one game to resume.

import { TILES_PER_MILE } from '../playerStats';
import type { WorkshopSave } from './crafting';
import type { ExpeditionSave } from './expedition';
import type { InventorySave } from './inventory';
import type { JourneySave } from './journey';
import type { SketchSave } from './sketch';
import type { RelationsSave } from './relations';
import type { RenownSave } from './renown';

const VERSION = 1;
const SAVE_KEY = 'frontier-fp-save';
// Older builds kept one save per world plus a pointer to the last one played.
const isOldKey = (k: string) => k.startsWith('frontier-fp:') || k === 'frontier-fp-current';

/** Whether you're still being briefed, the camp's still there, or it's been struck. */
export type CampStage = 'briefing' | 'standing' | 'gone';

export interface FirstPersonSave {
  version: number;
  seed: string;
  x: number; y: number;
  startX: number; startY: number;
  camp?: CampStage; // the expedition's camp at the start (expeditionCamp.ts); absent in saves from before there was one
  yaw: number;
  survivable?: true; // absent in saves from when the game could be saved with you past saving
  expedition: ExpeditionSave;
  tilesPerMile?: number; // what a mile was when it was saved; absent in saves from when it was 20
  milesCounted?: number; // on the distance counter since it was last reset
  countFrom?: number;    // older saves: miles traveled when the counter was last reset
  journey?: JourneySave; // absent in saves from before quests
  sketch?: SketchSave;   // absent in saves from before the sketch map
  renown?: RenownSave;   // absent in saves from before renown
  inventory?: InventorySave; // absent in saves from before there was a pack: you get your starting gear
  workshop?: WorkshopSave;   // absent in saves from before there was anything to make
  relations?: RelationsSave; // absent in saves from before you could speak to anyone
}

/** Puts a save's miles into today's, if a mile was fewer tiles then. Places are in tiles, so they stay put. */
export function inMilesOfToday(save: FirstPersonSave): FirstPersonSave {
  const k = (save.tilesPerMile ?? 20) / TILES_PER_MILE;
  if (k === 1) return save;
  const { stats } = save.expedition;
  return {
    ...save, tilesPerMile: TILES_PER_MILE,
    expedition: { ...save.expedition, stats: { ...stats, milesTraveled: stats.milesTraveled * k } },
    ...save.milesCounted !== undefined && { milesCounted: save.milesCounted * k },
    ...save.countFrom !== undefined && { countFrom: save.countFrom * k },
    ...save.journey && { journey: { ...save.journey, places: save.journey.places.map(p => ({ ...p, distanceMiles: p.distanceMiles * k })) } },
    // To a tenth of a mile, as the map writes it beside each circle.
    ...save.sketch?.circles && { sketch: { ...save.sketch, circles: save.sketch.circles.map(c => ({ ...c, miles: Math.max(0.1, Math.round(c.miles * k * 10) / 10) })) } },
  };
}

function read(): FirstPersonSave | null {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    return data?.version === VERSION && typeof data.seed === 'string' ? inMilesOfToday(data) : null;
  } catch {
    return null;
  }
}

function removeOldSaves(): void {
  const old: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && isOldKey(k)) old.push(k);
  }
  for (const k of old) localStorage.removeItem(k);
}

export function saveFirstPerson(seed: string, data: Omit<FirstPersonSave, 'version' | 'seed'>): void {
  try {
    removeOldSaves();
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: VERSION, seed, ...data }));
  } catch {
    // Storage full or unavailable: keep playing without saving.
  }
}

/** The world in the save, if there is one. */
export const lastWorld = () => read()?.seed ?? null;

/** The save, if it is of this world. */
export function loadFirstPerson(seed: string): FirstPersonSave | null {
  const data = read();
  return data?.seed === seed ? data : null;
}

/** Erase the save, and any left by older builds. */
export function deleteFirstPerson(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
    removeOldSaves();
  } catch {
    // Storage unavailable: nothing to erase.
  }
}
