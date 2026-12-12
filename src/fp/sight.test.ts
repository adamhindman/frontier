import { describe, it, expect } from 'vitest';
import { castToGround, canSee } from './sight';

const flat = () => 0;
const ridge = (x: number) => (Math.abs(x - 500) < 30 ? 50 : 0);

describe('sight', () => {
  it('finds where a ray lands', () => {
    const s = Math.SQRT1_2;
    const hit = castToGround({ x: 0, y: 100, z: 0 }, { x: s, y: -s, z: 0 }, 1000, flat)!;
    expect(hit.x).toBeCloseTo(100, 0);
    expect(hit.distance).toBeCloseTo(141.4, 0);
  });
  it('misses when looking up or past the limit', () => {
    expect(castToGround({ x: 0, y: 2, z: 0 }, { x: 1, y: 0, z: 0 }, 1000, flat)).toBeNull();
    expect(castToGround({ x: 0, y: 900, z: 0 }, { x: 0, y: -1, z: 0 }, 500, flat)).toBeNull();
  });
  it('is blocked by a ridge, but not from above it', () => {
    const target = { x: 1000, y: 15, z: 0 };
    expect(canSee({ x: 0, y: 2, z: 0 }, target, ridge)).toBe(false);
    expect(canSee({ x: 0, y: 120, z: 0 }, target, ridge)).toBe(true);
  });
});
