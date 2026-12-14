/// AudioWorklet do Jazz Bass: recebe eventos de nota com tempo exato do relógio de
/// áudio e sintetiza com o MotorKS (mesmo código usado nos testes e no export).
import { MotorKS, type EventoKS } from './karplus-core';

declare const currentFrame: number;
declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
  constructor();
}
declare function registerProcessor(nome: string, ctor: unknown): void;

type Mensagem = { tipo: 'nota'; ev: EventoKS } | { tipo: 'parar'; t: number };

class JazzBassKS extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'blend', defaultValue: 0.5, minValue: 0, maxValue: 1, automationRate: 'k-rate' }];
  }
  private motor = new MotorKS(sampleRate);

  constructor(opcoes?: { processorOptions?: { eventos?: EventoKS[] } }) {
    super();
    // render offline: todos os eventos chegam já na criação (sem depender de mensagens)
    for (const ev of opcoes?.processorOptions?.eventos ?? []) this.motor.agendar(ev);
    this.port.onmessage = (e: MessageEvent<Mensagem>) => {
      const m = e.data;
      if (m.tipo === 'nota') this.motor.agendar(m.ev);
      else if (m.tipo === 'parar') this.motor.pararTudo(m.t);
    };
  }

  process(_in: Float32Array[][], outputs: Float32Array[][], params: Record<string, Float32Array>): boolean {
    const saida = outputs[0];
    if (!saida || !saida.length) return true;
    this.motor.blend = params.blend[0];
    this.motor.processar(saida[0], currentFrame / sampleRate);
    for (let c = 1; c < saida.length; c++) saida[c].set(saida[0]);
    return true;
  }
}

registerProcessor('pison-jazzbass', JazzBassKS);
