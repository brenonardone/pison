/**
 * Estimativa de latência de ida e volta (saída → ar → microfone → entrada):
 * correlaciona a gravação com o clique de teste perto de cada instante esperado.
 */
export function cliqueTeste(sr: number, freq = 1000, durSeg = 0.02): Float32Array {
  const n = Math.round(sr * durSeg);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const env = Math.sin((Math.PI * i) / n); // janela seno: pico de correlação limpo
    x[i] = env * Math.sin((2 * Math.PI * freq * i) / sr);
  }
  return x;
}

export interface ResultadoLatencia { latenciaSeg: number; desvioSeg: number; validos: number }

/**
 * @param gravacao sinal gravado
 * @param esperadosSeg instantes (s, relativos ao início da gravação) em que cada clique foi agendado
 * @param maxSeg maior latência procurada
 */
export function estimarLatencia(gravacao: Float32Array, sr: number, esperadosSeg: number[], maxSeg = 0.5, freq = 1000): ResultadoLatencia | null {
  const tpl = cliqueTeste(sr, freq);
  const envTpl = envelope(tpl);
  const env = envelope(gravacao);
  const atrasos: number[] = [];
  for (const t of esperadosSeg) {
    const ini = Math.max(0, Math.round(t * sr));
    const fim = Math.min(env.length - envTpl.length, Math.round((t + maxSeg) * sr));
    let melhor = -1, melhorV = 0;
    let energia = 0;
    for (let i = ini; i < fim; i += 2) {
      let s = 0;
      for (let k = 0; k < envTpl.length; k += 2) s += env[i + k] * envTpl[k];
      if (s > melhorV) { melhorV = s; melhor = i; }
      energia += env[i];
    }
    const media = energia / Math.max(1, (fim - ini) / 2);
    // pico precisa se destacar do ruído de fundo
    if (melhor >= 0 && melhorV > media * envTpl.length * 0.5 * 4) atrasos.push((melhor - ini) / sr);
  }
  if (atrasos.length < Math.ceil(esperadosSeg.length / 2)) return null;
  atrasos.sort((a, b) => a - b);
  const med = atrasos[atrasos.length >> 1];
  const desvio = Math.sqrt(atrasos.reduce((s, a) => s + (a - med) ** 2, 0) / atrasos.length);
  return { latenciaSeg: med, desvioSeg: desvio, validos: atrasos.length };
}

/** envelope (retificação + média móvel de 1 ms) — robusto a fase e reverberação */
function envelope(x: Float32Array): Float32Array {
  const y = new Float32Array(x.length);
  const n = 48;
  let s = 0;
  for (let i = 0; i < x.length; i++) {
    s += Math.abs(x[i]);
    if (i >= n) s -= Math.abs(x[i - n]);
    y[i] = s / n;
  }
  return y;
}
