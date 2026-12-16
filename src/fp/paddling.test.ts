import { describe, expect, it } from 'vitest';
import { Paddling } from './paddling';

const DT = 1 / 60, TOP = 9;
const run = (p: Paddling, seconds: number, forward: number, turn: number, each?: () => void) => {
  for (let t = 0; t < seconds; t += DT) { p.update(DT, forward, turn, TOP); each?.(); }
};

describe('paddling', () => {
  it('comes to about its top speed, surging with each stroke', () => {
    const p = new Paddling();
    run(p, 20, 1, 0);
    let lo = Infinity, hi = -Infinity;
    run(p, 2.6, 1, 0, () => { lo = Math.min(lo, p.speed); hi = Math.max(hi, p.speed); });
    expect((lo + hi) / 2).toBeGreaterThan(TOP * 0.85);
    expect((lo + hi) / 2).toBeLessThan(TOP * 1.15);
    expect(hi - lo).toBeGreaterThan(TOP * 0.08);
  });

  it('glides on when you stop paddling, slowing', () => {
    const p = new Paddling();
    run(p, 20, 1, 0);
    run(p, 2, 0, 0);
    expect(p.speed).toBeGreaterThan(TOP * 0.2);
    expect(p.speed).toBeLessThan(TOP * 0.85);
  });

  it('turns in a wide curve, not on the spot', () => {
    const p = new Paddling();
    let x = 0, y = 0;
    run(p, 30, 0, 1);
    let far = 0;
    const start = { x, y };
    for (let t = 0; t < 20; t += DT) { const m = p.update(DT, 0, 1, TOP); x += m.dx; y += m.dy; far = Math.max(far, Math.hypot(x - start.x, y - start.y)); }
    expect(p.heading).toBeGreaterThan(4);
    expect(far).toBeGreaterThan(10); // metres across the circle it turns in
  });

  it('keeps the paddle on one side, and goes to the side away from a turn', () => {
    const p = new Paddling();
    run(p, 3, 1, 0);
    expect(p.side).toBe(1);
    run(p, 3, 1, -1); // turning right
    expect(p.side).toBe(-1);
    run(p, 3, 1, 0);
    expect(p.side).toBe(-1);
    run(p, 3, 0, 1); // turning left
    expect(p.side).toBe(1);
  });
});
