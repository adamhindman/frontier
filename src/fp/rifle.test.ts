import { describe, it, expect } from 'vitest';
import { Inventory, STARTING_GEAR } from './inventory';
import { SOAKED_FROM, WET_FROM, WET_PENALTY_ICY, WET_PENALTY_SOAKED } from '../playerStats';
import { Rifle, ballPath, misfireChance, rifleTuning } from './rifle';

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

  it('never misfires till you’re wet enough to be told, then more the wetter you are', () => {
    expect([0, WET_FROM - 0.1].map(misfireChance)).toEqual([0, 0]);
    expect(misfireChance(WET_FROM)).toBeCloseTo(0.1);
    expect(misfireChance(SOAKED_FROM)).toBeCloseTo(0.32, 2);
    expect(misfireChance(WET_PENALTY_SOAKED)).toBeCloseTo(0.5);
    expect(misfireChance(WET_PENALTY_ICY)).toBeCloseTo(0.5); // no worse for icy water
  });

  it('costs you the cartridge and the reload when it misfires, but doesn’t kick', () => {
    const { rifle, inventory } = aimed();
    expect(rifle.fire(true)).toBe(true);
    expect([rifle.kick, rifle.isLoaded, inventory.count('cartridges')]).toEqual([0, false, STARTING_GEAR.cartridges! - 1]);
    expect(pass(rifle, rifleTuning.reload + 0.1)).toEqual(['ram', 'cock']);
    expect(rifle.isLoaded).toBe(true);
  });
});

describe('the ball', () => {
  const eye = { x: 5, y: 100, z: -3 };
  // How far above the line of the sights it is, `far` metres out, fired level.
  const above = (far: number) => {
    const legs = ballPath(eye, { x: 0, y: 0, z: -1 }, far), { from, dir, length } = legs[legs.length - 1];
    return from.y + dir.y * length - eye.y;
  };

  it('strikes where the sights point at the distance they’re set for, and lower and lower past it', () => {
    expect(above(rifleTuning.zero)).toBeCloseTo(0, 6);
    for (let d = 5; d < rifleTuning.zero; d += 5) {
      expect(above(d)).toBeGreaterThan(0);
      expect(above(d)).toBeLessThan(0.05);
    }
    expect(above(100)).toBeLessThan(-0.1);
    expect(above(100)).toBeGreaterThan(-0.4);
    expect(above(200)).toBeLessThan(-1.5);
  });

  it('flies in one unbroken path, the way it was aimed, whichever way that is', () => {
    for (const aim of [{ x: 0.6, y: 0, z: 0.8 }, { x: 0.36, y: 0.8, z: -0.48 }, { x: 0, y: -1, z: 0 }]) {
      const legs = ballPath(eye, aim, 350);
      expect(legs[0].from).toEqual(eye);
      expect(legs[0].dir.x * aim.x + legs[0].dir.y * aim.y + legs[0].dir.z * aim.z).toBeGreaterThan(0.9999);
      legs.slice(1).forEach((leg, i) => {
        const was = legs[i];
        expect(Math.hypot(leg.dir.x, leg.dir.y, leg.dir.z)).toBeCloseTo(1, 9);
        expect(leg.start).toBeCloseTo(was.start + was.length, 9);
        for (const k of ['x', 'y', 'z'] as const) expect(leg.from[k]).toBeCloseTo(was.from[k] + was.dir[k] * was.length, 9);
      });
    }
  });
});
