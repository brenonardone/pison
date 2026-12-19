/** Escolha do motor do baixo: samples reais se houver, senão o sintetizador. */
import * as Tone from 'tone';
import type { BassEngine } from './engine';
import { MotorKarplus, eventoDe } from './karplus';
import { carregarBanco, MotorSampler } from './sampler';
import { MotorNativo } from './nativo';
import { registrar } from '../audio/diagnostico';
import type { NotaBaixo, ParamsBaixo } from '../tipos';

export type PreferenciaMotor = 'auto' | 'karplus' | 'sampler';
export type TipoMotor = 'karplus' | 'sampler';

/** tipo efetivo: 'sampler' só se houver samples carregáveis */
export async function resolverMotor(pref: PreferenciaMotor): Promise<TipoMotor> {
  if (pref === 'karplus') return 'karplus';
  return (await carregarBanco()) ? 'sampler' : 'karplus';
}

/** nota já posicionada no tempo (export offline) */
export interface NotaNoTempo { n: NotaBaixo; t: number; dur: number }

export async function criarMotor(tipo: TipoMotor, ctx: Tone.BaseContext = Tone.getContext(), offline?: { notas: NotaNoTempo[]; params: ParamsBaixo }): Promise<BassEngine> {
  if (tipo === 'sampler') {
    const banco = await carregarBanco();
    if (banco) {
      const m = new MotorSampler(ctx, banco);
      return m;
    }
  }
  if (modoSeguro || !temWorklet(ctx)) return new MotorNativo(ctx);
  try {
    return await MotorKarplus.criar(ctx, offline?.notas.map((x) => eventoDe(x.n, x.t, x.dur, offline.params)));
  } catch (e) {
    registrar('erro', `sintetizador não carregou: ${String((e as Error)?.message ?? e)} → motor de reserva`);
    return new MotorNativo(ctx);
  }
}

/** motor de reserva (nós nativos) no lugar do sintetizador por modelagem física */
let modoSeguro = false;
export const definirModoSeguro = (on: boolean) => { modoSeguro = on; };
export const emModoSeguro = () => modoSeguro;

export function temWorklet(ctx: Tone.BaseContext = Tone.getContext()): boolean {
  const raw = ctx.rawContext as unknown as { audioWorklet?: unknown };
  return !!raw && 'audioWorklet' in raw && !!raw.audioWorklet;
}
