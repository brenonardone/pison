import { describe, expect, it } from 'vitest';
import { analisar, interpretar, PERFIS, textoResumo } from '../../src/midi/interprete';
import { finalizarLinha, type NotaPre } from '../../src/midi/render';
import type { Perfil } from '../../src/tipos';

const n = (id: string, inicio: number, midi: number, duracao = 0.45, vel = 0.7): NotaPre => ({ id, inicio, duracao, midi, vel, articulacao: 'normal' });
/** repete um compasso de notas [inicio, midi, dur] por `vezes` compassos */
const linha = (padrao: [number, number, number][], vezes = 4) =>
  Array.from({ length: vezes }, (_, c) => padrao.map(([t, m, d], k) => n(`c${c}n${k}`, c * 4 + t, m, d))).flat();

const pop = linha([[0, 36, 1], [1, 40, 0.45], [1.5, 43, 0.45], [2, 45, 1], [3, 43, 0.9]]);
const op = (criatividade: number, perfil: 'auto' | Perfil = 'auto', semente = 1) => ({ criatividade, perfil, semente, porCompasso: 4, bpm: 100 });

describe('intérprete: não sai da ideia', () => {
  it('criatividade 0 devolve a linha cantada sem mudanças', () => {
    expect(interpretar(pop, op(0)).notas).toEqual(pop);
  });

  for (const perfil of PERFIS) {
    it(`${perfil}: todas as notas cantadas ficam, com a mesma altura (ou oitava) e os tempos 1 no lugar`, () => {
      for (const sem of [1, 2, 3, 4, 5]) {
        const r = interpretar(pop, op(1, perfil, sem));
        for (const orig of pop) {
          const x = r.notas.find((y) => y.id === orig.id)!;
          expect(x, `${orig.id} sumiu`).toBeDefined();
          expect([0, 12]).toContain(x.midi - orig.midi);
          if (orig.inicio % 4 === 0 && x.motivo !== 'antecipação') expect(x.inicio).toBe(orig.inicio);
          expect(Math.abs(x.inicio - orig.inicio)).toBeLessThanOrEqual(0.5 + 1e-9);
        }
        // nenhuma nota cantada antes do tempo 1 do primeiro compasso, nada fora da tessitura
        for (const x of r.notas) { expect(x.inicio).toBeGreaterThanOrEqual(0); expect(x.midi).toBeGreaterThanOrEqual(28); expect(x.midi).toBeLessThanOrEqual(63); }
        // monofônica depois de finalizar
        const f = finalizarLinha(r.notas);
        for (let i = 1; i < f.length; i++) expect(f[i].inicio).toBeGreaterThanOrEqual(f[i - 1].inicio + f[i - 1].duracao - 1e-9);
      }
    });
  }

  it('a primeira vez de um compasso repetido fica como foi cantada (altura e lugar)', () => {
    const r = interpretar(pop, op(1, 'funk', 7));
    for (const orig of pop.filter((x) => x.inicio < 4)) {
      const x = r.notas.find((y) => y.id === orig.id)!;
      expect(x.midi).toBe(orig.midi);
      expect(Math.abs(x.inicio - orig.inicio)).toBeLessThan(0.05);
    }
  });

  it('notas editadas ou criadas no piano roll não são mexidas', () => {
    const ed = pop.map((x, i) => (i % 2 ? { ...x, editada: true } : x));
    const r = interpretar(ed, op(1, 'funk', 3));
    for (const orig of ed.filter((x) => x.editada)) expect(r.notas.find((y) => y.id === orig.id)).toEqual(orig);
  });

  it('determinístico; outra semente dá outra ideia', () => {
    const a = interpretar(pop, op(0.8, 'pop', 1)).notas, b = interpretar(pop, op(0.8, 'pop', 1)).notas;
    expect(a).toEqual(b);
    const diferentes = [2, 3, 4, 5, 6].some((s) => JSON.stringify(interpretar(pop, op(0.8, 'pop', s)).notas) !== JSON.stringify(a));
    expect(diferentes).toBe(true);
  });

  it('mais criatividade, mais enfeites (média de várias sementes)', () => {
    const extras = (c: number) => [1, 2, 3, 4, 5, 6, 7, 8].reduce((s, sem) => s + interpretar(pop, op(c, 'funk', sem)).notas.filter((x) => x.sugerida).length, 0);
    const a = extras(0.2), b = extras(0.6), c = extras(1);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
    // mesmo no máximo, o cantado continua sendo a maior parte
    const r = interpretar(pop, op(1, 'funk', 1));
    expect(r.notas.filter((x) => x.sugerida).length).toBeLessThanOrEqual(pop.length * 1.2);
  });

  it('jazz: pausas longas viram walking em semínimas', () => {
    const esparsa = Array.from({ length: 4 }, (_, c) => [n(`a${c}`, c * 4, 36, 1), n(`b${c}`, c * 4 + 3, 41, 0.9)]).flat();
    const r = interpretar(esparsa, op(1, 'jazz', 2));
    const walk = r.notas.filter((x) => x.motivo === 'walking');
    expect(walk.length).toBeGreaterThan(0);
    for (const w of walk) expect(w.inicio % 1).toBeCloseTo(0, 6);
  });

  it('ghost notes ficam fracas e curtas, nas semicolcheias', () => {
    const r = interpretar(pop, op(1, 'funk', 4));
    const g = r.notas.filter((x) => x.motivo === 'ghost');
    expect(g.length).toBeGreaterThan(0);
    for (const x of g) { expect(x.articulacao).toBe('ghost'); expect(x.vel).toBeLessThanOrEqual(0.3); expect(Math.min(Math.abs((x.inicio % 1) - 0.25), Math.abs((x.inicio % 1) - 0.75))).toBeLessThan(0.02); }
  });

  it('resumo em português', () => {
    expect(textoResumo({ aproximacoes: 2, ghosts: 1, oitavas: 0, slides: 0, viradas: 1, walking: 0, antecipacoes: 0, divisoes: 0 })).toBe('2 aproximações, 1 ghost note, 1 virada');
  });
});

