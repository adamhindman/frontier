// What holds for ruins in general. Each kind has a file of its own, so they run
// side by side: ruinSites.temple.test.ts and so on, sharing ruinWalks.ts.

import { describe, it, expect } from 'vitest';
import { RUIN_KINDS, ruinKind } from './ruinKinds';
import { RuinSites } from './ruinSites';
import { Solids } from './solids';

describe('RuinSites', () => {
  it('is identical each time it is built', () => {
    const peak = () => {
      const s = new RuinSites('seed', new Solids());
      s.sync([{ id: 'ruins_0', tile: { tileX: 3, tileY: 4 }, isCapital: false }], 6, () => 0);
      return s.peak('ruins_0');
    };
    expect(peak()).toEqual(peak());
  });

  it('builds each kind of ruins somewhere', () => {
    const kinds = new Set(Array.from({ length: 40 }, (_, i) => ruinKind(`world-${i}`, 'ruins_0')));
    expect([...kinds].sort()).toEqual([...RUIN_KINDS].sort());
  });

  it('makes each kind about as common as the others', () => {
    const counts = new Map<string, number>(), N = 2000;
    for (let i = 0; i < N; i++) { const k = ruinKind(`world-${i}`, 'ruins_1'); counts.set(k, (counts.get(k) ?? 0) + 1); }
    for (const k of RUIN_KINDS) expect(counts.get(k)! / N * RUIN_KINDS.length, k).toBeCloseTo(1, 0);
  });
});
