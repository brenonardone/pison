import * as Tone from 'tone';

let pronto = false;

/** Cria (uma vez) o contexto de baixa latência e destrava o áudio. Chamar num gesto do usuário. */
export async function iniciarAudio(): Promise<void> {
  if (!pronto) {
    // ?sr=48000 força a taxa (diagnóstico: reproduzir a taxa de um celular)
    const sr = Number(new URLSearchParams(location.search).get('sr')) || 0;
    const raw = sr ? new AudioContext({ latencyHint: 'interactive', sampleRate: sr }) : undefined;
    Tone.setContext(raw ? new Tone.Context({ context: raw, lookAhead: 0.05 }) : new Tone.Context({ latencyHint: 'interactive', lookAhead: 0.05 }));
    pronto = true;
  }
  await Tone.start();
  await retomarContexto();
}

/**
 * Abrir o microfone, uma ligação ou o segundo plano podem suspender o áudio do celular
 * (no iPhone o estado fica "interrupted"): sem retomar, nada sai no alto-falante.
 */
export async function retomarContexto(): Promise<boolean> {
  const raw = Tone.getContext().rawContext as unknown as AudioContext;
  if (raw.state !== 'running') {
    try { await raw.resume(); } catch (e) { console.warn('não consegui retomar o áudio', e); }
  }
  return raw.state === 'running';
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
