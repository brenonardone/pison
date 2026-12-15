import { create } from 'zustand';
import type { AjustesLinha, Camada, ParamsBaixo, PedalEstado, Projeto, Tomada } from '../tipos';
import { mover, normalizarCadeia } from '../pedais/definicoes';
import { PRESETS } from '../pedais/presets';
import { AJUSTES_LINHA_PADRAO } from '../midi/render';
import { PARAMS_BAIXO_PADRAO } from '../baixo/engine';
import { camadaAtivaDe, camadaNova, MAX_CAMADAS, MAX_TOMADAS, normalizarCamadas, tomadaPorId } from '../midi/composicao';
import { Historico, type EstadoEdicao } from '../midi/edicao';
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
    camadas: [camadaNova('camada-1', 'Baixo 1')],
    camadaAtiva: 'camada-1',
  };
}

export const linhaDe = (p: Projeto): AjustesLinha => ({ ...AJUSTES_LINHA_PADRAO, ...p.linha });
export const baixoDe = (p: Projeto): ParamsBaixo => ({ ...PARAMS_BAIXO_PADRAO, ...p.baixo });

/** motivo para não gravar na camada ativa (ou null) */
export function bloqueioGravacao(p: Projeto): string | null {
  const c = camadaAtivaDe(p);
  if (c.travada) return `"${c.nome}" está travada (cadeado no Mix).`;
  if (c.tomadas.length >= MAX_TOMADAS) return `"${c.nome}" já tem ${MAX_TOMADAS} tomadas. Apague uma no Mix ou crie outra camada.`;
  return null;
}

interface Snapshot { camadaId: string; estado: EstadoEdicao }

interface EstadoProjeto {
  projeto: Projeto;
  podeDesfazer: boolean;
  podeRefazer: boolean;
  definirLinha: (p: Partial<AjustesLinha>) => void;
  definirBaixo: (p: Partial<ParamsBaixo>) => void;
  definirPedal: (id: string, p: Partial<Pick<PedalEstado, 'ligado' | 'params'>>) => void;
  moverPedal: (id: string, destino: number) => void;
  aplicarPreset: (nome: string) => void;
  atualizar: (p: Partial<Projeto>) => void;
  adicionarTomada: (t: Tomada) => void;
  atualizarTomada: (id: string, p: Partial<Tomada>) => void;
  apagarTomada: (camadaId: string, tomadaId: string) => void;
  /** reinterpreta o BPM detectado (½× / 2×) — só multiplica as batidas da última tomada */
  escalarBpm: (fator: number) => void;
  // camadas
  novaCamada: () => void;
  removerCamada: (id: string) => void;
  definirCamada: (id: string, p: Partial<Omit<Camada, 'id' | 'edicoes' | 'criadas'>>) => void;
  escolherTomada: (camadaId: string, compasso: number | 'todos', tomadaId: string) => void;
  // edição (piano roll) com desfazer
  editarLinha: (camadaId: string, fn: (e: EstadoEdicao) => EstadoEdicao) => void;
  desfazer: () => void;
  refazer: () => void;
  novo: () => void;
  abrir: (id: string) => Promise<void>;
  /** reabre o projeto em que o usuário estava (início do app) */
  retomar: () => Promise<void>;
}

let timerSalvar: ReturnType<typeof setTimeout> | undefined;
let pendente: Projeto | null = null;
const salvarDepois = (p: Projeto) => {
  clearTimeout(timerSalvar);
  pendente = p;
  lembrarAberto(p.id);
  timerSalvar = setTimeout(() => { void salvarPendente(); }, 300);
};
/** grava já o que estiver esperando (ao sair do app, trocar de projeto…) */
export const salvarPendente = () => {
  clearTimeout(timerSalvar);
  const p = pendente;
  pendente = null;
  return p ? db.projetos.put(p).catch(console.error) : Promise.resolve();
};
/** esquece o que estava esperando (projeto apagado) */
export const descartarPendente = () => { clearTimeout(timerSalvar); pendente = null; };
export const salvarAgora = (p: Projeto) => { clearTimeout(timerSalvar); pendente = null; lembrarAberto(p.id); return db.projetos.put(p); };

/** projeto aberto por último: reaberto quando o app volta (o celular fecha apps em segundo plano) */
const CHAVE_ABERTO = 'pison:aberto';
function lembrarAberto(id: string) { try { localStorage.setItem(CHAVE_ABERTO, id); } catch { /* modo privado */ } }
function lidoAberto(): string | null { try { return localStorage.getItem(CHAVE_ABERTO); } catch { return null; } }

const historico = new Historico<Snapshot>();

