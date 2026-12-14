import { create } from 'zustand';
import type { Projeto, Tomada } from '../tipos';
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

interface EstadoProjeto {
  projeto: Projeto;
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
