import { create } from 'zustand';
import type { AjustesLinha, ParamsBaixo, PedalEstado, Posicao, Projeto, Tomada } from '../tipos';
import { mover, normalizarCadeia } from '../pedais/definicoes';
import { PRESETS } from '../pedais/presets';
import { AJUSTES_LINHA_PADRAO } from '../midi/render';
import { PARAMS_BAIXO_PADRAO } from '../baixo/engine';
import { db } from '../db/dexie';
import { novoId } from '../util/notas';
import { detectarTom } from '../audio/tom-bpm';

export function projetoVazio(): Projeto {
  const agora = Date.now();
  return {
    id: novoId(),
    nome: `Linha ${new Date(agora).toLocaleDateString('pt-BR')} ${new Date(agora).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`,
    criadoEm: agora,
    atualizadoEm: agora,
    bpm: 100,
    compassoBatidas: 4,
    compassosLoop: 0,
    tomadas: [],
  };
}

export const linhaDe = (p: Projeto): AjustesLinha => ({ ...AJUSTES_LINHA_PADRAO, ...p.linha });
export const baixoDe = (p: Projeto): ParamsBaixo => ({ ...PARAMS_BAIXO_PADRAO, ...p.baixo });

interface EstadoProjeto {
  projeto: Projeto;
  definirLinha: (p: Partial<AjustesLinha>) => void;
  definirBaixo: (p: Partial<ParamsBaixo>) => void;
  forcarPosicao: (origem: string, pos: Posicao | null) => void;
  definirPedal: (id: string, p: Partial<Pick<PedalEstado, 'ligado' | 'params'>>) => void;
  moverPedal: (id: string, destino: number) => void;
  aplicarPreset: (nome: string) => void;
  atualizar: (p: Partial<Projeto>) => void;
  adicionarTomada: (t: Tomada) => void;
  atualizarTomada: (id: string, p: Partial<Tomada>) => void;
  /** reinterpreta o BPM detectado (½× / 2×) — só multiplica as batidas */
  escalarBpm: (fator: number) => void;
  novo: () => void;
  abrir: (id: string) => Promise<void>;
}

let timerSalvar: ReturnType<typeof setTimeout> | undefined;
const salvarDepois = (p: Projeto) => {
  clearTimeout(timerSalvar);
  timerSalvar = setTimeout(() => { db.projetos.put(p).catch(console.error); }, 300);
};
export const salvarAgora = (p: Projeto) => { clearTimeout(timerSalvar); return db.projetos.put(p); };

export const tomadaAtiva = (p: Projeto) => p.tomadas.find((t) => t.id === p.tomadaAtiva) ?? p.tomadas[p.tomadas.length - 1];

export const useProjeto = create<EstadoProjeto>((set, get) => {
  const mudar = (fn: (p: Projeto) => Projeto, persistir = true) => {
    const p = { ...fn(get().projeto), atualizadoEm: Date.now() };
    set({ projeto: p });
    if (persistir && p.tomadas.length) salvarDepois(p);
  };
  return {
    projeto: projetoVazio(),
    atualizar: (parcial) => mudar((p) => ({ ...p, ...parcial })),
    definirLinha: (parcial) => mudar((p) => ({ ...p, linha: { ...linhaDe(p), ...parcial } })),
    definirBaixo: (parcial) => mudar((p) => ({ ...p, preset: undefined, baixo: { ...baixoDe(p), ...parcial } })),
    definirPedal: (id, parcial) => mudar((p) => ({
      ...p,
      preset: undefined,
      pedais: normalizarCadeia(p.pedais).map((x) => (x.id !== id ? x : {
        ...x, ...parcial, params: { ...x.params, ...parcial.params },
      })),
    })),
    moverPedal: (id, destino) => mudar((p) => ({ ...p, pedais: mover(normalizarCadeia(p.pedais), id, destino) })),
    aplicarPreset: (nome) => mudar((p) => {
      const pr = PRESETS.find((x) => x.nome === nome);
      if (!pr) return p;
      return { ...p, preset: nome, baixo: { ...pr.baixo }, pedais: pr.pedais.map((x) => ({ ...x, params: { ...x.params } })) };
    }),
    forcarPosicao: (origem, pos) => mudar((p) => {
      const forcar = { ...p.forcar };
      if (pos) forcar[origem] = pos; else delete forcar[origem];
      return { ...p, forcar };
    }),
    adicionarTomada: (t) => mudar((p) => ({
      ...p,
      tomadas: [...p.tomadas, t],
      tomadaAtiva: t.id,
      tom: detectarTom(t.notas) ?? p.tom,
    })),
    atualizarTomada: (id, parcial) => mudar((p) => ({
      ...p,
      tomadas: p.tomadas.map((t) => (t.id === id ? { ...t, ...parcial } : t)),
    })),
    escalarBpm: (fator) => mudar((p) => {
      const t = tomadaAtiva(p);
      if (!t) return { ...p, bpm: Math.round(p.bpm * fator) };
      return {
        ...p,
        bpm: Math.round(p.bpm * fator),
        tomadas: p.tomadas.map((x) => x.id !== t.id ? x : {
          ...x,
          bpmGravacao: x.bpmGravacao * fator,
          notas: x.notas.map((n) => ({ ...n, inicio: n.inicio * fator, duracao: n.duracao * fator })),
        }),
      };
    }),
    novo: () => set({ projeto: projetoVazio() }),
    abrir: async (id) => {
      const p = await db.projetos.get(id);
      if (p) set({ projeto: p });
    },
  };
});
