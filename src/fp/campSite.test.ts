import { describe, it, expect } from 'vitest';
import { BED, findCampSpot, findShelterSpot, spotOn, type CampGround, type CampSpot } from './campSite';
import { atMouth, isUnder, SIZE } from './campShelter';

const FIRE = { x: 100, z: 50 };
const you = (a: number) => ({ x: FIRE.x + Math.cos(a) * 2.2, z: FIRE.z + Math.sin(a) * 2.2 });
const flat: CampGround = { isClear: () => true, height: () => 5 };

// Points all over the bed.
const overBed = (s: CampSpot) => [-0.5, -0.25, 0, 0.25, 0.5].flatMap(u => [-0.5, 0, 0.5].map(v => spotOn(s.x, s.z, s.heading, v * BED.width, u * BED.length)));
const toFire = (p: { x: number; z: number }) => Math.hypot(p.x - FIRE.x, p.z - FIRE.z);

describe('findCampSpot', () => {
  it('lays the bed by the fire, clear of it, of you and of the pack, whichever way you face', () => {
    for (let a = 0; a < 6.28; a += 0.3) {
      const s = findCampSpot(FIRE, you(a), true, flat)!, pack = { x: s.packX, z: s.packZ };
      for (const p of overBed(s)) {
        expect(toFire(p)).toBeGreaterThan(1.1);
        expect(toFire(p)).toBeLessThan(3);
        expect(Math.hypot(p.x - you(a).x, p.z - you(a).z)).toBeGreaterThan(0.45);
        expect(Math.hypot(p.x - pack.x, p.z - pack.z)).toBeGreaterThan(0.35);
      }
      expect(toFire(pack)).toBeGreaterThan(0.9);
    }
  });

  it('puts a seat by the fire, facing it, clear of you, the bed and the pack', () => {
    for (let a = 0; a < 6.28; a += 0.3) {
      const s = findCampSpot(FIRE, you(a), true, flat)!, seat = s.seat!;
      expect(toFire(seat)).toBeGreaterThan(1.5);
      expect(toFire(seat)).toBeLessThan(2.5);
      // A step the way you face takes you nearer the fire.
      expect(toFire({ x: seat.x - Math.sin(seat.facing), z: seat.z - Math.cos(seat.facing) })).toBeCloseTo(toFire(seat) - 1);
      for (const p of [...overBed(s), you(a), { x: s.packX, z: s.packZ }]) expect(Math.hypot(p.x - seat.x, p.z - seat.z)).toBeGreaterThan(0.5);
    }
    expect(findCampSpot(FIRE, you(1), false, flat)!.seat).not.toBeNull();
  });

  it('lays the bed right before you, across your way, when there is no fire', () => {
    const s = findCampSpot(FIRE, you(1), false, flat)!;
    expect(toFire(s)).toBeCloseTo(0);
    const ends = [1, -1].map(u => spotOn(s.x, s.z, s.heading, 0, u)).map(p => Math.hypot(p.x - you(1).x, p.z - you(1).z));
    expect(ends[0]).toBeCloseTo(ends[1]);
  });

  it('keeps the bed and pack off what is in the way, and says when there is no room', () => {
    const halfClear: CampGround = { ...flat, isClear: (x, z) => x + z * 0.5 > FIRE.x + FIRE.z * 0.5 + 0.2 };
    const s = findCampSpot(FIRE, you(0), true, halfClear)!;
    for (const p of [...overBed(s), { x: s.packX, z: s.packZ }]) expect(halfClear.isClear(p.x, p.z)).toBe(true);
    expect(findCampSpot(FIRE, you(0), true, { ...flat, isClear: () => false })).toBeNull();
  });

  it('lays the bed under a tree if there is room, whichever side of the fire it is on, but not on rough ground', () => {
    for (let a = 0; a < 6.28; a += 0.7) {
      const tree = { x: FIRE.x + Math.cos(a) * 3.4, z: FIRE.z + Math.sin(a) * 3.4 };
      const away = (x: number, z: number) => Math.hypot(x - tree.x, z - tree.z);
      const wooded: CampGround = { ...flat, isClear: (x, z) => away(x, z) > 0.4, cover: (x, z) => away(x, z) < 2 ? 0.8 : 0 };
      for (const hasFire of [true, false]) {
        const s = findCampSpot(FIRE, you(a + 1.6), hasFire, wooded)!;
        expect(away(s.x, s.z)).toBeLessThan(2);
      }
      const rooty = findCampSpot(FIRE, you(a + 1.6), true, { ...wooded, height: (x, z) => away(x, z) < 2.5 ? 5 + Math.sin(x * 4) * 0.5 : 5 })!;
      expect(away(rooty.x, rooty.z)).toBeGreaterThan(2);
    }
  });

  describe('with a shelter over the bed', () => {
    // Metres stand in for tiles.
    const under = (s: NonNullable<ReturnType<typeof findShelterSpot>>, p: { x: number; z: number }) => isUnder({ x: s.x, y: s.z, heading: s.heading }, s.open, p.x, p.z, 1);
    const inCamp = (a: number, ground = flat) => findCampSpot(FIRE, you(a), true, ground)!;

    it('stands near where the bed was, open to the fire and clear of it, with the seat at its mouth and room for you', () => {
      for (let a = 0; a < 6.28; a += 0.3) {
        const bed = inCamp(a), s = findShelterSpot(FIRE, bed, you(a), flat)!;
        expect(Math.hypot(s.x - bed.x, s.z - bed.z)).toBeLessThan(2.5);
        const edge = spotOn(s.x, s.z, s.heading, SIZE.front * s.open, 0), mouth = atMouth({ x: s.x, y: s.z, heading: s.heading }, s.open, 1);
        expect(toFire(edge)).toBeCloseTo(toFire(s) - SIZE.front);
        expect(toFire(edge)).toBeGreaterThan(1.2);
        expect(toFire({ x: mouth.x, z: mouth.y })).toBeLessThan(2.4); // in reach of its warmth
        expect(under(s, s.seat!)).toBe(true);
        expect(toFire({ x: s.seat!.x - Math.sin(s.seat!.facing), z: s.seat!.z - Math.cos(s.seat!.facing) })).toBeCloseTo(toFire(s.seat!) - 1);
        for (const p of overBed(s)) {
          expect(under(s, p)).toBe(true);
          expect(Math.hypot(p.x - s.packX, p.z - s.packZ)).toBeGreaterThan(0.3);
        }
        expect(under(s, you(a)) && toFire(you(a)) > toFire(s)).toBe(false); // you aren't under the low end of the roof
      }
    });

    it('finds another side of the fire when something’s in the way, and says when there’s no room or it’s too steep', () => {
      const bed = inCamp(0), halfClear: CampGround = { ...flat, isClear: (x, z) => Math.hypot(x - bed.x, z - bed.z) > 0.6 };
      const s = findShelterSpot(FIRE, bed, you(0), halfClear)!;
      for (const p of overBed(s)) expect(halfClear.isClear(p.x, p.z)).toBe(true);
      expect(findShelterSpot(FIRE, bed, you(0), { ...flat, isClear: () => false })).toBeNull();
      expect(findShelterSpot(FIRE, bed, you(0), { ...flat, height: x => x * 0.8 })).toBeNull();
    });

    it('opens on your side where there’s no fire', () => {
      for (let a = 0; a < 6.28; a += 0.5) {
        const bed = findCampSpot(FIRE, you(a), false, flat)!, s = findShelterSpot(null, bed, you(a), flat)!;
        const mouth = atMouth({ x: s.x, y: s.z, heading: s.heading }, s.open, 1), from = (p: { x: number; z: number }) => Math.hypot(p.x - you(a).x, p.z - you(a).z);
        expect(from({ x: mouth.x, z: mouth.y })).toBeLessThan(from(s));
      }
    });
  });

  it('puts your head uphill, and gives up on steep ground', () => {
    const slope = (k: number): CampGround => ({ isClear: () => true, height: x => x * k });
    const s = findCampSpot(FIRE, you(1.5), true, slope(0.15))!;
    const [head, foot] = [1, -1].map(u => spotOn(s.x, s.z, s.heading, 0, u).x);
    expect(head).toBeGreaterThanOrEqual(foot - 1e-9);
    expect(findCampSpot(FIRE, you(1.5), true, slope(0.8))).not.toBeNull();
    expect(findCampSpot(FIRE, you(1.5), true, slope(2))).toBeNull();
  });
});
