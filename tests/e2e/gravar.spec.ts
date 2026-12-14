import { expect, test } from '@playwright/test';

test('grava solfejo pelo microfone simulado e detecta as notas', async ({ page }) => {
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  await page.goto('/');
  // gravação livre (sem metrônomo) para o BPM ser detectado
  await page.getByRole('switch', { name: 'Metrônomo' }).click();
  await page.getByTestId('rec').click();
  await expect(page.getByLabel('parar gravação')).toBeVisible();
  await page.waitForTimeout(4500); // o arquivo tem ~4,6 s e repete
  await page.getByTestId('rec').click();
  const lista = page.getByTestId('lista-notas');
  await expect(lista).toBeVisible({ timeout: 20_000 });
  const nomes = await lista.locator('tbody tr').evaluateAll((trs) => trs.map((t) => t.getAttribute('data-nota')));
  expect(nomes.length).toBeGreaterThanOrEqual(5);
  // todas as alturas vêm do conjunto cantado (Dó3 Mi3 Sol3 Dó4)
  for (const n of nomes) expect(['C3', 'E3', 'G3', 'C4']).toContain(n);
  expect(new Set(nomes).size).toBe(4);
  expect(erros).toEqual([]);

  // o projeto foi salvo na biblioteca
  await page.locator('[data-aba="biblioteca"]').click();
  await expect(page.locator('.projeto')).toHaveCount(1);
});

test('gravação com metrônomo e contagem', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('BPM', { exact: true }).fill('120');
  await page.getByLabel('BPM', { exact: true }).press('Enter');
  await page.getByTestId('rec').click();
  await expect(page.locator('.contagem')).toBeVisible({ timeout: 3000 });
  await page.waitForTimeout(5000);
  await page.getByTestId('rec').click();
  await expect(page.getByTestId('lista-notas')).toBeVisible({ timeout: 20_000 });
  const n = await page.getByTestId('lista-notas').locator('tbody tr').count();
  expect(n).toBeGreaterThanOrEqual(4);
});
