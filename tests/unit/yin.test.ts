import { describe, expect, it } from 'vitest';
import { Yin } from '../../src/audio/yin';
import { freqParaMidi } from '../../src/util/notas';
import { vozSintetica } from './sintetico';

describe('YIN', () => {
  const sr = 16000;
  const yin = new Yin(sr, 480, { minHz: 60, maxHz: 1100 });
  for (const midi of [40, 45, 48, 52, 57, 60, 64, 69, 72, 76, 81]) {
    it(`acerta ${midi} dentro de ±50 cents`, () => {
      const x = vozSintetica([{ midi: midi + 0.23, inicio: 0, dur: 0.5 }], sr, 0.5, { vibrato: 0 });
      const r = yin.analisar(x, 1600);
      expect(r).not.toBeNull();
      const erro = (freqParaMidi(r!.freq) - (midi + 0.23)) * 100;
      expect(Math.abs(erro)).toBeLessThan(50);
    });
  }
  it('não acha altura em ruído', () => {
    const x = new Float32Array(4000).map(() => Math.random() * 2 - 1);
    const r = yin.analisar(x, 0);
    expect(r === null || r.confianca < 0.7).toBe(true);
  });
});
