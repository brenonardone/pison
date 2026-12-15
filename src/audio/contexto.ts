import * as Tone from 'tone';

let pronto = false;

/** Cria (uma vez) o contexto de baixa latência e destrava o áudio. Chamar num gesto do usuário. */
export async function iniciarAudio(): Promise<void> {
  // iPhone: sem isto o áudio fica mudo com a chave de silêncio ligada
  if (sessao()?.type === 'auto') definirSessaoAudio('playback');
  if (!pronto) {
    Tone.setContext(new Tone.Context({ latencyHint: 'interactive', lookAhead: 0.05 }));
    pronto = true;
  }
  await Tone.start();
}

export const transporte = () => Tone.getTransport();
export const agora = () => Tone.getContext().currentTime;
export const ctxBruto = () => Tone.getContext().rawContext as unknown as AudioContext;

const modulos = new WeakMap<object, Map<string, Promise<void>>>();

/**
 * Carrega um módulo de AudioWorklet no contexto. (O Tone.Context guarda só UMA
 * promessa de módulo por contexto, então um segundo módulo nunca seria carregado.)
 */
export function adicionarModuloWorklet(ctx: Tone.BaseContext, url: string): Promise<void> {
  const raw = ctx.rawContext as unknown as { audioWorklet?: { addModule(u: string): Promise<void> } };
  if (!raw.audioWorklet) return Promise.reject(new Error('AudioWorklet indisponível'));
  let mapa = modulos.get(raw);
  if (!mapa) { mapa = new Map(); modulos.set(raw, mapa); }
  let p = mapa.get(url);
  if (!p) { p = raw.audioWorklet.addModule(url); mapa.set(url, p); }
  return p;
}

type SessaoAudio = { type: string };
const sessao = () => (navigator as unknown as { audioSession?: SessaoAudio }).audioSession;
/** tipo da sessão de áudio (Safari 16.4+); ignorado onde não existe */
export function definirSessaoAudio(tipo: 'playback' | 'play-and-record') {
  const s = sessao();
  if (s && s.type !== tipo) { try { s.type = tipo; } catch { /* sem suporte */ } }
}
