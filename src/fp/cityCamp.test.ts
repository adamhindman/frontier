import { expect, it } from 'vitest';
import { PITCH_REACH, PitchGround, TETHER, findPitch } from './cityCamp';
import { CityGround, WALL, into } from './cityPlan';
import { METRES_PER_TILE, createTerrain } from './terrain';

// Cities at made-up spots on dry land, facing any way.
function* cities() {
  for (let i = 0; i < 12; i++) {
    const land = createTerrain(`pitch-${i}`);
    for (let k = 0, found = 0; found < 2 && k < 200; k++) {
      const x = 300 + k * 37, y = 200 - k * 53;
      if (land.sample(x, y).wet > -0.1) continue;
      found++;
      yield { name: `${i}:${x},${y}`, land, city: new CityGround(land, x, y), turn: i * 1.3 + found };
    }
  }
}

it('camps on level, dry ground outside the walls, clear of the south gate and within the tether', () => {
  let seen = 0;
  for (const { name, land, city, turn } of cities()) {
    seen++;
    const pitch = findPitch(land, city, turn, () => false), ground = new PitchGround(land, city, pitch), m = METRES_PER_TILE;
    const [px, pz] = into(city.x * m, city.y * m, turn, pitch.x * m, pitch.y * m), reach = PITCH_REACH * m;
    expect(Math.hypot(px, pz) - reach, `${name} walls`).toBeGreaterThan(WALL + 5);
    expect(Math.abs(px) - reach, `${name} gate`).toBeGreaterThan(5); // the road out of it runs straight on
    expect(Math.hypot(pitch.x - city.x, pitch.y - city.y) + PITCH_REACH, `${name} tether`).toBeLessThan(TETHER);
    for (let a = 0; a < 12; a++) for (const r of [0, 0.5, 0.95]) {
      const x = pitch.x + Math.cos(a) * r * PITCH_REACH, y = pitch.y + Math.sin(a) * r * PITCH_REACH, s = land.sample(x, y);
      city.ease(x, y, s); ground.ease(x, y, s);
      expect(s.height, `${name} level`).toBeCloseTo(city.level, 3);
      expect(s.wet, `${name} dry`).toBeLessThan(0);
    }
  }
  expect(seen).toBeGreaterThan(15);
});

it('goes elsewhere when the best spot is taken, and moves what is under it aside', () => {
  const [{ land, city, turn }] = cities(), best = findPitch(land, city, turn, () => false);
  const other = findPitch(land, city, turn, (x, y) => Math.hypot(x - best.x, y - best.y) < 1);
  expect(Math.hypot(other.x - best.x, other.y - best.y)).toBeGreaterThan(1);
  const ground = new PitchGround(land, city, best);
  for (const [dx, dy] of [[0, 0], [1, -2], [4, 1]]) {
    const at = ground.aside(best.x + dx, best.y + dy);
    expect(ground.covers(at.x, at.y)).toBe(false);
  }
  expect(ground.aside(best.x + 20, best.y)).toEqual({ x: best.x + 20, y: best.y });
});
