/**
 * Camadas e tomadas (Mix): cada camada escolhe, compasso a compasso, de qual tomada vêm
 * as notas; depois entram as edições do piano roll e a atribuição de corda/casa.
 */
import type { Camada, NotaBaixo, Perfil, Projeto, Tomada } from '../tipos';
import { AJUSTES_LINHA_PADRAO, finalizarLinha, prepararLinha, type NotaPre } from './render';
import { aplicarEdicoes } from './edicao';
import { interpretar, type Interpretacao } from './interprete';

export const MAX_TOMADAS = 5;
export const MAX_CAMADAS = 4;

export function camadaNova(id: string, nome: string, tomadas: string[] = []): Camada {
  return { id, nome, tomadas, escolhas: {}, volume: 0.8, mudo: false, solo: false, travada: false, voz: true, volumeVoz: 0.8, edicoes: {}, criadas: [] };
}

/** garante camadas válidas (projetos antigos: uma camada com as últimas 5 tomadas) */
export function normalizarCamadas(p: Projeto): Camada[] {
  const ids = new Set(p.tomadas.map((t) => t.id));
  if (!p.camadas?.length) return [camadaNova('camada-1', 'Baixo 1', p.tomadas.slice(-MAX_TOMADAS).map((t) => t.id))];
  return p.camadas.map((c) => ({
    ...camadaNova(c.id, c.nome),
    ...c,
    tomadas: c.tomadas.filter((t) => ids.has(t)).slice(-MAX_TOMADAS),
    edicoes: c.edicoes ?? {},
    criadas: c.criadas ?? [],
    escolhas: Object.fromEntries(Object.entries(c.escolhas ?? {}).filter(([, t]) => ids.has(t))),
  }));
}

export function camadaAtivaDe(p: Projeto): Camada {
  const cs = normalizarCamadas(p);
  return cs.find((c) => c.id === p.camadaAtiva) ?? cs[0];
}

/** quais camadas soam (mudo/solo) */
export function audiveis(camadas: Camada[]): Set<string> {
  const comSolo = camadas.some((c) => c.solo);
  return new Set(camadas.filter((c) => !c.mudo && (!comSolo || c.solo)).map((c) => c.id));
}

/** tomada usada no compasso (sem escolha: a mais recente) */
export function tomadaDoCompasso(c: Camada, compasso: number): string | undefined {
  return c.escolhas[Math.max(0, compasso)] ?? c.tomadas[c.tomadas.length - 1];
}

export const tomadaPorId = (p: Projeto, id?: string): Tomada | undefined => p.tomadas.find((t) => t.id === id);

/** a tomada mais recente da camada ativa (lista de notas cruas na tela Gravar) */
export function ultimaTomada(p: Projeto): Tomada | undefined {
  const c = camadaAtivaDe(p);
  return tomadaPorId(p, c.tomadas[c.tomadas.length - 1]);
}

/** composição por compasso: notas preparadas de cada tomada, filtradas pelo compasso escolhido */
export function comporCamada(c: Camada, preparadas: Map<string, NotaPre[]>, porCompasso: number): NotaPre[] {
  const res: NotaPre[] = [];
  for (const tid of c.tomadas) {
    for (const n of preparadas.get(tid) ?? []) {
      if (tomadaDoCompasso(c, Math.floor(n.inicio / porCompasso)) === tid) res.push(n);
    }
  }
  return res.sort((a, b) => a.inicio - b.inicio);
}

/** linha final de uma camada: tomadas → composição → edições → corda/casa */
export function linhaDaCamada(p: Projeto, c: Camada): NotaBaixo[] {
  return finalizarLinha(interpretarCamada(p, c).notas);
}

/** dica de estilo para a dedução: o preset escolhido ou o estilo de toque */
export function dicaDoProjeto(p: Projeto): Perfil | undefined {
  const doPreset = p.preset ? PERFIL_DO_PRESET[p.preset] : undefined;
  if (doPreset) return doPreset;
  const e = p.baixo?.estilo;
  return e === 'slap' ? 'funk' : e === 'palheta' ? 'rock' : undefined;
}

/** perfil sugerido por cada preset (preenchido por pedais/presets) */
export const PERFIL_DO_PRESET: Record<string, Perfil> = {};

/** tomadas → composição → edições → intérprete → edições nas notas do intérprete */
export function interpretarCamada(p: Projeto, c: Camada, prep?: Map<string, NotaPre[]>): Interpretacao {
  const aj = { ...AJUSTES_LINHA_PADRAO, ...p.linha };
  if (!prep) {
    prep = new Map();
    for (const tid of c.tomadas) {
      const t = tomadaPorId(p, tid);
      if (t) prep.set(tid, prepararLinha(t.notas, aj, { tom: p.tom }));
    }
  }
  const editadas = aplicarEdicoes(comporCamada(c, prep, p.compassoBatidas), c);
  const r = interpretar(editadas, {
    criatividade: aj.interprete ?? 0, perfil: aj.perfil, semente: aj.semente,
    porCompasso: p.compassoBatidas, bpm: p.bpm, tom: p.tom, dica: dicaDoProjeto(p),
  });
  // notas do intérprete também aceitam edição (apagar, mover, trocar corda…)
  const notas: NotaPre[] = [];
  for (const n of r.notas) {
    const e = n.sugerida ? c.edicoes[n.id] : undefined;
    if (!e) { notas.push(n); continue; }
    if (e.apagada) continue;
    notas.push({ ...n, inicio: e.inicio ?? n.inicio, duracao: e.duracao ?? n.duracao, midi: e.midi ?? n.midi, vel: e.vel ?? n.vel, articulacao: e.articulacao ?? n.articulacao, corda: e.corda ?? n.corda, editada: true });
  }
  return { ...r, notas };
}

/** número de compassos ocupados pelas tomadas da camada */
export function compassosDaCamada(p: Projeto, c: Camada): number {
  let fim = 0;
  for (const tid of c.tomadas) {
    for (const n of tomadaPorId(p, tid)?.notas ?? []) fim = Math.max(fim, n.inicio + n.duracao);
  }
  for (const n of c.criadas) fim = Math.max(fim, n.inicio + n.duracao);
  return Math.max(1, Math.ceil(fim / p.compassoBatidas - 1e-6));
}

/** linha final da camada ativa (tela Linha) */
export function linhaDoProjeto(p: Projeto): NotaBaixo[] {
  return linhaDaCamada(p, camadaAtivaDe(p));
}

/** linhas de todas as camadas */
export function linhasDoProjeto(p: Projeto): { camada: Camada; notas: NotaBaixo[] }[] {
  return normalizarCamadas(p).map((camada) => ({ camada, notas: linhaDaCamada(p, camada) }));
}

/** trechos contínuos de compassos com a mesma tomada */
export function planoDeVoz(p: Projeto, c: Camada): { tomadaId: string; de: number; ate: number }[] {
  const n = compassosDaCamada(p, c);
  const r: { tomadaId: string; de: number; ate: number }[] = [];
  for (let k = 0; k < n; k++) {
    const t = tomadaDoCompasso(c, k);
    if (!t) continue;
    const ult = r[r.length - 1];
    if (ult && ult.tomadaId === t && ult.ate === k) ult.ate = k + 1;
    else r.push({ tomadaId: t, de: k, ate: k + 1 });
  }
  return r;
}