describe('dedução do estilo', () => {
  const ctx = (bpm: number) => ({ porCompasso: 4, bpm });
  it('semicolcheias sincopadas → funk', () => {
    const funk = linha([[0, 36, 0.2], [0.75, 36, 0.2], [1.25, 48, 0.2], [1.5, 46, 0.2], [2.25, 43, 0.2], [2.75, 36, 0.2], [3.5, 38, 0.2]]);
    expect(analisar(funk, ctx(100))!.perfil).toBe('funk');
  });
  it('contratempos espaçados e lentos → reggae', () => {
    const reggae = linha([[0.5, 36, 0.4], [1.5, 40, 0.4], [2.5, 43, 0.4], [3.5, 40, 0.4]]);
    expect(analisar(reggae, ctx(72))!.perfil).toBe('reggae');
  });
  it('notas longas e lentas → balada', () => {
    const balada = linha([[0, 36, 2], [2, 43, 2]]);
    expect(analisar(balada, ctx(68))!.perfil).toBe('balada');
  });
  it('colcheias repetidas e retas → rock', () => {
    const rock = linha([[0, 40, 0.45], [0.5, 40, 0.45], [1, 40, 0.45], [1.5, 40, 0.45], [2, 43, 0.45], [2.5, 43, 0.45], [3, 45, 0.45], [3.5, 45, 0.45]]);
    expect(analisar(rock, ctx(130))!.perfil).toBe('rock');
  });
  it('semínimas por grau conjunto, rápidas → jazz', () => {
    const jazz = linha([[0, 36, 0.9], [1, 38, 0.9], [2, 40, 0.9], [3, 41, 0.9]]);
    expect(analisar(jazz, ctx(140))!.perfil).toBe('jazz');
  });
  it('a dica do preset/estilo pesa na dúvida', () => {
    const neutra = linha([[0, 36, 1], [2, 43, 1]]);
    expect(analisar(neutra, { ...ctx(100), dica: 'latino' })!.perfil).toBe('latino');
  });
});

import { camadaNova, linhaDaCamada } from '../../src/midi/composicao';
import { apagarNotas, fixarInterpretacao } from '../../src/midi/edicao';
import type { Projeto } from '../../src/tipos';

describe('intérprete no projeto', () => {
  const cruas = Array.from({ length: 4 }, (_, c) => [[0, 48, 1], [1, 52, 0.45], [1.5, 55, 0.45], [2, 57, 1], [3, 55, 0.9]].map(([t, m, d], k) => ({ id: `c${c}n${k}`, inicio: c * 4 + t, duracao: d, midi: m, vel: 0.7 })))
    .flat();
  const proj = (interprete: number, camada = camadaNova('c1', 'B', ['t1'])): Projeto => ({
    id: 'p', nome: 'p', criadoEm: 0, atualizadoEm: 0, bpm: 100, compassoBatidas: 4, compassosLoop: 0,
    tomadas: [{ id: 't1', criadaEm: 0, audioId: 'a', sampleRate: 48000, duracaoSeg: 10, offsetSeg: 0, latenciaSeg: 0, bpmGravacao: 100, comMetronomo: true, detector: 'yin', notas: cruas }],
    camadas: [camada], camadaAtiva: 'c1', linha: { interprete, perfil: 'funk', semente: 3 } as never,
  });

  it('fixar a versão e desligar o intérprete mantém exatamente as mesmas notas', () => {
    const p = proj(0.9);
    const antes = linhaDaCamada(p, p.camadas![0]);
    expect(antes.some((n) => n.sugerida)).toBe(true);
    const est = fixarInterpretacao({ edicoes: {}, criadas: [] }, antes);
    const c = { ...p.camadas![0], ...est };
    const depois = linhaDaCamada(proj(0, c), c);
    const chave = (n: { inicio: number; duracao: number; midi: number; vel: number; articulacao: string }) => `${n.inicio.toFixed(4)}:${n.duracao.toFixed(4)}:${n.midi}:${n.vel.toFixed(4)}:${n.articulacao}`;
    expect(depois.map(chave)).toEqual(antes.map(chave));
  });

  it('uma nota do intérprete pode ser apagada no piano roll', () => {
    const p = proj(0.9);
    const antes = linhaDaCamada(p, p.camadas![0]);
    const sug = antes.find((n) => n.sugerida)!;
    const est = apagarNotas({ edicoes: {}, criadas: [] }, [sug.origem]);
    const c = { ...p.camadas![0], ...est };
    const depois = linhaDaCamada(proj(0.9, c), c);
    expect(depois.find((n) => n.origem === sug.origem)).toBeUndefined();
    expect(depois.length).toBe(antes.length - 1);
  });
});
