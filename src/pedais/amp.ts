import * as Tone from 'tone';
import { PedalBase, suave } from './pedal';
import { curvaPre, MODELOS_AMP } from './dsp-pedais';

/**
 * Amp + cabine 4x10, misturado com a DI (como no estúdio). Com IR carregada, a cabine
 * é uma convolução; sem IR, uma curva de EQ que imita uma 4x10 fechada.
 */
export class AmpCab extends PedalBase {
  private di = this.n(new Tone.Gain({ context: this.ctx }));
  private pre = this.n(new Tone.Gain({ context: this.ctx }));
  private shaper = this.n(new Tone.WaveShaper({ context: this.ctx }));
  private graves = this.n(new Tone.Filter({ context: this.ctx, type: 'lowshelf', frequency: 100 }));
  private agudos = this.n(new Tone.Filter({ context: this.ctx, type: 'highshelf', frequency: 2200 }));
  // voicing do modelo de amp
  private vGraves = this.n(new Tone.Filter({ context: this.ctx, type: 'lowshelf', frequency: 80 }));
  private vMedio = this.n(new Tone.Filter({ context: this.ctx, type: 'peaking', frequency: 500, Q: 1 }));
  private vCorte = this.n(new Tone.Filter({ context: this.ctx, type: 'lowpass', frequency: 20000, Q: 0.6 }));
  // curva aproximada de uma 4x10: corte de subgraves, corpo em 100 Hz, vale em 400 Hz,
  // presença em 2 kHz e queda íngreme acima de ~4,5 kHz
  private cab = [
    this.n(new Tone.Filter({ context: this.ctx, type: 'highpass', frequency: 45, Q: 0.8 })),
    this.n(new Tone.Filter({ context: this.ctx, type: 'peaking', frequency: 100, Q: 1, gain: 3 })),
    this.n(new Tone.Filter({ context: this.ctx, type: 'peaking', frequency: 400, Q: 1, gain: -4 })),
    this.n(new Tone.Filter({ context: this.ctx, type: 'peaking', frequency: 2000, Q: 1.4, gain: 2.5 })),
    this.n(new Tone.Filter({ context: this.ctx, type: 'lowpass', frequency: 4500, Q: 0.7, rolloff: -24 })),
  ];
  private conv: Tone.Convolver | null = null;
  private amp = this.n(new Tone.Gain({ context: this.ctx }));
  private chave = '';
  constructor(ctx: Tone.BaseContext, ir?: AudioBuffer | null) {
    super(ctx);
    this.shaper.oversample = '2x';
    this.entrada.chain(this.di, this.saida);
    this.entrada.chain(this.pre, this.shaper, this.vGraves, this.vMedio, this.vCorte, this.graves, this.agudos);
    if (ir) {
      this.conv = this.n(new Tone.Convolver({ context: ctx, url: new Tone.ToneAudioBuffer(ir), normalize: true }));
      this.agudos.chain(this.conv, this.amp);
    } else {
      this.agudos.chain(...this.cab, this.amp);
    }
    this.amp.connect(this.saida);
  }
  get usaIR() { return this.conv !== null; }
  definir(p: Record<string, number>) {
    const m = MODELOS_AMP[Math.max(0, Math.min(MODELOS_AMP.length - 1, Math.round(p.modelo ?? 0)))];
    const chave = `${p.ganho.toFixed(3)}:${m.nome}`;
    if (chave !== this.chave) { this.shaper.curve = curvaPre(p.ganho, 1024, m.mult, m.assimetria); this.chave = chave; }
    suave(this.vGraves.gain, m.graves, this.ctx);
    suave(this.vMedio.frequency, m.medioF, this.ctx);
    suave(this.vMedio.gain, m.medioG, this.ctx);
    suave(this.vMedio.Q, m.medioQ, this.ctx);
    suave(this.vCorte.frequency, m.corte, this.ctx);
    suave(this.pre.gain, 0.6 + p.ganho * 1.5, this.ctx);
    suave(this.graves.gain, p.graves, this.ctx);
    suave(this.agudos.gain, p.agudos, this.ctx);
    // compensa o ganho do pré e mistura DI/amp
    suave(this.amp.gain, p.mix * (1.1 / (0.6 + p.ganho * 1.2)), this.ctx);
    suave(this.di.gain, 1 - p.mix, this.ctx);
  }
}
