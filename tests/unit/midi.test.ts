import { describe, expect, it } from 'vitest';
import { classesDaEscala, desvioGeral, encaixar } from '../../src/midi/afinacao-escala';
import { dentroDaFaixa, oitavaAutomatica, MIDI_MAX, MIDI_MIN, AFINACAO } from '../../src/midi/tessitura';
import { monofonizar } from '../../src/midi/monofonia';
import { quantizar, posicaoGrade } from '../../src/midi/quantizacao';
import { atribuirCordas, posicoesPossiveis } from '../../src/midi/atribuicao-corda';
import { detectarArticulacoes } from '../../src/midi/articulacoes';
import { renderizarLinha, AJUSTES_LINHA_PADRAO, descartarAntesDoInicio, finalizarLinha } from '../../src/midi/render';
import type { NotaCrua } from '../../src/tipos';

const n = (id: string, inicio: number, duracao: number, midi: number, vel = 0.8, contorno?: number[]) => ({ id, inicio, duracao, midi, vel, contorno });

describe('afinação e escala', () => {
  it('desvio geral da voz desafinada +30 cents', () => {
    const notas = [48.3, 52.28, 55.33, 60.31].map((m) => ({ midi: m, duracao: 1 }));
    expect(desvioGeral(notas)).toBeCloseTo(0.305, 1);
  });
  it('desvio circular: ±0,49 não vira 0', () => {
    expect(Math.abs(desvioGeral([{ midi: 48.49, duracao: 1 }, { midi: 51.51, duracao: 1 }]))).toBeGreaterThan(0.45);
  });
  it('encaixa na escala de Dó maior', () => {
    const e = classesDaEscala({ tonica: 0, modo: 'maior', confianca: 1 });
    expect(encaixar(61.2, e)).toBe(62); // Dó# acima → Ré
    expect(encaixar(60.8, e)).toBe(60); // Dó# abaixo → Dó
    expect(encaixar(64.1, e)).toBe(64);
    expect(encaixar(61.2)).toBe(61); // sem escala: só arredonda
  });
});

describe('tessitura do baixo', () => {
  it('leva uma linha cantada (Dó3–Dó4) para a região do baixo', () => {
    const k = oitavaAutomatica([48, 52, 55, 60, 55, 52]);
    expect(k).toBe(-1);
  });
  it('linha já grave (Mi1–Si1) fica onde está', () => {
    expect(oitavaAutomatica([28, 31, 33, 35, 40])).toBe(0);
  });
  it('voz masculina grave (Mi2–Si2) desce uma oitava, como o baixo soa', () => {
    expect(oitavaAutomatica([40, 43, 45, 47])).toBe(-1);
  });
  it('notas fora da faixa mudam de oitava', () => {
    expect(dentroDaFaixa(20)).toBe(32);
    expect(dentroDaFaixa(70)).toBe(58);
    for (let m = 0; m < 128; m++) {
      const x = dentroDaFaixa(m);
      expect(x).toBeGreaterThanOrEqual(MIDI_MIN);
      expect(x).toBeLessThanOrEqual(MIDI_MAX);
      expect(Math.abs((x - m) % 12)).toBe(0);
    }
  });
});

describe('monofonia', () => {
  it('corta sobreposições, descarta notas mínimas e junta notas iguais coladas', () => {
    const r = monofonizar([
      n('a', 0, 1.2, 40), n('b', 1, 1, 43), n('c', 2.5, 0.03, 45),
      n('d', 3, 0.5, 45), n('e', 3.52, 0.5, 45),
    ], 0.08, 0.06);
    expect(r.map((x) => x.id)).toEqual(['a', 'b', 'd']);
    expect(r[0].duracao).toBeCloseTo(1);
    expect(r[2].duracao).toBeCloseTo(1.02);
    for (let i = 0; i + 1 < r.length; i++) expect(r[i].inicio + r[i].duracao).toBeLessThanOrEqual(r[i + 1].inicio + 1e-9);
  });
});

