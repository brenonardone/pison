import * as Tone from 'tone';
import { PedalBase, dbParaGanho, suave } from './pedal';

/** Compressor: threshold, ratio, attack, release, make-up. */
export class Compressor extends PedalBase {
  private comp = this.n(new Tone.Compressor({ context: this.ctx }));
  private makeup = this.n(new Tone.Gain({ context: this.ctx }));
  constructor(ctx: Tone.BaseContext) {
    super(ctx);
    this.entrada.chain(this.comp, this.makeup, this.saida);
  }
  definir(p: Record<string, number>) {
    suave(this.comp.threshold, p.threshold, this.ctx);
    suave(this.comp.ratio, p.ratio, this.ctx);
    suave(this.comp.attack, p.attack / 1000, this.ctx);
    suave(this.comp.release, p.release / 1000, this.ctx);
    suave(this.makeup.gain, dbParaGanho(p.makeup), this.ctx);
  }
}
