import { describe, expect, it } from 'vitest';
import { Renown, WORTH, withRenown } from './renown';

const dome = { id: 'near:1,2', kind: 'landmark' as const, what: 'a half-submerged dome', x: 10, y: 20 };

describe('Renown', () => {
  it('pays part for a sighting and the rest for the discovery', () => {
    const r = new Renown();
    expect(r.sight(dome, 1)).toBe(WORTH.landmark.sighted);
    expect(r.sight(dome, 2)).toBe(0);
    expect(r.discover({ ...dome, x: 11, y: 21, name: 'Velarion' }, 3)).toBe(WORTH.landmark.discovered);
    expect(r.discover({ ...dome, name: 'Velarion' }, 4)).toBe(0);
    expect(r.total).toBe(WORTH.landmark.sighted + WORTH.landmark.discovered);
    expect(r.find(dome.id)).toMatchObject({ name: 'Velarion', x: 11, y: 21, sighted: 1, discovered: 3 });
  });

  it('pays the whole of it for a discovery never sighted', () => {
    const r = new Renown();
    expect(r.discover({ ...dome, name: 'Velarion' }, 1)).toBe(WORTH.landmark.sighted + WORTH.landmark.discovered);
    expect(r.sight(dome, 2)).toBe(0);
  });

  it('keeps what it has found across a save', () => {
    const r = new Renown();
    r.sight(dome, 1);
    const again = new Renown(JSON.parse(JSON.stringify(r.toSave())));
    expect(again.total).toBe(r.total);
    expect(again.sight(dome, 2)).toBe(0);
  });

  it('says what a find earned', () => {
    expect(withRenown('Sighted a dome', 1)).toBe('Sighted a dome · +1 renown');
    expect(withRenown('Sighted a dome', 0)).toBe('Sighted a dome');
  });
});
