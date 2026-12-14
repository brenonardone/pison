import * as Tone from 'tone';
import { PedalBase, suave } from './pedal';
import { DIVISOES_DELAY } from './definicoes';

/** Delay sincronizado ao BPM, com filtro no laço de realimentação (repetições escurecem). */
export class Delay extends PedalBase {
  private linha = this.n(new Tone.Delay({ context: this.ctx, maxDelay: 4, delayTime: 0.3 }));
  private filtro = this.n(new Tone.Filter({ context: this.ctx, type: 'lowpass', frequency: 2500, rolloff: -12 }));
  private hp = this.n(new Tone.Filter({ context: this.ctx, type: 'highpass', frequency: 120 }));
  private fb = this.n(new Tone.Gain({ context: this.ctx, gain: 0.35 }));
  private molhado = this.n(new Tone.Gain({ context: this.ctx, gain: 0.25 }));
  private bpm = 100;
  private divisao = 2;
  constructor(ctx: Tone.BaseContext) {
    super(ctx);
    this.entrada.connect(this.saida); // sinal direto
    this.entrada.chain(this.hp, this.linha, this.filtro, this.fb, this.linha);
    this.filtro.connect(this.molhado);
    this.molhado.connect(this.saida);
  }
  private atualizarTempo() {
    const b = DIVISOES_DELAY[this.divisao]?.batidas ?? 0.5;
    suave(this.linha.delayTime, Math.min(3.9, (b * 60) / this.bpm), this.ctx, 0.03);
  }
  definirBpm(bpm: number) { this.bpm = bpm; this.atualizarTempo(); }
  definir(p: Record<string, number>) {
    this.divisao = Math.round(p.tempo);
    this.atualizarTempo();
    suave(this.fb.gain, p.feedback, this.ctx);
    suave(this.filtro.frequency, 800 * Math.pow(10, p.tom), this.ctx);
    suave(this.molhado.gain, p.mix, this.ctx);
  }
}