export const useProjeto = create<EstadoProjeto>((set, get) => {
  const mudar = (fn: (p: Projeto) => Projeto, persistir = true) => {
    const p = { ...fn(get().projeto), atualizadoEm: Date.now() };
    set({ projeto: p, podeDesfazer: historico.podeDesfazer, podeRefazer: historico.podeRefazer });
    if (persistir && (p.tomadas.length || p.camadas?.some((c) => c.criadas.length))) salvarDepois(p);
  };
  const mudarCamadas = (fn: (cs: Camada[], p: Projeto) => Camada[]) =>
    mudar((p) => ({ ...p, camadas: fn(normalizarCamadas(p), p) }));
  const comCamada = (id: string, fn: (c: Camada) => Camada) =>
    mudarCamadas((cs) => cs.map((c) => (c.id === id ? fn(c) : c)));
  const estadoDe = (id: string): EstadoEdicao | undefined => {
    const c = normalizarCamadas(get().projeto).find((x) => x.id === id);
    return c && { edicoes: c.edicoes, criadas: c.criadas };
  };
  const restaurarSnapshot = (s: Snapshot) => comCamada(s.camadaId, (c) => ({ ...c, ...s.estado }));

  return {
    projeto: projetoVazio(),
    podeDesfazer: false,
    podeRefazer: false,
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
    adicionarTomada: (t) => mudar((p) => {
      const cs = normalizarCamadas(p);
      const ativa = camadaAtivaDe(p);
      const tomadas = [...p.tomadas, t];
      return {
        ...p,
        tomadas,
        camadaAtiva: ativa.id,
        camadas: cs.map((c) => (c.id !== ativa.id ? c : { ...c, tomadas: [...c.tomadas, t.id].slice(-MAX_TOMADAS) })),
        tom: detectarTom(tomadas.flatMap((x) => x.notas)) ?? p.tom,
      };
    }),
    atualizarTomada: (id, parcial) => mudar((p) => ({
      ...p,
      tomadas: p.tomadas.map((t) => (t.id === id ? { ...t, ...parcial } : t)),
    })),
    apagarTomada: (camadaId, tomadaId) => {
      const t = tomadaPorId(get().projeto, tomadaId);
      mudar((p) => {
        const cs = normalizarCamadas(p).map((c) => (c.id !== camadaId ? c : {
          ...c,
          tomadas: c.tomadas.filter((x) => x !== tomadaId),
          escolhas: Object.fromEntries(Object.entries(c.escolhas).filter(([, x]) => x !== tomadaId)),
        }));
        const usada = cs.some((c) => c.tomadas.includes(tomadaId));
        return { ...p, camadas: cs, tomadas: usada ? p.tomadas : p.tomadas.filter((x) => x.id !== tomadaId) };
      });
      if (t && !get().projeto.tomadas.some((x) => x.id === tomadaId)) void db.audios.delete(t.audioId);
    },
    escalarBpm: (fator) => mudar((p) => {
      const c = camadaAtivaDe(p);
      const tid = c.tomadas[c.tomadas.length - 1];
      return {
        ...p,
        bpm: Math.round(p.bpm * fator),
        tomadas: p.tomadas.map((x) => x.id !== tid ? x : {
          ...x,
          bpmGravacao: x.bpmGravacao * fator,
          notas: x.notas.map((n) => ({ ...n, inicio: n.inicio * fator, duracao: n.duracao * fator })),
        }),
      };
    }),
    novaCamada: () => mudar((p) => {
      const cs = normalizarCamadas(p);
      if (cs.length >= MAX_CAMADAS) return p;
      let n = cs.length + 1;
      while (cs.some((c) => c.id === `camada-${n}`)) n++;
      const nova = camadaNova(`camada-${n}`, `Baixo ${n}`);
      return { ...p, camadas: [...cs, nova], camadaAtiva: nova.id };
    }),
    removerCamada: (id) => mudar((p) => {
      const cs = normalizarCamadas(p).filter((c) => c.id !== id);
      if (!cs.length) return p;
      const usadas = new Set(cs.flatMap((c) => c.tomadas));
      return { ...p, camadas: cs, tomadas: p.tomadas.filter((t) => usadas.has(t.id)), camadaAtiva: cs.some((c) => c.id === p.camadaAtiva) ? p.camadaAtiva : cs[0].id };
    }),
    definirCamada: (id, parcial) => comCamada(id, (c) => ({ ...c, ...parcial })),
    escolherTomada: (camadaId, compasso, tomadaId) => comCamada(camadaId, (c) => {
      if (c.travada) return c;
      if (compasso === 'todos') return { ...c, escolhas: {}, tomadas: [...c.tomadas.filter((x) => x !== tomadaId), tomadaId] };
      return { ...c, escolhas: { ...c.escolhas, [compasso]: tomadaId } };
    }),
    editarLinha: (camadaId, fn) => {
      const antes = estadoDe(camadaId);
      const c = normalizarCamadas(get().projeto).find((x) => x.id === camadaId);
      if (!antes || !c || c.travada) return;
      const depois = fn(antes);
      if (depois === antes) return;
      historico.registrar({ camadaId, estado: antes });
      comCamada(camadaId, (x) => ({ ...x, edicoes: depois.edicoes, criadas: depois.criadas }));
    },
    desfazer: () => {
      const topo = historico.topoPassado;
      if (!topo) return;
      const s = historico.desfazer({ camadaId: topo.camadaId, estado: estadoDe(topo.camadaId)! });
      if (s) restaurarSnapshot(s);
    },
    refazer: () => {
      const topo = historico.topoFuturo;
      if (!topo) return;
      const s = historico.refazer({ camadaId: topo.camadaId, estado: estadoDe(topo.camadaId)! });
      if (s) restaurarSnapshot(s);
    },
    novo: () => {
      void salvarPendente();
      historico.limpar();
      lembrarAberto('');
      set({ projeto: projetoVazio(), podeDesfazer: false, podeRefazer: false });
    },
    abrir: async (id) => {
      await salvarPendente();
      const p = await db.projetos.get(id);
      if (!p) return;
      historico.limpar();
      lembrarAberto(p.id);
      set({ projeto: { ...p, camadas: normalizarCamadas(p) }, podeDesfazer: false, podeRefazer: false });
    },
    retomar: async () => {
      const id = lidoAberto();
      if (id === '') return; // o usuário pediu um projeto novo
      const p = id ? await db.projetos.get(id) : (await db.projetos.orderBy('atualizadoEm').last());
      const atual = get().projeto;
      // não atropela o que o usuário já começou enquanto carregava
      if (!p || atual.tomadas.length || normalizarCamadas(atual).some((c) => c.criadas.length)) return;
      historico.limpar();
      set({ projeto: { ...p, camadas: normalizarCamadas(p) }, podeDesfazer: false, podeRefazer: false });
    },
  };
});
