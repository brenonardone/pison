/// AudioWorklet de captura: junta blocos de 128 em pacotes e marca cada pacote
/// com o tempo do relógio de áudio do primeiro sample.
export {};

declare const currentFrame: number;
declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
  constructor();
}
declare function registerProcessor(nome: string, ctor: unknown): void;

const PACOTE = 1024;

class GravadorPison extends AudioWorkletProcessor {
  private buf = new Float32Array(PACOTE);
  private n = 0;
  private t0 = 0;

  process(inputs: Float32Array[][]): boolean {
    const canais = inputs[0];
    if (!canais || !canais.length) return true;
    const ch = canais[0];
    if (this.n === 0) this.t0 = currentFrame / sampleRate;
    // mono: média dos canais, se houver mais de um
    for (let i = 0; i < ch.length; i++) {
      let s = ch[i];
      for (let c = 1; c < canais.length; c++) s += canais[c][i];
      this.buf[this.n++] = s / canais.length;
      if (this.n === PACOTE) {
        this.port.postMessage({ t: this.t0, dados: this.buf }, [this.buf.buffer]);
        this.buf = new Float32Array(PACOTE);
        this.n = 0;
        if (i + 1 < ch.length) this.t0 = (currentFrame + i + 1) / sampleRate;
      }
    }
    return true;
  }
}

registerProcessor('pison-gravador', GravadorPison);