describe('quantização', () => {
  const notas = [n('a', 0.07, 0.4, 40), n('b', 0.93, 0.45, 43), n('c', 1.6, 0.3, 45)];
  it('força 100% encaixa na grade de 1/8', () => {
    const q = quantizar(notas, { grade: '1/8', forca: 1, swing: 0, humanizar: 0 });
    expect(q.map((x) => x.inicio)).toEqual([0, 1, 1.5]);
  });
  it('força 0% mantém o tempo cru', () => {
    const q = quantizar(notas, { grade: '1/8', forca: 0, swing: 0, humanizar: 0 });
    expect(q.map((x) => x.inicio)).toEqual([0.07, 0.93, 1.6]);
  });
  it('força 50% anda metade do caminho', () => {
    const q = quantizar(notas, { grade: '1/16', forca: 0.5, swing: 0, humanizar: 0 });
    expect(q[0].inicio).toBeCloseTo(0.035);
    expect(q[1].inicio).toBeCloseTo(0.965);
  });
  it('swing 100% em 1/8 joga o contratempo para a tercina', () => {
    expect(posicaoGrade(1, 0.5, 1, false)).toBeCloseTo(2 / 3);
    const q = quantizar([n('x', 0.6, 0.2, 40)], { grade: '1/8', forca: 1, swing: 1, humanizar: 0 });
    expect(q[0].inicio).toBeCloseTo(2 / 3);
  });
  it('tercina de 1/8', () => {
    const q = quantizar([n('x', 0.36, 0.2, 40)], { grade: '1/8t', forca: 1, swing: 0, humanizar: 0 });
    expect(q[0].inicio).toBeCloseTo(1 / 3);
  });
  it('humanizar é determinístico e limitado', () => {
    const o = { grade: '1/16' as const, forca: 1, swing: 0, humanizar: 1 };
    const a = quantizar(notas, o), b = quantizar(notas, o);
    expect(a).toEqual(b);
    a.forEach((x, i) => expect(Math.abs(x.inicio - [0, 1, 1.5][i])).toBeLessThanOrEqual(0.03 + 1e-9));
  });
  it('não gera sobreposição', () => {
    const q = quantizar([n('a', 0, 0.9, 40), n('b', 0.6, 0.5, 42)], { grade: '1/4', forca: 1, swing: 0, humanizar: 0 });
    for (let i = 0; i + 1 < q.length; i++) expect(q[i].inicio + q[i].duracao).toBeLessThanOrEqual(q[i + 1].inicio + 1e-9);
  });
});

describe('atribuição de corda/casa', () => {
  it('toda posição toca a nota certa', () => {
    for (let m = 28; m <= 63; m++) for (const p of posicoesPossiveis(m)) expect(AFINACAO[p.corda] + p.casa).toBe(m);
  });
  it('notas graves vão para as cordas graves', () => {
    const r = atribuirCordas([28, 31, 33, 35].map((midi) => ({ midi, articulacao: 'normal' as const })));
    expect(r[0]).toEqual({ corda: 0, casa: 0 });
    expect(r[1]).toEqual({ corda: 0, casa: 3 });
  });
  it('escala de Sol maior na 3ª casa: mão quase parada', () => {
    const escala = [31, 33, 35, 36, 38, 40, 42, 43];
    const r = atribuirCordas(escala.map((midi) => ({ midi, articulacao: 'normal' as const })));
    const casas = r.filter((p) => p.casa > 0).map((p) => p.casa);
    expect(Math.max(...casas) - Math.min(...casas)).toBeLessThanOrEqual(4);
    r.forEach((p, i) => expect(AFINACAO[p.corda] + p.casa).toBe(escala[i]));
  });
  it('respeita posição forçada pelo usuário', () => {
    const r = atribuirCordas([{ midi: 45, articulacao: 'normal' }, { midi: 47, articulacao: 'normal', forcada: { corda: 0, casa: 19 } }]);
    expect(r[1]).toEqual({ corda: 0, casa: 19 });
  });
  it('ignora posição forçada impossível', () => {
    const r = atribuirCordas([{ midi: 40, articulacao: 'normal', forcada: { corda: 3, casa: 2 } }]);
    expect(AFINACAO[r[0].corda] + r[0].casa).toBe(40);
  });
  it('slide fica na mesma corda', () => {
    const r = atribuirCordas([{ midi: 33, articulacao: 'normal' }, { midi: 40, articulacao: 'slide' }]);
    expect(r[1].corda).toBe(r[0].corda);
  });
});

