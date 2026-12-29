import { expect, it } from 'vitest';
import { CONSTELLATIONS } from './constellations';
import { Gaze, PLACED, POLE_HEIGHT, axes, degreesApart, fieldStars, moonAt, strokes, toStars, toWorld, turned, type Vec } from './heavens';

const RAD = Math.PI / 180, YEAR = 60;
const placed = (id: string) => PLACED.find(p => p.id === id)!;
const at = (star: Vec, days: number) => toWorld(star, axes(turned((days % 1) * 24, days)));

it('keeps the pole star due north, all night and all year', () => {
  const flame = placed('lantern').stars[0].at;
  for (let days = 0; days < YEAR; days += 0.37) {
    const [x, y, z] = at(flame, days);
    expect(x).toBeCloseTo(0, 6);
    expect(Math.asin(y) / RAD).toBeCloseTo(POLE_HEIGHT, 6);
    expect(z).toBeLessThan(0);
  }
});

it('has the sword rise due east and set due west', () => {
  const sword = placed('sword').middle;
  let rose = 0, set = 0;
  for (let t = 0; t < 1; t += 0.0005) {
    const a = at(sword, 3 + t), b = at(sword, 3 + t + 0.0005);
    if (a[1] <= 0 && b[1] > 0) { rose++; expect(b[0]).toBeGreaterThan(0.999); }
    if (a[1] > 0 && b[1] <= 0) { set++; expect(b[0]).toBeLessThan(-0.999); }
  }
  expect([rose, set]).toEqual([1, 1]);
});

it('never sets the lantern, the key or the owl', () => {
  for (const id of ['lantern', 'key', 'owl']) for (let t = 0; t < 1; t += 0.02)
    for (const s of placed(id).stars) expect(at(s.at, t)[1]).toBeGreaterThan(0.05); // 3 degrees up
});

it('stands each constellation upright and highest on its own evening', () => {
  for (const c of CONSTELLATIONS) {
    const days = c.evening + 22.5 / 24, p = placed(c.id), middle = at(p.middle, days);
    expect(middle[0]).toBeCloseTo(0, 6);
    expect(middle[1]).toBeGreaterThanOrEqual(at(p.middle, days + 0.02)[1] - 1e-9);
    // Its upmost star is drawn above its lowest, within its lean, and what's on the right is on the right.
    const facing = middle[2] > 0 ? -1 : 1; // which way east is, facing it
    const sorted = c.stars.map((s, i) => ({ s, w: at(p.stars[i].at, days) })), lean = Math.abs(c.turn > 90 ? c.turn - 180 : c.turn);
    const top = sorted.reduce((a, b) => b.s[1] > a.s[1] ? b : a), low = sorted.reduce((a, b) => b.s[1] < a.s[1] ? b : a);
    if (c.id !== 'sword') expect(top.w[1]).toBeGreaterThan(low.w[1]);
    const right = sorted.reduce((a, b) => b.s[0] > a.s[0] ? b : a), left = sorted.reduce((a, b) => b.s[0] < a.s[0] ? b : a);
    if (lean < 17) expect((right.w[0] - left.w[0]) * facing).toBeGreaterThan(0);
  }
});

it('keeps the constellations apart, with something up every evening of the year', () => {
  PLACED.forEach((a, i) => PLACED.slice(i + 1).forEach(b => {
    for (const s of a.stars) for (const t of b.stars) expect(degreesApart(s.at, t.at), `${a.id} and ${b.id}`).toBeGreaterThan(4);
  }));
  for (let day = 0; day < YEAR; day++) {
    const up = PLACED.filter(p => !['lantern', 'key', 'owl'].includes(p.id) && at(p.middle, day + 22.5 / 24)[1] > 0.35);
    expect(up.length).toBeGreaterThanOrEqual(2);
  }
});

it('leaves room round the constellations, and is the same every time', () => {
  const stars = fieldStars();
  expect(stars).toEqual(fieldStars());
  for (const s of stars) if (PLACED.some(p => p.stars.some(t => degreesApart(t.at, s.at) < 3))) expect(s.bright).toBeLessThan(0.21);
});

it('turns directions into stars and back', () => {
  const now = axes(1.234), d = placed('stag').middle;
  toStars(toWorld(d, now), now).forEach((v, i) => expect(v).toBeCloseTo(d[i], 9));
});

it('reads paths, curves and all', () => {
  const [a, b] = strokes('M0 0 L2 0 L2 2 Z M-1 -1 Q0 1 1 -1', 0.5);
  expect(a[a.length - 1]).toEqual([0, 0]);
  expect(b[0]).toEqual([-1, -1]);
  expect(Math.max(...b.map(p => p[1]))).toBeCloseTo(0, 1);
  expect(b[b.length - 1]).toEqual([1, -1]);
});

it('takes the moon from east to west, through the south', () => {
  expect(moonAt(0)[0]).toBeGreaterThan(0.8);
  expect(moonAt(0.5)[1]).toBeGreaterThan(0.8);
  expect(moonAt(0.5)[2]).toBeGreaterThan(0);
  expect(moonAt(1)[0]).toBeLessThan(-0.8);
});

it('joins up a constellation you stare at, and lets it go when you look away', () => {
  const gaze = new Gaze(), i = PLACED.findIndex(p => p.id === 'lion'), now = axes(turned(22.5, 12 + 22.5 / 24));
  const lion = toWorld(PLACED[i].middle, now), away: Vec = [0, 0, -1], shown = gaze.shown[i];
  const look = (seconds: number, d: Vec, isClear = true) => { for (let t = 0; t < seconds; t += 0.05) gaze.update(0.05, d, now, isClear); };
  look(1.8, lion);
  expect(shown.plain).toBe(0); // not at a glance
  look(2, lion);
  expect(shown.lines).toBeGreaterThan(0.2);
  expect(shown.lines).toBeLessThan(1);
  expect(shown.figure).toBe(0); // the lines come first
  look(10, lion);
  expect(shown).toEqual({ lines: 1, figure: 1, plain: 1 });
  expect(gaze.shown.filter(s => s.plain > 0)).toHaveLength(1);
  look(3, away);
  expect(shown).toEqual({ lines: 0, figure: 0, plain: 0 });
  look(15, lion, false); // under cloud, or by day
  expect(shown.plain).toBe(0);
});
