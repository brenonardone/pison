/**
 * Conversão da saída do basic-pitch (polifônica, em segundos) para os segmentos
 * monofônicos que o resto do pipeline usa (os mesmos do YIN).
 */
import type { NotaSeg } from './detect';

export const SR_BASIC_PITCH = 22050;
/** um quadro do modelo = 256 amostras a 22050 Hz */
export const QUADRO_SEG = 256 / SR_BASIC_PITCH;

export interface NotaBP { startTimeSeconds: number; durationSeconds: number; pitchMidi: number; amplitude: number; pitchBends?: number[] }

/**
 * Voz = uma nota por vez: em sobreposições fica a nota "mais forte" (amplitude × duração),
 * e a anterior é cortada no início da seguinte. Notas muito curtas são descartadas.
 */
export function bpParaSegmentos(notas: NotaBP[], o: { minDurSeg?: number; minAmp?: number } = {}): NotaSeg[] {
  const minDur = o.minDurSeg ?? 0.05, minAmp = o.minAmp ?? 0.12;
  const peso = (n: NotaBP) => n.amplitude * Math.sqrt(n.durationSeconds);
  const ordem = notas
    .filter((n) => n.durationSeconds >= minDur && n.amplitude >= minAmp)
    .sort((a, b) => a.startTimeSeconds - b.startTimeSeconds || peso(b) - peso(a));
  const escolhidas: NotaBP[] = [];
  for (const n of ordem) {
    const ult = escolhidas[escolhidas.length - 1];
    const fimUlt = ult ? ult.startTimeSeconds + ult.durationSeconds : -Infinity;
    if (!ult || n.startTimeSeconds >= fimUlt - 0.02) { escolhidas.push(n); continue; }
    // sobreposição: harmônico/oitava fantasma começando junto → fica o mais forte
    if (n.startTimeSeconds - ult.startTimeSeconds < 0.06) {
      if (peso(n) > peso(ult)) escolhidas[escolhidas.length - 1] = n;
      continue;
    }
    // nota nova começa no meio da anterior: corta a anterior
    if (peso(n) >= peso(ult) * 0.5) {
      escolhidas[escolhidas.length - 1] = { ...ult, durationSeconds: n.startTimeSeconds - ult.startTimeSeconds };
      escolhidas.push(n);
    }
  }
  const ampMax = Math.max(1e-6, ...escolhidas.map((n) => n.amplitude));
  return escolhidas
    .filter((n) => n.durationSeconds >= minDur)
    .map((n) => {
      // bends do modelo: 3 bins por semitom
      const contorno = (n.pitchBends ?? []).map((b) => Math.round((n.pitchMidi + b / 3) * 100) / 100);
      const fino = contorno.length ? mediaCentral(contorno) : n.pitchMidi;
      return {
        inicioSeg: n.startTimeSeconds,
        fimSeg: n.startTimeSeconds + n.durationSeconds,
        midi: Math.abs(fino - n.pitchMidi) < 0.5 ? fino : n.pitchMidi,
        vel: Math.min(1, n.amplitude / ampMax),
        contorno: contorno.length ? contorno : [n.pitchMidi],
      };
    });
}

/** média do miolo (descarta 20% de cada ponta: ataque e soltura) */
function mediaCentral(v: number[]): number {
  const a = Math.floor(v.length * 0.2), b = Math.max(a + 1, Math.ceil(v.length * 0.8));
  const m = v.slice(a, b);
  return m.reduce((s, x) => s + x, 0) / m.length;
}

/** sinal de autoteste: voz sintética (harmônicos + vibrato) com duas notas conhecidas */
export function sinalAutoteste(notas = [52, 57], durSeg = 0.6, sr = SR_BASIC_PITCH): Float32Array {
  const n = Math.round(durSeg * sr);
  const x = new Float32Array(n * notas.length + Math.round(0.3 * sr));
  notas.forEach((m, k) => {
    const f0 = 440 * Math.pow(2, (m - 69) / 12);
    let fase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const f = f0 * (1 + 0.004 * Math.sin(2 * Math.PI * 5.5 * t));
      fase += (2 * Math.PI * f) / sr;
      const env = Math.min(1, i / (0.02 * sr), (n - i) / (0.03 * sr));
      let s = 0;
      for (let h = 1; h <= 6; h++) s += Math.sin(h * fase) / (h * h * 0.6 + 0.4);
      x[k * n + i] = 0.35 * env * s;
    }
  });
  return x;
}

/** o autoteste passa se as notas esperadas aparecem, na ordem, com ±1 semitom */
export function autotesteOk(segs: NotaSeg[], esperadas = [52, 57]): boolean {
  const alturas = segs.filter((s) => s.fimSeg - s.inicioSeg > 0.2).map((s) => Math.round(s.midi));
  let j = 0;
  for (const a of alturas) if (j < esperadas.length && Math.abs(a - esperadas[j]) <= 1) j++;
  return j === esperadas.length;
}
