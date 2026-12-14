import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'allow' });

test('PWA: depois do 1º acesso abre offline, com a IA', async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  // espera o service worker controlar a página e terminar o precache
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 20_000 }).toBe(true);
  const manifesto = await page.evaluate(async () => (await fetch(document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href)).json());
  expect(manifesto.short_name).toBe('Pison');
  expect(manifesto.icons.length).toBe(3);

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('[data-aba="gravar"]')).toBeVisible();
  for (const aba of ['baixo', 'linha', 'mix', 'exportar', 'biblioteca']) {
    await page.locator(`[data-aba="${aba}"]`).click();
  }
  // o modelo de IA vem do cache
  const ok = await page.evaluate(() => (window as unknown as { __pison: { iniciarIA(b: string[]): Promise<boolean> } }).__pison.iniciarIA(['cpu']));
  expect(ok).toBe(true);
  await context.setOffline(false);
});
