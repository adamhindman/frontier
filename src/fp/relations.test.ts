import { describe, expect, it } from 'vitest';
import { Relations } from './relations';

describe('the villages you know of', () => {
  it('are kept once surveyed, about where you judged, and put right once visited', () => {
    const r = new Relations();
    expect(r.surveyVillage('v1', 'hargan', 103, 98, 2)).toBe(true);
    expect(r.surveyVillage('v1', 'hargan', 90, 90, 3)).toBe(false); // seen before: where you first judged it stands
    expect(r.village('v1')).toEqual({ id: 'v1', nation: 'hargan', x: 103, y: 98, surveyed: 2 });
    expect(r.visitVillage('v1', 'hargan', 100, 100, 4)).toBe(true);
    expect(r.village('v1')).toMatchObject({ x: 100, y: 100, surveyed: 2, visited: 4 });
    expect(r.visitVillage('v1', 'hargan', 100, 100, 5)).toBe(false);
    // Walked into without ever seeing it from afar.
    expect(r.visitVillage('v2', 'brennoi', 500, 20, 6)).toBe(true);
    expect(r.surveyVillage('v2', 'brennoi', 510, 30, 7)).toBe(false);
  });

  it('are saved', () => {
    const r = new Relations();
    r.surveyVillage('v1', 'aurenni', 1, 2, 0);
    r.visitVillage('v2', 'lethmari', 3, 4, 1);
    const again = new Relations(JSON.parse(JSON.stringify(r.toSave())));
    expect(again.villages).toEqual(r.villages);
    expect(new Relations({ regard: {}, errands: [] }).villages).toEqual([]); // a save from before villages were kept
  });
});
