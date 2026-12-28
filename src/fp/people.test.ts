import { describe, it, expect } from 'vitest';
import { buildHome } from './homeShapes';
import { buildHumbleHome } from './humbleHomes';
import { randomFrom } from './landmarks';
import { ACTS, JOINT, poseOf, sink } from './peopleMotion';
import { buildPerson } from './peopleShapes';
import { NATION_IDS, lookFor, type Look } from './peoples';

const people = NATION_IDS.flatMap(nation => [false, true].map(woman => ({ name: `${nation} ${woman ? 'woman' : 'man'}`, geometry: buildPerson(lookFor(nation, woman, randomFrom(nation))) })));

describe('people', () => {
  it('stand on the ground, at a person’s height', () => {
    for (const { name, geometry } of people) {
      geometry.computeBoundingBox(); // nobody here has a role, or their staff would count
      const { min, max } = geometry.boundingBox!;
      expect(Math.abs(min.y), name).toBeLessThan(0.03);
      expect(max.y, name).toBeGreaterThan(1.7);
      expect(max.y, name).toBeLessThan(2.2);
    }
  });

  it('have every point held fully by real joints', () => {
    for (const { name, geometry } of people) {
      const index = geometry.getAttribute('skinIndex'), weight = geometry.getAttribute('skinWeight');
      let worst = 0, joint = 0;
      for (let i = 0; i < weight.count; i++) {
        worst = Math.max(worst, Math.abs(weight.getX(i) + weight.getY(i) + weight.getZ(i) + weight.getW(i) - 1));
        joint = Math.max(joint, index.getX(i), index.getY(i), index.getZ(i), index.getW(i));
      }
      expect(worst, name).toBeLessThan(1e-5);
      expect(joint, name).toBeLessThan(Object.keys(JOINT).length);
    }
  });

  it('grow no beards as children', () => {
    // Points the colour of their hair, about the mouth and chin.
    const beard = (look: Look) => {
      const geometry = buildPerson({ ...look, hair: '#00ff00' }), at = geometry.getAttribute('position'), hex = geometry.getAttribute('color');
      let n = 0;
      for (let i = 0; i < at.count; i++) if (hex.getY(i) > 0.4 && hex.getX(i) < 0.1 && hex.getZ(i) < 0.1 && at.getY(i) < 1.6 && at.getZ(i) > 0.08) n++;
      return n;
    };
    for (const nation of NATION_IDS) {
      const looks = Array.from({ length: 9 }, (_, i): Look => ({ ...lookFor(nation, false, randomFrom(nation)), style: (i + 0.5) / 9 }));
      expect(Math.max(...looks.map(beard)), `${nation} men`).toBeGreaterThan(0);
      for (const look of looks) expect(beard({ ...look, child: true }), `a ${nation} boy`).toBe(0);
    }
  });

  it('keep a foot down whatever they do, and sit at the height of a seat', () => {
    for (const act of ACTS) for (let t = 0; t < 10; t += 0.13) {
      const s = sink(poseOf(act, t));
      expect(s, act).toBeGreaterThanOrEqual(0);
      if (act === 'sit') expect(0.9 - s).toBeCloseTo(0.5, 1);
      else expect(s, act).toBeLessThan(0.12);
    }
  });
});

describe('houses', () => {
  it('have sound geometry, and somewhere for smoke to come out', () => {
    for (const nation of NATION_IDS) for (const build of [buildHome, buildHumbleHome]) {
      const { model, chimneys } = build(nation);
      expect([...model.geometry.getAttribute('position').array].every(Number.isFinite), nation).toBe(true);
      expect(chimneys.length, nation).toBeGreaterThan(0);
    }
  });
});
