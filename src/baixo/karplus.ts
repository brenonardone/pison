/** Jazz Bass por Karplus-Strong em AudioWorklet + knobs de tone e volume. */
import * as Tone from 'tone';
import workletUrl from './karplus-worklet.ts?worker&url';
import { adicionarModuloWorklet } from '../audio/contexto';
import type { BassEngine } from './engine';
import { corteTone, ganhoVolume, PARAMS_BAIXO_PADRAO } from './engine';
import { suave } from '../pedais/pedal';
import type { NotaBaixo, ParamsBaixo } from '../tipos';
import type { EventoKS } from './karplus-core';
import { aleatorioEstavel } from '../midi/quantizacao';
import { registrar } from '../audio/diagnostico';

export class MotorKarplus implements BassEngine {
  readonly tipo = 'karplus' as const;
  readonly saida: Tone.Gain;
  private no: AudioWorkletNode;
  private ressonancia: Tone.Filter;
  private tone: Tone.Filter;
  /** "mwah" do fretless: formante de médios */
  private mwah: Tone.Filter;
  private params: ParamsBaixo = { ...PARAMS_BAIXO_PADRAO };
  private ctx: Tone.BaseContext;

  private constructor(ctx: Tone.BaseContext, no: AudioWorkletNode) {
    this.ctx = ctx;
    this.no = no;
    // ressonância do captador single-coil + passa-baixa do knob de tone
    this.ressonancia = new Tone.Filter({ context: ctx, type: 'peaking', frequency: 3200, Q: 1.1, gain: 4 });
    this.tone = new Tone.Filter({ context: ctx, type: 'lowpass', frequency: corteTone(this.params.tone), Q: 0.8, rolloff: -12 });
    this.mwah = new Tone.Filter({ context: ctx, type: 'peaking', frequency: 950, Q: 1.4, gain: 0 });
    this.saida = new Tone.Gain({ context: ctx, gain: ganhoVolume(this.params.volume) });
    Tone.connect(no as unknown as AudioNode, this.ressonancia);
    // falhas dentro do sintetizador: registra e avisa quem quiser trocar o motor
    no.port.onmessage = (e: MessageEvent<{ tipo: string; msg?: string; n?: number }>) => {
      if (e.data?.tipo === 'erro') { registrar('erro', `sintetizador: ${e.data.msg}`); MotorKarplus.aoFalhar?.(); }
      else if (e.data?.tipo === 'recuperado' && e.data.n) registrar('aviso', `sintetizador saiu do controle e foi zerado (${e.data.n}×)`);
    };
    (no as unknown as { onprocessorerror: unknown }).onprocessorerror = () => {
      registrar('erro', 'o processador do sintetizador parou (processorerror)');
      MotorKarplus.aoFalhar?.();
    };
    this.ressonancia.chain(this.mwah, this.tone, this.saida);
  }

  /**
   * Cria o motor no contexto dado. No export (OfflineContext) passe `eventos`: eles
   * vão junto na criação do nó, então nada depende da entrega de mensagens.
   */
  /** chamado quando o processador falha de vez (o player troca para o motor de reserva) */
  static aoFalhar: (() => void) | null = null;

  static async criar(ctx: Tone.BaseContext = Tone.getContext(), eventos?: EventoKS[]): Promise<MotorKarplus> {
    await adicionarModuloWorklet(ctx, workletUrl);
    const no = ctx.createAudioWorkletNode('pison-jazzbass', {
      numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1],
      processorOptions: { eventos: eventos ?? [] },
    }) as unknown as AudioWorkletNode;
    return new MotorKarplus(ctx, no);
  }

  definirParams(p: ParamsBaixo) {
    this.params = { ...p };
    const blend = this.no.parameters.get('blend');
    if (blend) suave(blend, p.blend, this.ctx, 0.02);
    suave(this.tone.frequency, corteTone(p.tone), this.ctx, 0.02);
    // com tone baixo a ressonância do captador some (como o capacitor do knob real)
    suave(this.ressonancia.gain, 4 * p.tone, this.ctx, 0.02);
    suave(this.saida.gain, ganhoVolume(p.volume), this.ctx, 0.02);
    suave(this.mwah.gain, p.fretless ? 5 : 0, this.ctx, 0.02);
  }

  tocar(n: NotaBaixo, tempo: number, durSeg: number) {
    this.no.port.postMessage({ tipo: 'nota', ev: eventoDe(n, tempo, durSeg, this.params) });
  }

  parar(tempo = this.ctx.currentTime) {
    this.no.port.postMessage({ tipo: 'parar', t: tempo });
  }

  dispose() {
    this.no.disconnect();
    this.ressonancia.dispose();
    this.tone.dispose();
    this.mwah.dispose();
    this.saida.dispose();
  }
}

/** nota → evento do sintetizador (o mesmo na escuta e no export) */
export function eventoDe(n: NotaBaixo, tempo: number, durSeg: number, p: Pick<ParamsBaixo, 'estilo' | 'cordas' | 'abafador' | 'fretless'>): EventoKS {
  return {
    t: tempo,
    corda: n.corda,
    casa: n.casa,
    midi: n.midi,
    vel: n.vel,
    dur: durSeg,
    estilo: p.estilo,
    cordas: p.cordas ?? 'aco',
    abafador: p.abafador ?? 0,
    fretless: !!p.fretless,
    articulacao: n.articulacao,
    slideDe: n.slideDe,
    semente: Math.floor(aleatorioEstavel(n.id, 9) * 2 ** 31) + 1,
  };
}
