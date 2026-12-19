/**
 * Cadeia de pedais ordenável. Cada pedal fica num "slot" com caminho seco e molhado:
 * ligar/desligar faz um crossfade de 20 ms (bypass sem estalo, sem religar nada).
 * Reordenar religa só as conexões entre slots. `aplicar` recebe o estado inteiro e
 * aplica apenas o que mudou: pode ser chamado a cada movimento de knob.
 */
import * as Tone from 'tone';
import type { PedalEstado, TipoPedal } from '../tipos';
import type { Pedal } from './pedal';
import { planejarLigacoes } from './definicoes';
import { Compressor } from './compressor';
import { Overdrive } from './overdrive';
import { Octaver } from './octaver';
import { EnvelopeFilter } from './envelope';
import { Chorus } from './chorus';
import { Phaser } from './phaser';
import { Flanger } from './flanger';
import { Eq4 } from './eq';
import { Delay } from './delay';
import { Reverb } from './reverb';
import { AmpCab } from './amp';

export async function criarPedal(tipo: TipoPedal, ctx: Tone.BaseContext, ir?: AudioBuffer | null): Promise<Pedal> {
  switch (tipo) {
    case 'compressor': return new Compressor(ctx);
    case 'overdrive': return new Overdrive(ctx);
    case 'octaver': return Octaver.criar(ctx);
    case 'envelope': return new EnvelopeFilter(ctx);
    case 'chorus': return new Chorus(ctx);
    case 'eq': return new Eq4(ctx);
    case 'delay': return new Delay(ctx);
    case 'reverb': return new Reverb(ctx);
    case 'amp': return new AmpCab(ctx, ir);
    case 'phaser': return new Phaser(ctx);
    case 'flanger': return new Flanger(ctx);
  }
}


class Slot {
  readonly entrada: Tone.Gain;
  readonly saida: Tone.Gain;
  private seco: Tone.Gain;
  private molhado: Tone.Gain;
  private porta: DelayNode;
  ligado = false;
  params = '';

  constructor(readonly pedal: Pedal, readonly tipo: TipoPedal, private ctx: Tone.BaseContext) {
    this.entrada = new Tone.Gain({ context: ctx });
    this.saida = new Tone.Gain({ context: ctx });
    this.seco = new Tone.Gain({ context: ctx, gain: 1 });
    this.molhado = new Tone.Gain({ context: ctx, gain: 0 });
    // atraso zero na entrada: a busca de ciclos da biblioteca de áudio para aqui, então
    // religar a cadeia (presets, reordenar) custa o mesmo com 3 ou com 11 pedais
    this.porta = (ctx.rawContext as unknown as BaseAudioContext).createDelay(0.01);
    this.porta.delayTime.value = 0;
    Tone.connect(this.entrada, this.porta);
    Tone.connect(this.porta, this.seco);
    Tone.connect(this.porta, pedal.entrada);
    this.seco.connect(this.saida);
    pedal.saida.chain(this.molhado, this.saida);
  }

  ligar(on: boolean, imediato = false) {
    if (on === this.ligado && !imediato) return;
    this.ligado = on;
    const t = this.ctx.currentTime;
    for (const [g, v] of [[this.molhado, on ? 1 : 0], [this.seco, on ? 0 : 1]] as const) {
      g.gain.cancelScheduledValues(t);
      if (imediato) g.gain.setValueAtTime(v, t);
      else g.gain.setTargetAtTime(v, t, 0.006);
    }
  }

  dispose() {
    this.pedal.dispose();
    this.porta.disconnect();
    [this.entrada, this.saida, this.seco, this.molhado].forEach((g) => g.dispose());
  }
}

export class CadeiaPedais {
  readonly entrada: Tone.Gain;
  readonly saida: Tone.Gain;
  private slots = new Map<string, Slot>();
  private ordem: string[] = [];
  private bpm = 100;
  private fila: Promise<void> = Promise.resolve();

  constructor(private ctx: Tone.BaseContext = Tone.getContext(), private ir: AudioBuffer | null = null) {
    this.entrada = new Tone.Gain({ context: ctx });
    this.saida = new Tone.Gain({ context: ctx });
    this.entrada.connect(this.saida);
  }

  get ordemAtual() { return [...this.ordem]; }


  /** aplica o estado (diferencial). Serializado: chamadas rápidas não se atropelam. */
  aplicar(estados: PedalEstado[], imediato = false): Promise<void> {
    const copia = estados.map((e) => ({ ...e, params: { ...e.params } }));
    this.fila = this.fila.then(() => this.aplicarAgora(copia, imediato)).catch((e) => console.error('pedais', e));
    return this.fila;
  }

  private async aplicarAgora(estados: PedalEstado[], imediato: boolean) {
    // cria os que faltam
    for (const e of estados) {
      if (!this.slots.has(e.id)) {
        const p = await criarPedal(e.tipo, this.ctx, this.ir);
        this.slots.set(e.id, new Slot(p, e.tipo, this.ctx));
      }
    }
    // remove os que saíram
    for (const [id, s] of this.slots) {
      if (!estados.some((e) => e.id === id)) { s.saida.disconnect(); s.dispose(); this.slots.delete(id); this.ordem = this.ordem.filter((x) => x !== id); }
    }
    // parâmetros e liga/desliga
    for (const e of estados) {
      const s = this.slots.get(e.id)!;
      const chave = JSON.stringify(e.params);
      if (chave !== s.params) { s.pedal.definir(e.params); s.params = chave; }
      s.pedal.definirBpm?.(this.bpm);
      s.ligar(e.ligado, imediato);
    }
    // ordem
    const nova = estados.map((e) => e.id);
    if (nova.join() !== this.ordem.join()) this.religar(nova);
  }

  private religar(ordem: string[]) {
    this.entrada.disconnect();
    for (const s of this.slots.values()) s.saida.disconnect();
    const no = (id: string) => (id === 'entrada' ? this.entrada : id === 'saida' ? this.saida : this.slots.get(id)!);
    for (const [a, b] of planejarLigacoes(ordem)) {
      const de = no(a);
      const para = no(b);
      (de instanceof Slot ? de.saida : de).connect(para instanceof Slot ? para.entrada : para);
    }
    this.ordem = ordem;
  }

  definirBpm(bpm: number) {
    this.bpm = bpm;
    for (const s of this.slots.values()) s.pedal.definirBpm?.(bpm);
  }

  /** troca a IR da cabine (recria o amp) */
  async definirIR(ir: AudioBuffer | null, estados: PedalEstado[]) {
    this.ir = ir;
    for (const [id, s] of this.slots) {
      if (s.tipo === 'amp') { s.saida.disconnect(); s.dispose(); this.slots.delete(id); }
    }
    this.ordem = [];
    await this.aplicar(estados, true);
  }

  dispose() {
    for (const s of this.slots.values()) s.dispose();
    this.entrada.dispose(); this.saida.dispose();
  }
}
