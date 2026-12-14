import { describe, expect, it } from 'vitest';
import { criarIndice, escolherSample, lerCaminho, nomeParaMidi } from '../../src/baixo/sampler-indice';
import { autotesteOk, bpParaSegmentos, sinalAutoteste, SR_BASIC_PITCH } from '../../src/audio/basicpitch-notas';
import { paraTaxa } from '../../src/audio/dsp';
import type { NotaBaixo } from '../../src/tipos';

const nb = (o: Partial<NotaBaixo>): NotaBaixo => ({ id: 'n1', origem: 'n1', inicio: 0, duracao: 1, midi: 40, vel: 0.8, corda: 1, casa: 7, articulacao: 'normal', ...o });

describe('índice de samples', () => {
  it('nomes de nota e caminhos', () => {
    expect(nomeParaMidi('E1')).toBe(28);
    expect(nomeParaMidi('F#2')).toBe(42);
    expect(nomeParaMidi('Gb2')).toBeNull();
    expect(lerCaminho('A/dedos/C#2_v2_rr3.wav')).toEqual({ arquivo: 'A/dedos/C#2_v2_rr3.wav', corda: 1, art: 'dedos', midi: 37, camada: 2, rr: 3 });
    expect(lerCaminho('A/tapping/C2_v1_rr1.wav')).toBeNull();
    expect(lerCaminho('X/dedos/C2_v1_rr1.wav')).toBeNull();
  });

  const arquivos = [
    'E/dedos/E1_v1_rr1.wav', 'E/dedos/E1_v2_rr1.wav', 'E/dedos/G1_v1_rr1.wav', 'E/dedos/G1_v2_rr1.wav', 'E/dedos/G1_v2_rr2.wav',
    'A/dedos/A1_v1_rr1.wav', 'A/dedos/D2_v1_rr1.wav', 'A/dedos/D2_v2_rr1.wav',
    'A/slap/A1_v1_rr1.wav', 'E/ghost/E1_v1_rr1.wav', 'lixo.txt',
  ];
  const { indice, ignorados } = criarIndice({ nome: 'X', arquivos });

  it('ignora arquivos fora do padrão e conta camadas por articulação', () => {
    expect(ignorados).toEqual(['lixo.txt']);
    expect(indice.camadas).toEqual({ dedos: 2, slap: 1, ghost: 1 });
  });

  it('mesma corda, sample mais próximo e transposição correta', () => {
    const e = escolherSample(indice, nb({ midi: 36, corda: 1, vel: 0.9 }), 'dedos')!;
    expect(e.sample.corda).toBe(1);
    expect(e.sample.midi).toBe(38);
    expect(e.taxa).toBeCloseTo(Math.pow(2, -2 / 12), 6);
    expect(e.sample.camada).toBe(2);
  });

  it('camada de velocity: fraco usa v1, forte usa v2', () => {
    expect(escolherSample(indice, nb({ midi: 31, corda: 0, vel: 0.2 }), 'dedos')!.sample.camada).toBe(1);
    expect(escolherSample(indice, nb({ midi: 31, corda: 0, vel: 0.95 }), 'dedos')!.sample.camada).toBe(2);
  });

  it('round-robin determinístico pelo id da nota', () => {
    const a = escolherSample(indice, nb({ id: 'x1', midi: 31, corda: 0, vel: 0.95 }), 'dedos')!;
    const b = escolherSample(indice, nb({ id: 'x1', midi: 31, corda: 0, vel: 0.95 }), 'dedos')!;
    expect(a.sample.arquivo).toBe(b.sample.arquivo);
    const usados = new Set(Array.from({ length: 30 }, (_, i) => escolherSample(indice, nb({ id: `n${i}`, midi: 31, corda: 0, vel: 0.95 }), 'dedos')!.sample.rr));
    expect(usados).toEqual(new Set([1, 2]));
  });

  it('estilo e articulação escolhem a pasta, com alternativa quando falta', () => {
    expect(escolherSample(indice, nb({ midi: 33, corda: 1 }), 'slap')!.art).toBe('slap');
    expect(escolherSample(indice, nb({ midi: 33, corda: 1 }), 'palheta')!.art).toBe('dedos');
    const g = escolherSample(indice, nb({ midi: 40, corda: 0, articulacao: 'ghost' }), 'dedos')!;
    expect(g.art).toBe('ghost');
    expect(g.taxa).toBeCloseTo(Math.pow(2, 5 / 12), 6); // ghost transpõe no máximo ±5
    // corda sem sample: usa outra corda
    expect(escolherSample(indice, nb({ midi: 45, corda: 3 }), 'dedos')!.sample.corda).not.toBe(3);
  });

  it('sem samples, nenhuma escolha', () => {
    expect(escolherSample(criarIndice({ arquivos: [] }).indice, nb({}), 'dedos')).toBeNull();
  });
});

describe('basic-pitch → segmentos', () => {
  const bp = (s: number, d: number, m: number, a: number, bends?: number[]) => ({ startTimeSeconds: s, durationSeconds: d, pitchMidi: m, amplitude: a, pitchBends: bends });

  it('monofonia: oitava fantasma junto some; nota nova corta a anterior', () => {
    const segs = bpParaSegmentos([bp(0, 0.5, 48, 0.9), bp(0.01, 0.45, 60, 0.3), bp(0.4, 0.5, 52, 0.8)]);
    expect(segs.map((s) => s.midi)).toEqual([48, 52]);
    expect(segs[0].fimSeg).toBeCloseTo(0.4, 6);
    expect(segs[1].vel).toBeCloseTo(0.8 / 0.9, 6);
  });

  it('descarta notas curtas e fracas; bends viram contorno e afinação fina', () => {
    const segs = bpParaSegmentos([bp(0, 0.02, 50, 0.9), bp(0.1, 0.3, 50, 0.05), bp(0.5, 0.4, 50, 0.7, [0, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0])]);
    expect(segs.length).toBe(1);
    expect(segs[0].contorno[1]).toBeCloseTo(50.2, 6);
    expect(segs[0].midi).toBeCloseTo(50.2, 6);
  });

  it('sinal de autoteste e critério', () => {
    const x = sinalAutoteste();
    expect(x.length).toBe(Math.round(0.6 * SR_BASIC_PITCH) * 2 + Math.round(0.3 * SR_BASIC_PITCH));
    const seg = (m: number, i: number) => ({ inicioSeg: i, fimSeg: i + 0.5, midi: m, vel: 1, contorno: [m] });
    expect(autotesteOk([seg(52, 0), seg(57, 0.6)])).toBe(true);
    expect(autotesteOk([seg(52.6, 0), seg(56, 0.6)])).toBe(true);
    expect(autotesteOk([seg(57, 0), seg(52, 0.6)])).toBe(false);
    expect(autotesteOk([seg(52, 0)])).toBe(false);
  });

  it('48 kHz → 22050 Hz mantém a frequência', () => {
    const sr = 48000, f = 196;
    const x = Float32Array.from({ length: sr }, (_, i) => Math.sin((2 * Math.PI * f * i) / sr));
    const y = paraTaxa(x, sr, SR_BASIC_PITCH);
    expect(y.length).toBe(SR_BASIC_PITCH);
    let cruz = 0;
    for (let i = 1; i < y.length; i++) if (y[i - 1] < 0 && y[i] >= 0) cruz++;
    expect(Math.abs(cruz - f)).toBeLessThanOrEqual(1);
  });
});
