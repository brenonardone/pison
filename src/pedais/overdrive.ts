import * as Tone from 'tone';
import { PedalBase, suave } from './pedal';
import { curvaDrive } from './dsp-pedais';

/**
 * Overdrive/Fuzz com mistura dry/wet: o sinal limpo mantém os graves firmes e o
 * caminho saturado passa por um passa-alta antes do clip (truque clássico de baixo).
 */
export class Overdrive extends PedalBase {
  private seco = this.n(new Tone.Gain({ context: this.ctx }));
  private hp = this.n(new Tone.Filter({ context: this.ctx, type: 'highpass', frequency: 140, Q: 0.7 }));
  private pre = this.n(new Tone.Gain({ context: this.ctx }));
  private shaper = this.n(new Tone.WaveShaper({ context: this.ctx }));
  private tone = this.n(new Tone.Filter({ context: this.ctx, type: 'lowpass', frequency: 2500, Q: 0.7, rolloff: -24 }));
  private nivel = this.n(new Tone.Gain({ context: this.ctx }));
  private chave = '';
  constructor(ctx: Tone.BaseContext) {
    super(ctx);
    this.shaper.oversample = '4x';
    this.entrada.connect(this.seco);
    this.seco.connect(this.saida);
    this.entrada.chain(this.hp, this.pre, this.shaper, this.tone, this.nivel, this.saida);
  }
  definir(p: Record<string, number>) {
    const modo = Math.round(p.modo);
    const chave = `${modo}:${p.drive.toFixed(3)}`;
    if (chave !== this.chave) { this.shaper.curve = curvaDrive(p.drive, modo); this.chave = chave; }
    suave(this.pre.gain, 1 + p.drive * 4, this.ctx);
    // a válvula deixa passar mais graves para o caminho saturado
    suave(this.hp.frequency, modo === 3 ? 70 : 140, this.ctx);
    suave(this.tone.frequency, 500 * Math.pow(16, p.tone), this.ctx);
    const wet = p.mix, dry = 1 - p.mix;
    suave(this.nivel.gain, wet * p.level * 1.4 * [1, 0.7, 0.6, 1.1][modo], this.ctx);
    suave(this.seco.gain, dry, this.ctx);
  }
}
