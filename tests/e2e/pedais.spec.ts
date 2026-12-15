import { expect, test, type Page } from '@playwright/test';

async function gravarLivre(page: Page) {
  await page.goto('/');
  await page.getByRole('switch', { name: 'Metrônomo' }).click();
  await page.getByTestId('rec').click();
  await page.waitForTimeout(4500);
  await page.getByTestId('rec').click();
  await expect(page.getByTestId('lista-notas')).toBeVisible({ timeout: 20_000 });
}

const nivel = (page: Page) => page.evaluate(() => {
  const p = (window as unknown as { __pison: { player: { medidor: { getValue(): number } | null } } }).__pison.player;
  return p.medidor ? (p.medidor.getValue() as number) : -Infinity;
});
async function pico(page: Page, ms: number) {
  let m = -Infinity;
  const fim = Date.now() + ms;
  while (Date.now() < fim) { m = Math.max(m, await nivel(page)); await page.waitForTimeout(50); }
  return m;
}

test('presets, liga/desliga e reordenação com o loop tocando', async ({ page }) => {
  test.setTimeout(240_000); // passa por todos os presets
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await gravarLivre(page);
  await page.locator('[data-aba="baixo"]').click();
  await page.getByTestId('play').click();
  expect(await pico(page, 1000)).toBeGreaterThan(-40);

  // todos os presets, categoria por categoria, com o loop tocando
  const lista = await page.evaluate(() => (window as unknown as { __pison: { presets(): { nome: string; categoria: string }[] } }).__pison.presets());
  expect(lista.length).toBeGreaterThanOrEqual(20);
  for (const { nome, categoria } of lista) {
    await page.getByRole('tab', { name: categoria }).click();
    await page.getByRole('button', { name: nome, exact: true }).click();
    await expect(page.getByRole('button', { name: nome, exact: true })).toHaveClass(/on/);
    expect(await pico(page, 1500), nome).toBeGreaterThan(-50);
  }
  // o preset muda o instrumento também
  await page.getByRole('tab', { name: 'Rock & Pesado' }).click();
  await page.getByRole('button', { name: 'Rock', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Palheta' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('switch', { name: 'Overdrive / Fuzz' })).toHaveAttribute('aria-checked', 'true');

  // liga o reverb e o octaver, sobe o reverb para o topo da cadeia
  await page.getByRole('switch', { name: 'Reverb' }).click();
  await page.getByRole('switch', { name: 'Octaver' }).click();
  const subir = page.getByRole('button', { name: 'subir Reverb' });
  while (await subir.isEnabled()) await subir.click();
  await expect(page.locator('.pedal').first()).toHaveAttribute('data-pedal', 'reverb');
  await expect(page.getByRole('button', { name: 'Rock', exact: true })).not.toHaveClass(/on/);
  // knobs de um pedal
  await page.locator('[data-pedal="overdrive"] .pedal-nome').click();
  await page.getByRole('radio', { name: 'Fuzz' }).click();
  const drive = page.getByRole('slider', { name: 'Drive' });
  await drive.focus();
  for (let i = 0; i < 10; i++) await drive.press('ArrowUp');
  expect(await pico(page, 1000)).toBeGreaterThan(-45);
  // a ordem ficou salva no projeto
  const ordem = await page.evaluate(() => (window as unknown as { __pison: { projeto(): { pedais: { id: string }[] } } }).__pison.projeto().pedais.map((p) => p.id));
  expect(ordem[0]).toBe('reverb');

  await page.getByTestId('play').click();
  expect(erros).toEqual([]);
});

test('render offline com cada preset: sem clipping e determinístico', async ({ page }) => {
  test.setTimeout(240_000);
  await gravarLivre(page);
  const r = await page.evaluate(async () => {
    const w = window as unknown as { __pison: { projeto(): unknown; aplicarPreset(n: string): void; renderizarOffline(p: unknown): Promise<AudioBuffer>; presets(): { nome: string }[] } };
    const res: Record<string, { pico: number; rms: number; finito: boolean; dur: number; igual?: boolean }> = {};
    for (const { nome } of w.__pison.presets()) {
      w.__pison.aplicarPreset(nome);
      const b = await w.__pison.renderizarOffline(w.__pison.projeto());
      let pico = 0, soma = 0, finito = true;
      for (let c = 0; c < b.numberOfChannels; c++) {
        for (const v of b.getChannelData(c)) { if (!Number.isFinite(v)) finito = false; pico = Math.max(pico, Math.abs(v)); soma += v * v; }
      }
      res[nome] = { pico, rms: Math.sqrt(soma / (b.length * b.numberOfChannels)), finito, dur: b.duration };
      if (nome === 'Dub') {
        const b2 = await w.__pison.renderizarOffline(w.__pison.projeto());
        const a = b.getChannelData(0), c = b2.getChannelData(0);
        let dif = 0;
        for (let i = 0; i < a.length; i++) dif = Math.max(dif, Math.abs(a[i] - c[i]));
        res[nome].igual = dif < 1e-6;
      }
    }
    return res;
  });
  for (const [nome, v] of Object.entries(r)) {
    expect(v.finito, nome).toBe(true);
    expect(v.pico, nome).toBeLessThanOrEqual(0.9);
    expect(v.rms, nome).toBeGreaterThan(0.005);
  }
  expect(r.Dub.igual).toBe(true);
  // volumes parecidos entre presets: nenhum mais de ~12 dB abaixo do mais alto
  const rmsMax = Math.max(...Object.values(r).map((v) => v.rms));
  for (const [nome, v] of Object.entries(r)) expect(20 * Math.log10(v.rms / rmsMax), nome).toBeGreaterThan(-12);
  console.log(Object.entries(r).map(([n, v]) => `${n}: pico ${v.pico.toFixed(2)} rms ${(20 * Math.log10(v.rms)).toFixed(1)} dB`).join('\n'));
});
