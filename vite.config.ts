import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';

// No GitHub Pages o app fica em /pison/. Localmente, em /.
const base = process.env.PISON_BASE ?? '/';
// versão visível no app (aba Projetos): commit + data do build
const commit = (process.env.GITHUB_SHA ?? (() => {
  try { return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return 'local'; }
})()).slice(0, 7);
const versao = `${commit} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`;

export default defineConfig({
  base,
  define: { __VERSAO__: JSON.stringify(versao) },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false, // registro em src/pwa.ts (com aviso de "pronto para offline")
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Pison — baixo por solfejo',
        short_name: 'Pison',
        description: 'Cante uma linha e ouça num Fender Jazz Bass, com pedais e exportação WAV/MIDI.',
        lang: 'pt-BR',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0e0f12',
        theme_color: '#0e0f12',
        categories: ['music'],
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone-mascara-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // app inteiro + workers/worklets + modelo da IA: tudo offline desde a 1ª visita
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}', 'models/**/*.{json,bin}'],
        globIgnores: ['**/*.map', 'samples/**'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/\/samples\//, /\/models\//],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // a lista de samples sempre tenta a rede primeiro (para ver samples novos)
            urlPattern: ({ url }) => url.pathname.includes('/samples/jazzbass/') && url.pathname.endsWith('manifest.json'),
            handler: 'NetworkFirst',
            options: { cacheName: 'pison-samples-manifest', networkTimeoutSeconds: 3 },
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/samples/jazzbass/'),
            handler: 'CacheFirst',
            options: { cacheName: 'pison-samples', expiration: { maxEntries: 2000 }, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  worker: { format: 'es' },
  build: { target: 'es2022', sourcemap: true, chunkSizeWarningLimit: 2500 },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
