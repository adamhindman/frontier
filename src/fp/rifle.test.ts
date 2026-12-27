import { describe, it, expect } from 'vitest';
import { Inventory, STARTING_GEAR } from './inventory';
import { Rifle, rifleTuning } from './rifle';

const STEP = 1 / 60;
const pass = (rifle: Rifle, seconds: number, busy = false) => {
  const heard = [];
  for (let t = 0; t < seconds; t += STEP) { const s = rifle.update(STEP, busy); if (s) heard.push(s); }
  return heard;
};
const aimed = (inventory = new Inventory()) => {
  const rifle = new Rifle(inventory);
  rifle.toggle(); pass(rifle, 0.5);
  rifle.toggleAim(); pass(rifle, 0.5);
  return { rifle, inventory };
};

describe('the pack', () => {
  it('holds your starting gear in a new game, and in a save from before there was one', () => {
    expect(new Inventory().toSave()).toMatchObject(STARTING_GEAR);
  });
  it('keeps its counts, and gives up only what it has', () => {
    const pack = new Inventory({ rifle: 1, cartridges: 2 });
    expect(pack.take('cartridges', 3)).toBe(false);
    expect(pack.take('cartridges', 2)).toBe(true);
    expect(new Inventory(pack.toSave()).count('cartridges')).toBe(0);
    expect(pack.contents.map(c => c.item)).toEqual(['rifle']);
  });
});

describe('the rifle', () => {
  it('fires only from your eye, a cartridge a shot', () => {
    const inventory = new Inventory(), rifle = new Rifle(inventory);
    expect(rifle.fire()).toBe(false);
    rifle.toggle(); pass(rifle, 1);
    expect(rifle.fire()).toBe(false);
    rifle.toggleAim(); pass(rifle, 1);
    expect(rifle.fire()).toBe(true);
    expect(inventory.count('cartridges')).toBe(STARTING_GEAR.cartridges! - 1);
  });

  it('takes its time to load, out of sight, then comes back ready to aim', () => {
    const { rifle } = aimed();
    rifle.fire();
    const heard = pass(rifle, rifleTuning.reload / 2);
    expect(rifle.raised).toBe(0);
    rifle.toggleAim(); // too soon
    heard.push(...pass(rifle, rifleTuning.reload / 2 - 0.1));
    expect(rifle.isLoaded).toBe(false);
    pass(rifle, 0.2);
    expect([rifle.isLoaded, rifle.raised, rifle.aimed, rifle.fire()]).toEqual([true, 1, 0, false]);
    expect(heard).toEqual(['ram', 'cock']);
    rifle.toggleAim(); pass(rifle, 0.5);
    expect(rifle.fire()).toBe(true);
  });

  it('waits to be loaded while your hands are busy, or it’s put away', () => {
    const { rifle } = aimed();
    rifle.fire();
    pass(rifle, 1);
    pass(rifle, 10, true);
    expect([rifle.isLoaded, rifle.raised]).toEqual([false, 0]);
    rifle.toggle(); pass(rifle, 10); rifle.toggle();
    expect(rifle.isLoaded).toBe(false);
    pass(rifle, rifleTuning.reload);
    expect(rifle.isLoaded).toBe(true);
  });

  it('can’t be held up for long with a bad wrist, and takes twice as long to load', () => {
    const { rifle } = aimed(), hurt = (seconds: number) => { for (let t = 0; t < seconds; t += STEP) rifle.update(STEP, false, 1); };
    hurt(2);
    expect(rifle.isReady).toBe(true);
    hurt(1.5);
    expect(rifle.aimed).toBe(0);
    rifle.toggleAim(); hurt(1.2);
    expect(rifle.fire()).toBe(true);
    hurt(rifleTuning.reload * 1.5);
    expect(rifle.isLoaded).toBe(false);
    hurt(rifleTuning.reload * 0.6);
    expect(rifle.isLoaded).toBe(true);
  });

  it('is put away after the last cartridge, and stays away without any', () => {
    const { rifle } = aimed(new Inventory({ rifle: 1, cartridges: 1 }));
    expect(rifle.fire()).toBe(true);
    pass(rifle, 2);
    expect([rifle.out, rifle.raised]).toEqual([false, 0]);
    expect(rifle.toggle()).toMatch(/no cartridges/);
  });
});
