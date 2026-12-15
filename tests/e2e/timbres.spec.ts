import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import midiPkg from '@tonejs/midi';

const { Midi } = midiPkg;
// o mesmo kit de src/baixo/kit-render.ts (12 notas × 3 camadas × 2 variações, 4 s cada, desde 2 s)
const sequenciaKit = () => {
  const r: { midi: number; vel: number; t: number }[] = [];
  for (let i = 0; i < 12; i++) for (const vel of [45, 85, 120]) for (let rr = 0; rr < 2; rr++) r.push({ midi: 28 + i * 3, vel, t: 2 + r.length * 4 });
  return r;
};
const duracaoKitSeg = () => 2 + sequenciaKit().length * 4;

const SR = 22050;

/** WAV 16 bits mono imitando o render de um VST tocando o MIDI do kit */
function wavDoKit(): Buffer {
  const n = Math.round((duracaoKitSeg() + 1) * SR);
  const x = new Int16Array(n);
  for (const k of sequenciaKit()) {
    const t0 = Math.round((k.t + 0.08) * SR);
    const f = 440 * Math.pow(2, (k.midi - 69) / 12);
    for (let j = 0; j < 3 * SR && t0 + j < n; j++) {
      const t = j / SR;
      const v = (k.vel / 127) * 0.5 * Math.exp(-t * 1.5) * (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t));
      x[t0 + j] = Math.round(v * 32767);
    }
  }
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  Buffer.from(x.buffer).copy(b, 44);
  return b;
}

test('timbre a partir de VST: baixar kit, importar render, tocar e exportar', async ({ page }) => {
  test.setTimeout(180_000);
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  await page.goto('/');
  await page.getByRole('switch', { name: 'Metrônomo' }).click();
  await page.getByTestId('rec').click();
  await page.waitForTimeout(4000);
  await page.getByTestId('rec').click();
  await expect(page.getByTestId('lista-notas')).toBeVisible({ timeout: 20_000 });

  await page.locator('[data-aba="baixo"]').click();
  const t = page.getByTestId('timbres');
  await t.locator('summary').click();
  await expect(page.getByTestId('motor')).toHaveText('Karplus-Strong');

  // 1. MIDI do kit
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByTestId('baixar-kit').click()]);
  const midi = new Midi(readFileSync(await d.path()));
  expect(midi.tracks[0].notes.length).toBe(sequenciaKit().length);

  // 2. importar o render (articulação dedos)
  await t.getByLabel('Nome do timbre').fill('Meu VST');
  await t.getByRole('radiogroup', { name: 'articulação do render' }).getByRole('radio', { name: 'Dedos' }).click();
  await page.getByTestId('importar-render').setInputFiles({ name: 'render-dedos.wav', mimeType: 'audio/wav', buffer: wavDoKit() });
  await expect(page.getByTestId('relatorio-render')).toContainText(`${sequenciaKit().length} de ${sequenciaKit().length} notas`, { timeout: 90_000 });
  await expect(page.getByTestId('motor')).toHaveText('Samples');
  await expect(page.getByTestId('banco')).toContainText('Meu VST');
  await expect(t.getByRole('radio', { name: 'Meu VST' })).toHaveAttribute('aria-checked', 'true');

  // 3. toca com o timbre novo
  await page.getByTestId('play').click();
  await page.waitForTimeout(1200);
  await page.getByTestId('play').click();

  // continua lá depois de recarregar (fica no aparelho)
  await page.reload();
  await page.locator('[data-aba="baixo"]').click();
  await expect(page.getByTestId('motor')).toHaveText('Samples', { timeout: 15_000 });

  // 4. o export usa o timbre
  await page.locator('[data-aba="exportar"]').click();
  const [w] = await Promise.all([page.waitForEvent('download'), page.getByTestId('exportar-baixo').click()]);
  expect(readFileSync(await w.path()).length).toBeGreaterThan(10_000);

  // voltar ao sintetizador e apagar o timbre
  await page.locator('[data-aba="baixo"]').click();
  await page.getByTestId('timbres').locator('summary').click();
  await page.getByRole('radio', { name: 'Sintetizador (modelagem física)' }).click();
  await expect(page.getByTestId('motor')).toHaveText('Karplus-Strong');
  page.once('dialog', (dl) => dl.accept());
  await page.getByLabel('apagar timbre Meu VST').click();
  await expect(page.getByRole('radio', { name: 'Meu VST' })).toHaveCount(0);
  expect(erros).toEqual([]);
});

