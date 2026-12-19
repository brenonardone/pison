/**
 * Motor de reserva: baixo feito só com nós nativos do navegador (sem AudioWorklet).
 * Menos realista que a modelagem física, mas funciona em qualquer aparelho. É usado
 * quando o sintetizador principal não roda ou falha no celular.
 */
import * as Tone from 'tone';
import type { BassEngine } from './engine';
import { corteTone, ganhoVolume, PARAMS_BAIXO_PADRAO } from './engine';
import { suave } from '../pedais/pedal';
import type { NotaBaixo, ParamsBaixo } from '../tipos';

const freq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class MotorNativo implements BassEngine {
  readonly tipo = 'nativo' as const;
  readonly saida: Tone.Gain;
  private synth: Tone.MonoSynth;
  private tone: Tone.Filter;
  private params: ParamsBaixo = { ...PARAMS_BAIXO_PADRAO };
  private ctx: Tone.BaseContext;

  constructor(ctx: Tone.BaseContext = Tone.getContext()) {
    this.ctx = ctx;
    this.synth = new Tone.MonoSynth({
      context: ctx,
      oscillator: { type: 'fatsawtooth', count: 2, spread: 8 } as never,
      filter: { type: 'lowpass', Q: 1.5, rolloff: -24 },
      envelope: { attack: 0.004, decay: 0.5, sustain: 0.35, release: 0.12 },
      filterEnvelope: { attack: 0.002, decay: 0.25, sustain: 0.2, release: 0.15, baseFrequency: 110, octaves: 3.2 },
      volume: -10,
    });
    this.tone = new Tone.Filter({ context: ctx, type: 'lowpass', frequency: corteTone(this.params.tone), Q: 0.7 });
    this.saida = new Tone.Gain({ context: ctx, gain: ganhoVolume(this.params.volume) });
    this.synth.chain(this.tone, this.saida);
  }

  definirParams(p: ParamsBaixo) {
    this.params = { ...p };
    suave(this.tone.frequency, corteTone(p.tone), this.ctx, 0.02);
    suave(this.saida.gain, ganhoVolume(p.volume), this.ctx, 0.02);
    // estilo: slap/palheta mais brilhantes no ataque; ponte (blend alto) mais médio
    const oit = p.estilo === 'slap' ? 4.2 : p.estilo === 'palheta' ? 3.8 : 3 + p.blend * 0.8;
    this.synth.filterEnvelope.octaves = oit;
    this.synth.filterEnvelope.baseFrequency = p.cordas === 'lisas' ? 80 : 110;
  }

  tocar(n: NotaBaixo, tempo: number, durSeg: number) {
    if (!Number.isFinite(n.midi) || !Number.isFinite(tempo)) return;
    const vel = Number.isFinite(n.vel) ? Math.max(0.05, Math.min(1, n.vel)) : 0.7;
    let dur = Math.max(0.02, Number.isFinite(durSeg) ? durSeg : 0.25);
    let v = vel;
    if (n.articulacao === 'ghost') { dur = 0.04; v = vel * 0.4; }
    if (n.articulacao === 'mute') dur = Math.min(dur, 0.12);
    const t = Math.max(tempo, this.ctx.currentTime);
    if ((n.articulacao === 'slide' || n.articulacao === 'ligado') && n.slideDe !== undefined) {
      this.synth.portamento = n.articulacao === 'slide' ? 0.08 : 0.01;
      this.synth.setNote(freq(n.slideDe), t);
    } else this.synth.portamento = 0;
    this.synth.triggerAttackRelease(freq(n.midi), dur, t, v);
  }

  parar(tempo = this.ctx.currentTime) { this.synth.triggerRelease(tempo); }

  dispose() { this.synth.dispose(); this.tone.dispose(); this.saida.dispose(); }
}
