import { describe, expect, it } from 'vitest';
import { MotorKS, type EventoKS } from '../../src/baixo/karplus-core';
import { Yin } from '../../src/audio/yin';
import { freqParaMidi } from '../../src/util/notas';
import { AFINACAO } from '../../src/midi/tessitura';
import type { Estilo } from '../../src/tipos';

const sr = 48000;
const ev = (p: Partial<EventoKS>): EventoKS => ({
  t: 0, corda: 0, casa: 0, midi: 28, vel: 0.8, dur: 1, estilo: 'dedos', articulacao: 'normal', semente: 1, ...p,
});

function renderizar(eventos: EventoKS[], seg: number, blend = 0.5) {
  const m = new MotorKS(sr);
  m.blend = blend;
  eventos.forEach((e) => m.agendar(e));
  const out = new Float32Array(Math.round(seg * sr));
  for (let i = 0; i < out.length; i += 128) m.processar(out.subarray(i, i + 128), i / sr);
  return out;
}

function alturaEm(x: Float32Array, inicioSeg: number) {
  const yin = new Yin(sr, 2400, { minHz: 35, maxHz: 400, limiar: 0.2 });
  const r = yin.analisar(x, Math.round(inicioSeg * sr));
  return r ? freqParaMidi(r.freq) : NaN;
}

describe('Karplus-Strong', () => {
  for (const estilo of ['dedos', 'slap', 'palheta'] as Estilo[]) {
    for (const [corda, casa] of [[0, 0], [0, 5], [1, 3], [2, 7], [3, 12], [3, 17]]) {
      const midi = AFINACAO[corda] + casa;
      it(`${estilo}: corda ${corda} casa ${casa} afinada (±15 cents)`, () => {
        const x = renderizar([ev({ corda, casa, midi, estilo })], 0.6);
        const m = alturaEm(x, 0.25);
        expect(Math.abs(m - midi) * 100).toBeLessThan(15);
      });
    }
  }

  it('decai e abafa no fim da nota', () => {
    const x = renderizar([ev({ dur: 0.3 })], 1.2);
    const rms = (a: number, b: number) => Math.sqrt(x.subarray(a * sr, b * sr).reduce((s, v) => s + v * v, 0) / ((b - a) * sr));
    expect(rms(0.05, 0.25)).toBeGreaterThan(0.01);
    expect(rms(0.9, 1.1)).toBeLessThan(rms(0.05, 0.25) * 0.01);
  });

  it('slide termina na nota de chegada', () => {
    const x = renderizar([
      ev({ t: 0, midi: 33, corda: 0, casa: 5, dur: 0.4 }),
      ev({ t: 0.4, midi: 38, corda: 0, casa: 10, dur: 0.8, articulacao: 'slide', slideDe: 33 }),
    ], 1.3);
    expect(Math.abs(alturaEm(x, 0.8) - 38) * 100).toBeLessThan(20);
  });

  it('linha forte e rápida não clipa', () => {
    const eventos: EventoKS[] = [];
    for (let i = 0; i < 32; i++) {
      const corda = i % 4;
      eventos.push(ev({ t: i * 0.125, corda, casa: (i * 3) % 12, midi: AFINACAO[corda] + ((i * 3) % 12), vel: 1, dur: 0.12, estilo: i % 2 ? 'slap' : 'palheta', semente: i + 1 }));
    }
    for (const blend of [0, 0.5, 1]) {
      const x = renderizar(eventos, 4.5, blend);
      let pico = 0;
      for (const v of x) { expect(Number.isFinite(v)).toBe(true); pico = Math.max(pico, Math.abs(v)); }
      expect(pico).toBeLessThan(1);
      expect(pico).toBeGreaterThan(0.05);
    }
  });

  it('determinístico: mesma entrada, mesmo áudio', () => {
    const e = [ev({ semente: 42, estilo: 'palheta' }), ev({ t: 0.3, midi: 31, casa: 3, semente: 7 })];
    expect(renderizar(e, 0.8)).toEqual(renderizar(e, 0.8));
  });

  it('o blend muda o timbre (ponte tem menos grave)', () => {
    const braco = renderizar([ev({})], 0.5, 0);
    const ponte = renderizar([ev({})], 0.5, 1);
    expect(braco).not.toEqual(ponte);
  });

  it('ghost note é curta', () => {
    const x = renderizar([ev({ articulacao: 'ghost', vel: 0.3, dur: 0.1 })], 0.5);
    const tail = x.subarray(0.25 * sr).reduce((s, v) => Math.max(s, Math.abs(v)), 0);
    expect(tail).toBeLessThan(1e-3);
  });
});

describe('timbre', () => {
  /** centróide espectral aproximado pela taxa de cruzamentos de zero da derivada */
  const brilho = (x: Float32Array) => {
    let d = 0, e = 0;
    for (let i = 1; i < x.length; i++) { d += (x[i] - x[i - 1]) ** 2; e += x[i] ** 2; }
    return Math.sqrt(d / e);
  };
  const nota = (estilo: Estilo, blend = 0.5) => renderizar([ev({ corda: 1, casa: 5, midi: 38, estilo, vel: 0.9 })], 0.4, blend).subarray(0, 0.3 * sr);
  it('dedos é mais escuro que palheta e slap', () => {
    expect(brilho(nota('dedos'))).toBeLessThan(brilho(nota('palheta')));
    expect(brilho(nota('dedos'))).toBeLessThan(brilho(nota('slap')));
  });
  it('captador da ponte é mais brilhante que o do braço', () => {
    expect(brilho(nota('dedos', 1))).toBeGreaterThan(brilho(nota('dedos', 0)) * 1.2);
  });
  const energia = (x: Float32Array, a: number, b: number) => x.subarray(Math.round(a * sr), Math.round(b * sr)).reduce((s, v) => s + v * v, 0);
  it('cordas lisas soam mais escuras e morrem antes que as de aço', () => {
    const aco = renderizar([ev({ corda: 1, casa: 5, midi: 38, vel: 0.9, dur: 1.5, cordas: 'aco' })], 1.6);
    const lisas = renderizar([ev({ corda: 1, casa: 5, midi: 38, vel: 0.9, dur: 1.5, cordas: 'lisas' })], 1.6);
    expect(brilho(lisas.subarray(0, 0.3 * sr))).toBeLessThan(brilho(aco.subarray(0, 0.3 * sr)));
    expect(energia(lisas, 0.8, 1.4) / energia(lisas, 0, 0.3)).toBeLessThan(energia(aco, 0.8, 1.4) / energia(aco, 0, 0.3));
  });
  it('o abafador encurta a nota', () => {
    const solto = renderizar([ev({ corda: 0, casa: 3, midi: 31, vel: 0.9, dur: 1.5 })], 1.6);
    const abaf = renderizar([ev({ corda: 0, casa: 3, midi: 31, vel: 0.9, dur: 1.5, abafador: 0.8 })], 1.6);
    expect(energia(abaf, 0.5, 1.4) / energia(abaf, 0, 0.2)).toBeLessThan(0.3 * energia(solto, 0.5, 1.4) / energia(solto, 0, 0.2));
  });
});
