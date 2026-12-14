import { describe, expect, it } from 'vitest';
import { detectarNotas, paraNotasCruas } from '../../src/audio/detect';
import { vozSintetica, type NotaTeste } from './sintetico';

function confere(esperado: NotaTeste[], obtido: ReturnType<typeof detectarNotas>) {
  expect(obtido.length).toBe(esperado.length);
  esperado.forEach((e, i) => {
    const o = obtido[i];
    expect(Math.abs(o.midi - e.midi) * 100, `altura nota ${i}`).toBeLessThan(50);
    expect(Math.abs(o.inicioSeg - e.inicio) * 1000, `início nota ${i}`).toBeLessThan(80);
    expect(Math.abs(o.fimSeg - (e.inicio + e.dur)) * 1000, `fim nota ${i}`).toBeLessThan(80);
  });
}

describe('detecção de notas', () => {
  for (const sr of [44100, 48000]) {
    it(`melodia com pausas (${sr} Hz): ±50 cents, ±80 ms`, () => {
      const notas: NotaTeste[] = [
        { midi: 48, inicio: 0.3, dur: 0.4 },
        { midi: 52, inicio: 0.8, dur: 0.35 },
        { midi: 55, inicio: 1.25, dur: 0.3 },
        { midi: 60, inicio: 1.7, dur: 0.6 },
        { midi: 43, inicio: 2.5, dur: 0.25 },
      ];
      confere(notas, detectarNotas(vozSintetica(notas, sr, 3.2), sr));
    });
  }

  it('notas ligadas (legato) mudando de altura sem pausa', () => {
    const notas: NotaTeste[] = [
      { midi: 50, inicio: 0.2, dur: 0.3 },
      { midi: 53, inicio: 0.5, dur: 0.3 },
      { midi: 57, inicio: 0.8, dur: 0.4 },
    ];
    confere(notas, detectarNotas(vozSintetica(notas, 44100, 1.6), 44100));
  });

  it('nota fraca vira velocity baixa', () => {
    const notas: NotaTeste[] = [
      { midi: 52, inicio: 0.2, dur: 0.4, amp: 0.4 },
      { midi: 52, inicio: 0.8, dur: 0.15, amp: 0.06 },
    ];
    const r = detectarNotas(vozSintetica(notas, 44100, 1.3), 44100);
    expect(r.length).toBe(2);
    expect(r[1].vel).toBeLessThan(r[0].vel * 0.75);
  });

  it('ignora silêncio e ruído', () => {
    const x = vozSintetica([], 44100, 1.5, { ruido: 0.003 });
    expect(detectarNotas(x, 44100)).toHaveLength(0);
  });

  it('converte para batidas com offset e BPM', () => {
    let i = 0;
    const cruas = paraNotasCruas(
      [{ inicioSeg: 1.5, fimSeg: 2.0, midi: 40.1, vel: 0.8, contorno: [] }],
      1.0, 120, () => String(i++),
    );
    expect(cruas[0].inicio).toBeCloseTo(1);
    expect(cruas[0].duracao).toBeCloseTo(1);
    expect(cruas[0].midi).toBe(40.1); // continua crua
  });
});
