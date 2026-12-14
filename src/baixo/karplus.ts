/** Jazz Bass por Karplus-Strong em AudioWorklet + knobs de tone e volume. */
import * as Tone from 'tone';
import workletUrl from './karplus-worklet.ts?worker&url';
import { adicionarModuloWorklet } from '../audio/contexto';
import type { BassEngine } from './engine';
import { corteTone, ganhoVolume, PARAMS_BAIXO_PADRAO } from './engine';
import type { NotaBaixo, ParamsBaixo } from '../tipos';
import { aleatorioEstavel } from '../midi/quantizacao';

export class MotorKarplus implements BassEngine {
  readonly tipo = 'karplus' as const;
  readonly saida: Tone.Gain;
  private no: AudioWorkletNode;
  private ressonancia: Tone.Filter;
  private tone: Tone.Filter;
  private params: ParamsBaixo = { ...PARAMS_BAIXO_PADRAO };
  private ctx: Tone.BaseContext;

  private constructor(ctx: Tone.BaseContext, no: AudioWorkletNode) {
    this.ctx = ctx;
    this.no = no;
    // ressonância do captador single-coil + passa-baixa do knob de tone
    this.ressonancia = new Tone.Filter({ context: ctx, type: 'peaking', frequency: 3200, Q: 1.1, gain: 4 });
    this.tone = new Tone.Filter({ context: ctx, type: 'lowpass', frequency: corteTone(this.params.tone), Q: 0.8, rolloff: -12 });
    this.saida = new Tone.Gain({ context: ctx, gain: ganhoVolume(this.params.volume) });
    Tone.connect(no as unknown as AudioNode, this.ressonancia);
    this.ressonancia.chain(this.tone, this.saida);
  }

  /** cria o motor no contexto dado (o normal ou o OfflineContext do export) */
  static async criar(ctx: Tone.BaseContext = Tone.getContext()): Promise<MotorKarplus> {
    await adicionarModuloWorklet(ctx, workletUrl);
    const no = ctx.createAudioWorkletNode('pison-jazzbass', {
      numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1],
    }) as unknown as AudioWorkletNode;
    return new MotorKarplus(ctx, no);
  }

  definirParams(p: ParamsBaixo) {
    this.params = { ...p };
    const agora = this.ctx.currentTime;
    this.no.parameters.get('blend')?.setTargetAtTime(p.blend, agora, 0.02);
    this.tone.frequency.setTargetAtTime(corteTone(p.tone), agora, 0.02);
    // com tone baixo a ressonância do captador some (como o capacitor do knob real)
    this.ressonancia.gain.setTargetAtTime(4 * p.tone, agora, 0.02);
    this.saida.gain.setTargetAtTime(ganhoVolume(p.volume), agora, 0.02);
  }

  tocar(n: NotaBaixo, tempo: number, durSeg: number) {
    this.no.port.postMessage({
      tipo: 'nota',
      ev: {
        t: tempo,
        corda: n.corda,
        casa: n.casa,
        midi: n.midi,
        vel: n.vel,
        dur: durSeg,
        estilo: this.params.estilo,
        articulacao: n.articulacao,
        slideDe: n.slideDe,
        semente: Math.floor(aleatorioEstavel(n.id, 9) * 2 ** 31) + 1,
      },
    });
  }

  parar(tempo = this.ctx.currentTime) {
    this.no.port.postMessage({ tipo: 'parar', t: tempo });
  }

  dispose() {
    this.no.disconnect();
    this.ressonancia.dispose();
    this.tone.dispose();
    this.saida.dispose();
  }
}
