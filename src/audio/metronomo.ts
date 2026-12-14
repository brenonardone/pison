/** Metrônomo agendado no Tone.Transport, com clique em frequência fixa (removível por notch). */
import * as Tone from 'tone';
import { CLIQUE_FORTE_HZ, CLIQUE_FRACO_HZ } from './dsp';

export class Metronomo {
  private synth: Tone.Synth;
  private evento: number | null = null;
  ativo = true;

  constructor() {
    this.synth = new Tone.Synth({
      oscillator: { type: 'sine' },
      envelope: { attack: 0.001, decay: 0.035, sustain: 0, release: 0.01 },
      volume: -8,
    }).toDestination();
  }

  set volumeDb(v: number) { this.synth.volume.value = v; }

  /** agenda cliques em toda semínima a partir da posição 0 do Transport */
  agendar(batidasPorCompasso: number, aoBater?: (batida: number, tempo: number) => void) {
    this.cancelar();
    const t = Tone.getTransport();
    this.evento = t.scheduleRepeat((tempo) => {
      const batida = Math.round(t.getTicksAtTime(tempo) / t.PPQ);
      if (this.ativo) {
        const forte = batida % batidasPorCompasso === 0;
        this.synth.triggerAttackRelease(forte ? CLIQUE_FORTE_HZ : CLIQUE_FRACO_HZ, 0.03, tempo, forte ? 1 : 0.6);
      }
      if (aoBater) Tone.getDraw().schedule(() => aoBater(batida, tempo), tempo);
    }, '4n', 0);
  }

  cancelar() {
    if (this.evento !== null) Tone.getTransport().clear(this.evento);
    this.evento = null;
  }

  dispose() { this.cancelar(); this.synth.dispose(); }
}
