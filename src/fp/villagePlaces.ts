// For tests: villages from a dozen seeds and every homestead, to be built one at a time.

import * as THREE from 'three';
import { AurenniVillage } from './aurenniVillage';
import { BrennoiVillage } from './brennoiVillage';
import { HarganVillage } from './harganVillage';
import { AurenniHomestead, BrennoiHomestead, HarganHomestead, LethmariHomestead } from './homesteads';
import { LethmariVillage } from './lethmariVillage';
import type { Village } from './village';

// Smoke's puffs are painted on a canvas, which there isn't one of in tests.
const context = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ getContext: () => context }) };

export const material = new THREE.MeshBasicMaterial();
export const PLACES: Record<string, () => Village> = {
  ...Object.fromEntries(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'].map(seed => [`Aurenni village ${seed}`, () => new AurenniVillage(material, seed)])),
  ...Object.fromEntries(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'].map(seed => [`Hargan village ${seed}`, () => new HarganVillage(material, seed)])),
  'two Aurenni families’ home': () => new AurenniHomestead(material, 2),
  'one Aurenni family’s home': () => new AurenniHomestead(material, 1),
  'two Hargan families’ home': () => new HarganHomestead(material, 2),
  'one Hargan family’s home': () => new HarganHomestead(material, 1),
  ...Object.fromEntries(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'].map(seed => [`Lethmari village ${seed}`, () => new LethmariVillage(material, seed)])),
  ...Object.fromEntries(['1', '2', '3', '4', '5', '6'].map(seed => [`Lethmari river village ${seed}`, () => new LethmariVillage(material, seed, true)])),
  'two Lethmari families’ home': () => new LethmariHomestead(material, 2),
  'one Lethmari family’s home': () => new LethmariHomestead(material, 1),
  ...Object.fromEntries(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'].map(seed => [`Brennoi village ${seed}`, () => new BrennoiVillage(material, seed)])),
  'two Brennoi families’ home': () => new BrennoiHomestead(material, 2),
  'one Brennoi family’s home': () => new BrennoiHomestead(material, 1),
};
