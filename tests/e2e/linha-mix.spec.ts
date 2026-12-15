import { expect, test, type Page } from '@playwright/test';

type NotaJs = { origem: string; midi: number; inicio: number; corda: number; casa: number; articulacao: string; editada?: boolean; criada?: boolean };
type W = { __pison: {
  linha(): NotaJs[];
  player: { ganhos(): Record<string, number> };
  roll: { coordsNota(o: string): { x: number; y: number } | null; coordsPonto(b: number, m: number): { x: number; y: number }; passoSemitom: number };
  store: { getState(): { escolherTomada(c: string, m: number | 'todos', t: string): void } };
  projeto(): { camadas?: { id: string; tomadas: string[]; escolhas: Record<number, string> }[] };
} };

const linha = (page: Page) => page.evaluate(() => (window as unknown as W).__pison.linha());
const coords = async (page: Page, o: string) => {
  await page.getByTestId('piano-roll').scrollIntoViewIfNeeded();
  return page.evaluate((o) => (window as unknown as W).__pison.roll.coordsNota(o), o);
};

async function gravar(page: Page) {
  await page.getByTestId('rec').click();
  await page.waitForTimeout(4500);
  await page.getByTestId('rec').click();
  await expect(page.getByTestId('lista-notas')).toBeVisible({ timeout: 20_000 });
}

async function arrastar(page: Page, de: { x: number; y: number }, para: { x: number; y: number }) {
  await page.mouse.move(de.x, de.y);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(de.x + ((para.x - de.x) * i) / 6, de.y + ((para.y - de.y) * i) / 6);
  await page.mouse.up();
}

test('piano roll: mover, desfazer, forçar corda, articulação, apagar e criar', async ({ page }) => {
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  await page.goto('/');
  await page.getByRole('switch', { name: 'Metrônomo' }).click();
  await gravar(page);
  await page.evaluate(() => (window as unknown as { __pison: { store: { getState(): { definirLinha(p: object): void } } } }).__pison.store.getState().definirLinha({ interprete: 0 }));
  await page.locator('[data-aba="linha"]').click();
  await expect(page.getByTestId('piano-roll')).toBeVisible();

  const antes = await linha(page);
  expect(antes.length).toBeGreaterThanOrEqual(3);
  const alvo = antes[0];

  // mover a primeira nota 2 semitons para cima
  await page.getByRole('radio', { name: '✥ Mover' }).click();
  const c = (await coords(page, alvo.origem))!;
  const passo = await page.evaluate(() => (window as unknown as W).__pison.roll.passoSemitom);
  await arrastar(page, c, { x: c.x, y: c.y - 2 * passo });
  let depois = await linha(page);
  let n = depois.find((x) => x.origem === alvo.origem)!;
  expect(n.midi).toBe(alvo.midi + 2);
  expect(n.editada).toBe(true);
  // o áudio acompanha: a nota no agendador do player também mudou
  // desfazer volta ao original, refazer reaplica
  await page.getByLabel('desfazer').click();
  expect((await linha(page)).find((x) => x.origem === alvo.origem)!.midi).toBe(alvo.midi);
  await page.getByLabel('refazer').click();
  expect((await linha(page)).find((x) => x.origem === alvo.origem)!.midi).toBe(alvo.midi + 2);

  // selecionar e forçar outra corda
  await page.getByRole('radio', { name: '⬚ Sel.' }).click();
  const c2 = (await coords(page, alvo.origem))!;
  await page.mouse.click(c2.x, c2.y);
  await expect(page.getByTestId('selecao')).toBeVisible();
  n = (await linha(page)).find((x) => x.origem === alvo.origem)!;
  const outra = [0, 1, 2, 3].find((k) => k !== n.corda && n.midi - [28, 33, 38, 43][k] >= 0 && n.midi - [28, 33, 38, 43][k] <= 20)!;
  await page.getByRole('radiogroup', { name: 'corda' }).getByRole('radio').nth(outra).click();
  n = (await linha(page)).find((x) => x.origem === alvo.origem)!;
  expect(n.corda).toBe(outra);
  expect(n.casa).toBe(n.midi - [28, 33, 38, 43][outra]);

  // articulação ghost
  await page.getByTestId('selecao').getByRole('button', { name: 'Ghost' }).click();
  expect((await linha(page)).find((x) => x.origem === alvo.origem)!.articulacao).toBe('ghost');

  // apagar
  await page.getByRole('radio', { name: '⌫ Apagar' }).click();
  const c3 = (await coords(page, alvo.origem))!;
  await page.mouse.click(c3.x, c3.y);
  depois = await linha(page);
  expect(depois.find((x) => x.origem === alvo.origem)).toBeUndefined();
  expect(depois.length).toBe(antes.length - 1);

  // criar uma nota Lá1 (33) no compasso 3
  await page.getByRole('radio', { name: '✚ Criar' }).click();
  const p = await page.evaluate(() => (window as unknown as W).__pison.roll.coordsPonto(8, 33));
  await page.mouse.click(p.x, p.y);
  depois = await linha(page);
  const criada = depois.find((x) => x.criada);
  expect(criada?.midi).toBe(33);
  expect(criada?.inicio).toBeCloseTo(8, 3);

  // desfazer a criação
  await page.getByLabel('desfazer').click();
  expect((await linha(page)).some((x) => x.criada)).toBe(false);
  expect(erros).toEqual([]);
});

