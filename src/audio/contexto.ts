import * as Tone from 'tone';

let pronto = false;

/** Cria (uma vez) o contexto de baixa latência e destrava o áudio. Chamar num gesto do usuário. */
export async function iniciarAudio(): Promise<void> {
  if (!pronto) {
    Tone.setContext(new Tone.Context({ latencyHint: 'interactive', lookAhead: 0.05 }));
    pronto = true;
  }
  await Tone.start();
}

export const transporte = () => Tone.getTransport();
export const agora = () => Tone.getContext().currentTime;
export const ctxBruto = () => Tone.getContext().rawContext as unknown as AudioContext;
