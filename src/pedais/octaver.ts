import * as Tone from 'tone';
import workletUrl from './octaver-worklet.ts?worker&url';
import { PedalBase, suave } from './pedal';
import { adicionarModuloWorklet } from '../audio/contexto';

/** Octaver: sub-oitava limpa (divisor flip-flop em AudioWorklet). */
export class Octaver extends PedalBase {
  private no!: AudioWorkletNode;
  static async criar(ctx: Tone.BaseContext) {
    await adicionarModuloWorklet(ctx, workletUrl);
    const o = new Octaver(ctx);
    o.no = ctx.createAudioWorkletNode('pison-octaver', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] }) as unknown as AudioWorkletNode;
    Tone.connect(o.entrada, o.no as unknown as AudioNode);
    Tone.connect(o.no as unknown as AudioNode, o.saida);
    return o;
  }
  definir(p: Record<string, number>) {
    for (const k of ['sub', 'direto', 'tom'] as const) {
      const ap = this.no.parameters.get(k);
      if (ap) suave(ap, p[k], this.ctx);
    }
  }
  dispose() { this.no.disconnect(); super.dispose(); }
}
