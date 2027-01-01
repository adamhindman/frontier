import { describe, it, expect } from 'vitest';
import { ARTIFACT_IDS, ARTIFACTS, artifactsLeft, layOutArtifacts, traderHas, type ArtifactId } from './artifacts';
import { drawArtifact, SIZE } from './artifactShapes';
import { ITEMS } from './inventory';
import { Builder } from './modelBuilder';
import { asking, traded } from './trade';
import { artifactWare } from './villageProps';

const RUINS = [0, 1, 2, 3, 4, 5, 6].map(i => `ruins_${i}`);
const lying = (left: ReturnType<typeof artifactsLeft>) => RUINS.map(r => left.get(r)).filter((a): a is ArtifactId => !!a);

describe('artifacts', () => {
  it('are laid out the same for a seed, never the same one twice', () => {
    for (let i = 0; i < 200; i++) {
      const left = artifactsLeft(`s${i}`, RUINS, [], new Set());
      expect(lying(left)).toEqual(lying(artifactsLeft(`s${i}`, RUINS, [], new Set())));
      expect(new Set(lying(left)).size).toBe(lying(left).length);
    }
  });

  it('lie in about half of the first ruins you come to', () => {
    let first = 0;
    for (let i = 0; i < 1000; i++) if (layOutArtifacts(`s${i}`, RUINS).has('ruins_0')) first++;
    expect(first / 1000).toBeGreaterThan(0.44);
    expect(first / 1000).toBeLessThan(0.56);
  });

  it('give way to others if you already own what was there', () => {
    for (let i = 0; i < 200; i++) {
      const owned = lying(artifactsLeft(`s${i}`, RUINS, [], new Set())).slice(0, 1);
      expect(lying(artifactsLeft(`s${i}`, RUINS, owned, new Set()))).not.toContain(owned[0]);
    }
    expect(lying(artifactsLeft('s1', RUINS, ARTIFACT_IDS, new Set()))).toEqual([]);
  });

  it('are gone from ruins you’ve taken one from', () => {
    for (let i = 0; i < 100; i++) expect(artifactsLeft(`s${i}`, RUINS, [], new Set(RUINS)).get('ruins_0') ?? null).toBeNull();
  });

  it('are had by about three traders in four, never one you own, nor after a sale', () => {
    let have = 0;
    for (let i = 0; i < 1000; i++) {
      if (traderHas('s', `v${i}`, [], false)) have++;
      expect(traderHas('s', `v${i}`, ['night_lenses'], false)).not.toBe('night_lenses');
      expect(traderHas('s', `v${i}`, [], true)).toBeNull();
    }
    expect(have / 1000).toBeGreaterThan(0.69);
    expect(have / 1000).toBeLessThan(0.81);
  });

  it.each(ARTIFACT_IDS)('%s says which key uses it, if any', id => {
    expect(ARTIFACTS[id].use.match(/^Press `(\S+)`/)?.[1]).toBe(ARTIFACTS[id].key);
  });

  it.each(ARTIFACT_IDS)('%s has a price, and is drawn within its size', id => {
    expect(asking(id, 1)).toBeCloseTo(ARTIFACTS[id].price);
    const b = new Builder(id);
    drawArtifact(b, id);
    const { geometry } = b.build(), [w, h, d] = SIZE[id];
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    expect(min.y).toBeGreaterThan(-0.01);
    expect(max.y).toBeLessThan(h * 1.15);
    expect(max.x - min.x).toBeLessThan(w * 1.2);
    expect(max.z - min.z).toBeLessThan(d * 1.2);
    const ware = artifactWare(id), name = ITEMS[id].name.toLowerCase();
    expect(ware.called).toBe(`the ${name}`);
    expect(traded({ nation: 'hargan', woman: false, fluency: 1 }, ware.called, id, 1, [{ item: 'pelts', count: 60 }]).join(' ')).toContain(`you put the ${name} in your pack`);
  });
});
