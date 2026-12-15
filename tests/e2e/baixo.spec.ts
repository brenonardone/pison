import { expect, test, type Page } from '@playwright/test';

async function gravarLivre(page: Page) {
  await page.goto('/');
  await page.getByRole('switch', { name: 'Metrônomo' }).click();
  await page.getByTestId('rec').click();
  await page.waitForTimeout(4500);
  await page.getByTestId('rec').click();
  await expect(page.getByTestId('lista-notas')).toBeVisible({ timeout: 20_000 });
}

/** nível de saída do baixo (dB) lido do medidor do player */
const nivel = (page: Page) => page.evaluate(() => {
  const p = (window as unknown as { __pison: { player: { medidor: { getValue(): number } | null } } }).__pison.player;
  return p.medidor ? (p.medidor.getValue() as number) : -Infinity;
});

async function picoDuranteMs(page: Page, ms: number) {
  let pico = -Infinity;
  const fim = Date.now() + ms;
  while (Date.now() < fim) { pico = Math.max(pico, await nivel(page)); await page.waitForTimeout(50); }
  return pico;
}

test('o Jazz Bass toca a linha cantada e responde aos ajustes com o loop tocando', async ({ page }) => {
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await gravarLivre(page);
  await page.evaluate(() => (window as unknown as { __pison: { store: { getState(): { definirLinha(p: object): void } } } }).__pison.store.getState().definirLinha({ interprete: 0 }));

  await page.locator('[data-aba="linha"]').click();
  const linhas = page.getByTestId('notas-baixo').locator('tbody tr');
  await expect(linhas).not.toHaveCount(0);
  // Dó3 Mi3 Sol3 Dó4 cantados viram Dó2 Mi2 Sol2 Dó3 no baixo (uma oitava abaixo)
  const notas = await linhas.locator('td:first-child').allTextContents();
  for (const n of notas) expect(['Dó2', 'Mi2', 'Sol2', 'Dó3']).toContain(n);

  await page.locator('[data-aba="baixo"]').click();
  await page.getByTestId('play').click();
  expect(await picoDuranteMs(page, 1500)).toBeGreaterThan(-40);

  // troca de estilo, grade e BPM com o loop tocando: continua soando, sem erro
  await page.getByRole('radio', { name: 'Slap' }).click();
  expect(await picoDuranteMs(page, 1200)).toBeGreaterThan(-40);
  await page.locator('[data-aba="linha"]').click();
  await page.getByRole('radio', { name: '1/8', exact: true }).click();
  await page.getByLabel('BPM mais').click();
  await page.locator('[data-aba="baixo"]').click();
  await page.getByRole('radio', { name: 'Palheta' }).click();
  expect(await picoDuranteMs(page, 1200)).toBeGreaterThan(-40);

  // knob de volume no mínimo: silêncio
  const knob = page.getByRole('slider', { name: 'Volume' });
  await knob.focus();
  for (let i = 0; i < 60; i++) await knob.press('ArrowDown');
  await page.waitForTimeout(400);
  expect(await picoDuranteMs(page, 800)).toBeLessThan(-60);

  await page.getByTestId('play').click();
  expect(erros).toEqual([]);
});
