import { describe, expect, it } from 'vitest';
import { COMMODORE_AT, DOOR, GEAR, TABLE, WAY_IN, YOU, buildTent } from './commodoresTent';
import { Solids, type Block } from './solids';

const STEP = 0.1, OUT = 5; // metres: how finely it's searched, and how far seaward is well outside

// Whether you can walk from where you're briefed to outside the tent, with a
// little more room to spare than you need (0.3 m is your own half width).
function canLeave(body: number, ...extra: Block[]): boolean {
  const solids = new Solids();
  solids.add('tent', 0, 0, [...buildTent().solid.map(s => ({ ...s, rot: s.rot ?? 0 })), ...extra]);
  const seen = new Set(['0,0']), queue: [number, number][] = [[0, 0]];
  for (let next = queue.shift(); next; next = queue.shift()) {
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const i = next[0] + di, k = next[1] + dk, x = YOU.x + i * STEP, z = YOU.z + k * STEP;
      if (seen.has(`${i},${k}`) || solids.blocked(x, z, 0.05, body)) continue;
      if (Math.abs(z) > OUT || Math.abs(x) > OUT + 1.5) return true;
      seen.add(`${i},${k}`); queue.push([i, k]);
    }
  }
  return false;
}

describe('the commodore’s tent', () => {
  it('has room to walk round the table and out of the door', () => { expect(canLeave(0.4)).toBe(true); });

  it('has no other way out', () => {
    expect(canLeave(0.3, { x: DOOR.x, z: -3.7, rot: 0, w: DOOR.half * 2, d: 0.4, y0: -1, y1: 3 })).toBe(false);
  });

  it('has nothing in the way as you walk in to be briefed', () => {
    const solids = new Solids();
    solids.add('tent', 0, 0, buildTent().solid.map(s => ({ ...s, rot: s.rot ?? 0 })));
    for (const [i, to] of WAY_IN.slice(1).entries()) for (let t = 0; t <= 1; t += 0.02) {
      const from = WAY_IN[i], x = from.x + (to.x - from.x) * t, z = from.z + (to.z - from.z) * t;
      expect(solids.blocked(x, z, 0.05, 0.4), `${x}, ${z}`).toBe(false);
    }
  });

  it('has the commodore across the table from you, and you nearer the door', () => {
    expect(YOU.z).toBeLessThan(TABLE.z - TABLE.d / 2);
    expect(COMMODORE_AT.z).toBeGreaterThan(TABLE.z + TABLE.d / 2);
    expect(GEAR.find(g => g.id === 'backpack')!.box[2]).toBeLessThan(TABLE.z - TABLE.d / 2);
  });

  it('has all your gear within reach of where you stand', () => {
    for (const { id, box: [x, y, z] } of GEAR) expect(Math.hypot(x - YOU.x, y - 1.7, z - YOU.z), id).toBeLessThan(3.5);
  });
});