describe('articulações', () => {
  const vazio = new Map<string, number>();
  it('ghost, mute, longa', () => {
    const r = detectarArticulacoes([
      n('g', 0, 0.15, 40, 0.2), n('m', 1, 0.25, 40, 0.8), n('l', 2, 2.5, 40, 0.8),
    ], vazio);
    expect(r.map((x) => x.articulacao)).toEqual(['ghost', 'mute', 'longa']);
  });
  it('slide quando a voz desliza da nota anterior', () => {
    const contorno = [40.2, 40.8, 41.6, 42.4, 43.5, 44.6, 45, 45, 45, 45, 45, 45];
    const r = detectarArticulacoes([n('a', 0, 1, 40), n('b', 1.02, 1, 45, 0.8, contorno)], new Map([['b', 45]]));
    expect(r[1].articulacao).toBe('slide');
    expect(r[1].slideDe).toBe(40);
  });
  it('ligado (hammer-on) quando colado e sem deslize', () => {
    const r = detectarArticulacoes([n('a', 0, 0.98, 40), n('b', 1, 1, 42, 0.8, [42, 42, 42, 42, 42])], new Map([['b', 42]]));
    expect(r[1].articulacao).toBe('ligado');
  });
});

describe('render completo', () => {
  const cruas: NotaCrua[] = [
    { id: '1', inicio: 0.04, duracao: 0.9, midi: 48.3, vel: 0.9 },
    { id: '2', inicio: 1.02, duracao: 0.4, midi: 52.25, vel: 0.7 },
    { id: '3', inicio: 1.48, duracao: 0.5, midi: 55.35, vel: 0.8 },
    { id: '4', inicio: 2.0, duracao: 1.9, midi: 60.3, vel: 1 },
  ];
  it('gera notas inteiras, monofônicas, tocáveis e no tempo', () => {
    const r = renderizarLinha(cruas, { ...AJUSTES_LINHA_PADRAO, humanizar: 0, forca: 1 });
    expect(r.map((x) => x.midi)).toEqual([36, 40, 43, 48]);
    expect(r.map((x) => x.inicio)).toEqual([0, 1, 1.5, 2]);
    r.forEach((x) => expect(AFINACAO[x.corda] + x.casa).toBe(x.midi));
  });
  it('é determinístico (export = escuta)', () => {
    expect(renderizarLinha(cruas, AJUSTES_LINHA_PADRAO)).toEqual(renderizarLinha(cruas, AJUSTES_LINHA_PADRAO));
  });
  it('não altera as notas cruas', () => {
    const copia = JSON.parse(JSON.stringify(cruas));
    renderizarLinha(cruas, AJUSTES_LINHA_PADRAO);
    expect(cruas).toEqual(copia);
  });
});

describe('notas cantadas na contagem', () => {
  it('descarta o que veio antes da batida 1 e não empilha notas no início', () => {
    const cruas: NotaCrua[] = [
      { id: 'a', inicio: -3.77, duracao: 0.76, midi: 48, vel: 0.8 },
      { id: 'b', inicio: -1.78, duracao: 0.76, midi: 55, vel: 0.8 },
      { id: 'c', inicio: -0.78, duracao: 0.77, midi: 60, vel: 0.8 },
      { id: 'd', inicio: -0.1, duracao: 0.9, midi: 52, vel: 0.8 },
      { id: 'e', inicio: 1.0, duracao: 0.9, midi: 55, vel: 0.8 },
    ];
    expect(descartarAntesDoInicio(cruas).map((n) => n.id)).toEqual(['d', 'e']);
    const r = renderizarLinha(cruas, { ...AJUSTES_LINHA_PADRAO, humanizar: 0, forca: 1 });
    expect(r.map((x) => x.origem)).toEqual(['d', 'e']);
    expect(r[0].inicio).toBe(0);
    for (let i = 1; i < r.length; i++) expect(r[i].inicio).toBeGreaterThan(r[i - 1].inicio);
  });
  it('duas notas no mesmo instante viram uma só', () => {
    const pre = [
      { id: 'x', inicio: 0, duracao: 1, midi: 40, vel: 0.5, articulacao: 'normal' as const },
      { id: 'y', inicio: 0, duracao: 1, midi: 45, vel: 0.9, articulacao: 'normal' as const },
      { id: 'z', inicio: 1, duracao: 1, midi: 43, vel: 0.5, articulacao: 'normal' as const, editada: true },
      { id: 'w', inicio: 1.01, duracao: 1, midi: 38, vel: 1, articulacao: 'normal' as const },
    ];
    expect(finalizarLinha(pre).map((n) => n.origem)).toEqual(['y', 'z']);
  });
});

