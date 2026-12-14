/** Presets prontos: instrumento (estilo e knobs) + cadeia de pedais completa. */
import type { ParamsBaixo, PedalEstado, TipoPedal } from '../tipos';
import { ORDEM_PADRAO, paramsPadrao } from './definicoes';

export interface Preset {
  nome: string;
  descricao: string;
  baixo: ParamsBaixo;
  pedais: PedalEstado[];
}

type Ajuste = Partial<Record<TipoPedal, Record<string, number>>>;

function cadeia(ligados: TipoPedal[], ajustes: Ajuste, ordem: TipoPedal[] = ORDEM_PADRAO): PedalEstado[] {
  return ordem.map((tipo) => ({
    id: tipo, tipo, ligado: ligados.includes(tipo),
    params: { ...paramsPadrao(tipo), ...ajustes[tipo] },
  }));
}

export const PRESETS: Preset[] = [
  {
    nome: 'Limpo',
    descricao: 'Dedos, os dois captadores, DI com um pouco de amp.',
    baixo: { estilo: 'dedos', blend: 0.5, tone: 0.7, volume: 0.95 },
    pedais: cadeia(['amp'], { amp: { ganho: 0.15, mix: 0.4 } }),
  },
  {
    nome: 'Motown',
    descricao: 'Dedos no captador do braço, tone fechado, compressão firme.',
    baixo: { estilo: 'dedos', blend: 0.2, tone: 0.3, volume: 0.85 },
    pedais: cadeia(['compressor', 'eq', 'amp'], {
      compressor: { threshold: -24, ratio: 6, attack: 15, release: 200, makeup: 1 },
      eq: { graves: 3, medios: 2, agudos: -4, presenca: -6 },
      amp: { ganho: 0.35, graves: 2, agudos: -3, mix: 0.75 },
    }),
  },
  {
    nome: 'Funk',
    descricao: 'Slap com médios presentes, compressão rápida e ataque estalado.',
    baixo: { estilo: 'slap', blend: 0.65, tone: 0.9, volume: 0.8 },
    pedais: cadeia(['compressor', 'eq', 'amp'], {
      compressor: { threshold: -22, ratio: 5, attack: 4, release: 120, makeup: 2 },
      eq: { graves: 3, medios: 4, agudos: 3, presenca: 4 },
      amp: { ganho: 0.25, graves: 1, agudos: 2, mix: 0.5 },
    }),
  },
  {
    nome: 'Rock',
    descricao: 'Palheta no captador da ponte com overdrive misturado ao limpo.',
    baixo: { estilo: 'palheta', blend: 0.7, tone: 0.8, volume: 0.8 },
    pedais: cadeia(['compressor', 'overdrive', 'eq', 'amp'], {
      compressor: { threshold: -18, ratio: 4, attack: 8, release: 150, makeup: 0 },
      overdrive: { modo: 0, drive: 0.55, tone: 0.55, level: 0.7, mix: 0.55 },
      eq: { graves: 2, medios: 4, agudos: 1, presenca: 2 },
      amp: { ganho: 0.5, graves: 2, agudos: 1, mix: 0.8 },
    }),
  },
  {
    nome: 'Dub',
    descricao: 'Sub-oitava gorda, agudos cortados, delay e reverb de fundo.',
    baixo: { estilo: 'dedos', blend: 0.1, tone: 0.2, volume: 0.8 },
    pedais: cadeia(['compressor', 'octaver', 'eq', 'amp', 'delay', 'reverb'], {
      compressor: { threshold: -26, ratio: 4, attack: 20, release: 300, makeup: 0 },
      octaver: { sub: 0.75, direto: 0.6, tom: 0.25 },
      eq: { graves: 3, medios: -2, agudos: -8, presenca: -10 },
      amp: { ganho: 0.3, graves: 3, agudos: -6, mix: 0.7 },
      delay: { tempo: 3, feedback: 0.4, tom: 0.25, mix: 0.18 },
      reverb: { tamanho: 2.8, brilho: 0.25, mix: 0.25 },
    }),
  },
];
