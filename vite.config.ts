import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';

// No GitHub Pages o app fica em /pison/. Localmente, em /.
const base = process.env.PISON_BASE ?? '/';

export default defineConfig({
  base,
  plugins: [preact()],
  worker: { format: 'es' },
  build: { target: 'es2022', sourcemap: true },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
