/**
 * Camada de edição do piano roll (pura). As edições guardam valores FINAIS (batidas e
 * MIDI do baixo) por id da nota de origem; notas criadas ficam numa lista própria.
 * Nada mexe nas notas cruas: limpar a edição devolve a nota ao que a voz gerou.
 */
import type { Articulacao, Edicao, NotaBaixo, NotaCriada } from '../tipos';
import type { NotaPre } from './render';
import { MIDI_MAX, MIDI_MIN } from './tessitura';

export interface EstadoEdicao { edicoes: Record<string, Edicao>; criadas: NotaCriada[] }

const limMidi = (m: number) => Math.min(MIDI_MAX, Math.max(MIDI_MIN, Math.round(m)));
const DUR_MIN = 0.0625;

/** aplica edições e notas criadas sobre as notas preparadas */
export function aplicarEdicoes(pre: NotaPre[], est: EstadoEdicao): NotaPre[] {
  const res: NotaPre[] = [];
  for (const n of pre) {
    const e = est.edicoes[n.id];
    if (!e) { res.push(n); continue; }
    if (e.apagada) continue;
    res.push({
      ...n,
      inicio: e.inicio ?? n.inicio,
      duracao: e.duracao ?? n.duracao,
      midi: e.midi !== undefined ? limMidi(e.midi) : n.midi,
      vel: e.vel ?? n.vel,
      articulacao: e.articulacao ?? n.articulacao,
      corda: e.corda ?? n.corda,
      editada: true,
    });
  }
  for (const c of est.criadas) {
    res.push({ id: c.id, inicio: c.inicio, duracao: c.duracao, midi: limMidi(c.midi), vel: c.vel, articulacao: c.articulacao, corda: c.corda, criada: true });
  }
  return res.sort((a, b) => a.inicio - b.inicio);
}

/** altera campos de notas (por origem); em notas criadas altera a própria nota */
export function editar(est: EstadoEdicao, origens: string[], campos: (n: NotaBaixo | undefined, origem: string) => Edicao, notas: NotaBaixo[] = []): EstadoEdicao {
  const porOrigem = new Map(notas.map((n) => [n.origem, n]));
  const edicoes = { ...est.edicoes };
  let criadas = est.criadas;
  for (const o of origens) {
    const c = campos(porOrigem.get(o), o);
    const idx = criadas.findIndex((x) => x.id === o);
    if (idx >= 0) {
      if (c.apagada) { criadas = criadas.filter((x) => x.id !== o); continue; }
      const atual = criadas[idx];
      criadas = criadas.map((x, i) => (i !== idx ? x : {
        ...atual,
        inicio: c.inicio ?? atual.inicio,
        duracao: c.duracao ?? atual.duracao,
        midi: c.midi ?? atual.midi,
        vel: c.vel ?? atual.vel,
        articulacao: c.articulacao ?? atual.articulacao,
        corda: 'corda' in c ? c.corda : atual.corda,
      }));
    } else {
      edicoes[o] = { ...edicoes[o], ...c };
    }
  }
  return { edicoes, criadas };
}

/** move notas no tempo (batidas) e na altura (semitons) */
export function moverNotas(est: EstadoEdicao, notas: NotaBaixo[], origens: string[], dBatidas: number, dSemitons: number): EstadoEdicao {
  return editar(est, origens, (n) => n ? {
    inicio: Math.max(0, n.inicio + dBatidas),
    midi: limMidi(n.midi + dSemitons),
    // a corda forçada pode deixar de servir na nova altura: deixa o algoritmo escolher
    ...(dSemitons !== 0 ? { corda: undefined } : {}),
  } : {}, notas);
}

export function redimensionar(est: EstadoEdicao, notas: NotaBaixo[], origem: string, novaDuracao: number): EstadoEdicao {
  return editar(est, [origem], () => ({ duracao: Math.max(DUR_MIN, novaDuracao) }), notas);
}

export function apagarNotas(est: EstadoEdicao, origens: string[]): EstadoEdicao {
  return editar(est, origens, () => ({ apagada: true }));
}

let seq = 0;
const idCriada = () => `c${Date.now().toString(36)}${(seq++).toString(36)}`;

export function criarNota(est: EstadoEdicao, n: { inicio: number; duracao: number; midi: number; vel?: number; articulacao?: Articulacao }, id = idCriada()): EstadoEdicao {
  return {
    edicoes: est.edicoes,
    criadas: [...est.criadas, {
      id, inicio: Math.max(0, n.inicio), duracao: Math.max(DUR_MIN, n.duracao), midi: limMidi(n.midi),
      vel: n.vel ?? 0.75, articulacao: n.articulacao ?? 'normal',
    }],
  };
}

/** cola cópias das notas, com a primeira começando em `destino` (batidas) */
export function colarNotas(est: EstadoEdicao, copiadas: NotaBaixo[], destino: number, novoId: () => string = idCriada): EstadoEdicao {
  if (!copiadas.length) return est;
  const base = Math.min(...copiadas.map((n) => n.inicio));
  let r = est;
  for (const n of [...copiadas].sort((a, b) => a.inicio - b.inicio)) {
    r = criarNota(r, { inicio: destino + (n.inicio - base), duracao: n.duracao, midi: n.midi, vel: n.vel, articulacao: n.articulacao }, novoId());
  }
  return r;
}

/** desfaz todas as edições das notas (as criadas são apagadas) */
export function restaurar(est: EstadoEdicao, origens: string[]): EstadoEdicao {
  const edicoes = { ...est.edicoes };
  for (const o of origens) delete edicoes[o];
  return { edicoes, criadas: est.criadas.filter((c) => !origens.includes(c.id)) };
}

/** Histórico de desfazer/refazer (pilhas limitadas). */
export class Historico<T> {
  private passado: T[] = [];
  private futuro: T[] = [];
  constructor(private limite = 100) {}
  registrar(antes: T) {
    this.passado.push(antes);
    if (this.passado.length > this.limite) this.passado.shift();
    this.futuro = [];
  }
  desfazer(atual: T): T | undefined {
    const v = this.passado.pop();
    if (v !== undefined) this.futuro.push(atual);
    return v;
  }
  refazer(atual: T): T | undefined {
    const v = this.futuro.pop();
    if (v !== undefined) this.passado.push(atual);
    return v;
  }
  get topoPassado(): T | undefined { return this.passado[this.passado.length - 1]; }
  get topoFuturo(): T | undefined { return this.futuro[this.futuro.length - 1]; }
  get podeDesfazer() { return this.passado.length > 0; }
  get podeRefazer() { return this.futuro.length > 0; }
  limpar() { this.passado = []; this.futuro = []; }
}

/**
 * "Fixar esta versão": congela o que o intérprete tocou. Notas acrescentadas viram notas
 * criadas e as cantadas guardam os valores finais como edição. Depois disso o intérprete
 * pode ser zerado sem mudar o som.
 */
export function fixarInterpretacao(est: EstadoEdicao, notas: NotaBaixo[]): EstadoEdicao {
  const edicoes = { ...est.edicoes };
  const criadas = [...est.criadas];
  for (const n of notas) {
    if (n.criada) continue;
    if (n.sugerida) {
      criadas.push({ id: `fix-${n.origem}`, inicio: n.inicio, duracao: n.duracao, midi: n.midi, vel: n.vel, articulacao: n.articulacao, corda: n.corda });
      continue;
    }
    edicoes[n.origem] = { ...edicoes[n.origem], inicio: n.inicio, duracao: n.duracao, midi: n.midi, vel: n.vel, articulacao: n.articulacao };
  }
  return { edicoes, criadas };
}
