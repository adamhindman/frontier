import { describe, expect, it } from 'vitest';
import { BOW, Paddling } from './paddling';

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

  it('turns the further the longer you hold the turn, up to a whole stroke', () => {
    const turnFor = (held: number) => {
      const p = new Paddling();
      run(p, held, 0, 1);
      run(p, 4, 0, 0);
      return p.heading;
    };
    const tap = turnFor(0.1), half = turnFor(0.35), whole = turnFor(0.65), longer = turnFor(0.9);
    expect(tap).toBeGreaterThan(0);
    expect(tap).toBeLessThan(whole * 0.2);
    expect(half).toBeGreaterThan(tap * 2);
    expect(half).toBeLessThan(whole * 0.8);
    expect(longer).toBeCloseTo(whole, 2); // holding on past the pull doesn't add to it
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

  it('is carried by the current, and swung round where it runs faster at one end', () => {
    const p = new Paddling();
    // A current running east, faster at the bow (north) than the stern.
    const water = { bow: { x: 4, y: 0 }, mid: { x: 3, y: 0 }, stern: { x: 2, y: 0 } };
    for (let t = 0; t < 10; t += DT) p.update(DT, 0, 0, TOP, water);
    expect(p.vx).toBeGreaterThan(2.5);
    expect(p.heading).toBeLessThan(-0.5); // the bow pushed east: turned right
  });

  // Paddles from (0, 0) with stone about, and says where you end up.
  const paddle = (p: Paddling, at: { x: number; y: number }, seconds: number, forward: number, turn: number, hits: (x: number, y: number) => boolean, flow = { x: 0, y: 0 }) => {
    for (let t = 0; t < seconds; t += DT) {
      const m = p.fend(at.x, at.y, p.update(DT, forward, turn, TOP, { bow: flow, mid: flow, stern: flow }), hits);
      at.x += m.dx; at.y += m.dy;
    }
    return at;
  };

  it('stops with its bow against stone, and can back off', () => {
    const p = new Paddling(), wall = (_: number, y: number) => y < -20;
    const at = paddle(p, { x: 0, y: 0 }, 15, 1, 0, wall);
    expect(at.y - BOW).toBeGreaterThanOrEqual(-20.01);
    expect(at.y - BOW).toBeLessThan(-19);
    expect(paddle(p, at, 8, -1, 0, wall).y).toBeGreaterThan(-12);
  });

  it('can get away from a causeway the current holds it against, whichever way that lies', () => {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      // Stone beyond a line 3 m off in the direction (sin a, -cos a), and a current that way.
      const off = (x: number, y: number) => 3 - (x * Math.sin(a) - y * Math.cos(a));
      const wall = (x: number, y: number) => off(x, y) < 0, flow = { x: Math.sin(a) * 1.5, y: -Math.cos(a) * 1.5 };
      for (const turn of [1, -1]) {
        const p = new Paddling();
        p.heading = -a + turn * Math.PI / 2; // lying along the stone
        const at = paddle(p, { x: 0, y: 0 }, 10, 0, 0, wall, flow);
        expect(off(at.x, at.y), `pinned, ${a}`).toBeLessThan(1);
        paddle(p, at, 4, 1, turn, wall, flow);
        paddle(p, at, 12, 1, 0, wall, flow);
        expect(off(at.x, at.y), `away, ${a}, ${turn}`).toBeGreaterThan(5);
      }
    }
  });
});
