import { describe, it, expect } from 'vitest';
import { HARVEST } from './harvest';
import { HERDS } from './herds';
import { Inventory } from './inventory';

describe('harvest', () => {
  it('gives meat and a pelt from every animal there is', () => {
    for (const kind of Object.values(HERDS).flatMap(h => h.members)) {
      expect(HARVEST[kind]?.meat, kind).toBeGreaterThan(0);
      expect(HARVEST[kind].pelts, kind).toBeGreaterThan(0);
    }
  });

  it('goes in the pack, and is saved with it', () => {
    const pack = new Inventory();
    pack.add('meat', 8); pack.add('pelts'); pack.add('meat', 1);
    const loaded = new Inventory(pack.toSave());
    expect([loaded.count('meat'), loaded.count('pelts')]).toEqual([9, 1]);
  });
});
