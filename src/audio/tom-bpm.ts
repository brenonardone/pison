/** Detecção de tom (Krumhansl-Schmuckler) e de BPM (autocorrelação dos ataques). */
import type { Tom } from '../tipos';
import { NOMES } from '../util/notas';

const MAIOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MENOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function correlacao(a: number[], b: number[]) {
  const ma = a.reduce((s, v) => s + v, 0) / a.length;
  const mb = b.reduce((s, v) => s + v, 0) / b.length;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

export function detectarTom(notas: { midi: number; duracao: number }[]): Tom | undefined {
  if (notas.length < 3) return undefined;
  const hist = new Array(12).fill(0);
  for (const n of notas) hist[((Math.round(n.midi) % 12) + 12) % 12] += Math.max(0.1, n.duracao);
  let melhor: Tom = { tonica: 0, modo: 'maior', confianca: -1 };
  for (let t = 0; t < 12; t++) {
    for (const [modo, perfil] of [['maior', MAIOR], ['menor', MENOR]] as const) {
      const rot = perfil.map((_, i) => perfil[(i - t + 12) % 12]);
      const c = correlacao(hist, rot);
      if (c > melhor.confianca) melhor = { tonica: t, modo, confianca: c };
    }
  }
  return melhor;
}

export const nomeTom = (t: Tom) => `${NOMES[t.tonica]} ${t.modo}`;

/**
 * Estima o BPM pelos ataques (s). Retorna também a fase: o tempo (s) da batida
 * da grade mais próxima do primeiro ataque — usado como batida 0.
 */
export function detectarBpm(ataques: { t: number; peso: number }[], min = 60, max = 180): { bpm: number; fase: number; confianca: number } | undefined {
  if (ataques.length < 4) return undefined;
  const res = 0.01;
  const t0 = ataques[0].t;
  const n = Math.ceil((ataques[ataques.length - 1].t - t0) / res) + 50;
  const env = new Float32Array(n);
  for (const a of ataques) {
    const c = Math.round((a.t - t0) / res);
    for (let k = -3; k <= 3; k++) {
      const i = c + k;
      if (i >= 0 && i < n) env[i] += a.peso * Math.exp(-(k * k) / 4);
    }
  }
  let melhor = { bpm: 0, score: -Infinity };
  for (let bpm = min; bpm <= max; bpm += 0.5) {
    const lag = 60 / bpm / res;
    // soma das autocorrelações em 1, 2 e 4 batidas (interpolação linear)
    let s = 0;
    for (const mult of [1, 2, 4]) {
      const L = lag * mult;
      const l0 = Math.floor(L), fr = L - l0;
      let ac = 0;
      for (let i = 0; i + l0 + 1 < n; i++) ac += env[i] * (env[i + l0] * (1 - fr) + env[i + l0 + 1] * fr);
      s += ac / mult;
    }
    // preferência leve por andamentos em torno de 100 BPM
    const prior = Math.exp(-0.5 * (Math.log2(bpm / 100) / 0.8) ** 2);
    const score = s * prior;
    if (score > melhor.score) melhor = { bpm, score };
  }
  const periodo = 60 / melhor.bpm;
  // fase: desloca a grade para maximizar ataques próximos das batidas
  let melhorFase = 0, melhorF = -Infinity;
  for (let f = 0; f < periodo; f += 0.005) {
    let sc = 0;
    ataques.forEach((a, i) => {
      const d = ((a.t - t0 - f) / periodo) % 1;
      const dist = Math.min(Math.abs(d), 1 - Math.abs(d)) * periodo;
      // o primeiro ataque pesa mais: em geral a linha começa no tempo 1
      sc += a.peso * (i === 0 ? 2 : 1) * Math.exp(-(dist * dist) / (2 * 0.03 * 0.03));
    });
    if (sc > melhorF) { melhorF = sc; melhorFase = f; }
  }
  const k = Math.round(-melhorFase / periodo);
  const fase = t0 + melhorFase + k * periodo;
  return { bpm: Math.round(melhor.bpm), fase, confianca: melhorF / ataques.reduce((s, a) => s + a.peso, 0) };
}
