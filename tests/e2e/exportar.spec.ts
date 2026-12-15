import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import midiPkg from '@tonejs/midi';
const { Midi } = midiPkg;
import { decodificarWav } from '../../src/export/wav';

type W = { __pison: { linha(): { origem: string; midi: number }[]; roll: { coordsNota(o: string): { x: number; y: number } | null; passoSemitom: number } } };

async function baixarArquivo(page: Page, testid: string) {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByTestId(testid).click()]);
  return { nome: d.suggestedFilename(), bytes: await readFile((await d.path())!) };
}
const buf = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

test('gravar, editar nota, trocar pedal e exportar WAV, MIDI e projeto', async ({ page }) => {
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  await page.goto('/');
  await page.getByRole('switch', { name: 'Metrônomo' }).click();
  await page.getByTestId('rec').click();
  await page.waitForTimeout(4500);
  await page.getByTestId('rec').click();
  await expect(page.getByTestId('lista-notas')).toBeVisible({ timeout: 20_000 });

  // editar: sobe a primeira nota 1 semitom
  await page.evaluate(() => (window as unknown as { __pison: { store: { getState(): { definirLinha(p: object): void } } } }).__pison.store.getState().definirLinha({ interprete: 0 }));
  await page.locator('[data-aba="linha"]').click();
  await page.getByRole('radio', { name: '✥ Mover' }).click();
  await page.getByTestId('piano-roll').scrollIntoViewIfNeeded();
  const n0 = (await page.evaluate(() => (window as unknown as W).__pison.linha()))[0];
  const c = (await page.evaluate((o) => (window as unknown as W).__pison.roll.coordsNota(o), n0.origem))!;
  const passo = await page.evaluate(() => (window as unknown as W).__pison.roll.passoSemitom);
  await page.mouse.move(c.x, c.y); await page.mouse.down();
  for (let i = 1; i <= 4; i++) await page.mouse.move(c.x, c.y - (passo * i) / 4);
  await page.mouse.up();
  const midiEditado = (await page.evaluate(() => (window as unknown as W).__pison.linha()))[0].midi;
  expect(midiEditado).toBe(n0.midi + 1);

  // pedal: preset Rock
  await page.locator('[data-aba="baixo"]').click();
  await page.getByRole('tab', { name: 'Rock & Pesado' }).click();
  await page.getByRole('button', { name: 'Rock', exact: true }).click();

  // exportar
  await page.locator('[data-aba="exportar"]').click();
  await page.getByRole('radio', { name: '16 bits' }).click();
  const wav = await baixarArquivo(page, 'exportar-baixo');
  expect(wav.nome).toMatch(/-baixo\.wav$/);
  const d = decodificarWav(buf(wav.bytes));
  expect(d.sampleRate).toBe(44100);
  expect(d.bits).toBe(16);
  expect(d.canais.length).toBe(2);
  let pico = 0, soma = 0;
  for (const x of d.canais[0]) { pico = Math.max(pico, Math.abs(x)); soma += x * x; }
  expect(pico).toBeGreaterThan(0.05);   // tem baixo
  expect(pico).toBeLessThan(0.95);      // sem clipping
  expect(Math.sqrt(soma / d.canais[0].length)).toBeGreaterThan(0.005);
  await expect(page.getByTestId('exportar-info')).toContainText('16 bits');

  // o WAV é o mesmo render do player (mesma cadeia): compara com um render direto
  const igual = await page.evaluate(async () => {
    const w = window as unknown as { __pison: { renderizarOffline(p: unknown, o?: unknown): Promise<AudioBuffer>; projeto(): unknown; player: { ir: unknown } } };
    const b = await w.__pison.renderizarOffline(w.__pison.projeto(), { caudaSeg: 2, ir: w.__pison.player.ir });
    return { n: b.length, amostra: Array.from(b.getChannelData(0).slice(20000, 20010)) };
  });
  expect(igual.n).toBe(d.canais[0].length);
  igual.amostra.forEach((v, i) => expect(Math.abs(v - d.canais[0][20000 + i])).toBeLessThan(3 / 32768));

  // 24 bits
  await page.getByRole('radio', { name: '24 bits' }).click();
  expect(decodificarWav(buf((await baixarArquivo(page, 'exportar-baixo')).bytes)).bits).toBe(24);

  // voz original
  const voz = decodificarWav(buf((await baixarArquivo(page, 'exportar-voz')).bytes));
  expect(voz.canais.length).toBe(1);
  expect(voz.canais[0].some((x) => Math.abs(x) > 0.01)).toBe(true);

  // MIDI com a nota editada
  const mid = new Midi((await baixarArquivo(page, 'exportar-midi')).bytes);
  expect(mid.tracks[0].notes[0].midi).toBe(midiEditado);
  expect(mid.tracks[0].channel).toBe(0);

  // projeto: exporta e importa de volta como cópia
  const proj = await baixarArquivo(page, 'exportar-projeto');
  expect(proj.nome).toMatch(/\.pison$/);
  await page.getByTestId('importar-projeto').setInputFiles({ name: 'copia.pison', mimeType: 'application/octet-stream', buffer: proj.bytes });
  await expect(page.getByTestId('exportar-info')).toContainText('importado', { timeout: 15_000 });
  const linha = await page.evaluate(() => (window as unknown as W).__pison.linha());
  expect(linha[0].midi).toBe(midiEditado);
  await page.locator('[data-aba="biblioteca"]').click();
  await expect(page.locator('.projeto')).toHaveCount(2);

  expect(erros).toEqual([]);
});
