import { describe, expect, it } from 'vitest';
import { cadeiaPadrao, mover, normalizarCadeia, ORDEM_PADRAO, PEDAIS, planejarLigacoes, DIVISOES_DELAY } from '../../src/pedais/definicoes';
import { CATEGORIAS, PRESETS } from '../../src/pedais/presets';
import { curvaDrive, curvaPre, gerarIR, OctaverCore } from '../../src/pedais/dsp-pedais';
import { Yin } from '../../src/audio/yin';
import { freqParaMidi } from '../../src/util/notas';
import { seno } from './sintetico';

describe('definições dos pedais', () => {
  it('todo padrão está dentro da faixa', () => {
    for (const def of Object.values(PEDAIS)) for (const p of def.params) {
      expect(p.padrao).toBeGreaterThanOrEqual(p.min);
      expect(p.padrao).toBeLessThanOrEqual(p.max);
      if (p.opcoes) expect(p.max).toBe(p.opcoes.length - 1);
    }
  });
  it('cadeia padrão: todos os pedais, só o amp ligado, na ordem de pedalboard', () => {
    const c = cadeiaPadrao();
    expect(c.map((p) => p.tipo)).toEqual(ORDEM_PADRAO);
    expect(c.filter((p) => p.ligado).map((p) => p.tipo)).toEqual(['amp']);
  });
  it('normaliza cadeia salva: completa, corta valores fora da faixa e descarta lixo', () => {
    const c = normalizarCadeia([
      { id: 'reverb', tipo: 'reverb', ligado: true, params: { mix: 5 } },
      { id: 'x', tipo: 'inexistente' as never, ligado: true, params: {} },
      { id: 'reverb', tipo: 'reverb', ligado: false, params: {} },
    ]);
    expect(c[0].tipo).toBe('reverb');
    expect(c[0].params.mix).toBe(1);
    expect(c[0].params.tamanho).toBe(PEDAIS.reverb.params.find((p) => p.id === 'tamanho')!.padrao);
    expect(c).toHaveLength(ORDEM_PADRAO.length);
    expect(new Set(c.map((p) => p.id)).size).toBe(c.length);
  });
});

describe('ordem da cadeia', () => {
  it('ligações seguem a ordem: entrada → … → saída', () => {
    expect(planejarLigacoes(['a', 'b', 'c'])).toEqual([['entrada', 'a'], ['a', 'b'], ['b', 'c'], ['c', 'saida']]);
    expect(planejarLigacoes([])).toEqual([['entrada', 'saida']]);
  });
  it('mover reordena sem perder pedais', () => {
    const c = cadeiaPadrao();
    const r = mover(c, 'reverb', 0);
    expect(r[0].id).toBe('reverb');
    expect(r).toHaveLength(c.length);
    expect(mover(r, 'reverb', 99).at(-1)!.id).toBe('reverb');
    const ida = mover(c, 'overdrive', 1);
    expect(ida.map((p) => p.id).slice(0, 3)).toEqual(['compressor', 'overdrive', 'octaver']);
    // cada pedal aparece numa única ligação de entrada
    const lig = planejarLigacoes(ida.map((p) => p.id));
    for (const p of ida) expect(lig.filter(([, b]) => b === p.id)).toHaveLength(1);
  });
});

describe('presets', () => {
  it('os 5 originais e mais de 20 no total, nomes únicos, todas as categorias usadas e parâmetros válidos', () => {
    const nomes = PRESETS.map((p) => p.nome);
    for (const n of ['Dub', 'Funk', 'Limpo', 'Motown', 'Rock']) expect(nomes).toContain(n);
    expect(PRESETS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(nomes).size).toBe(nomes.length);
    for (const c of CATEGORIAS) expect(PRESETS.filter((p) => p.categoria === c).length).toBeGreaterThanOrEqual(3);
    // combinações: os pedais novos e os 4 modos de drive aparecem em algum preset
    const usados = new Set(PRESETS.flatMap((p) => p.pedais.filter((x) => x.ligado).map((x) => x.tipo)));
    for (const t of ['phaser', 'flanger', 'octaver', 'envelope', 'chorus', 'delay', 'reverb']) expect(usados).toContain(t);
    const modos = new Set(PRESETS.flatMap((p) => p.pedais.filter((x) => x.tipo === 'overdrive' && x.ligado).map((x) => x.params.modo)));
    expect(modos).toEqual(new Set([0, 1, 2, 3]));
    for (const pr of PRESETS) {
      expect(normalizarCadeia(pr.pedais)).toEqual(pr.pedais);
      for (const k of ['blend', 'tone', 'volume'] as const) {
        expect(pr.baixo[k]).toBeGreaterThanOrEqual(0);
        expect(pr.baixo[k]).toBeLessThanOrEqual(1);
      }
    }
  });
  it('cada preset tem o caráter pedido', () => {
    const p = Object.fromEntries(PRESETS.map((x) => [x.nome, x]));
    const ligado = (n: string, t: string) => p[n].pedais.find((x) => x.tipo === t)!.ligado;
    expect(p.Motown.baixo.estilo).toBe('dedos');
    expect(p.Motown.baixo.tone).toBeLessThan(0.5);
    expect(ligado('Motown', 'compressor')).toBe(true);
    expect(p.Funk.baixo.estilo).toBe('slap');
    expect(p.Funk.pedais.find((x) => x.tipo === 'eq')!.params.medios).toBeGreaterThan(0);
    expect(p.Rock.baixo.estilo).toBe('palheta');
    expect(ligado('Rock', 'overdrive')).toBe(true);
    expect(ligado('Dub', 'octaver') && ligado('Dub', 'reverb')).toBe(true);
    expect(p.Limpo.pedais.filter((x) => x.ligado).map((x) => x.tipo)).toEqual(['amp']);
  });
});

