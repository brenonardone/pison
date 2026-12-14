/** Parâmetros físicos de cada estilo de toque (todas as distâncias em polegadas, a partir da ponte). */
import type { Estilo } from '../tipos';

export const ESCALA_POL = 34;
/** centro dos captadores single-coil do Jazz Bass */
export const CAPTADOR_BRACO_POL = 5.4;
export const CAPTADOR_PONTE_POL = 1.85;

export interface ParamsEstilo {
  rotulo: string;
  /** onde a corda é atacada */
  posicaoAtaque: number;
  /** 0..1: quanto do ataque é pulso suave (dedo) vs. ruído (palheta/unha) */
  pulso: number;
  /** largura do pulso, fração do período */
  larguraPulso: number;
  /** passa-baixa do ruído de ataque (0 = brilhante, 1 = escuro) */
  escuro: number;
  /** filtro de perda do laço (0..0.5: quanto maior, mais rápido somem os agudos) */
  perda: number;
  /** T60 (s) da corda Mi solta; notas agudas decaem mais rápido */
  t60: number;
  /** T60 ao abafar (fim da nota) */
  t60Abafar: number;
  /** trasteado (slap): limite do "buzz" contra os trastes */
  buzz: number;
  /** transiente extra (clique de palheta/estalo de slap/ruído de dedo) */
  transiente: number;
  ganho: number;
}

export const ESTILOS: Record<Estilo, ParamsEstilo> = {
  dedos: {
    rotulo: 'Dedos', posicaoAtaque: 6.5, pulso: 0.8, larguraPulso: 0.35, escuro: 0.82,
    perda: 0.42, t60: 5.5, t60Abafar: 0.07, buzz: 0, transiente: 0.015, ganho: 1,
  },
  palheta: {
    rotulo: 'Palheta', posicaoAtaque: 3.6, pulso: 0.35, larguraPulso: 0.08, escuro: 0.35,
    perda: 0.28, t60: 4.5, t60Abafar: 0.06, buzz: 0, transiente: 0.06, ganho: 0.85,
  },
  slap: {
    rotulo: 'Slap', posicaoAtaque: 10.5, pulso: 0.55, larguraPulso: 0.05, escuro: 0.2,
    perda: 0.22, t60: 3.2, t60Abafar: 0.05, buzz: 0.22, transiente: 0.12, ganho: 0.9,
  },
};
