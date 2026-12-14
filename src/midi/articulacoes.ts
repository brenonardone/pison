/**
 * Articulações detectadas da voz (antes da quantização, com o tempo real):
 *  - ghost: nota curta e fraca
 *  - slide: a voz desliza da nota anterior até esta
 *  - ligado: hammer-on/pull-off (nota colada, intervalo pequeno, sem deslize)
 *  - mute: staccato (curta, forte, seguida de silêncio)
 *  - longa: sustentada
 */
import type { Articulacao } from '../tipos';
import type { NotaLinha } from './monofonia';

export interface ComArticulacao { articulacao: Articulacao; slideDe?: number }

export const LIMITES = {
  ghostDur: 0.22,
  ghostVel: 0.38,
  colada: 0.1,        // vão (batidas) para considerar notas ligadas
  ligadoMax: 4,       // semitons
  muteDur: 0.4,
  longaDur: 2,
};

export function detectarArticulacoes<T extends NotaLinha & { midi: number }>(notas: T[], alturasCruas: Map<string, number>): (T & ComArticulacao)[] {
  return notas.map((n, i) => {
    const ant = notas[i - 1];
    const prox = notas[i + 1];
    const vaoAnt = ant ? n.inicio - (ant.inicio + ant.duracao) : Infinity;
    const vaoProx = prox ? prox.inicio - (n.inicio + n.duracao) : Infinity;

    if (n.duracao <= LIMITES.ghostDur && n.vel <= LIMITES.ghostVel) return { ...n, articulacao: 'ghost' as const };

    if (ant && vaoAnt <= LIMITES.colada && ant.midi !== n.midi) {
      const c = n.contorno;
      const intervalo = n.midi - ant.midi;
      // contorno começa perto da nota anterior e caminha até esta: slide
      if (c && c.length >= 4) {
        const crua = alturasCruas.get(n.id) ?? n.midi;
        const desloc = n.midi - crua; // transposição aplicada no pipeline
        const inicioC = c[0] + desloc;
        const meio = c[Math.min(c.length - 1, Math.floor(c.length * 0.3))] + desloc;
        const vemDeAntes = Math.abs(inicioC - ant.midi) < Math.abs(intervalo) * 0.6;
        const caminha = Math.abs(meio - inicioC) > 0.4 && Math.sign(meio - inicioC) === Math.sign(intervalo);
        if (vemDeAntes && caminha && Math.abs(intervalo) >= 2) return { ...n, articulacao: 'slide' as const, slideDe: ant.midi };
      }
      if (Math.abs(intervalo) <= LIMITES.ligadoMax) return { ...n, articulacao: 'ligado' as const };
    }

    if (n.duracao <= LIMITES.muteDur && n.vel > LIMITES.ghostVel && vaoProx >= n.duracao) return { ...n, articulacao: 'mute' as const };
    if (n.duracao >= LIMITES.longaDur) return { ...n, articulacao: 'longa' as const };
    return { ...n, articulacao: 'normal' as const };
  });
}
