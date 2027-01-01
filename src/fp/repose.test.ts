import { describe, it, expect } from 'vitest';
import { Repose } from './repose';

const run = (r: Repose, seconds: number, resting: boolean, each = () => {}) => {
  for (let t = 0; t < seconds; t += 0.05) { r.update(0.05, resting, false); each(); }
};

describe('Repose', () => {
  it('lies you down before your eyes close, in bed', () => {
    const r = new Repose();
    r.start(true);
    expect(r.away).toBe(1);
    run(r, 5, true, () => { if (r.down < 1) expect(r.lids).toBe(0); });
    expect([r.down, r.lids, r.away]).toEqual([1, 1, 0]);
    expect(r.isSettling(true)).toBe(false);
  });

  it('gets you to the bedside before you lie down, if there’s a roof to go round', () => {
    const r = new Repose();
    r.start(true, 1);
    run(r, 0.7, true, () => expect(r.down).toBe(0));
    expect(r.away).toBeLessThan(0.3);
    expect(r.isSettling(true)).toBe(true);
    run(r, 5, true);
    expect([r.down, r.lids, r.away]).toEqual([1, 1, 0]);
  });

  it('only closes your eyes anywhere else', () => {
    const r = new Repose();
    r.start(false);
    expect(r.isSettling(true)).toBe(false);
    run(r, 2, true, () => expect(r.down).toBe(0));
    expect(r.lids).toBe(1);
  });

  it('opens your eyes, then gets you up', () => {
    const r = new Repose();
    r.start(true);
    run(r, 5, true);
    run(r, 0.3, false);
    expect(r.lids).toBeLessThan(1);
    expect(r.down).toBe(1);
    run(r, 4, false);
    expect([r.down, r.lids]).toEqual([0, 0]);
  });
});
