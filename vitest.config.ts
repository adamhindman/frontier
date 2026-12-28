import { configDefaults, defineConfig } from 'vitest/config';

// The slow tests: they lay out whole worlds, cities and villages from many
// seeds, to see that everything in them can be reached and nothing's broken.
// `npm run test:world` runs them, and `npm test` all the others. A test file
// that takes more than a few seconds and builds worlds belongs here.
const WORLD = ['city', 'journey', 'landing', 'roadside', 'roads', 'route', 'routesAhead', 'ruinSites.*', 'settlements', 'village', 'village.days', 'village.nights'].map(name => `src/fp/${name}.test.ts`);

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'quick', include: ['src/**/*.test.ts'], exclude: [...configDefaults.exclude, ...WORLD], testTimeout: 30_000 } },
      // Far more than any of them needs, so that a busy computer doesn't fail them.
      { test: { name: 'world', include: WORLD, testTimeout: 120_000, hookTimeout: 120_000 } },
    ],
  },
});
