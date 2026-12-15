/**
 * Definição dos pedais: parâmetros (faixa, padrão, formato) e a ordem padrão da cadeia.
 * Puro: usado pela UI, pelos presets, pela cadeia e pelos testes.
 */
import type { PedalEstado, TipoPedal } from '../tipos';

export interface DefParam {
  id: string;
  rotulo: string;
  min: number;
  max: number;
  padrao: number;
  passo?: number;
  /** parâmetro de escolha: o valor é o índice */
  opcoes?: string[];
  formato?: (v: number) => string;
}

export interface DefPedal {
  tipo: TipoPedal;
  nome: string;
  cor: string;
  params: DefParam[];
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const db = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`;
const ms = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(2)} s` : `${Math.round(v)} ms`);

/** subdivisões do delay (em batidas) */
export const DIVISOES_DELAY: { rotulo: string; batidas: number }[] = [
  { rotulo: '1/16', batidas: 0.25 },
  { rotulo: '1/8³', batidas: 1 / 3 },
  { rotulo: '1/8', batidas: 0.5 },
  { rotulo: '1/8.', batidas: 0.75 },
  { rotulo: '1/4', batidas: 1 },
  { rotulo: '1/4.', batidas: 1.5 },
  { rotulo: '1/2', batidas: 2 },
];

export const PEDAIS: Record<TipoPedal, DefPedal> = {
  compressor: {
    tipo: 'compressor', nome: 'Compressor', cor: '#4c8bf5',
    params: [
      { id: 'threshold', rotulo: 'Threshold', min: -50, max: 0, padrao: -20, formato: (v) => `${Math.round(v)} dB` },
      { id: 'ratio', rotulo: 'Ratio', min: 1, max: 20, padrao: 4, formato: (v) => `${v.toFixed(1)}:1` },
      { id: 'attack', rotulo: 'Attack', min: 1, max: 100, padrao: 10, formato: ms },
      { id: 'release', rotulo: 'Release', min: 20, max: 1000, padrao: 150, formato: ms },
      { id: 'makeup', rotulo: 'Make-up', min: 0, max: 24, padrao: 3, formato: db },
    ],
  },
  overdrive: {
    tipo: 'overdrive', nome: 'Overdrive / Fuzz', cor: '#e5484d',
    params: [
      { id: 'modo', rotulo: 'Modo', min: 0, max: 3, padrao: 0, passo: 1, opcoes: ['Overdrive', 'Fuzz', 'Distorção', 'Válvula'] },
      { id: 'drive', rotulo: 'Drive', min: 0, max: 1, padrao: 0.4, formato: pct },
      { id: 'tone', rotulo: 'Tone', min: 0, max: 1, padrao: 0.5, formato: pct },
      { id: 'level', rotulo: 'Level', min: 0, max: 1, padrao: 0.6, formato: pct },
      { id: 'mix', rotulo: 'Mix', min: 0, max: 1, padrao: 0.5, formato: pct },
    ],
  },
  octaver: {
    tipo: 'octaver', nome: 'Octaver', cor: '#8e4ec6',
    params: [
      { id: 'sub', rotulo: 'Sub', min: 0, max: 1, padrao: 0.6, formato: pct },
      { id: 'direto', rotulo: 'Direto', min: 0, max: 1, padrao: 0.8, formato: pct },
      { id: 'tom', rotulo: 'Tom', min: 0, max: 1, padrao: 0.4, formato: pct },
    ],
  },
  envelope: {
    tipo: 'envelope', nome: 'Envelope Filter', cor: '#30a46c',
    params: [
      { id: 'sensibilidade', rotulo: 'Sensib.', min: 0, max: 1, padrao: 0.6, formato: pct },
      { id: 'faixa', rotulo: 'Faixa', min: 1, max: 6, padrao: 4, formato: (v) => `${v.toFixed(1)} oit` },
      { id: 'ressonancia', rotulo: 'Resson.', min: 0.5, max: 10, padrao: 4, formato: (v) => v.toFixed(1) },
      { id: 'mix', rotulo: 'Mix', min: 0, max: 1, padrao: 0.8, formato: pct },
    ],
  },
  chorus: {
    tipo: 'chorus', nome: 'Chorus', cor: '#12a594',
    params: [
      { id: 'velocidade', rotulo: 'Velocidade', min: 0.1, max: 5, padrao: 0.8, formato: (v) => `${v.toFixed(2)} Hz` },
      { id: 'profundidade', rotulo: 'Profund.', min: 0, max: 1, padrao: 0.5, formato: pct },
      { id: 'mix', rotulo: 'Mix', min: 0, max: 1, padrao: 0.5, formato: pct },
    ],
  },
  phaser: {
    tipo: 'phaser', nome: 'Phaser', cor: '#d6409f',
    params: [
      { id: 'velocidade', rotulo: 'Velocidade', min: 0.05, max: 6, padrao: 0.5, formato: (v) => `${v.toFixed(2)} Hz` },
      { id: 'profundidade', rotulo: 'Profund.', min: 0, max: 1, padrao: 0.6, formato: pct },
      { id: 'ressonancia', rotulo: 'Resson.', min: 0, max: 1, padrao: 0.35, formato: pct },
      { id: 'mix', rotulo: 'Mix', min: 0, max: 1, padrao: 0.6, formato: pct },
    ],
  },
  flanger: {
    tipo: 'flanger', nome: 'Flanger', cor: '#7c66dc',
    params: [
      { id: 'velocidade', rotulo: 'Velocidade', min: 0.05, max: 4, padrao: 0.25, formato: (v) => `${v.toFixed(2)} Hz` },
      { id: 'profundidade', rotulo: 'Profund.', min: 0, max: 1, padrao: 0.6, formato: pct },
      { id: 'realimentacao', rotulo: 'Realim.', min: 0, max: 1, padrao: 0.5, formato: pct },
      { id: 'mix', rotulo: 'Mix', min: 0, max: 1, padrao: 0.5, formato: pct },
    ],
  },
  eq: {
    tipo: 'eq', nome: 'EQ 4 bandas', cor: '#f5d90a',
    params: [
      { id: 'graves', rotulo: 'Graves', min: -15, max: 15, padrao: 0, formato: db },
      { id: 'medios', rotulo: 'Médios', min: -15, max: 15, padrao: 0, formato: db },
      { id: 'agudos', rotulo: 'Agudos', min: -15, max: 15, padrao: 0, formato: db },
      { id: 'presenca', rotulo: 'Presença', min: -15, max: 15, padrao: 0, formato: db },
    ],
  },
  delay: {
    tipo: 'delay', nome: 'Delay', cor: '#0091ff',
    params: [
      { id: 'tempo', rotulo: 'Tempo', min: 0, max: DIVISOES_DELAY.length - 1, padrao: 2, passo: 1, formato: (v) => DIVISOES_DELAY[Math.round(v)]?.rotulo ?? '' },
      { id: 'feedback', rotulo: 'Feedback', min: 0, max: 0.9, padrao: 0.35, formato: pct },
      { id: 'tom', rotulo: 'Tom', min: 0, max: 1, padrao: 0.5, formato: pct },
      { id: 'mix', rotulo: 'Mix', min: 0, max: 1, padrao: 0.25, formato: pct },
    ],
  },
  reverb: {
    tipo: 'reverb', nome: 'Reverb', cor: '#6e56cf',
    params: [
      { id: 'tamanho', rotulo: 'Tamanho', min: 0.3, max: 6, padrao: 1.8, formato: (v) => `${v.toFixed(1)} s` },
      { id: 'brilho', rotulo: 'Brilho', min: 0, max: 1, padrao: 0.4, formato: pct },
      { id: 'mix', rotulo: 'Mix', min: 0, max: 1, padrao: 0.2, formato: pct },
    ],
  },
  amp: {
    tipo: 'amp', nome: 'Amp / Cabine 4x10', cor: '#e8a33d',
    params: [
      { id: 'modelo', rotulo: 'Modelo', min: 0, max: 5, padrao: 0, passo: 1, opcoes: ['Moderno', 'Flip-top 1x15', 'Válvula 8x10', 'Acoustic 360', 'Transistor brilhante', 'Growl'] },
      { id: 'ganho', rotulo: 'Ganho', min: 0, max: 1, padrao: 0.3, formato: pct },
      { id: 'graves', rotulo: 'Graves', min: -12, max: 12, padrao: 0, formato: db },
      { id: 'agudos', rotulo: 'Agudos', min: -12, max: 12, padrao: 0, formato: db },
      { id: 'mix', rotulo: 'DI ⟷ Amp', min: 0, max: 1, padrao: 0.6, formato: (v) => `amp ${pct(v)}` },
    ],
  },
};

