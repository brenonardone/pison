/** Quantização com força, swing e humanização (determinística: mesmo resultado em tempo real e no export). */
import type { Grade } from '../tipos';

export const TAMANHO_GRADE: Record<Grade, number> = {
  '1/4': 1, '1/8': 0.5, '1/16': 0.25, '1/8t': 1 / 3, '1/16t': 1 / 6,
};

/** hash estável de string → [0,1) */
export function aleatorioEstavel(chave: string, sal = 0): number {
  let h = 2166136261 ^ sal;
  for (let i = 0; i < chave.length; i++) { h ^= chave.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** posição de grade com swing: os contratempos (índice ímpar) atrasam até 1/3 da grade */
export function posicaoGrade(indice: number, g: number, swing: number, tercina: boolean): number {
  const base = indice * g;
  return !tercina && indice % 2 !== 0 ? base + (swing * g) / 3 : base;
}

export interface OpcoesQuant { grade: Grade; forca: number; swing: number; humanizar: number }

export function quantizar<T extends { id: string; inicio: number; duracao: number; vel: number }>(notas: T[], o: OpcoesQuant): T[] {
  const g = TAMANHO_GRADE[o.grade];
  const tercina = o.grade.endsWith('t');
  const encaixa = (b: number) => {
    const i = Math.round(b / g);
    // considera os vizinhos (o swing pode deixar outro índice mais perto)
    let melhor = posicaoGrade(i, g, o.swing, tercina);
    for (const j of [i - 1, i + 1]) {
      const p = posicaoGrade(j, g, o.swing, tercina);
      if (Math.abs(p - b) < Math.abs(melhor - b)) melhor = p;
    }
    return melhor;
  };
  const res = notas.map((n) => {
    const ini = n.inicio + (encaixa(n.inicio) - n.inicio) * o.forca;
    const fimQ = n.inicio + n.duracao;
    let fim = fimQ + (encaixa(fimQ) - fimQ) * o.forca;
    if (fim - ini < g * 0.5 * o.forca + n.duracao * (1 - o.forca)) fim = ini + Math.max(g * 0.5, n.duracao * (1 - o.forca));
    let inicio = ini;
    let vel = n.vel;
    if (o.humanizar > 0) {
      inicio += (aleatorioEstavel(n.id, 1) - 0.5) * 0.06 * o.humanizar; // até ±0,03 batida
      vel = Math.min(1, Math.max(0.05, vel + (aleatorioEstavel(n.id, 2) - 0.5) * 0.16 * o.humanizar));
    }
    return { ...n, inicio, duracao: Math.max(0.05, fim - ini), vel };
  });
  // após encaixar, garante que nada se sobrepõe
  res.sort((a, b) => a.inicio - b.inicio);
  for (let i = 0; i + 1 < res.length; i++) {
    const lim = res[i + 1].inicio - res[i].inicio;
    if (res[i].duracao > lim) res[i] = { ...res[i], duracao: Math.max(0.03, lim) };
  }
  return res;
}
