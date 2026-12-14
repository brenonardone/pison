import * as Tone from 'tone';
import { PedalBase, suave } from './pedal';
import { gerarIR } from './dsp-pedais';

/** Reverb por convolução com IR sintética determinística; graves ficam secos. */
export class Reverb extends PedalBase {
  private hp = this.n(new Tone.Filter({ context: this.ctx, type: 'highpass', frequency: 160 }));
  private conv = this.n(new Tone.Convolver({ context: this.ctx, normalize: false }));
  private molhado = this.n(new Tone.Gain({ context: this.ctx, gain: 0.2 }));
  private chave = '';
  constructor(ctx: Tone.BaseContext) {
    super(ctx);
    this.entrada.connect(this.saida);
    this.entrada.chain(this.hp, this.conv, this.molhado, this.saida);
  }
  definir(p: Record<string, number>) {
    const chave = `${p.tamanho.toFixed(2)}:${p.brilho.toFixed(2)}`;
    if (chave !== this.chave) {
      this.chave = chave;
      const [l, r] = gerarIR(this.ctx.sampleRate, p.tamanho, p.brilho);
      const buf = this.ctx.createBuffer(2, l.length, this.ctx.sampleRate);
      buf.copyToChannel(l, 0); buf.copyToChannel(r, 1);
      this.conv.buffer = new Tone.ToneAudioBuffer(buf);
    }
    suave(this.molhado.gain, p.mix, this.ctx);
  }
}