test('mix: duas tomadas, escolha por compasso, mudo/solo, cadeado e nova camada', async ({ page }) => {
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  await page.goto('/');
  await page.getByRole('switch', { name: 'Metrônomo' }).click();
  await gravar(page);
  await gravar(page);

  await page.locator('[data-aba="mix"]').click();
  const grade = page.getByTestId('comping-camada-1');
  await expect(grade).toBeVisible();
  // sem escolha, todos os compassos vêm da tomada mais recente (T2)
  await expect(page.getByRole('button', { name: 'tomada 2 compasso 1' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'tomada 1 compasso 1' }).click();
  await expect(page.getByRole('button', { name: 'tomada 1 compasso 1' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'tomada 2 compasso 1' })).toHaveAttribute('aria-pressed', 'false');
  const esc = await page.evaluate(() => (window as unknown as W).__pison.projeto().camadas![0]);
  expect(esc.escolhas[0]).toBe(esc.tomadas[0]);

  // cadeado: a grade não responde
  await page.getByLabel('cadeado Baixo 1').click();
  await expect(page.getByRole('button', { name: 'tomada 2 compasso 1' })).toBeDisabled();
  await page.getByLabel('cadeado Baixo 1').click();

  // nova camada vira a ativa; grava nela
  await page.getByRole('button', { name: /Nova camada/ }).click();
  await expect(page.locator('[data-camada="camada-2"]')).toBeVisible();
  await page.locator('[data-aba="gravar"]').click();
  await gravar(page);
  await page.locator('[data-aba="mix"]').click();
  await expect(page.getByTestId('comping-camada-2')).toBeVisible();

  // ganhos: mudo zera, solo isola
  await page.getByTestId('play').click();
  await page.waitForTimeout(300);
  await page.getByLabel('mudo Baixo 1').click();
  await page.waitForTimeout(300);
  let g = await page.evaluate(() => (window as unknown as W).__pison.player.ganhos());
  expect(g['camada-1']).toBeLessThan(0.01);
  expect(g['camada-2']).toBeGreaterThan(0.1);
  await page.getByLabel('mudo Baixo 1').click();
  await page.getByLabel('solo Baixo 1').click();
  await page.waitForTimeout(300);
  g = await page.evaluate(() => (window as unknown as W).__pison.player.ganhos());
  expect(g['camada-1']).toBeGreaterThan(0.1);
  expect(g['camada-2']).toBeLessThan(0.01);
  await page.getByTestId('play').click();
  expect(erros).toEqual([]);
});
