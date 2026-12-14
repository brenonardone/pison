/**
 * Prévia do Marco 1: toca as notas CRUAS (seno, altura exata detectada) e/ou a
 * voz original, tudo agendado no Tone.Transport.
 */
import * as Tone from 'tone';
import type { NotaCrua } from '../tipos';
import { midiParaFreq } from '../util/notas';

export class Previa {
  private synth = new Tone.Synth({
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.01, decay: 0.1, sustain: 0.7, release: 0.08 },
    volume: -6,
  }).toDestination();
  private parte: Tone.Part | null = null;
  private player: Tone.Player | null = null;

  tocar(o: {
    notas: NotaCrua[]; bpm: number; batidasPorCompasso: number;
    voz?: { buffer: AudioBuffer; offsetSeg: number } | null;
    tocarNotas: boolean; loop: boolean;
    aoTerminar?: () => void;
  }) {
    this.parar();
    const t = Tone.getTransport();
    t.bpm.value = o.bpm;
    const spb = 60 / o.bpm;
    const validas = o.notas.filter((n) => n.inicio >= 0);
    const fimBatidas = Math.max(o.batidasPorCompasso, ...validas.map((n) => n.inicio + n.duracao));
    const compassos = Math.ceil(fimBatidas / o.batidasPorCompasso);
    const fimSeg = compassos * o.batidasPorCompasso * spb;

    if (o.tocarNotas) {
      this.parte = new Tone.Part((tempo, n: NotaCrua) => {
        this.synth.triggerAttackRelease(midiParaFreq(n.midi), Math.max(0.03, n.duracao * spb * 0.95), tempo, 0.3 + 0.7 * n.vel);
      }, validas.map((n) => [n.inicio * spb, n] as [number, NotaCrua])).start(0);
    }
    if (o.voz) {
      this.player = new Tone.Player(o.voz.buffer).toDestination();
      this.player.sync().start(0, Math.max(0, o.voz.offsetSeg));
    }
    t.loop = o.loop;
    t.loopStart = 0;
    t.loopEnd = fimSeg;
    if (!o.loop) t.scheduleOnce(() => { Tone.getDraw().schedule(() => { this.parar(); o.aoTerminar?.(); }, Tone.now()); }, fimSeg + 0.2);
    t.position = 0;
    t.start('+0.05');
  }

  parar() {
    const t = Tone.getTransport();
    t.stop(); t.cancel(); t.loop = false;
    this.parte?.dispose(); this.parte = null;
    if (this.player) { this.player.unsync(); this.player.dispose(); this.player = null; }
  }
}
