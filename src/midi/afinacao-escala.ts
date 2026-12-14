/** Correção de afinação geral e ajuste à escala do tom. */
import type { Tom } from '../tipos';

const MAIOR = [0, 2, 4, 5, 7, 9, 11];
const MENOR = [0, 2, 3, 5, 7, 8, 10];

/** Desvio geral da voz (semitons, -0.5..0.5): mediana circular ponderada pela duração. */
export function desvioGeral(notas: { midi: number; duracao: number }[]): number {
  if (!notas.length) return 0;
  // média circular (um desvio de +0.49 e -0.49 estão perto um do outro)
  let s = 0, c = 0;
  for (const n of notas) {
    const ang = 2 * Math.PI * (n.midi - Math.round(n.midi));
    const p = Math.max(0.05, n.duracao);
    s += p * Math.sin(ang); c += p * Math.cos(ang);
  }
  return Math.atan2(s, c) / (2 * Math.PI);
}

export function classesDaEscala(tom: Tom): Set<number> {
  return new Set((tom.modo === 'maior' ? MAIOR : MENOR).map((g) => (g + tom.tonica) % 12));
}

/** Arredonda para o semitom; com escala, vai para o grau mais próximo da escala. */
export function encaixar(midi: number, escala?: Set<number>): number {
  const r = Math.round(midi);
  if (!escala || escala.has(((r % 12) + 12) % 12)) return r;
  // fora da escala: escolhe o vizinho da escala mais perto da altura cantada
  const cima = r + 1, baixo = r - 1;
  const okC = escala.has(((cima % 12) + 12) % 12);
  const okB = escala.has(((baixo % 12) + 12) % 12);
  if (okC && okB) return midi >= r ? cima : baixo;
  return okC ? cima : okB ? baixo : r;
}
