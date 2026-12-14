export const NOMES = ['Dó', 'Dó#', 'Ré', 'Ré#', 'Mi', 'Fá', 'Fá#', 'Sol', 'Sol#', 'Lá', 'Lá#', 'Si'];
export const NOMES_EN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const freqParaMidi = (f: number) => 69 + 12 * Math.log2(f / 440);
export const midiParaFreq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** "Mi1", "Lá2"… (oitava científica: C4 = Dó central) */
export function nomeNota(midi: number, en = false): string {
  const r = Math.round(midi);
  const nome = (en ? NOMES_EN : NOMES)[((r % 12) + 12) % 12];
  return `${nome}${Math.floor(r / 12) - 1}`;
}

/** desvio em cents em relação ao semitom mais próximo */
export const cents = (midi: number) => Math.round((midi - Math.round(midi)) * 100);

let contador = 0;
export const novoId = () =>
  Date.now().toString(36) + (contador++).toString(36) + Math.random().toString(36).slice(2, 6);
