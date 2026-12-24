import { afterEach, describe, it, expect, vi } from 'vitest';
import type { Biome } from '../biomes';
import { Herds, herdIn, type HerdTerrain } from './herds';
import { HerdSound } from './herdSound';
import { randomFrom } from './landmarks';
import type { Sound } from './sound';

const snow: HerdTerrain = {
  sample: () => ({ height: 10, waterLevel: 0, wet: -1, elev: 0.5, moist: 0.5, lake: -1 }),
  biomeOf: () => 'snow' as Biome,
};
const M = 6, NIGHT = 23;

// What you'd hear in `seconds` of a pack 70 m north of you, facing it.
function listen(seconds: number, bold: number) {
  vi.spyOn(Math, 'random').mockImplementation(randomFrom('herd sound')); // the same each time
  let cx = 0;
  while (herdIn(snow, 'test', cx, 0)?.kind !== 'wolf') cx++;
  const plan = herdIn(snow, 'test', cx, 0)!, px = plan.x * M, pz = plan.y * M + 70;
  const herds = new Herds(snow, 'test'), heard: { what: string; level: number; rushing: boolean }[] = [];
  herds.boldness = () => bold;
  const note = (what: string, level: number) => { heard.push({ what, level, rushing: !!herds.live.get(plan.id)!.rusher }); };
  const sounds = new HerdSound({
    call: (what: string, _: number, level: number) => note(what, level),
    pad: (_: number, level: number) => note('pad', level),
    howl: () => {}, hoof: () => {},
  } as unknown as Sound);
  for (let t = 0; t < seconds; t += 0.05) {
    herds.update(0.05, px, pz, M, 1, NIGHT, { seen: 2, heard: 0.8, running: false, facing: Math.PI });
    for (const key of [...herds.live.keys()]) if (key !== plan.id) herds.live.delete(key);
    sounds.update(0.05, herds, px, pz, 0, M, NIGHT);
  }
  return heard;
}

afterEach(() => vi.restoreAllMocks());

describe('a pack stalking you', () => {
  it('is heard whimpering far off, then padding about, growling and snarling close in, before any rushes you', () => {
    const heard = listen(170, 4);
    const rush = heard.findIndex(h => h.rushing);
    const before = rush < 0 ? heard : heard.slice(0, rush);
    expect(before.some(h => h.what === 'whine')).toBe(true);
    expect(before.filter(h => h.what === 'growl').length).toBeGreaterThan(1);
    expect(before.filter(h => h.what === 'snarl').length).toBeGreaterThan(1);
    expect(before.some(h => h.what === 'pad')).toBe(true);
    expect(before.findIndex(h => h.what === 'whine')).toBeLessThan(before.findIndex(h => h.what === 'growl'));
    for (const h of heard) expect(Number.isFinite(h.level) && h.level >= 0 && h.level <= 1).toBe(true);
  });

  it('makes no such sounds when it is not hunting', () => {
    expect(listen(120, 0).filter(h => ['whine', 'growl', 'snarl', 'pad'].includes(h.what))).toEqual([]);
  });
});
