import * as THREE from 'three';
import { describe, it, expect } from 'vitest';
import { eyesOf } from './animalHits';
import { buildHoofed } from './animalShapes';
import { motionAt } from './animalMotion';
import { Eyeshine, firelit } from './eyeshine';
import type { Animal } from './herds';

// A wolf 28 m north of you (you're at the origin), facing `heading`: 0 is towards you.
const wolf = (heading: number, x = 0) => ({
  kind: 'wolf', rig: buildHoofed('wolf').rig, x, z: -28, y: 0, heading, pitch: 0, roll: 0, lag: 0.05, m: { ...motionAt(), time: 1 },
}) as unknown as Animal;
const EYE = new THREE.Vector3(0, 1.7, 0), FIRE = [{ x: 2, z: 0 }];

// The brightest of the eyes shown, or 0 if none is.
function brightest(a: Animal, fires = FIRE, dark = 1) {
  const shine = new Eyeshine();
  shine.update([{ animals: [a] }], EYE, fires, dark, 0, 500, 1);
  const bright = shine.points.geometry.getAttribute('bright');
  return shine.points.visible ? Math.max(bright.getX(0), bright.getX(1)) : 0;
}

describe('eyeshine', () => {
  it('is where the eyes are, either side of the head', () => {
    const { eyes, way } = eyesOf(wolf(0));
    expect(way.z).toBeGreaterThan(0.8);
    for (const e of eyes) { expect(e.y).toBeGreaterThan(0.6); expect(e.y).toBeLessThan(1.3); }
    expect(eyes[0].distanceTo(eyes[1])).toBeGreaterThan(0.1);
  });

  it('shows in wolves looking at you by a fire in the dark, and not otherwise', () => {
    expect(brightest(wolf(0))).toBeGreaterThan(0.6);
    expect(brightest(wolf(Math.PI))).toBe(0);
    expect(brightest(wolf(0), [])).toBe(0);
    expect(brightest(wolf(0), FIRE, 0)).toBe(0);
    expect(brightest({ ...wolf(0), kind: 'stag' })).toBe(0);
  });

  it('fades with the distance of the eyes, and of you, from the fire', () => {
    const you = { x: 0, z: 0 }, way = { x: 0, z: -1 };
    expect(firelit({ x: 0, z: 28 }, way, you, FIRE)).toBe(1);
    expect(firelit({ x: 0, z: 45 }, way, you, FIRE)).toBeLessThan(0.8);
    expect(firelit({ x: 0, z: 80 }, way, you, FIRE)).toBe(0);
    expect(firelit({ x: 0, z: 28 }, way, { x: 0, z: -40 }, FIRE)).toBe(0);
  });

  it('shows only in those facing the fire, not side-on to it, nor facing you but not the fire', () => {
    expect(brightest(wolf(0.3))).toBeGreaterThan(0.6);
    expect(brightest(wolf(Math.PI / 2))).toBe(0);
    expect(brightest(wolf(-1.1))).toBe(0);
    // You're 12 m from the fire, and it's close by, looking at you with the fire off to its side.
    expect(firelit({ x: 0, z: 5 }, { x: 0, z: -1 }, { x: 0, z: 0 }, [{ x: 12, z: 5 }])).toBe(0);
  });
});
