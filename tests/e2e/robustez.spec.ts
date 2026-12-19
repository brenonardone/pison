import { expect, test, type Page } from '@playwright/test';

type W = { __pison: { projeto(): { id: string; nome: string; tomadas: unknown[] }; linha(): { inicio: number }[]; player: { tocando: boolean } } };
const projeto = (page: Page) => page.evaluate(() => (window as unknown as W).__pison.projeto());

async function gravar(page: Page, ms = 4500) {
  await page.getByTestId('rec').click();
  await page.waitForTimeout(ms);
  await page.getByTestId('rec').click();
  await expect(page.getByTestId('lista-notas')).toBeVisible({ timeout: 20_000 });
}

test('reabrir o app volta ao projeto em que eu estava', async ({ page }) => {
  await page.goto('/');
  await gravar(page);
  const antes = await projeto(page);
  await page.reload();
  await expect.poll(async () => (await projeto(page)).id).toBe(antes.id);
  expect((await projeto(page)).tomadas.length).toBe(antes.tomadas.length);
  await expect(page.getByTestId('play')).toBeEnabled();
  // "Novo" é respeitado depois de recarregar
  await page.locator('[data-aba="biblioteca"]').click();
  await page.getByRole('button', { name: '+ Novo' }).click();
  const novo = await projeto(page);
  await page.reload();
  await page.waitForTimeout(800);
  expect((await projeto(page)).id).not.toBe(antes.id);
  expect((await projeto(page)).tomadas.length).toBe(0);
  expect(novo.tomadas.length).toBe(0);
});

test('o que foi cantado na contagem não vira notas empilhadas na batida 1', async ({ page }) => {
  await page.goto('/');
  await gravar(page, 5000); // com metrônomo e contagem: a voz simulada começa já na contagem
  const l = await page.evaluate(() => (window as unknown as W).__pison.linha());
  expect(l.length).toBeGreaterThan(0);
  for (let i = 1; i < l.length; i++) expect(l[i].inicio).toBeGreaterThan(l[i - 1].inicio);
});

test('sair da tela no meio da gravação guarda a tomada', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('switch', { name: 'Metrônomo' }).click();
  await page.getByTestId('rec').click();
  await page.waitForTimeout(3500);
  await page.locator('[data-aba="baixo"]').click();
  await expect.poll(async () => (await projeto(page)).tomadas.length, { timeout: 20_000 }).toBe(1);
  await page.locator('[data-aba="gravar"]').click();
  await expect(page.getByTestId('rec')).toBeEnabled();
});

test('desligar o Loop no meio faz a reprodução parar no fim da linha', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('switch', { name: 'Metrônomo' }).click();
  await gravar(page);
  const loop = page.getByRole('button', { name: /Loop/ });
  if ((await loop.getAttribute('aria-pressed')) !== 'true') await loop.click();
  await page.getByTestId('play').click();
  await page.waitForTimeout(1000);
  await loop.click(); // desliga o loop tocando
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__pison.player.tocando), { timeout: 20_000 }).toBe(false);
  await expect(page.getByTestId('play')).toHaveAttribute('aria-label', 'tocar');
});

test('o metrônomo sai no alto-falante durante a gravação', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('rec').click();
  const nivel = () => page.evaluate(() => (window as unknown as { __pison: { nivelSaida(): number } }).__pison.nivelSaida());
  await nivel(); // cria o medidor
  let pico = -Infinity;
  for (let i = 0; i < 30; i++) { pico = Math.max(pico, await nivel()); await page.waitForTimeout(50); }
  await page.getByTestId('rec').click();
  expect(pico).toBeGreaterThan(-50); // medidor amostrado a cada 50 ms: margem para máquina carregada
});

test('realce faz o baixo grave aparecer no alto-falante do celular', async ({ page }) => {
  await page.goto('./');
  await page.waitForFunction(() => (window as any).__pison);
  const sem = await page.evaluate(() => (window as any).__pison.testarRealce(false));
  const com = await page.evaluate(() => (window as any).__pison.testarRealce(true));
  // sem realce quase nada de um Mi1 sobra acima de 150 Hz; com realce, os harmônicos aparecem
  expect(com - sem).toBeGreaterThan(20);
  expect(com).toBeGreaterThan(-30);
  // o botão alterna e fica salvo
  const b = page.getByTestId('realce');
  const antes = await b.getAttribute('aria-pressed');
  await b.click();
  await expect(b).not.toHaveAttribute('aria-pressed', antes!);
});
