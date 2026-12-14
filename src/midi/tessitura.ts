/** Tessitura do Jazz Bass: 4 cordas E1 A1 D2 G2, 20 casas. */
export const AFINACAO = [28, 33, 38, 43]; // E1 A1 D2 G2
export const CASAS = 20;
export const NOMES_CORDAS = ['E', 'A', 'D', 'G'];
export const MIDI_MIN = AFINACAO[0];
export const MIDI_MAX = AFINACAO[3] + CASAS; // D#4 (63)
/** centro "confortável" para uma linha de baixo (Lá1–Mi2) */
const CENTRO = 38;

/** Escolhe o deslocamento em oitavas que melhor encaixa a linha no baixo. */
export function oitavaAutomatica(midis: number[]): number {
  if (!midis.length) return 0;
  let melhor = 0, melhorCusto = Infinity;
  const ord = [...midis].sort((a, b) => a - b);
  const mediana = ord[ord.length >> 1];
  for (let k = -4; k <= 2; k++) {
    let fora = 0;
    for (const m of midis) {
      const x = m + 12 * k;
      if (x < MIDI_MIN) fora += MIDI_MIN - x;
      else if (x > MIDI_MAX) fora += x - MIDI_MAX;
    }
    const custo = fora * 10 + Math.abs(mediana + 12 * k - CENTRO);
    if (custo < melhorCusto) { melhorCusto = custo; melhor = k; }
  }
  return melhor;
}

/** Leva uma nota para dentro da faixa, movendo de oitava. */
export function dentroDaFaixa(midi: number): number {
  let m = midi;
  while (m < MIDI_MIN) m += 12;
  while (m > MIDI_MAX) m -= 12;
  return m;
}
