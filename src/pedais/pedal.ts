/** Interface comum dos pedais. */
import * as Tone from 'tone';

export interface Pedal {
  readonly entrada: Tone.Gain;
  readonly saida: Tone.Gain;
  /** aplica os parâmetros (efeito imediato) */
  definir(params: Record<string, number>): void;
  /** pedais sincronizados ao andamento (delay) */
  definirBpm?(bpm: number): void;
  dispose(): void;
}

/** suaviza a mudança de um parâmetro de áudio (sem estalos) */
export function suave(p: Tone.Param<any> | Tone.Signal<any> | AudioParam, v: number, ctx: Tone.BaseContext, tau = 0.015) {
  const ap = p as AudioParam;
  // no render offline o valor vale desde o primeiro sample (export idêntico à escuta)
  if (ctx instanceof Tone.OfflineContext) { ap.cancelScheduledValues(0); ap.setValueAtTime(v, 0); }
  else ap.setTargetAtTime(v, ctx.currentTime, tau);
}

export const dbParaGanho = (db: number) => Math.pow(10, db / 20);

/** classe base: entrada/saída como Gain, contexto guardado */
export abstract class PedalBase implements Pedal {
  readonly entrada: Tone.Gain;
  readonly saida: Tone.Gain;
  protected nos: { dispose(): unknown }[] = [];
  constructor(protected ctx: Tone.BaseContext) {
    this.entrada = new Tone.Gain({ context: ctx });
    this.saida = new Tone.Gain({ context: ctx });
  }
  /** registra nós para o dispose */
  protected n<T extends { dispose(): unknown }>(no: T): T { this.nos.push(no); return no; }
  abstract definir(params: Record<string, number>): void;
  dispose() { this.nos.forEach((x) => x.dispose()); this.entrada.dispose(); this.saida.dispose(); }
}
