import * as Tone from 'tone';
import { PedalBase, suave } from './pedal';

/**
 * Chorus de baixo: só acima de ~200 Hz (os graves ficam no centro, firmes). O LFO é
 * sincronizado ao Transport para o export soar igual à escuta.
 */
export class Chorus extends PedalBase {
  private graves = this.n(new Tone.Filter({ context: this.ctx, type: 'lowpass', frequency: 200, rolloff: -12 }));
  private agudos = this.n(new Tone.Filter({ context: this.ctx, type: 'highpass', frequency: 200, rolloff: -12 }));
  private chorus = this.n(new Tone.Chorus({ context: this.ctx, frequency: 0.8, delayTime: 4, depth: 0.5, spread: 140, wet: 0.5 }));
  constructor(ctx: Tone.BaseContext) {
    super(ctx);
    this.entrada.chain(this.graves, this.saida);
    this.entrada.chain(this.agudos, this.chorus, this.saida);
    this.chorus.sync();
    this.chorus.start(0);
  }
  definir(p: Record<string, number>) {
    suave(this.chorus.frequency, p.velocidade, this.ctx);
    this.chorus.depth = p.profundidade;
    suave(this.chorus.wet, p.mix, this.ctx);
  }
}
