/** Utilitários de DSP puros (sem Web Audio), usados no worker e nos testes. */

export interface Biquad { b0: number; b1: number; b2: number; a1: number; a2: number }

/** Notch (RBJ cookbook) */
export function notch(freq: number, q: number, sr: number): Biquad {
  const w = (2 * Math.PI * freq) / sr;
  const alpha = Math.sin(w) / (2 * q);
  const cos = Math.cos(w);
  const a0 = 1 + alpha;
  return { b0: 1 / a0, b1: (-2 * cos) / a0, b2: 1 / a0, a1: (-2 * cos) / a0, a2: (1 - alpha) / a0 };
}

export function passaAlta(freq: number, q: number, sr: number): Biquad {
  const w = (2 * Math.PI * freq) / sr;
  const alpha = Math.sin(w) / (2 * q);
  const cos = Math.cos(w);
  const a0 = 1 + alpha;
  return {
    b0: (1 + cos) / 2 / a0, b1: -(1 + cos) / a0, b2: (1 + cos) / 2 / a0,
    a1: (-2 * cos) / a0, a2: (1 - alpha) / a0,
  };
}

export function aplicarBiquad(x: Float32Array, f: Biquad, saida = new Float32Array(x.length)): Float32Array {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const x0 = x[i];
    const y0 = f.b0 * x0 + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
    saida[i] = y0;
    x2 = x1; x1 = x0; y2 = y1; y1 = y0;
  }
  return saida;
}

/** Frequências do clique do metrônomo (tempo forte e fraco). */
export const CLIQUE_FORTE_HZ = 2600;
export const CLIQUE_FRACO_HZ = 2000;

/** Remove o vazamento do metrônomo com notches nas frequências do clique. */
export function removerClique(x: Float32Array, sr: number): Float32Array {
  let y = x;
  for (const f of [CLIQUE_FORTE_HZ, CLIQUE_FRACO_HZ]) {
    if (f < sr / 2) {
      y = aplicarBiquad(y, notch(f, 3, sr));
      y = aplicarBiquad(y, notch(f, 3, sr));
    }
  }
  return y;
}

/** Decima por fator inteiro com FIR passa-baixa (sinc janelado). */
export function decimar(x: Float32Array, fator: number): Float32Array {
  if (fator <= 1) return x;
  const taps = 16 * fator + 1;
  const meio = (taps - 1) / 2;
  const corte = 0.45 / fator; // fração da taxa original
  const h = new Float32Array(taps);
  let soma = 0;
  for (let i = 0; i < taps; i++) {
    const n = i - meio;
    const sinc = n === 0 ? 2 * corte : Math.sin(2 * Math.PI * corte * n) / (Math.PI * n);
    const janela = 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (taps - 1));
    h[i] = sinc * janela;
    soma += h[i];
  }
  for (let i = 0; i < taps; i++) h[i] /= soma;
  const n = Math.floor(x.length / fator);
  const y = new Float32Array(n);
  for (let j = 0; j < n; j++) {
    const c = j * fator;
    let acc = 0;
    for (let k = 0; k < taps; k++) {
      const idx = c + k - meio;
      if (idx >= 0 && idx < x.length) acc += h[k] * x[idx];
    }
    y[j] = acc;
  }
  return y;
}

export function rms(x: Float32Array, inicio = 0, fim = x.length): number {
  let s = 0;
  for (let i = inicio; i < fim; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, fim - inicio));
}

export function mediana(v: number[]): number {
  if (!v.length) return NaN;
  const o = [...v].sort((a, b) => a - b);
  const m = o.length >> 1;
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}

/** passa-baixa FIR (sinc janelado) seguido de interpolação linear: qualquer taxa → `alvo` */
export function paraTaxa(x: Float32Array, sr: number, alvo: number): Float32Array {
  if (sr === alvo) return x.slice();
  const razao = sr / alvo;
  if (Number.isInteger(razao)) return decimar(x, razao);
  let y = x;
  if (razao > 1) {
    const taps = 49, meio = 24, corte = 0.45 / razao;
    const h = new Float32Array(taps);
    let soma = 0;
    for (let i = 0; i < taps; i++) {
      const n = i - meio;
      h[i] = (n === 0 ? 2 * corte : Math.sin(2 * Math.PI * corte * n) / (Math.PI * n)) * (0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (taps - 1)));
      soma += h[i];
    }
    y = new Float32Array(x.length);
    for (let j = 0; j < x.length; j++) {
      let acc = 0;
      for (let k = 0; k < taps; k++) { const idx = j + k - meio; if (idx >= 0 && idx < x.length) acc += h[k] * x[idx]; }
      y[j] = acc / soma;
    }
  }
  const n = Math.round((x.length * alvo) / sr);
  const z = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * razao, k = Math.floor(p), f = p - k;
    z[i] = (y[Math.min(y.length - 1, k)] ?? 0) * (1 - f) + (y[Math.min(y.length - 1, k + 1)] ?? 0) * f;
  }
  return z;
}
