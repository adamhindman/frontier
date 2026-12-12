import { defineConfig } from 'vite';

export default defineConfig({
  base: '/frontier/',
  build: {
    rollupOptions: { input: ['index.html', 'first-person.html'] },
  },
});
