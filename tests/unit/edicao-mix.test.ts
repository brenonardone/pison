import { describe, expect, it } from 'vitest';
import { aplicarEdicoes, apagarNotas, colarNotas, criarNota, editar, Historico, moverNotas, redimensionar, restaurar, type EstadoEdicao } from '../../src/midi/edicao';
import { finalizarLinha, type NotaPre } from '../../src/midi/render';
import { audiveis, camadaNova, comporCamada, linhaDaCamada, normalizarCamadas, planoVazio } from './apoio-mix';
import { AFINACAO } from '../../src/midi/tessitura';
import type { Projeto, Tomada } from '../../src/tipos';

const pre = (id: string, inicio: number, midi: number, duracao = 0.9): NotaPre => ({ id, inicio, duracao, midi, vel: 0.8, articulacao: 'normal' });
const vazio: EstadoEdicao = { edicoes: {}, criadas: [] };
const linha = (est: EstadoEdicao, base = [pre('a', 0, 36), pre('b', 1, 40), pre('c', 2, 43)]) => finalizarLinha(aplicarEdicoes(base, est));

describe('edição do piano roll', () => {
  it('mover no tempo e na altura', () => {
    const l0 = linha(vazio);
    const e = moverNotas(vazio, l0, ['b'], 0.5, 2);
    const l = linha(e);
    const b = l.find((n) => n.origem === 'b')!;
    expect(b.inicio).toBe(1.5);
    expect(b.midi).toBe(42);
    expect(b.editada).toBe(true);
    expect(AFINACAO[b.corda] + b.casa).toBe(42);
  });
  it('mover respeita a tessitura e não vai para tempo negativo', () => {
    const l0 = linha(vazio);
    const l = linha(moverNotas(vazio, l0, ['a'], -5, -30));
    const a = l.find((n) => n.origem === 'a')!;
    expect(a.inicio).toBe(0);
    expect(a.midi).toBe(28);
  });
  it('apagar e restaurar', () => {
    const e = apagarNotas(vazio, ['b']);
    expect(linha(e).map((n) => n.origem)).toEqual(['a', 'c']);
    expect(linha(restaurar(e, ['b'])).map((n) => n.origem)).toEqual(['a', 'b', 'c']);
  });
  it('criar, editar e apagar nota criada', () => {
    let e = criarNota(vazio, { inicio: 3, duracao: 0.5, midi: 45 }, 'novo');
    expect(linha(e).at(-1)).toMatchObject({ origem: 'novo', inicio: 3, midi: 45, criada: true });
    e = moverNotas(e, linha(e), ['novo'], 0.25, 1);
    expect(e.criadas[0]).toMatchObject({ inicio: 3.25, midi: 46 });
    expect(Object.keys(e.edicoes)).toHaveLength(0);
    e = apagarNotas(e, ['novo']);
    expect(e.criadas).toHaveLength(0);
  });
  it('colar mantém o desenho rítmico a partir do destino', () => {
    const l0 = linha(vazio);
    let i = 0;
    const e = colarNotas(vazio, l0.slice(0, 2), 8, () => `p${i++}`);
    const coladas = linha(e).filter((n) => n.criada);
    expect(coladas.map((n) => [n.inicio, n.midi])).toEqual([[8, 36], [9, 40]]);
  });
  it('redimensionar e sobreposição viram monofonia', () => {
    const l0 = linha(vazio);
    const l = linha(redimensionar(vazio, l0, 'a', 3));
    expect(l[0].duracao).toBe(1); // cortada no início da próxima
  });
  it('forçar corda', () => {
    const l0 = linha(vazio);
    const l = linha(editar(vazio, ['c'], () => ({ corda: 1 }), l0));
    expect(l.find((n) => n.origem === 'c')).toMatchObject({ corda: 1, casa: 10 });
  });
  it('corda impossível é ignorada', () => {
    const l = linha(editar(vazio, ['a'], () => ({ corda: 3 })));
    const a = l.find((n) => n.origem === 'a')!;
    expect(AFINACAO[a.corda] + a.casa).toBe(36);
  });
  it('desfazer e refazer', () => {
    const h = new Historico<EstadoEdicao>();
    let atual = vazio;
    h.registrar(atual); atual = apagarNotas(atual, ['a']);
    h.registrar(atual); atual = apagarNotas(atual, ['b']);
    atual = h.desfazer(atual)!;
    expect(linha(atual).map((n) => n.origem)).toEqual(['b', 'c']);
    atual = h.desfazer(atual)!;
    expect(linha(atual)).toHaveLength(3);
    expect(h.desfazer(atual)).toBeUndefined();
    atual = h.refazer(atual)!;
    expect(linha(atual).map((n) => n.origem)).toEqual(['b', 'c']);
  });
});

describe('mix: camadas e tomadas', () => {
  it('escolhe a tomada de cada compasso', () => {
    const c = { ...camadaNova('c1', 'Baixo 1', ['t1', 't2']), escolhas: { 1: 't1' } };
    const prep = new Map([
      ['t1', [pre('x0', 0, 36), pre('x1', 4, 38), pre('x2', 8, 40)]],
      ['t2', [pre('y0', 0, 43), pre('y1', 4, 45), pre('y2', 8, 47)]],
    ]);
    // sem escolha = tomada mais recente (t2); compasso 2 (índice 1) escolhido = t1
    expect(comporCamada(c, prep, 4).map((n) => n.id)).toEqual(['y0', 'x1', 'y2']);
  });
  it('mudo e solo', () => {
    const cs = [camadaNova('a', 'A'), { ...camadaNova('b', 'B'), mudo: true }, camadaNova('c', 'C')];
    expect([...audiveis(cs)]).toEqual(['a', 'c']);
    cs[2] = { ...cs[2], solo: true };
    expect([...audiveis(cs)]).toEqual(['c']);
  });
  it('projeto antigo vira uma camada com as últimas 5 tomadas', () => {
    const tomadas = Array.from({ length: 7 }, (_, i) => ({ id: `t${i}`, notas: [] }) as unknown as Tomada);
    const p = { ...planoVazio(), tomadas } as Projeto;
    const cs = normalizarCamadas(p);
    expect(cs).toHaveLength(1);
    expect(cs[0].tomadas).toEqual(['t2', 't3', 't4', 't5', 't6']);
  });
  it('linha da camada aplica composição e edições', () => {
    const t1 = { id: 't1', bpmGravacao: 100, notas: [{ id: 'n1', inicio: 0, duracao: 1, midi: 48.1, vel: 0.8 }, { id: 'n2', inicio: 1, duracao: 1, midi: 52, vel: 0.8 }] } as unknown as Tomada;
    const c = { ...camadaNova('c1', 'B', ['t1']), edicoes: { n2: { apagada: true } } };
    const p = { ...planoVazio(), tomadas: [t1], camadas: [c] } as Projeto;
    const l = linhaDaCamada(p, c);
    expect(l.map((n) => n.origem)).toEqual(['n1']);
  });
});
