/// AudioWorklet do octaver (sub-oitava por divisor flip-flop).
import { OctaverCore } from './dsp-pedais';

declare const sampleRate: number;
declare class AudioWorkletProcessor { readonly port: MessagePort; constructor(); }
declare function registerProcessor(nome: string, ctor: unknown): void;

class Octaver extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'sub', defaultValue: 0.6, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'direto', defaultValue: 0.8, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'tom', defaultValue: 0.4, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }
  private core = new OctaverCore(sampleRate);
  process(inputs: Float32Array[][], outputs: Float32Array[][], p: Record<string, Float32Array>): boolean {
    const ent = inputs[0]?.[0];
    const sai = outputs[0];
    if (!sai?.length) return true;
    if (!ent) { sai[0].fill(0); }
    else this.core.processar(ent, sai[0], p.sub[0], p.direto[0], p.tom[0]);
    for (let c = 1; c < sai.length; c++) sai[c].set(sai[0]);
    return true;
  }
}
registerProcessor('pison-octaver', Octaver);
