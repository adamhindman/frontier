import { describe, it, expect } from 'vitest';
import { KINDS, describe as wording, heightOf, kindOf } from './landmarks';
import { buildModel } from './landmarkShapes';
import { settled } from './modelBuilder';
import { Solids } from './solids';

const all = KINDS.flatMap(kind => Object.keys(kindOf(kind).variants).map(variant => ({ kind, variant })));
const modelled = all.map(l => {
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

  it('leave nothing hanging in the air on a slope: loose pieces settle onto the ground', () => {
    // The connected pieces of a model, each lowest at so much above the ground there.
    const { model } = modelled.find(m => m.name === 'toppled_statue.fallen')!;
    for (const [ex, ez] of [[0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15]]) {
      const ground = (x: number, z: number) => ex * x + ez * z, p = settled(model, ground).geometry.getAttribute('position');
      const flat = model.geometry.getAttribute('position');
      expect(model.loose!.reduce((n, l) => n + l.to - l.from, 0)).toBe(p.count); // all of it is loose
      for (const l of model.loose!) {
        let was = Infinity, is = Infinity;
        for (let i = l.from; i < l.to; i++) { was = Math.min(was, flat.getY(i)); is = Math.min(is, p.getY(i) - ground(p.getX(i), p.getZ(i))); }
        expect(is).toBeLessThan(was + 0.05);
        expect(is).toBeLessThan(0.1);
      }
    }
    expect(settled(model, () => 0).solid).toEqual(model.solid);
  });

  it('have a stair you can climb all the way up the terraces, and down, without falling through', () => {
    const { model } = modelled.find(m => m.name === 'terraces.ruined')!;
    const solids = new Solids();
    solids.add('it', 0, 0, model.solid.map(b => ({ ...b, rot: b.rot ?? 0 })));
    for (const x of [-2.5, 0, 2.5]) {
      let feet = -3.3; // the lowest the ground falls away at its foot, by maxSlope
      const walk = (from: number, to: number) => {
        const step = Math.sign(to - from) * 0.05;
        for (let z = from; (to - z) * step > 0; z += step) {
          expect(solids.blocked(x, z, feet), `blocked at ${x}, ${z.toFixed(2)}`).toBe(false);
          const floor = Math.max(-3.3, solids.floorAt(x, z, feet) ?? -Infinity);
          expect(Math.abs(floor - feet), `a drop at ${x}, ${z.toFixed(2)}`).toBeLessThan(0.65);
          feet = floor;
        }
      };
      walk(33, 3.6); // short of the shrine on top
      expect(feet).toBeCloseTo(26);
      walk(3.6, 33);
      expect(feet).toBeCloseTo(-3.3);
    }
  });

  it('each have their own wording, with names that suit only one', () => {
    const words = all.map(wording);
    expect(new Set(words).size).toBe(words.length);
    expect(words.filter(w => words.some(o => o !== w && o.startsWith(w)))).toEqual([]);
  });
});
