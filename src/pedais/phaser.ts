import * as Tone from 'tone';
import { PedalBase, suave } from './pedal';

/**
 * Phaser analógico de 4 estágios (passa-tudo). Como no chorus, os graves abaixo de
 * ~150 Hz passam limpos; o LFO segue o Transport (export = escuta).
 */
export class Phaser extends PedalBase {
  private graves = this.n(new Tone.Filter({ context: this.ctx, type: 'lowpass', frequency: 150, rolloff: -12 }));
  private agudos = this.n(new Tone.Filter({ context: this.ctx, type: 'highpass', frequency: 150, rolloff: -12 }));
  private phaser = this.n(new Tone.Phaser({ context: this.ctx, frequency: 0.5, octaves: 3, stages: 4, Q: 4, baseFrequency: 300, wet: 0.6 }));
  constructor(ctx: Tone.BaseContext) {
    super(ctx);
    this.entrada.chain(this.graves, this.saida);
    this.entrada.chain(this.agudos, this.phaser, this.saida);
  }
  definir(p: Record<string, number>) {
    suave(this.phaser.frequency, p.velocidade, this.ctx);
    this.phaser.octaves = 1 + p.profundidade * 4;
    this.phaser.Q.value = 1 + p.ressonancia * 9;
    suave(this.phaser.wet, p.mix, this.ctx);
  }
}
