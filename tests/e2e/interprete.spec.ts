import { expect, test, type Page } from '@playwright/test';

type N = { origem: string; midi: number; inicio: number; sugerida?: boolean; motivo?: string };
type W = { __pison: { linha(): N[]; projeto(): { linha?: { interprete?: number; semente?: number }; camadas: { edicoes: object; criadas: unknown[] }[] } } };
const linha = (page: Page) => page.evaluate(() => (window as unknown as W).__pison.linha());

test('intérprete: deduz o estilo, varia sem perder a ideia, outra ideia, desliga e fixa', async ({ page }) => {
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  await page.goto('/');
  await page.getByRole('switch', { name: 'Metrônomo' }).click();
  await page.getByTestId('rec').click();
  await page.waitForTimeout(4500);
  await page.getByTestId('rec').click();
  await expect(page.getByTestId('lista-notas')).toBeVisible({ timeout: 20_000 });
  await page.locator('[data-aba="linha"]').click();

  const card = page.getByTestId('interprete');
  await expect(card.getByTestId('entendi')).toContainText('Entendi:');

  // desligado = exatamente o cantado
  const knob = card.getByRole('slider', { name: 'Criatividade' });
  await knob.focus();
  for (let i = 0; i < 60; i++) await knob.press('ArrowDown');
  await expect(card.getByTestId('entendi')).toContainText('Intérprete desligado');
  const cantado = await linha(page);
  expect(cantado.some((n) => n.sugerida)).toBe(false);

  // no máximo, com estilo Funk: entram enfeites, mas as notas cantadas continuam lá
  for (let i = 0; i < 60; i++) await knob.press('ArrowUp');
  await card.getByRole('radio', { name: 'Funk / Soul' }).click();
  await expect(card.getByTestId('entendi')).toContainText('Funk / Soul');
  const tocado = await linha(page);
  expect(tocado.filter((n) => n.sugerida).length).toBeGreaterThan(0);
  for (const c of cantado) {
    const t = tocado.find((n) => n.origem === c.origem);
    expect(t, c.origem).toBeDefined();
    expect([0, 12]).toContain(t!.midi - c.midi);
  }
  await expect(card.getByTestId('entendi')).toContainText('Acrescentei:');

  // tocando com o intérprete ligado, sem erro; "Outra ideia" muda a semente
  await page.getByTestId('play').click();
  await page.waitForTimeout(800);
  const s0 = await page.evaluate(() => (window as unknown as W).__pison.projeto().linha?.semente ?? 1);
  await card.getByRole('button', { name: '🎲 Outra ideia' }).click();
  expect(await page.evaluate(() => (window as unknown as W).__pison.projeto().linha?.semente)).toBe(s0 + 1);
  await page.waitForTimeout(500);
  await page.getByTestId('play').click();

  // fixar: o som fica igual, o intérprete desliga e as notas viram normais
  const antes = (await linha(page)).map((n) => `${n.inicio.toFixed(3)}:${n.midi}`);
  await card.getByRole('button', { name: '📌 Fixar esta versão' }).click();
  expect(await page.evaluate(() => (window as unknown as W).__pison.projeto().linha?.interprete)).toBe(0);
  const depois = await linha(page);
  expect(depois.some((n) => n.sugerida)).toBe(false);
  expect(depois.map((n) => `${n.inicio.toFixed(3)}:${n.midi}`)).toEqual(antes);
  expect(erros).toEqual([]);
});
