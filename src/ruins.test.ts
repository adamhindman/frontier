import { describe, it, expect } from 'vitest';
import { bearingOf, jitteredBearingDeg, milesBetween, planCapital, planRuinsChain, ruinsClue, type Tile } from './ruins';

const start = { tileX: 10, tileY: -20 };
const legs = [25, 125, 150, 200];
const plan = (known?: (i: number) => Tile | undefined) =>
  planRuinsChain({ seed: 'abc', start, legMiles: legs, isBlocked: x => x % 3 === 0, known });

describe('planRuinsChain', () => {
  it('keeps each leg within 15% of its length and off blocked tiles', () => {
    const { sites } = plan();
    [start, ...sites].slice(0, -1).forEach((from, i) => {
      expect(Math.abs(milesBetween(from, sites[i]) / legs[i] - 1)).toBeLessThan(0.16);
      expect(sites[i].tileX % 3).not.toBe(0);
    });
  });

  it('does not move later sites when earlier ones come from a save', () => {
    const fresh = plan();
    const reloaded = plan(i => (i === 1 ? fresh.sites[1] : undefined));
    expect(reloaded.sites).toEqual(fresh.sites);
    expect(reloaded.headingDeg).toBe(fresh.headingDeg);
  });

  it('relaxes the filter when sites run out', () => {
    const { sites } = planRuinsChain({ seed: 'abc', start, legMiles: legs, isBlocked: (_x, _y, _from, urgency) => urgency < 0.5 });
    expect(sites[0]).not.toEqual(start);
  });
});

it('puts the capital roughly straight on from the last ruins', () => {
  const { sites, headingDeg } = plan();
  const { site } = planCapital({ seed: 'abc', lastRuins: sites[3], headingDeg, legMiles: 500, isBlocked: () => false });
  const turn = Math.abs(((bearingOf(site.tileX - sites[3].tileX, site.tileY - sites[3].tileY) - headingDeg + 540) % 360) - 180);
  expect(turn).toBeLessThanOrEqual(30.1);
});

it('reads bearings more accurately from a better vantage', () => {
  const to = { tileX: 4000, tileY: 3000 }, truth = bearingOf(to.tileX - start.tileX, to.tileY - start.tileY);
  const error = (v: number) => Math.abs(jitteredBearingDeg(start, to, v) - truth);
  expect(error(1)).toBeCloseTo(error(0) * 0.4);
});

it('points to the next ruins, then the capital', () => {
  expect(ruinsClue({ index: 0, start, next: { tileX: 10, tileY: -220 }, finalHint: 'x' })[1]).toContain('About 10 mi N');
  expect(ruinsClue({ index: 3, start, finalHint: 'Follow the stone.' })[1]).toBe('Follow the stone.');
});
