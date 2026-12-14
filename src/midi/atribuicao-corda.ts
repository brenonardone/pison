/**
 * Atribuição de corda/casa por programação dinâmica (Viterbi): escolhe a sequência de
 * posições com menor custo total, onde o custo é o salto de mão + preferências
 * (casas baixas, cordas graves para notas graves, mesma corda em slide/ligado).
 */
import type { Articulacao, Posicao } from '../tipos';
import { AFINACAO, CASAS } from './tessitura';

export function posicoesPossiveis(midi: number): Posicao[] {
  const r: Posicao[] = [];
  AFINACAO.forEach((solta, corda) => {
    const casa = midi - solta;
    if (casa >= 0 && casa <= CASAS) r.push({ corda, casa });
  });
  return r;
}

function custoNota(p: Posicao): number {
  let c = 0.08 * p.casa;               // prefere a região baixa do braço
  if (p.casa > 12) c += 0.25 * (p.casa - 12);
  c += 0.05 * p.corda;                  // empate: corda mais grave (mais "gorda")
  return c;
}

/** casa onde está a mão (corda solta não move a mão) */
const mao = (p: Posicao, anterior: number) => (p.casa === 0 ? anterior : p.casa);

function custoTransicao(a: Posicao, b: Posicao, maoA: number, art: Articulacao): number {
  const maoB = mao(b, maoA);
  const salto = Math.abs(maoB - maoA);
  // mão cobre ~4 casas sem mudar de posição
  let c = salto <= 3 ? salto * 0.15 : 0.45 + (salto - 3) * 0.6;
  c += Math.abs(a.corda - b.corda) * 0.1;
  if ((art === 'slide' || art === 'ligado') && a.corda !== b.corda) c += 3;
  return c;
}

export function atribuirCordas(notas: { midi: number; articulacao: Articulacao; forcada?: Posicao }[]): Posicao[] {
  if (!notas.length) return [];
  const cands = notas.map((n) => {
    if (n.forcada) {
      const f = n.forcada;
      if (AFINACAO[f.corda] + f.casa === n.midi) return [f];
    }
    const p = posicoesPossiveis(n.midi);
    return p.length ? p : [{ corda: 0, casa: 0 }];
  });
  // custo[i][j], de onde veio, e posição da mão
  const custo: number[][] = [];
  const de: number[][] = [];
  const maos: number[][] = [];
  custo[0] = cands[0].map(custoNota);
  de[0] = cands[0].map(() => -1);
  maos[0] = cands[0].map((p) => (p.casa === 0 ? 3 : p.casa));
  for (let i = 1; i < notas.length; i++) {
    custo[i] = []; de[i] = []; maos[i] = [];
    cands[i].forEach((b, j) => {
      let melhor = Infinity, idx = 0;
      cands[i - 1].forEach((a, k) => {
        const c = custo[i - 1][k] + custoTransicao(a, b, maos[i - 1][k], notas[i].articulacao);
        if (c < melhor) { melhor = c; idx = k; }
      });
      custo[i][j] = melhor + custoNota(b);
      de[i][j] = idx;
      maos[i][j] = mao(b, maos[i - 1][idx]);
    });
  }
  const n = notas.length - 1;
  let j = custo[n].indexOf(Math.min(...custo[n]));
  const res: Posicao[] = new Array(notas.length);
  for (let i = n; i >= 0; i--) { res[i] = cands[i][j]; j = de[i][j]; }
  return res;
}
