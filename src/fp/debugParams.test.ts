/// <reference types="vite/client" />
import { expect, it } from 'vitest';
import { PROJECT_IDS } from './crafting';
import { PARAMS, PLACES, read, write } from './debugParams';
import main from './main.ts?raw';

it('has every parameter that main.ts reads, and no others', () => {
  const items = /for \(const item of \[(.*?), \.\.\.PROJECT_IDS\] as const\) if \(params\.has\(item\)\)/.exec(main)![1].match(/\w+/g)!;
  const named = [...main.matchAll(/(?:params\.(?:get|has)|\bnum)\('(\w+)'/g)].map(m => m[1]);
  const keys = PARAMS.map(p => p.key);
  expect(new Set(keys).size).toBe(keys.length);
  expect([...keys].sort()).toEqual([...new Set([...named, ...items, ...PROJECT_IDS, 'slope'])].sort());
});

it('has every named place that near= takes', () => {
  const equal = [...main.matchAll(/params\.get\('near'\) === '(\w+)'/g)].map(m => m[1]);
  const listed = [...main.matchAll(/\/\^(?:\(([\w|]+)\)|(\w+))\(?[:$][^\n]*?params\.get\('near'\)/g)].flatMap(m => (m[1] ?? m[2]).split('|'));
  const values = PLACES.map(p => p.value);
  for (const place of [...equal, ...listed, 'bridge', 'causeway', 'stones', 'herd', 'birds', 'road', 'trader', 'camp'].filter(p => p !== 'capital')) expect(values).toContain(place);
});

it('writes links the game can read, and reads them back', () => {
  const values = new Map([['near', 'city:doorway'], ['run', ''], ['seed', 'a b&c'], ['own', 'night_lenses,hunters_veil'], ['snow', '0']]);
  expect(write(values)).toBe('run&seed=a%20b%26c&near=city:doorway&snow=0&own=night_lenses,hunters_veil');
  expect(read(write(values))).toEqual(new Map(PARAMS.filter(p => values.has(p.key)).map(p => [p.key, values.get(p.key)])));
});

it('gives you the artifact that a parameter needs', () => {
  expect(write(new Map([['gem', '']]))).toBe('own=landmark_gem&gem');
});