describe('DSP dos pedais', () => {
  it('curvas de drive: limitadas e monotônicas', () => {
    for (const fuzz of [false, true]) for (const d of [0, 0.3, 1]) {
      const c = curvaDrive(d, fuzz);
      for (let i = 1; i < c.length; i++) expect(c[i]).toBeGreaterThanOrEqual(c[i - 1] - 1e-6);
      expect(Math.max(...c.map(Math.abs))).toBeLessThanOrEqual(1 + 1e-6);
    }
    expect(curvaDrive(0.5, true)[0]).toBeGreaterThan(-0.71); // fuzz assimétrico
    expect(Math.max(...curvaPre(1).map(Math.abs))).toBeLessThanOrEqual(1 + 1e-6);
  });
  it('IR do reverb: determinística, decai e tem o tamanho pedido', () => {
    const [a] = gerarIR(44100, 1.5, 0.4);
    const [b] = gerarIR(44100, 1.5, 0.4);
    expect(a).toEqual(b);
    expect(a.length).toBeCloseTo(44100 * 1.6, -2);
    const energia = (i: number, j: number) => a.subarray(i, j).reduce((s, v) => s + v * v, 0);
    expect(energia(0, 4410)).toBeGreaterThan(energia(44100, 48510) * 100);
    const [l, r] = gerarIR(44100, 1, 0.5);
    expect(l).not.toEqual(r); // estéreo
  });
  it('o brilho muda o timbre da IR', () => {
    const agudos = (x: Float32Array) => x.reduce((s, v, i) => (i ? s + (v - x[i - 1]) ** 2 : s), 0);
    expect(agudos(gerarIR(44100, 1, 0.9)[0])).toBeGreaterThan(agudos(gerarIR(44100, 1, 0.1)[0]) * 1.5);
  });
  for (const f of [55, 82.4, 110, 146.8]) {
    it(`octaver: ${f} Hz gera sub em ${f / 2} Hz (±30 cents)`, () => {
      const sr = 48000;
      const x = seno(f, sr, 1, 0.5);
      const y = new Float32Array(x.length);
      new OctaverCore(sr).processar(x, y, 1, 0, 0.4);
      const yin = new Yin(sr, 3000, { minHz: 20, maxHz: 200, limiar: 0.2 });
      const r = yin.analisar(y, sr / 2)!;
      expect(r).not.toBeNull();
      expect(Math.abs(freqParaMidi(r.freq) - freqParaMidi(f / 2)) * 100).toBeLessThan(30);
    });
  }
  it('octaver: silêncio continua silêncio', () => {
    const y = new Float32Array(4800);
    new OctaverCore(48000).processar(new Float32Array(4800), y, 1, 1, 0.5);
    expect(Math.max(...y.map(Math.abs))).toBeLessThan(1e-6);
  });
  it('divisões do delay crescentes', () => {
    for (let i = 1; i < DIVISOES_DELAY.length; i++) expect(DIVISOES_DELAY[i].batidas).toBeGreaterThan(DIVISOES_DELAY[i - 1].batidas);
  });
});

import { curvaTeto } from '../../src/pedais/dsp-pedais';
describe('estágio final', () => {
  it('transparente até o joelho e nunca acima de 0,9', () => {
    const c = curvaTeto();
    const n = c.length;
    const em = (x: number) => c[Math.round(((x + 2) / 4) * (n - 1))];
    expect(em(0.5)).toBeCloseTo(0.5, 2);
    expect(em(-0.6)).toBeCloseTo(-0.6, 2);
    expect(Math.max(...c.map(Math.abs))).toBeLessThanOrEqual(0.9);
    for (let i = 1; i < n; i++) expect(c[i]).toBeGreaterThanOrEqual(c[i - 1]);
  });
});

describe('modos de drive', () => {
  it('cada modo tem um caráter: fuzz/válvula assimétricos, overdrive/distorção simétricos, distorção mais dura', () => {
    const [od, fz, ds, vv] = [0, 1, 2, 3].map((m) => curvaDrive(0.6, m));
    const n = od.length;
    const assim = (c: Float32Array) => Math.abs(c[n - 1] + c[0]);
    expect(assim(od)).toBeLessThan(0.01);
    expect(assim(ds)).toBeLessThan(0.06);
    expect(assim(fz)).toBeGreaterThan(0.2);
    expect(assim(vv)).toBeGreaterThan(0.1);
    // a 25% da entrada, a distorção já está quase no teto; a válvula ainda não
    const q = Math.round(n * 0.625);
    expect(ds[q]).toBeGreaterThan(0.95);
    expect(vv[q]).toBeLessThan(ds[q]);
    for (const c of [od, fz, ds, vv]) for (const v of c) expect(Math.abs(v)).toBeLessThanOrEqual(1.0001);
  });
});
