import { describe, expect, it } from 'vitest';
import { Briefing, PASSAGES } from './briefing';
import { GEAR, THINGS } from './commodoresTent';

describe('the briefing', () => {
  it('names the City', () => {
    expect(PASSAGES.flatMap(p => p.lines).join()).toContain('Aurantium');
  });

  it('gives you each key with the thing it’s for', () => {
    const b = new Briefing(GEAR);
    expect(b.allows('KeyQ')).toBe(false);
    expect(b.allows('KeyK')).toBe(true);
    b.isTaking = true;
    expect(['KeyQ', 'KeyM'].map(k => b.allows(k))).toEqual([false, false]);
    for (const g of GEAR) {
      expect(b.isDone).toBe(false);
      b.take(g.id);
      for (const key of g.keys) expect(b.allows(key), key).toBe(true);
    }
    expect(b.isDone).toBe(true);
  });

  it('says what you’ve forgotten', () => {
    const b = new Briefing(GEAR);
    for (const g of GEAR) if (g.id !== 'rifle') b.take(g.id);
    expect(b.forgotten.lines.join()).toContain('Still in the tent: the rifle.');
  });

  it('has something short to say of everything in the tent', () => {
    for (const { id, lines } of [...GEAR, ...THINGS]) {
      expect(lines.length, id).toBeGreaterThan(0);
      expect(lines.join(' ').split(' ').length, id).toBeLessThan(50);
    }
  });
});
