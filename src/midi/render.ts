/**
 * Pipeline de render: notas cruas da voz → notas de baixo prontas para tocar.
 * Função pura e barata: roda a cada ajuste (até com o loop tocando) e no export.
 *
 * afinação/escala → tessitura → monofonia → articulações → quantização → velocity → corda/casa
 */
import type { AjustesLinha, Forcar, NotaBaixo, NotaCrua, Tom } from '../tipos';
import { classesDaEscala, desvioGeral, encaixar } from './afinacao-escala';
import { dentroDaFaixa, oitavaAutomatica } from './tessitura';
import { monofonizar } from './monofonia';
import { detectarArticulacoes } from './articulacoes';
import { quantizar } from './quantizacao';
import { velocity } from './velocity';
import { atribuirCordas } from './atribuicao-corda';

export const AJUSTES_LINHA_PADRAO: AjustesLinha = {
  corrigirAfinacao: true,
  ajustarEscala: false,
  oitava: 'auto',
  notaMinima: 0.08,
  juntar: 0.06,
  grade: '1/16',
  forca: 0.8,
  swing: 0,
  humanizar: 0.2,
  articulacoes: true,
  dinamica: 0.7,
};

export interface ContextoRender { tom?: Tom; forcar?: Forcar }

export function renderizarLinha(cruas: NotaCrua[], aj: AjustesLinha, ctx: ContextoRender = {}): NotaBaixo[] {
  if (!cruas.length) return [];
  // 1. afinação geral e escala
  const desvio = aj.corrigirAfinacao ? desvioGeral(cruas) : 0;
  const escala = aj.ajustarEscala && ctx.tom ? classesDaEscala(ctx.tom) : undefined;
  const afinadas = cruas.map((n) => ({ ...n, midi: encaixar(n.midi - desvio, escala) }));
  // 2. tessitura
  const k = aj.oitava === 'auto' ? oitavaAutomatica(afinadas.map((n) => n.midi)) : aj.oitava;
  const noBaixo = afinadas.map((n) => ({ ...n, midi: dentroDaFaixa(n.midi + 12 * k) }));
  const alturaCrua = new Map(cruas.map((n) => [n.id, n.midi - desvio]));
  // 3. monofonia
  const mono = monofonizar(noBaixo, aj.notaMinima, aj.juntar);
  // 4. articulações (tempo real, antes de quantizar)
  const art = aj.articulacoes
    ? detectarArticulacoes(mono, alturaCrua)
    : mono.map((n) => ({ ...n, articulacao: 'normal' as const, slideDe: undefined }));
  // 5. quantização
  const q = quantizar(art, aj);
  // 6. velocity
  const comVel = q.map((n) => ({ ...n, vel: n.articulacao === 'ghost' ? Math.min(0.35, n.vel) : velocity(n.vel, aj.dinamica) }));
  // 7. corda/casa
  const pos = atribuirCordas(comVel.map((n) => ({ midi: n.midi, articulacao: n.articulacao, forcada: ctx.forcar?.[n.id] })));
  return comVel.map((n, i) => ({
    id: `b-${n.id}`,
    origem: n.id,
    inicio: n.inicio,
    duracao: n.duracao,
    midi: n.midi,
    vel: n.vel,
    corda: pos[i].corda,
    casa: pos[i].casa,
    articulacao: n.articulacao,
    slideDe: n.slideDe,
  }));
}
