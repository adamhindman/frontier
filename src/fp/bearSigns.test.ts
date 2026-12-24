import { describe, it, expect } from 'vitest';
import { BearSigns } from './bearSigns';
import { CELL, herdIn, type HerdTerrain } from './herds';

const flat: HerdTerrain = {
  sample: () => ({ height: 10, waterLevel: 0, wet: -1, elev: 0.5, moist: 0.5, lake: -1 }),
  biomeOf: () => 'mountains',
};
const M = 6;

describe('signs of bears', () => {
  it('lie about each bear’s home, and nowhere else', () => {
    let home: { x: number; y: number } | null = null;
    for (let c = 0; c < 400 && !home; c++) { const plan = herdIn(flat, 'test', c, 0); if (plan?.kind === 'bear') home = plan; }
    const signs = new BearSigns(flat, 'test');
    signs.update(0, home!.x * M, home!.y * M, M, () => 10);
    const meshes = signs.group.children as import('three').Mesh[];
    expect(meshes.length).toBeGreaterThan(0);
    const near = meshes.filter(mesh => Math.hypot(mesh.position.x - home!.x * M, mesh.position.z - home!.y * M) < 1);
    expect(near.length).toBe(1);
    expect(near[0].geometry.getAttribute('position').count).toBeGreaterThan(500);
    // Far from any bear, none.
    const none = new BearSigns({ ...flat, biomeOf: () => 'beach' }, 'test');
    none.update(0, 0, 0, M, () => 10);
    expect(none.group.children.length).toBe(0);
    expect(CELL).toBeGreaterThan(0);
  });
});
