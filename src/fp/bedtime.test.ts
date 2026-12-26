import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hoursFor, isAbed, leapt, wakeful } from './bedtime';
import { randomFrom } from './landmarks';
import type { Village } from './village';
import { PLACES } from './villagePlaces';

describe('bedtimes', () => {
  it('come at different times: children first, the chief or elder last', () => {
    const rand = randomFrom('beds'), many = (who: Parameters<typeof hoursFor>[0]) => Array.from({ length: 200 }, () => hoursFor(who, rand).bed);
    const grown = many({}), children = many({ child: true }), heads = many({ isHead: true });
    expect(Math.max(...children)).toBeLessThan(Math.min(...grown));
    expect(Math.min(...heads)).toBeGreaterThanOrEqual(23);
    expect(Math.max(...grown) - Math.min(...grown)).toBeGreaterThan(2);
  });

  it('last past midnight till morning', () => {
    const late = { bed: 24.2, rise: 6 };
    expect([12, 23.9, 0.1, 0.3, 5.9, 6.1].map(h => isAbed(late, h))).toEqual([false, false, false, true, true, false]);
  });

  it('tell a leap in time from its passing, over midnight too', () => {
    expect(leapt(23.99, 0.01)).toBe(false);
    expect(leapt(10.5, 23)).toBe(true);
    expect(leapt(23, 10.5)).toBe(true);
  });

  it('keep the watch and one at the fire up, but no children', () => {
    expect([...wakeful([{ role: 'the chief', as: 'chief' }, { role: 'someone at the fire', child: true }, { role: 'someone at the fire' }, { role: 'the lampkeeper', as: 'keeper' }])].sort()).toEqual([2, 3]);
    expect(wakeful([{ role: 'the elder', as: 'elder' }]).size).toBe(0);
  });
});

describe('a village at night', () => {
  const at = (village: Village, hour: number, unseen = false, eye: THREE.Vector3 | null = new THREE.Vector3(0, 1.6, 0)) => village.update(0.05, 0, 1, eye, { hour, unseen });

  it('come upon after midnight is already abed, its goods put away, and can’t be spoken to or shot', () => {
    const village = PLACES['Hargan village 1']();
    at(village, 2);
    expect(village.people.filter(v => !v.abed).length).toBeLessThanOrEqual(3);
    expect(village.riders.every(r => r.gone)).toBe(true);
    const { ware, at: spot } = village.laidOut[0], down = new THREE.Vector3(0, -1, 0);
    expect(village.wareOn(spot.clone().setY(spot.y + 1.6), down, 4)).toBeNull();
    const v = village.people.find(p => p.abed)!, { x, y, z } = v.person.position;
    expect(v.person.visible).toBe(false);
    expect(village.villagerOn(new THREE.Vector3(x + 2, y + 1.2, z), new THREE.Vector3(-1, 0, 0), 4)?.villager).not.toBe(v);
    expect(village.passedBy(new THREE.Vector3(x + 2, y + 1.2, z), new THREE.Vector3(-1, 0, 0), 4, 1).some(p => p.villager === v)).toBe(false);
    at(village, 10);
    expect(village.people.some(p => p.abed)).toBe(false);
    expect(village.wareOn(spot.clone().setY(spot.y + 1.6), down, 4)?.ware).toBe(ware);
  });

  it('has riders stay while you’re near, and go once your eyes are shut', () => {
    const village = PLACES['Hargan village 1'](), near = village.riders[0].beast.group.position.clone().setY(1.6);
    at(village, 20.9, false, near); at(village, 21.1, false, near);
    expect(village.riders[0].gone).toBe(false);
    at(village, 21.2, true, near);
    expect(village.riders[0].gone).toBe(true);
  });

  it('has someone you’re speaking to stay till you’ve done, then go', () => {
    const village = PLACES['two Aurenni families’ home'](), elder = village.head!, bed = elder.night?.bed ?? 23.3;
    at(village, 22.95);
    const eye = elder.person.position.clone().setY(1.6); eye.x += 1.5;
    village.attend(elder);
    for (let i = 0; i < 100; i++) at(village, Math.min(23.5, bed + i * 0.01) % 24, false, eye);
    expect(elder.night!.phase).toBe('up');
    for (let i = 0; i < 20; i++) at(village, 23.5, false, new THREE.Vector3(40, 1.6, 0));
    expect(elder.night!.phase).not.toBe('up');
  });

  it('leaves those you’ve shot where they fell', () => {
    const village = PLACES['two Aurenni families’ home'](), v = village.people[1];
    at(village, 20);
    village.wound(v);
    at(village, 3);
    expect(v.abed).toBeFalsy();
    expect(v.person.visible).toBe(true);
  });
});
