import { describe, it, expect } from 'vitest';
import { KINDS, describe as wording, heightOf, kindOf } from './landmarks';
import { buildModel } from './landmarkShapes';

const all = KINDS.flatMap(kind => Object.keys(kindOf(kind).variants).map(variant => ({ kind, variant })));
const modelled = all.filter(l => l.kind !== 'hillside').map(l => {
  const model = buildModel(l.kind, l.variant);
  model.geometry.computeBoundingBox();
  return { ...l, name: `${l.kind}.${l.variant}`, model, box: model.geometry.boundingBox! };
});

describe('landmark models', () => {
  it('are as tall as the library says, since lines of sight rely on it', () => {
    expect(modelled.filter(m => !m.model.plume && Math.abs(m.box.max.y / heightOf(m) - 1) > 0.12)
      .map(m => `${m.name}: ${m.box.max.y.toFixed(1)} m, not ${heightOf(m)}`)).toEqual([]);
  });

  it('reach below the ground, or the water', () => {
    expect(modelled.filter(m => m.box.min.y > (kindOf(m.kind).water ? -15 : -0.2)).map(m => m.name)).toEqual([]);
  });

  it('have no broken geometry', () => {
    expect(modelled.filter(m => [...m.model.geometry.getAttribute('position').array].some(v => !Number.isFinite(v))).map(m => m.name)).toEqual([]);
  });

  it('each have their own wording, with names that suit only one', () => {
    const words = all.map(wording);
    expect(new Set(words).size).toBe(words.length);
    expect(words.filter(w => words.some(o => o !== w && o.startsWith(w)))).toEqual([]);
  });
});
