import { describe, expect, test } from 'vitest';
import { MotorKS, sanearEvento, type EventoKS } from '../../src/baixo/karplus-core';

const ev = (x: Partial<EventoKS>): EventoKS => ({ t: 0, corda: 0, casa: 0, midi: 28, vel: 0.8, dur: 0.5, estilo: 'dedos', cordas: 'aco', abafador: 0, fretless: false, articulacao: 'normal', semente: 7, ...x } as EventoKS);

function render(m: MotorKS, seg: number, sr: number) {
  const b = new Float32Array(128); let pico = 0; let invalido = false;
  for (let f = 0; f < seg * sr; f += 128) { m.processar(b, f / sr); for (const x of b) { if (!Number.isFinite(x)) invalido = true; else pico = Math.max(pico, Math.abs(x)); } }
  return { pico, invalido };
}

describe('sintetizador à prova de valores inválidos', () => {
  test('evento com números inválidos é corrigido ou descartado', () => {
    expect(sanearEvento(ev({ t: NaN }))).toBeNull();
    expect(sanearEvento(ev({ midi: NaN }))).toBeNull();
    const e = sanearEvento(ev({ vel: NaN, dur: Infinity, casa: NaN, corda: 9, abafador: NaN, semente: NaN }))!;
    expect(e.vel).toBe(0.7); expect(e.dur).toBe(0.25); expect(e.casa).toBe(0); expect(e.corda).toBe(3); expect(e.abafador).toBe(0); expect(e.semente).toBe(1);
  });

  test('notas com velocity/casa inválidas não geram NaN e o baixo continua tocando', () => {
    const sr = 48000; const m = new MotorKS(sr);
    m.agendar(ev({ vel: NaN, casa: NaN as unknown as number }));
    m.agendar(ev({ t: 0.5, midi: 33, corda: 1, slideDe: NaN, articulacao: 'slide' }));
    m.agendar(ev({ t: 1, midi: 38, corda: 2 }));
    const r = render(m, 1.6, sr);
    expect(r.invalido).toBe(false);
    expect(r.pico).toBeGreaterThan(0.05);
    expect(r.pico).toBeLessThanOrEqual(1.5);
  });

  test('se uma corda sair do controle, o motor zera e volta a tocar', () => {
    const sr = 44100; const m = new MotorKS(sr);
    m.agendar(ev({}));
    render(m, 0.2, sr);
    // corrompe o estado de uma voz (como um bug/numérico no aparelho)
    (m as unknown as { vozes: { buf: Float32Array; ativa: boolean }[] }).vozes.forEach((v) => { if (v.ativa) v.buf.fill(NaN); });
    const r1 = render(m, 0.1, sr);
    expect(r1.invalido).toBe(false);
    expect(m.falhas).toBeGreaterThan(0);
    const m2 = m; m2.agendar(ev({ t: 0.5, midi: 40, corda: 1, casa: 7 }));
    const b = new Float32Array(128); let pico = 0;
    for (let f = Math.round(0.5 * sr); f < 0.9 * sr; f += 128) { m2.processar(b, f / sr); for (const x of b) pico = Math.max(pico, Math.abs(x)); }
    expect(pico).toBeGreaterThan(0.05);
  });
});
