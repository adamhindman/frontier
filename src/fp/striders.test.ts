import { describe, it, expect } from 'vitest';
import { currentAt } from './current';
import { GATHERS, HOLDS, isCalm, Striders, type Stride } from './striders';
import { createTerrain, SEA_ELEV } from './terrain';

const LAND: Stride = { wet: false, calm: true, running: true, fast: true }, LAKE: Stride = { ...LAND, wet: true };
const DT = 1 / 60;
// Goes on for `seconds`, or till something happens; how long that took, and what it was.
function go(s: Striders, how: Stride, seconds: number) {
  for (let t = 0; t < seconds; t += DT) { const now = s.update(DT, how); if (now) return { t, now }; }
  return { t: seconds, now: null };
}

describe('the Water Striders', () => {
  it('hold you up for a few seconds if you run out from the bank', () => {
    const s = new Striders();
    go(s, LAND, 1);
    expect(s.update(DT, LAKE)).toBe('up');
    const { t, now } = go(s, LAKE, 60);
    expect(now).toBe('sunk');
    expect(t).toBeCloseTo(HOLDS, 0);
    expect(go(s, LAKE, 20).now).toBeNull(); // and not again till you've been ashore
    go(s, LAND, 0.5);
    expect(s.update(DT, LAKE)).toBeNull();  // for long enough
    go(s, LAND, GATHERS);
    expect(s.update(DT, LAKE)).toBe('up');
  });

  it('work on lakes, the sea and moderate rivers, but not on rapids', () => {
    const t = createTerrain('striders');
    let lakes = 0, moderate = 0, rapids = 0, sea = 0;
    for (let y = 0; y < 1500; y += 5) for (let x = 0; x < 1500; x += 5) {
      const s = t.sample(x, y);
      if (s.wet <= 0) continue;
      const calm = isCalm(t, x, y, 6, 1), { speed, rough } = currentAt(t, x, y, 1, 6, 1);
      if (s.lake > 0) { lakes++; expect(calm).toBe(true); }
      else if (s.elev < SEA_ELEV) { sea++; expect(calm).toBe(true); }
      else if (speed > 0.8) { rapids++; expect(calm).toBe(false); }
      else if (speed > 0.1 && !rough) { moderate++; expect(calm).toBe(true); }
    }
    for (const n of [lakes, moderate, rapids, sea]) expect(n).toBeGreaterThan(0);
  });

  it('let you sink if you stop, or come to rapids', () => {
    for (const how of [{ ...LAKE, running: false }, { ...LAKE, calm: false }]) {
      const s = new Striders();
      go(s, LAND, 1);
      expect(s.update(DT, how)).toBeNull(); // nor do they take you to begin with
      go(s, LAND, 1);
      s.update(DT, LAKE);
      expect(s.isUp).toBe(true);
      const { t, now } = go(s, how, 5);
      expect(now).toBe('sunk');
      expect(t).toBeLessThan(0.5);
      expect(s.isUp).toBe(false);
    }
  });

  it('take you from a standing start at the water’s edge, but not if you get nowhere', () => {
    const s = new Striders();
    go(s, LAND, 1);
    expect(s.update(DT, { ...LAKE, fast: false })).toBe('up');
    expect(go(s, { ...LAKE, fast: false }, 0.3).now).toBeNull();
    expect(go(s, LAKE, 1).now).toBeNull();
    expect(go(s, { ...LAKE, fast: false }, 1).now).toBe('sunk');
  });

  it('are done with once you’re across', () => {
    const s = new Striders();
    go(s, LAND, 1); s.update(DT, LAKE); go(s, LAKE, 2);
    expect(s.isUp).toBe(true);
    expect(s.update(DT, LAND)).toBeNull();
    expect(s.isUp).toBe(false);
  });
});
