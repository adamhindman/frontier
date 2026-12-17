import { describe, it, expect } from 'vitest';
import { footingLost } from './current';

describe('footingLost', () => {
  it('lets you stand to the knee, and carries you off by the chest', () => {
    expect(footingLost(0)).toBe(0);
    expect(footingLost(0.35)).toBe(0);
    expect(footingLost(0.8)).toBeGreaterThan(0.3);
    expect(footingLost(0.8)).toBeLessThan(0.8);
    expect(footingLost(1.3)).toBe(1);
  });
});
