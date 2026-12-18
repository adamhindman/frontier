import { describe, it, expect } from 'vitest';
import { HOOFED, buildHoofed } from './animalShapes';

const built = Object.keys(HOOFED).map(kind => {
  const model = buildHoofed(kind);
  model.geometry.computeBoundingBox();
  return { kind, model, box: model.geometry.boundingBox!, shoulder: HOOFED[kind].build.shoulder };
});

describe('hoofed animals', () => {
  it('have no broken geometry', () => {
    expect(built.filter(a => [...a.model.geometry.getAttribute('position').array].some(v => !Number.isFinite(v))).map(a => a.kind)).toEqual([]);
  });

  it('stand on the ground', () => {
    expect(built.filter(a => Math.abs(a.box.min.y) > 0.05).map(a => `${a.kind}: ${a.box.min.y.toFixed(2)}`)).toEqual([]);
  });

  it('are about as big as they say: no taller than antlers or horns could take them above the shoulder', () => {
    expect(built.filter(a => a.box.max.y < a.shoulder * 0.95 || a.box.max.y > a.shoulder * 2).map(a => `${a.kind}: ${a.box.max.y.toFixed(2)}`)).toEqual([]);
  });
});
