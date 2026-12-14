import * as Tone from 'tone';
import { PedalBase, suave } from './pedal';

/** Envelope filter / auto-wah: o filtro abre com a força do ataque. */
export class EnvelopeFilter extends PedalBase {
  private wah = this.n(new Tone.AutoWah({ context: this.ctx, baseFrequency: 180, octaves: 4, sensitivity: -20, Q: 4, gain: 2, follower: 0.08 }));
  constructor(ctx: Tone.BaseContext) {
    super(ctx);
    this.entrada.chain(this.wah, this.saida);
  }
  definir(p: Record<string, number>) {
    // sensibilidade 0..1 → -40..0 dB
    this.wah.sensitivity = -40 + p.sensibilidade * 40;
    this.wah.octaves = p.faixa;
    suave(this.wah.Q, p.ressonancia, this.ctx);
    suave(this.wah.wet, p.mix, this.ctx);
  }
}
