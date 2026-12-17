import { describe, expect, it } from 'vitest';
import { Climb } from './climb';

describe('Climb', () => {
  it('heaves you up before taking you over, and ends exactly on the stone', () => {
    const to = { x: 1, y: 2, eye: 3 }, climb = new Climb({ x: 0, y: 0, eye: 1 }, to);
    let at = climb.update(0), seconds = 0;
    expect(at).toEqual({ x: 0, y: 0, eye: 1 });
    while (!climb.done) {
      const next = climb.update(0.05);
      seconds += 0.05;
      expect(next.eye).toBeGreaterThanOrEqual(at.eye);
      expect(next.x).toBeGreaterThanOrEqual(at.x);
      if (seconds < 0.4) expect((next.eye - 1) / 2).toBeGreaterThan(next.x);
      at = next;
    }
    expect(at).toEqual(to);
    expect(seconds).toBeLessThan(1.5);
  });
});
