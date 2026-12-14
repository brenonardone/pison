import { describe, expect, it } from 'vitest';
import { detectarBpm, detectarTom } from '../../src/audio/tom-bpm';
import { cliqueTeste, estimarLatencia } from '../../src/audio/latencia';
import { removerClique, rms, CLIQUE_FORTE_HZ } from '../../src/audio/dsp';
import { seno, vozSintetica } from './sintetico';

describe('tom', () => {
  it('detecta Lá menor', () => {
    const notas = [57, 60, 64, 57, 59, 60, 62, 64, 57, 64, 52, 57].map((midi) => ({ midi, duracao: 1 }));
    notas[0].duracao = notas[notas.length - 1].duracao = 3;
    const t = detectarTom(notas)!;
    expect(t.tonica).toBe(9);
    expect(t.modo).toBe('menor');
  });
  it('detecta Sol maior', () => {
    const notas = [43, 47, 50, 55, 54, 52, 50, 48, 47, 45, 43, 50, 43].map((midi) => ({ midi, duracao: 1 }));
    const t = detectarTom(notas)!;
    expect(t.tonica).toBe(7);
    expect(t.modo).toBe('maior');
  });
});

describe('BPM', () => {
  for (const bpm of [72, 96, 120, 140]) {
    it(`estima ${bpm} BPM com swing de timing humano`, () => {
      const p = 60 / bpm;
      const ataques = [];
      let s = 7;
      const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 0.03;
      const padrao = [0, 1, 1.5, 2, 3, 3.5];
      for (let c = 0; c < 4; c++) for (const b of padrao) ataques.push({ t: 0.4 + (c * 4 + b) * p + rnd(), peso: b % 1 ? 0.6 : 1 });
      const r = detectarBpm(ataques)!;
      const ok = [r.bpm, r.bpm * 2, r.bpm / 2].some((v) => Math.abs(v - bpm) <= 2);
      expect(ok).toBe(true);
      expect(Math.abs(r.fase - 0.4)).toBeLessThan(0.05);
    });
  }
});

describe('latência', () => {
  it('mede atraso conhecido com ruído e eco', () => {
    const sr = 48000;
    const atraso = 0.137;
    const x = new Float32Array(sr * 3);
    const tpl = cliqueTeste(sr);
    const esperados = [0.3, 0.8, 1.3, 1.8, 2.3];
    for (const t of esperados) {
      const i0 = Math.round((t + atraso) * sr);
      tpl.forEach((v, k) => { x[i0 + k] += 0.2 * v; x[i0 + k + 900] += 0.05 * v; });
    }
    for (let i = 0; i < x.length; i++) x[i] += (Math.random() - 0.5) * 0.01;
    const r = estimarLatencia(x, sr, esperados)!;
    expect(r).not.toBeNull();
    expect(Math.abs(r.latenciaSeg - atraso)).toBeLessThan(0.003);
  });
  it('retorna null sem cliques', () => {
    const x = new Float32Array(48000 * 2).map(() => (Math.random() - 0.5) * 0.01);
    expect(estimarLatencia(x, 48000, [0.3, 0.8, 1.3])).toBeNull();
  });
});

describe('metrônomo', () => {
  it('filtro remove o clique e preserva a voz', () => {
    const sr = 44100;
    const clique = seno(CLIQUE_FORTE_HZ, sr, 0.5);
    const voz = vozSintetica([{ midi: 50, inicio: 0, dur: 0.5 }], sr, 0.5, { ruido: 0 });
    const rc = rms(removerClique(clique, sr), 4410);
    const rv = rms(removerClique(voz, sr), 4410);
    expect(rc / rms(clique, 4410)).toBeLessThan(0.05);
    expect(rv / rms(voz, 4410)).toBeGreaterThan(0.85);
  });
});
