import { describe, it, expect } from 'vitest';
import { HOOFED, buildHoofed } from './animalShapes';
import { GALLOP, POSE_SIZE, TROT, WALK, gaitMix, motionAt, pose, watch } from './animalMotion';

const rigs = Object.keys(HOOFED).map(kind => ({ kind, rig: buildHoofed(kind).rig }));
const walkers = rigs.filter(r => !r.rig.hops);
const out = new Float32Array(POSE_SIZE);

describe('animal motion', () => {
  it('blends gaits by pace, one at a time at their own paces', () => {
    for (const p of [0, 0.5, 1, 1.5, 2, 3]) expect(gaitMix(p).reduce((a, b) => a + b)).toBeCloseTo(1);
    expect(gaitMix(WALK)[0]).toBe(1);
    expect(gaitMix(TROT)[1]).toBe(1);
    expect(gaitMix(GALLOP)[2]).toBe(1);
  });

  it('stands square when still and at ease', () => {
    for (const { rig } of walkers) {
      const m = motionAt(0.3);
      expect([...pose(rig, m, out)].every(v => v === 0)).toBe(true);
    }
  });

  it('a rabbit crouches when still, sits up when alert, and lollops with its hind feet together', () => {
    const rig = buildHoofed('rabbit').rig, m = motionAt();
    pose(rig, m, out);
    expect(out[12]).toBeLessThan(0);                // crouched low
    expect(out[6]).toBeGreaterThan(1);              // hind feet drawn up under it
    m.alert = 1;
    pose(rig, m, out);
    expect(out[13]).toBeLessThan(-0.3);             // front up
    m.alert = 0;
    m.speed = WALK * Math.sqrt(9.8 * rig.leg);
    let together = 0, fore = 0;
    for (let i = 0; i < 100; i++) {
      m.phase = i / 100;
      pose(rig, m, out);
      if ((out[6] > 0.05) === (out[7] > 0.05)) together++;
      if ((out[4] > 0.05) !== (out[5] > 0.05)) fore++;
    }
    expect(together).toBeGreaterThan(90);
    expect(fore).toBeGreaterThan(5);                // the fore paws one after the other
  });

  it('keeps every leg on the ground some of each stride at a walk, and lifts each in turn', () => {
    for (const { kind, rig } of walkers) {
      const m = motionAt();
      m.speed = WALK * Math.sqrt(9.8 * rig.leg);
      const lifted = [0, 0, 0, 0], grounded = [0, 0, 0, 0];
      for (let i = 0; i < 100; i++) {
        m.phase = i / 100;
        pose(rig, m, out);
        for (let leg = 0; leg < 4; leg++) (out[4 + leg] > 0.05 ? lifted : grounded)[leg]++;
      }
      expect(lifted.every(n => n > 20 && n < 50), kind).toBe(true);
      // A walk stands on two or three feet, never fewer.
      for (let i = 0; i < 100; i++) {
        m.phase = i / 100;
        pose(rig, m, out);
        expect([4, 5, 6, 7].filter(k => out[k] > 0.05).length, `${kind} at ${i}`).toBeLessThanOrEqual(2);
      }
    }
  });

  it('turns to watch: the head for something near ahead, the body too for something behind', () => {
    const near = motionAt();
    for (let i = 0; i < 120; i++) watch(near, 0.6, 1 / 60);
    expect(near.look).toBeCloseTo(0.6, 2);
    expect(Math.abs(near.turn)).toBeLessThan(1e-6);

    const behind = motionAt();
    let heading = 0;
    const target = 2.8; // nearly behind, to its left
    for (let i = 0; i < 600; i++) {
      watch(behind, target - heading, 1 / 60);
      heading += behind.turn / 60;
    }
    expect(heading + behind.look).toBeCloseTo(target, 1);
    expect(Math.abs(behind.look)).toBeLessThanOrEqual(0.9 + 1e-3);
  });

  it('brings the muzzle down to graze for all but the moose, which browses', () => {
    expect(rigs.filter(r => !r.rig.grazes).map(r => r.kind)).toEqual(['moose']);
  });
});
