import { expect, test, type Page } from '@playwright/test';
import { codificarWav, decodificarWav } from '../../src/export/wav';
import { readFile } from 'node:fs/promises';

/** samples sintéticos (seno com harmônicos e decaimento): só para testar o motor */
function sampleSintetico(midi: number, camada: number): Buffer {
  const sr = 44100, n = sr * 2;
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  const x = new Float32Array(n);
  const a = camada === 1 ? 0.3 : 0.7;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    x[i] = a * Math.exp(-t * 1.5) * (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(4 * Math.PI * f * t) + 0.2 * Math.sin(6 * Math.PI * f * t)) / 1.6;
  }
  return Buffer.from(codificarWav([x], sr, 16));
}

const NOMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const nome = (m: number) => `${NOMES[m % 12]}${Math.floor(m / 12) - 1}`;

async function servirSamples(page: Page) {
  const arquivos: string[] = [];
  const corpos = new Map<string, Buffer>();
  ['E', 'A', 'D', 'G'].forEach((corda, k) => {
    for (let casa = 0; casa <= 20; casa += 5) {
      const midi = [28, 33, 38, 43][k] + casa;
      for (const v of [1, 2]) {
        const arq = `${corda}/dedos/${nome(midi).replace('#', '%23')}_v${v}_rr1.wav`;
        arquivos.push(`${corda}/dedos/${nome(midi)}_v${v}_rr1.wav`);
        corpos.set(arq, sampleSintetico(midi, v));
      }
    }
  });
  await page.route('**/samples/jazzbass/**', async (r) => {
    const url = new URL(r.request().url());
    const resto = url.pathname.split('/samples/jazzbass/')[1];
    if (resto === 'manifest.json') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ nome: 'Teste sintético', licenca: 'CC0', arquivos }) });
    const b = corpos.get(resto);
    return b ? r.fulfill({ contentType: 'audio/wav', body: b }) : r.fulfill({ status: 404 });
  });
}

const nivel = (page: Page) => page.evaluate(() => {
  const p = (window as unknown as { __pison: { player: { medidor: { getValue(): number } | null } } }).__pison.player;
  return p.medidor ? (p.medidor.getValue() as number) : -Infinity;
});
async function pico(page: Page, ms: number) {
  let v = -Infinity;
  for (const fim = Date.now() + ms; Date.now() < fim; await page.waitForTimeout(50)) v = Math.max(v, await nivel(page));
  return v;
}

test('sampler: usa os samples do manifest, toca, troca para o sintetizador e exporta', async ({ page }) => {
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  await servirSamples(page);
  await page.goto('/');
  await page.getByRole('switch', { name: 'Metrônomo' }).click();
  await page.getByTestId('rec').click();
  await page.waitForTimeout(4500);
  await page.getByTestId('rec').click();
  await expect(page.getByTestId('lista-notas')).toBeVisible({ timeout: 20_000 });

  await page.locator('[data-aba="baixo"]').click();
  await expect(page.getByTestId('motor')).toHaveText('Samples');
  await page.getByTestId('timbres').locator('summary').click();
  await expect(page.getByTestId('banco')).toContainText('Teste sintético · 40 arquivos · CC0');

  await page.getByTestId('play').click();
  expect(await pico(page, 1500)).toBeGreaterThan(-40);
  // troca para o sintetizador com o loop tocando e volta
  await page.getByRole('radio', { name: 'Sintetizador (modelagem física)' }).click();
  await expect(page.getByTestId('motor')).toHaveText('Karplus-Strong');
  expect(await pico(page, 1200)).toBeGreaterThan(-40);
  await page.getByRole('radio', { name: 'Samples do app' }).click();
  await expect(page.getByTestId('motor')).toHaveText('Samples');
  expect(await pico(page, 1200)).toBeGreaterThan(-40);
  await page.getByTestId('play').click();

  // export com o sampler: tem som, sem clipping, e a 1ª nota (Dó2 = 65,4 Hz) soa afinada
  await page.locator('[data-aba="exportar"]').click();
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByTestId('exportar-baixo').click()]);
  const b = await readFile((await d.path())!);
  const w = decodificarWav(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
  const x = w.canais[0];
  let p = 0;
  for (const v of x) p = Math.max(p, Math.abs(v));
  expect(p).toBeGreaterThan(0.05);
  expect(p).toBeLessThan(0.95);
  const primeira = await page.evaluate(() => {
    const w = window as unknown as { __pison: { linha(): { inicio: number; duracao: number; midi: number }[]; projeto(): { bpm: number } } };
    const n = w.__pison.linha().find((x) => x.inicio >= 0 && x.duracao * 60 / w.__pison.projeto().bpm > 0.2)!;
    return { ...n, bpm: w.__pison.projeto().bpm };
  });
  const spb = 60 / primeira.bpm;
  const ini = Math.round((primeira.inicio * spb + 0.05) * 44100);
  const fim = Math.round((primeira.inicio * spb + Math.min(primeira.duracao * spb, 0.5)) * 44100);
  // autocorrelação simples para achar o período
  const seg = x.slice(ini, fim);
  const f0 = 440 * Math.pow(2, (primeira.midi - 69) / 12);
  let melhor = 0, lagMelhor = 0;
  for (let lag = Math.floor(44100 / (f0 * 1.2)); lag <= Math.ceil(44100 / (f0 / 1.2)); lag++) {
    let s = 0;
    for (let i = 0; i + lag < seg.length; i++) s += seg[i] * seg[i + lag];
    if (s > melhor) { melhor = s; lagMelhor = lag; }
  }
  const cents = 1200 * Math.log2(44100 / lagMelhor / f0);
  expect(Math.abs(cents)).toBeLessThan(40);
  expect(erros).toEqual([]);
});
