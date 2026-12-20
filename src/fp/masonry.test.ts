import { describe, it, expect } from 'vitest';
import { masonry, roundWall, stack } from './masonry';
import { Builder } from './modelBuilder';

const box = (draw: (b: Builder) => void) => {
  const b = new Builder('wall');
  draw(b);
  const g = b.build().geometry;
  g.computeBoundingBox();
  return g.boundingBox!;
};

describe('masonry', () => {
  it('builds a level wall to just the height and length asked for', () => {
    for (const top of [1, 2.35, 3.2]) {
      const { min, max } = box(b => masonry(b, { long: 6, thick: 0.5, base: 0, top }));
      expect(max.y).toBeCloseTo(top, 1);
      expect(max.x - min.x).toBeCloseTo(6, 1);
    }
  });

  it('leaves openings open', () => {
    const b = new Builder('door');
    masonry(b, { long: 6, thick: 0.5, base: 0, top: 3, holes: [[-0.6, 0.6, 0, 2]] });
    const p = b.build().geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 1.95) expect(Math.abs(p.getX(i))).toBeGreaterThan(0.57);
  });

  it('builds round walls and blocks to size', () => {
    const tower = box(b => roundWall(b, { r0: 4, y0: 0, y1: 10, thick: 0.8 })), step = box(b => stack(b, { w: 3, d: 2, y0: 0, y1: 1.2 }));
    expect(tower.max.y).toBeCloseTo(10, 1);
    expect(tower.max.x).toBeLessThan(4.5);
    expect(step.max.y).toBeCloseTo(1.2, 1);
    expect(step.max.x - step.min.x).toBeCloseTo(3, 0);
  });
});
