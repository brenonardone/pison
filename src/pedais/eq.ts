import * as Tone from 'tone';
import { PedalBase, suave } from './pedal';

/** EQ de 4 bandas: graves (shelf 90 Hz), médios (pico 600 Hz), agudos (shelf 2,5 kHz), presença (pico 5 kHz). */
export class Eq4 extends PedalBase {
  private graves = this.n(new Tone.Filter({ context: this.ctx, type: 'lowshelf', frequency: 90 }));
  private medios = this.n(new Tone.Filter({ context: this.ctx, type: 'peaking', frequency: 600, Q: 0.8 }));
  private agudos = this.n(new Tone.Filter({ context: this.ctx, type: 'highshelf', frequency: 2500 }));
  private presenca = this.n(new Tone.Filter({ context: this.ctx, type: 'peaking', frequency: 5000, Q: 1.2 }));
  constructor(ctx: Tone.BaseContext) {
    super(ctx);
    this.entrada.chain(this.graves, this.medios, this.agudos, this.presenca, this.saida);
  }
  definir(p: Record<string, number>) {
    suave(this.graves.gain, p.graves, this.ctx);
    suave(this.medios.gain, p.medios, this.ctx);
    suave(this.agudos.gain, p.agudos, this.ctx);
    suave(this.presenca.gain, p.presenca, this.ctx);
  }
}
