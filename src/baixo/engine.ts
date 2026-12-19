/**
 * Interface única do instrumento. Duas implementações:
 *  - MotorKarplus (sintetizador por modelagem física; sempre disponível)
 *  - MotorSampler (samples reais em /samples/jazzbass/, marco 6)
 */
import type * as Tone from 'tone';
import type { NotaBaixo, ParamsBaixo } from '../tipos';

export interface BassEngine {
  readonly tipo: 'karplus' | 'sampler' | 'nativo';
  /** saída de áudio (antes dos pedais) */
  readonly saida: Tone.ToneAudioNode;
  /** toca uma nota no tempo exato do relógio de áudio */
  tocar(nota: NotaBaixo, tempo: number, durSeg: number): void;
  /** knobs: blend, tone, volume, estilo — efeito imediato */
  definirParams(p: ParamsBaixo): void;
  /** abafa tudo a partir de `tempo` */
  parar(tempo?: number): void;
  dispose(): void;
}

export const PARAMS_BAIXO_PADRAO: ParamsBaixo = { blend: 0.5, tone: 0.7, volume: 0.8, estilo: 'dedos', cordas: 'aco', abafador: 0, fretless: false };

/** frequência de corte do knob de tone (passa-baixa passivo): 0 → 350 Hz, 1 → ~12 kHz */
export const corteTone = (tone: number) => 350 * Math.pow(34, Math.min(1, Math.max(0, tone)));
/** volume do knob (curva de áudio) */
export const ganhoVolume = (v: number) => Math.pow(Math.min(1, Math.max(0, v)), 2) * 3.1;
