import * as Tone from 'tone';
import { PedalBase, suave } from './pedal';

/**
 * Flanger (atraso curto modulado + realimentação, como um BBD analógico). O LFO é um
 * Tone.LFO sincronizado ao Transport; os graves passam limpos.
 */
export class Flanger extends PedalBase {
  private graves = this.n(new Tone.Filter({ context: this.ctx, type: 'lowpass', frequency: 120, rolloff: -12 }));
  private agudos = this.n(new Tone.Filter({ context: this.ctx, type: 'highpass', frequency: 120, rolloff: -12 }));
  private atraso = this.n(new Tone.Delay({ context: this.ctx, delayTime: 0.003, maxDelay: 0.02 }));
  private retorno = this.n(new Tone.Gain({ context: this.ctx, gain: 0.5 }));
  private molhado = this.n(new Tone.Gain({ context: this.ctx, gain: 0.5 }));
  private lfo = this.n(new Tone.LFO({ context: this.ctx, frequency: 0.3, min: 0.0008, max: 0.006 }));
  constructor(ctx: Tone.BaseContext) {
    super(ctx);
    this.entrada.chain(this.graves, this.saida);
    this.entrada.connect(this.agudos);
    this.agudos.connect(this.saida);
    this.agudos.connect(this.atraso);
    this.atraso.connect(this.retorno);
    this.retorno.connect(this.atraso);
    this.atraso.connect(this.molhado);
    this.molhado.connect(this.saida);
    this.lfo.connect(this.atraso.delayTime);
    this.lfo.sync();
    this.lfo.start(0);
  }
  definir(p: Record<string, number>) {
    suave(this.lfo.frequency, p.velocidade, this.ctx);
    this.lfo.min = 0.0006;
    this.lfo.max = 0.0012 + p.profundidade * 0.007;
    suave(this.retorno.gain, p.realimentacao * 0.85, this.ctx);
    suave(this.molhado.gain, p.mix, this.ctx);
  }
}