/** ordem padrão (a de um pedalboard de baixo): dinâmica → síntese → drive → modulação → EQ → amp → ambiência */
export const ORDEM_PADRAO: TipoPedal[] = ['compressor', 'octaver', 'envelope', 'overdrive', 'chorus', 'phaser', 'flanger', 'eq', 'amp', 'delay', 'reverb'];

export const paramsPadrao = (tipo: TipoPedal) =>
  Object.fromEntries(PEDAIS[tipo].params.map((p) => [p.id, p.padrao])) as Record<string, number>;

export function cadeiaPadrao(): PedalEstado[] {
  return ORDEM_PADRAO.map((tipo) => ({ id: tipo, tipo, ligado: tipo === 'amp', params: paramsPadrao(tipo) }));
}

/** valida e completa uma cadeia salva (pedais faltando, parâmetros novos ou fora da faixa) */
export function normalizarCadeia(c: PedalEstado[] | undefined): PedalEstado[] {
  if (!c?.length) return cadeiaPadrao();
  const vistos = new Set<string>();
  const res: PedalEstado[] = [];
  for (const p of c) {
    if (!PEDAIS[p.tipo] || vistos.has(p.id)) continue;
    vistos.add(p.id);
    const params = paramsPadrao(p.tipo);
    for (const d of PEDAIS[p.tipo].params) {
      const v = p.params?.[d.id];
      if (typeof v === 'number' && Number.isFinite(v)) params[d.id] = Math.min(d.max, Math.max(d.min, v));
    }
    res.push({ id: p.id, tipo: p.tipo, ligado: !!p.ligado, params });
  }
  for (const tipo of ORDEM_PADRAO) if (!res.some((p) => p.tipo === tipo)) res.push({ id: tipo, tipo, ligado: false, params: paramsPadrao(tipo) });
  return res;
}

/** move o pedal `id` para a posição `destino` */
export function mover(c: PedalEstado[], id: string, destino: number): PedalEstado[] {
  const i = c.findIndex((p) => p.id === id);
  if (i < 0) return c;
  const r = [...c];
  const [p] = r.splice(i, 1);
  r.splice(Math.max(0, Math.min(r.length, destino)), 0, p);
  return r;
}

/** Ligações da cadeia na ordem dada: entrada → a → b → … → saída, em pares. */
export function planejarLigacoes(ordem: string[]): [string, string][] {
  const nos = ['entrada', ...ordem, 'saida'];
  return nos.slice(0, -1).map((n, i) => [n, nos[i + 1]] as [string, string]);
}
