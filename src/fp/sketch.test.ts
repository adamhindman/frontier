import { describe, it, expect } from 'vitest';
import { Sketch, roughly, bearings, isLookout, LOOKOUT_RISE } from './sketch';

describe('Sketch', () => {
  it('draws your path a step at a time, and starts a new line after a jump', () => {
    const s = new Sketch();
    for (let x = 0; x <= 10; x += 0.1) s.record(x, 0);
    expect(s.track).toHaveLength(1);
    expect(s.track[0].length / 2).toBeGreaterThan(6);
    expect(s.track[0].length / 2).toBeLessThan(9);
    s.record(200, 0);
    expect(s.track).toHaveLength(2);
    expect(s.latest).toEqual({ x: 200, y: 0 });
  });

  it('puts a ? roughly where you made out a place, and moves it only on a nearer look', () => {
    const s = new Sketch();
    expect(s.guess('ruins_0', 0, 0, 100, 0)).toBe(true);
    const first = { ...s.guesses[0] };
    const off = Math.hypot(first.x - 100, first.y);
    expect(off).toBeGreaterThan(9);
    expect(off).toBeLessThan(21);
    expect(s.guess('ruins_0', 0, 0, 100, 0)).toBe(false);
    expect(s.guess('ruins_0', -50, 0, 100, 0)).toBe(false);
    expect(s.guess('ruins_0', 60, 0, 100, 0)).toBe(true);
    expect(s.guesses).toHaveLength(1);
    expect(Math.hypot(s.guesses[0].x - 100, s.guesses[0].y)).toBeLessThan(9);
    expect(new Sketch(s.toSave()).guesses).toEqual(s.guesses);
  });

  it('marks each place you survey from once', () => {
    const s = new Sketch();
    s.survey(10, 10);
    s.survey(11, 10);
    s.survey(30, 10);
    expect(s.surveys).toEqual([10, 10, 30, 10]);
  });

  it('keeps the newest notes, without repeating one', () => {
    const s = new Sketch();
    expect(s.note('a')).toBe(true);
    expect(s.note('a')).toBe(false);
    for (let i = 0; i < 20; i++) s.note(`n${i}`);
    expect(s.notes[0]).toBe('n19');
    expect(s.notes.length).toBeLessThanOrEqual(8);
  });

  it('comes back from a save as it was', () => {
    const s = new Sketch();
    s.record(1, 1); s.record(5, 1); s.survey(5, 1); s.note('hello');
    const t = new Sketch(JSON.parse(JSON.stringify(s.toSave())));
    expect(t.toSave()).toEqual(s.toSave());
  });
});

describe('bearings', () => {
  const place = (x: number, y: number) => ({ id: 'p', name: 'Ashford', x, y });

  it('gives the way within a point of the compass, and a rough distance', () => {
    // 500 tiles north is 10 miles.
    const text = roughly(0, 0, place(0, -500));
    expect(text).toMatch(/^Ashford should lie to the (north|north-east|north-west), perhaps (8|10|12) miles off\.$/);
    expect(roughly(0, 0, place(0, 10))).toMatch(/to the (south|south-east|south-west), close by/);
  });

  it('gives the same answer twice from the same spot', () => {
    expect(roughly(3, 4, place(100, 50))).toBe(roughly(3, 4, place(100, 50)));
  });

  it('takes the nearest few places, not the one you are at', () => {
    const places = [
      { id: 'here', name: 'Here', x: 0, y: 0 },
      { id: 'a', name: 'Near', x: 10, y: 0 },
      { id: 'b', name: 'Far', x: 900, y: 0 },
      { id: 'c', name: 'Middling', x: 100, y: 0 },
    ];
    const notes = bearings(0, 0, places, 'here', 2);
    expect(notes).toHaveLength(2);
    expect(notes[0]).toMatch(/^Near/);
    expect(notes[1]).toMatch(/^Middling/);
  });
});

describe('isLookout', () => {
  it('is true on a summit and false on a slope or in a hollow', () => {
    const hill = (x: number, y: number) => 100 - Math.hypot(x, y);
    expect(isLookout(0, 0, hill)).toBe(true);
    expect(isLookout(20, 0, hill)).toBe(false);
    expect(isLookout(0, 0, (x, y) => Math.hypot(x, y))).toBe(false);
  });

  it('takes a real hill, however high the country it stands in', () => {
    const rising = (rise: number, base = 0) => (x: number, y: number) => base + rise * Math.max(0, 1 - Math.hypot(x, y) / 40);
    expect(isLookout(0, 0, rising(LOOKOUT_RISE + 1))).toBe(true);
    expect(isLookout(0, 0, rising(LOOKOUT_RISE - 1))).toBe(false);
    expect(isLookout(0, 0, rising(LOOKOUT_RISE - 1, 500))).toBe(false); // a knoll on a plateau
  });
});
