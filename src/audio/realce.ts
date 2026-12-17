/**
 * Realce para o alto-falante do celular (só na escuta, nunca no export).
 *
 * O alto-falante de um celular quase não reproduz nada abaixo de ~150–200 Hz, e as notas
 * do baixo moram entre 41 e 100 Hz: sem fone, o baixo "some" e só a voz aparece.
 * Este estágio faz o que os "bass enhancers" fazem: separa o grave, gera os harmônicos
 * dele (2ª, 3ª, 4ª…) por distorção, e soma esses harmônicos na faixa que o alto-falante
 * toca. O ouvido reconstrói a fundamental a partir deles (fundamental ausente), então a
 * nota certa é percebida mesmo sem o grave real.
 */
import * as Tone from 'tone';

/** curva do gerador de harmônicos: retificação (pares) + saturação suave (ímpares) */
export function curvaHarmonicos(n = 2048): Float32Array<ArrayBuffer> {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = 0.6 * Math.abs(x) + 0.7 * Math.tanh(3 * x);
  }
  return c;
}

export class RealceAltoFalante {
  readonly entrada: Tone.Gain;
  readonly saida: Tone.Gain;
  private direto: Tone.Gain;
  private realcado: Tone.Gain;
  private nos: Tone.ToneAudioNode[] = [];
  ligado = false;

  constructor(ctx: Tone.BaseContext = Tone.getContext()) {
    const n = <T extends Tone.ToneAudioNode>(x: T) => { this.nos.push(x); return x; };
    this.entrada = n(new Tone.Gain({ context: ctx }));
    this.saida = n(new Tone.Gain({ context: ctx }));
    this.direto = n(new Tone.Gain({ context: ctx, gain: 1 }));
    this.realcado = n(new Tone.Gain({ context: ctx, gain: 0 }));
    this.entrada.chain(this.direto, this.saida);

    // caminho realçado: o original (sem o subgrave que o alto-falante não toca) + harmônicos
    const semSub = n(new Tone.Filter({ context: ctx, type: 'highpass', frequency: 90, Q: 0.7 }));
    const presenca = n(new Tone.Filter({ context: ctx, type: 'peaking', frequency: 900, Q: 0.9, gain: 4 }));
    const soma = n(new Tone.Gain({ context: ctx, gain: 1 }));
    this.entrada.chain(semSub, presenca, soma);
    const grave = n(new Tone.Filter({ context: ctx, type: 'lowpass', frequency: 160, Q: 0.7, rolloff: -24 }));
    const pre = n(new Tone.Gain({ context: ctx, gain: 3 }));
    const harm = n(new Tone.WaveShaper({ context: ctx }));
    harm.curve = curvaHarmonicos();
    harm.oversample = '2x';
    const faixa1 = n(new Tone.Filter({ context: ctx, type: 'highpass', frequency: 140, Q: 0.7, rolloff: -24 }));
    const faixa2 = n(new Tone.Filter({ context: ctx, type: 'lowpass', frequency: 900, Q: 0.7 }));
    const nivel = n(new Tone.Gain({ context: ctx, gain: 0.55 }));
    this.entrada.chain(grave, pre, harm, faixa1, faixa2, nivel, soma);
    // segura o pico depois da soma
    const lim = n(new Tone.Compressor({ context: ctx, threshold: -8, ratio: 12, attack: 0.002, release: 0.1, knee: 3 }));
    soma.chain(lim, this.realcado, this.saida);
  }

  definir(on: boolean) {
    this.ligado = on;
    const t = this.direto.context.currentTime;
    this.direto.gain.setTargetAtTime(on ? 0 : 1, t, 0.02);
    this.realcado.gain.setTargetAtTime(on ? 1 : 0, t, 0.02);
  }

  dispose() { this.nos.forEach((x) => x.dispose()); }
}

/** celular/tablet (tela de toque): o realce começa ligado */
export const pareceCelular = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
