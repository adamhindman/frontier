// One autosave per seed, separate from the 2D game's save.

import type { ExpeditionSave } from './expedition';
import type { JourneySave } from './journey';

const VERSION = 1;
const CURRENT_KEY = 'frontier-fp-current'; // the world last played
const key = (seed: string) => `frontier-fp:${seed}`;

export interface FirstPersonSave {
  version: number;
  x: number; y: number;
  startX: number; startY: number;
  yaw: number;
  expedition: ExpeditionSave;
  countFrom?: number; // miles traveled when the distance counter was last reset
  journey?: JourneySave; // absent in saves from before quests
}

export function saveFirstPerson(seed: string, data: Omit<FirstPersonSave, 'version'>): void {
  try {
    localStorage.setItem(key(seed), JSON.stringify({ version: VERSION, ...data }));
    localStorage.setItem(CURRENT_KEY, seed);
  } catch {
    // Storage full or unavailable: keep playing without saving.
  }
}

export const lastWorld = () => localStorage.getItem(CURRENT_KEY);

export function loadFirstPerson(seed: string): FirstPersonSave | null {
  try {
    const data = JSON.parse(localStorage.getItem(key(seed)) ?? 'null');
    return data?.version === VERSION ? data : null;
  } catch {
    return null;
  }
}

export function deleteFirstPerson(seed: string): void {
  localStorage.removeItem(key(seed));
}
