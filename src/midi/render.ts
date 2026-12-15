/**
 * Pipeline de render: notas cruas da voz → notas de baixo prontas para tocar.
 * Funções puras e baratas: rodam a cada ajuste (até com o loop tocando) e no export.
 *
 * preparar: afinação/escala → tessitura → monofonia → articulações → quantização → velocity
 * finalizar: monofonia final → corda/casa (Viterbi, respeitando cordas forçadas)
 *
 * Entre os dois entram a composição de tomadas e as edições do usuário (midi/composicao).
 */
import type { AjustesLinha, Articulacao, NotaBaixo, NotaCrua, Tom } from '../tipos';
import { classesDaEscala, desvioGeral, encaixar } from './afinacao-escala';
import { AFINACAO, CASAS, dentroDaFaixa, oitavaAutomatica } from './tessitura';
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
  interprete: 0.4,
  perfil: 'auto',
  semente: 1,
};

export interface ContextoRender { tom?: Tom }

/** nota já preparada (sem corda/casa). `id` = id da nota de origem (crua ou criada). */
export interface NotaPre {
  id: string;
  inicio: number;
  duracao: number;
  midi: number;
  vel: number;
  articulacao: Articulacao;
  slideDe?: number;
  /** corda forçada pelo usuário */
  corda?: number;
  editada?: boolean;
  criada?: boolean;
  /** nota acrescentada pelo intérprete */
  sugerida?: boolean;
  /** nota cantada que o intérprete variou (oitava, slide, antecipação) */
  variada?: boolean;
  /** por que o intérprete mexeu (aproximação, ghost, virada…) */
  motivo?: string;
}

export function prepararLinha(cruas: NotaCrua[], aj: AjustesLinha, ctx: ContextoRender = {}): NotaPre[] {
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
  return q.map((n) => ({
    id: n.id,
    inicio: n.inicio,
    duracao: n.duracao,
    midi: n.midi,
    vel: n.articulacao === 'ghost' ? Math.min(0.35, n.vel) : velocity(n.vel, aj.dinamica),
    articulacao: n.articulacao,
    slideDe: n.slideDe,
  }));
}

/** monofonia final + corda/casa. */
export function finalizarLinha(pre: NotaPre[]): NotaBaixo[] {
  const ord = [...pre].sort((a, b) => a.inicio - b.inicio);
  for (let i = 0; i + 1 < ord.length; i++) {
    const lim = ord[i + 1].inicio - ord[i].inicio;
    if (ord[i].duracao > lim) ord[i] = { ...ord[i], duracao: Math.max(0.03, lim) };
  }
  const pos = atribuirCordas(ord.map((n) => {
    let forcada;
    if (n.corda !== undefined) {
      const casa = n.midi - AFINACAO[n.corda];
      if (casa >= 0 && casa <= CASAS) forcada = { corda: n.corda, casa };
    }
    return { midi: n.midi, articulacao: n.articulacao, forcada };
  }));
  return ord.map((n, i) => ({
    id: `b-${n.id}`,
    origem: n.id,
    inicio: n.inicio,
    duracao: n.duracao,
    midi: n.midi,
    vel: n.vel,
    corda: pos[i].corda,
    casa: pos[i].casa,
    articulacao: n.articulacao,
    // slide sai sempre da nota anterior real (que pode ter sido editada); sem anterior, vem de baixo
    slideDe: n.articulacao === 'slide' ? (i > 0 ? ord[i - 1].midi : (n.slideDe ?? n.midi - 2)) : undefined,
    ...(n.editada ? { editada: true } : {}),
    ...(n.criada ? { criada: true } : {}),
    ...(n.sugerida ? { sugerida: true } : {}),
    ...(n.variada ? { variada: true } : {}),
    ...(n.motivo ? { motivo: n.motivo } : {}),
  }));
}

export function renderizarLinha(cruas: NotaCrua[], aj: AjustesLinha, ctx: ContextoRender = {}): NotaBaixo[] {
  return finalizarLinha(prepararLinha(cruas, aj, ctx));
}
