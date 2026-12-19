import { expect, test, type Page } from '@playwright/test';

type P = { __pison: { player: any; renderizarOffline(p: unknown): Promise<AudioBuffer>; projeto(): unknown } };

async function gravar(page: Page) {
  await page.getByTestId('rec').click();
  await page.waitForTimeout(4500);
  await page.getByTestId('rec').click();
  await expect(page.getByTestId('lista-notas')).toBeVisible({ timeout: 20_000 });
}

async function abrirDiagnostico(page: Page) {
  await page.locator('[data-aba="baixo"]').click();
  await page.getByTestId('diagnostico').locator('summary').click();
}

test('diagnóstico: testa cada etapa e o motor de reserva toca e exporta', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await gravar(page);
  await abrirDiagnostico(page);
  await page.getByTestId('testar-baixo').click();
  await expect(page.getByTestId('veredito')).toContainText('está saindo do app', { timeout: 15_000 });

  // motor de reserva (sem AudioWorklet)
  await page.getByTestId('motor-seguro').check();
  await expect(page.getByTestId('motor')).toHaveText('Reserva');
  await page.getByTestId('testar-baixo').click();
  await expect(page.getByTestId('veredito')).toContainText('está saindo do app', { timeout: 15_000 });
  // a linha toca no motor de reserva
  await page.getByTestId('play').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as P).__pison.player.medidor.getValue() as number), { timeout: 8000 }).toBeGreaterThan(-50);
  await page.getByTestId('play').click();
  // o export usa o mesmo motor
  const pico = await page.evaluate(async () => {
    const w = window as unknown as P;
    const buf = await w.__pison.renderizarOffline(w.__pison.projeto());
    const d = buf.getChannelData(0); let p = 0; for (const x of d) { if (!Number.isFinite(x)) return -1; p = Math.max(p, Math.abs(x)); } return p;
  });
  expect(pico).toBeGreaterThan(0.05);
  expect(pico).toBeLessThan(1);
  // o relatório tem o essencial
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByTestId('copiar-relatorio').click();
  const txt = await page.evaluate(() => navigator.clipboard.readText());
  expect(txt).toContain('Motor: nativo');
  expect(txt).toContain('AudioWorklet sim');
});

test('um valor inválido no som não cala o baixo: o app remonta o caminho', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await gravar(page);
  await page.getByTestId('play').click();
  await page.waitForTimeout(800);
  // injeta NaN na entrada dos pedais (como um motor que saiu do controle)
  await page.evaluate(() => {
    const pl = (window as unknown as P).__pison.player;
    const ctx = pl.cadeia.entrada.context.rawContext as BaseAudioContext;
    const b = ctx.createBuffer(1, 256, ctx.sampleRate);
    b.getChannelData(0).fill(NaN);
    const s = ctx.createBufferSource(); s.buffer = b;
    s.connect(pl.cadeia.entrada.input as AudioNode); s.start();
  });
  await abrirDiagnostico(page);
  await expect(page.getByTestId('registros')).toContainText('remontado', { timeout: 8000 });
  await page.getByTestId('play').click();
  await page.getByTestId('testar-baixo').click();
  await expect(page.getByTestId('veredito')).toContainText('está saindo do app', { timeout: 15_000 });
});
