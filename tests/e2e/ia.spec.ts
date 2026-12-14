import { expect, test } from '@playwright/test';

type W = { __pison: { iniciarIA(b?: string[]): Promise<boolean>; estadoIA(): { estado: string; backend?: string } } };

test('detector IA (basic-pitch): autoteste na CPU e gravação com as notas certas', async ({ page }) => {
  test.setTimeout(120_000);
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  await page.goto('/');
  // no navegador de teste a GPU é emulada e lenta: começa direto pela CPU
  expect(await page.evaluate(() => (window as unknown as W).__pison.iniciarIA(['cpu']))).toBe(true);
  expect(await page.evaluate(() => (window as unknown as W).__pison.estadoIA().backend)).toBe('cpu');

  await page.getByText('Precisão, latência e detector').click();
  await page.getByRole('radio', { name: 'IA (basic-pitch)' }).click();
  await expect(page.getByTestId('estado-ia')).toContainText('IA pronta em CPU');

  await page.getByRole('switch', { name: 'Metrônomo' }).click();
  await page.getByTestId('rec').click();
  await page.waitForTimeout(4500);
  await page.getByTestId('rec').click();
  const lista = page.getByTestId('lista-notas');
  await expect(lista).toBeVisible({ timeout: 60_000 });
  const nomes = await lista.locator('tbody tr').evaluateAll((trs) => trs.map((t) => t.getAttribute('data-nota')));
  console.log('IA:', nomes.join(' '));
  expect(nomes.length).toBeGreaterThanOrEqual(5);
  const certas = nomes.filter((n) => ['C3', 'E3', 'G3', 'C4'].includes(n!));
  expect(certas.length / nomes.length).toBeGreaterThanOrEqual(0.8);
  expect(new Set(certas).size).toBe(4);
  const det = await page.evaluate(() => (window as unknown as { __pison: { projeto(): { tomadas: { detector: string }[] } } }).__pison.projeto().tomadas[0].detector);
  expect(det).toBe('basicpitch');
  expect(erros).toEqual([]);
});
