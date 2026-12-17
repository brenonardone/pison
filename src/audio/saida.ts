/**
 * Estágio final comum à escuta e ao export: volume mestre → limitador rápido →
 * saturador de teto (nunca passa de 0,9 ≈ -0,9 dBFS, então nunca clipa).
 */
import * as Tone from 'tone';
import { curvaTeto } from '../pedais/dsp-pedais';

export class SaidaMestre {
  readonly entrada: Tone.Gain;
  /** última etapa (conecte daqui ao destino) */
  readonly limitador: Tone.WaveShaper;
  private comp: Tone.Compressor;
  private escala: Tone.Gain;
  constructor(ctx: Tone.BaseContext = Tone.getContext()) {
    this.entrada = new Tone.Gain({ context: ctx, gain: 0.8 });
    this.comp = new Tone.Compressor({ context: ctx, threshold: -6, ratio: 20, attack: 0.001, release: 0.12, knee: 0 });
    // o WaveShaper trabalha em ±1: escala para ±0,5 na entrada e a curva cobre ±2
    this.escala = new Tone.Gain({ context: ctx, gain: 0.5 });
    this.limitador = new Tone.WaveShaper({ context: ctx });
    this.limitador.curve = curvaTeto();
    this.entrada.chain(this.comp, this.escala, this.limitador);
  }
  dispose() { this.entrada.dispose(); this.comp.dispose(); this.escala.dispose(); this.limitador.dispose(); }
}
