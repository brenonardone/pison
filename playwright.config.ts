import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const voz = fileURLToPath(new URL('./tests/fixtures/voz.wav', import.meta.url));

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:4173',
    permissions: ['microphone'],
    // service worker só no teste offline (ele esconderia as rotas simuladas dos outros testes)
    serviceWorkers: 'block',
    launchOptions: {
      args: [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        `--use-file-for-fake-audio-capture=${voz}`,
        '--autoplay-policy=no-user-gesture-required',
      ],
    },
  },
  webServer: {
    command: 'npx vite build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