test('presets de baixistas: Jaco liga o fretless e o Acoustic 360', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-aba="baixo"]').click();
  await page.getByRole('tab', { name: 'Baixistas' }).click();
  await page.getByRole('button', { name: 'Jaco', exact: true }).click();
  await expect(page.getByTestId('preset-descricao')).toContainText('Inspirado em Jaco Pastorius');
  await expect(page.getByRole('radiogroup', { name: 'braço' }).getByRole('radio', { name: 'Fretless' })).toHaveAttribute('aria-checked', 'true');
  const amp = await page.evaluate(() => (window as unknown as { __pison: { projeto(): { pedais: { tipo: string; params: Record<string, number> }[] } } }).__pison.projeto().pedais.find((p) => p.tipo === 'amp')!.params.modelo);
  expect(amp).toBe(3);
  await page.getByRole('button', { name: 'Jamerson', exact: true }).click();
  await expect(page.getByRole('radiogroup', { name: 'braço' }).getByRole('radio', { name: 'Com trastes' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radiogroup', { name: 'cordas' }).getByRole('radio', { name: 'Lisas (flat)' })).toHaveAttribute('aria-checked', 'true');
});

test('cada preset de baixista escolhe o timbre do tipo de baixo que ele pede', async ({ page }) => {
  test.setTimeout(180_000);
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  await page.goto('/');
  await page.getByRole('switch', { name: 'Metrônomo' }).click();
  await page.getByTestId('rec').click();
  await page.waitForTimeout(3500);
  await page.getByTestId('rec').click();
  await expect(page.getByTestId('lista-notas')).toBeVisible({ timeout: 20_000 });
  await page.locator('[data-aba="baixo"]').click();
  const t = page.getByTestId('timbres');
  await t.locator('summary').click();
  const wav = wavDoKit();
  for (const [nome, tipo] of [['Meu Jazz', 'Jazz Bass'], ['Meu P', 'Precision']]) {
    await t.getByLabel('Nome do timbre').fill(nome);
    await t.getByRole('radiogroup', { name: 'tipo de baixo do render' }).getByRole('radio', { name: tipo }).click();
    await page.getByTestId('importar-render').setInputFiles({ name: `${nome}.wav`, mimeType: 'audio/wav', buffer: wav });
    await expect(page.getByTestId('relatorio-render')).toContainText(`"${nome}"`, { timeout: 90_000 });
  }
  const banco = page.getByTestId('banco');
  await page.getByRole('tab', { name: 'Baixistas' }).click();
  // Jamerson pede Precision
  await page.getByRole('button', { name: 'Jamerson', exact: true }).click();
  await expect(banco).toContainText('Meu P');
  await expect(page.getByTestId('timbre-agora')).toContainText('Precision');
  // Marcus Miller pede Jazz Bass
  await page.getByRole('button', { name: 'Marcus Miller', exact: true }).click();
  await expect(banco).toContainText('Meu Jazz');
  // Jaco pede fretless; sem timbre fretless, o sintetizador (que faz fretless de verdade)
  await page.getByRole('button', { name: 'Jaco', exact: true }).click();
  await expect(page.getByTestId('motor')).toHaveText('Karplus-Strong');
  await expect(page.getByTestId('timbre-agora')).toContainText('sintetizador');
  // marcar "Meu P" como fretless: o Jaco passa a usá-lo
  await t.getByLabel('tipo de baixo de Meu P').selectOption('fretless');
  await expect(page.getByTestId('motor')).toHaveText('Samples');
  await expect(banco).toContainText('Meu P');
  // desligado: volta à escolha manual (o último importado)
  await t.getByRole('switch', { name: 'O preset escolhe o timbre' }).click();
  await t.getByRole('radio', { name: /^Meu Jazz/ }).click();
  await page.getByRole('button', { name: 'Jamerson', exact: true }).click();
  await expect(banco).toContainText('Meu Jazz');
  // o export usa o mesmo timbre da escuta
  await page.locator('[data-aba="exportar"]').click();
  const [w] = await Promise.all([page.waitForEvent('download'), page.getByTestId('exportar-baixo').click()]);
  expect(readFileSync(await w.path()).length).toBeGreaterThan(10_000);
  expect(erros).toEqual([]);
});
