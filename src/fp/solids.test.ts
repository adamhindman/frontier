import { describe, expect, it } from 'vitest';
import { Solids, type Block } from './solids';

// Something from z = 0 to z = `deep` ahead of you, with its top at `y1`; you're at z = -0.35, up against it.
const before = (y1: number, deep = 4, more: Block[] = []) => {
  const solids = new Solids();
  solids.add('it', 0, deep / 2, [{ x: 0, z: deep / 2, rot: 0, w: 4, d: deep, y0: y1 - 0.15, y1 }, ...more]);
  return solids;
};
const up = (solids: Solids, dz = 1) => solids.mantle(0, -0.35, 0, dz, 0);

describe('hauling yourself up onto something', () => {
  it('puts you on a deck too high to step onto', () => {
    for (const top of [0.7, 0.9, 1.15]) {
      const solids = before(top), spot = up(solids);
      expect(spot, `${top} m`).toMatchObject({ top, beyond: true });
      expect(solids.floorAt(spot!.x, spot!.z, spot!.top)).toBe(top);
      expect(solids.blocked(spot!.x, spot!.z, spot!.top)).toBe(false);
    }
  });

  it('is only for what is too high to step onto, and low enough to reach', () => {
    expect(up(before(0.5))).toBeNull();
    expect(up(before(1.3))).toBeNull();
    expect(up(before(0.9), -1)).toBeNull(); // facing away
    expect(before(0.9).mantle(0, -1.5, 0, 1, 0)).toBeNull(); // too far off
  });

  it('needs room up there', () => {
    expect(up(before(0.9, 0.2))).toBeNull(); // a thin wall
    expect(up(before(0.9, 4, [{ x: 0, z: 2, rot: 0, w: 4, d: 4, y0: 2, y1: 2.2 }]))).toBeNull(); // a low roof
    expect(up(before(0.9, 1))).toMatchObject({ beyond: false }); // nowhere to walk on to
  });
});
