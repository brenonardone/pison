/**
 * Presets prontos: instrumento (estilo, captadores, tone, cordas, abafador) + cadeia de
 * pedais + o estilo de interpretação que combina com eles.
 */
import type { ParamsBaixo, PedalEstado, Perfil, TipoPedal } from '../tipos';
import { ORDEM_PADRAO, paramsPadrao } from './definicoes';
import { PERFIL_DO_PRESET } from '../midi/composicao';

export type Categoria = 'Clássicos' | 'Funk & Soul' | 'Rock & Pesado' | 'Reggae & Dub' | 'Jazz & MPB' | 'Efeitos & Synth';
export const CATEGORIAS: Categoria[] = ['Clássicos', 'Funk & Soul', 'Rock & Pesado', 'Reggae & Dub', 'Jazz & MPB', 'Efeitos & Synth'];

export interface Preset {
  nome: string;
  categoria: Categoria;
  descricao: string;
  baixo: ParamsBaixo;
  pedais: PedalEstado[];
  /** estilo de interpretação sugerido (usado pela dedução automática) */
  perfil: Perfil;
}

type Ajuste = Partial<Record<TipoPedal, Record<string, number>>>;

function cadeia(ligados: TipoPedal[], ajustes: Ajuste, ordem: TipoPedal[] = ORDEM_PADRAO): PedalEstado[] {
  const completa = [...ordem, ...ORDEM_PADRAO.filter((t) => !ordem.includes(t))];
  return completa.map((tipo) => ({
    id: tipo, tipo, ligado: ligados.includes(tipo),
    params: { ...paramsPadrao(tipo), ...ajustes[tipo] },
  }));
}

const b = (estilo: ParamsBaixo['estilo'], blend: number, tone: number, volume: number, extra: Partial<ParamsBaixo> = {}): ParamsBaixo =>
  ({ estilo, blend, tone, volume, cordas: 'aco', abafador: 0, ...extra });

/** drive: 0 overdrive, 1 fuzz, 2 distorção, 3 válvula */
const OD = 0, FUZZ = 1, DIST = 2, VALV = 3;

export const PRESETS: Preset[] = [
  // ───────── Clássicos
  {
    nome: 'Limpo', categoria: 'Clássicos', perfil: 'pop',
    descricao: 'Dedos, os dois captadores, DI com um pouco de amp.',
    baixo: b('dedos', 0.5, 0.7, 0.95),
    pedais: cadeia(['amp'], { amp: { ganho: 0.15, mix: 0.4 } }),
  },
  {
    nome: 'Motown', categoria: 'Clássicos', perfil: 'pop',
    descricao: 'Cordas lisas, abafador de espuma, captador do braço e compressão firme.',
    baixo: b('dedos', 0.15, 0.3, 0.9, { cordas: 'lisas', abafador: 0.45 }),
    pedais: cadeia(['compressor', 'eq', 'amp'], {
      compressor: { threshold: -24, ratio: 6, attack: 15, release: 200, makeup: 1 },
      eq: { graves: 3, medios: 2, agudos: -4, presenca: -6 },
      amp: { ganho: 0.35, graves: 2, agudos: -3, mix: 0.75 },
    }),
  },
  {
    nome: 'Estúdio 70', categoria: 'Clássicos', perfil: 'pop',
    descricao: 'Captador da ponte em destaque, compressor óptico lento e amp valvulado.',
    baixo: b('dedos', 0.75, 0.65, 0.85),
    pedais: cadeia(['compressor', 'overdrive', 'eq', 'amp'], {
      compressor: { threshold: -20, ratio: 3, attack: 30, release: 400, makeup: 1 },
      overdrive: { modo: VALV, drive: 0.25, tone: 0.45, level: 0.6, mix: 0.3 },
      eq: { graves: 1, medios: 3, agudos: 0, presenca: -2 },
      amp: { ganho: 0.45, graves: 2, agudos: -1, mix: 0.85 },
    }),
  },
  {
    nome: 'Pop Moderno', categoria: 'Clássicos', perfil: 'pop',
    descricao: 'Som firme e redondo: compressão forte, graves cheios e agudos limpos.',
    baixo: b('dedos', 0.45, 0.6, 0.85),
    pedais: cadeia(['compressor', 'eq', 'amp'], {
      compressor: { threshold: -28, ratio: 8, attack: 6, release: 120, makeup: 2 },
      eq: { graves: 4, medios: -2, agudos: 2, presenca: 1 },
      amp: { ganho: 0.2, graves: 2, agudos: 1, mix: 0.45 },
    }),
  },
  // ───────── Funk & Soul
  {
    nome: 'Funk', categoria: 'Funk & Soul', perfil: 'funk',
    descricao: 'Slap com médios presentes, compressão rápida e ataque estalado.',
    baixo: b('slap', 0.65, 0.9, 0.8),
    pedais: cadeia(['compressor', 'eq', 'amp'], {
      compressor: { threshold: -22, ratio: 5, attack: 4, release: 120, makeup: 2 },
      eq: { graves: 3, medios: 4, agudos: 3, presenca: 4 },
      amp: { ganho: 0.25, graves: 1, agudos: 2, mix: 0.5 },
    }),
  },
  {
    nome: 'Slap Brilhante', categoria: 'Funk & Soul', perfil: 'funk',
    descricao: 'Slap "smile": graves e agudos para cima, médios cavados e um chorus leve.',
    baixo: b('slap', 0.6, 1, 0.8),
    pedais: cadeia(['compressor', 'chorus', 'eq', 'amp'], {
      compressor: { threshold: -26, ratio: 6, attack: 2, release: 90, makeup: 2 },
      chorus: { velocidade: 0.6, profundidade: 0.3, mix: 0.25 },
      eq: { graves: 5, medios: -5, agudos: 4, presenca: 6 },
      amp: { ganho: 0.2, graves: 2, agudos: 3, mix: 0.4 },
    }),
  },
  {
    nome: 'Envelope Funk', categoria: 'Funk & Soul', perfil: 'funk',
    descricao: 'Auto-wah "quack" com dedos firmes e compressão antes do filtro.',
    baixo: b('dedos', 0.6, 0.8, 0.85),
    pedais: cadeia(['compressor', 'envelope', 'eq', 'amp'], {
      compressor: { threshold: -24, ratio: 5, attack: 5, release: 100, makeup: 2 },
      envelope: { sensibilidade: 0.7, faixa: 4.5, ressonancia: 6, mix: 0.85 },
      eq: { graves: 2, medios: 2, agudos: 1, presenca: 2 },
      amp: { ganho: 0.25, mix: 0.5 },
    }),
  },
  {
    nome: 'Soul Lisas', categoria: 'Funk & Soul', perfil: 'funk',
    descricao: 'Cordas lisas no braço, um pouco de abafador e amp quente: grave curto e gordo.',
    baixo: b('dedos', 0.25, 0.45, 0.9, { cordas: 'lisas', abafador: 0.25 }),
    pedais: cadeia(['compressor', 'overdrive', 'amp'], {
      compressor: { threshold: -20, ratio: 4, attack: 12, release: 180, makeup: 1 },
      overdrive: { modo: VALV, drive: 0.3, tone: 0.35, level: 0.6, mix: 0.35 },
      amp: { ganho: 0.4, graves: 3, agudos: -3, mix: 0.8 },
    }),
  },
  // ───────── Rock & Pesado
  {
    nome: 'Rock', categoria: 'Rock & Pesado', perfil: 'rock',
    descricao: 'Palheta no captador da ponte com overdrive misturado ao limpo.',
    baixo: b('palheta', 0.7, 0.8, 0.8),
    pedais: cadeia(['compressor', 'overdrive', 'eq', 'amp'], {
      compressor: { threshold: -18, ratio: 4, attack: 8, release: 150, makeup: 0 },
      overdrive: { modo: OD, drive: 0.55, tone: 0.55, level: 0.7, mix: 0.55 },
      eq: { graves: 2, medios: 4, agudos: 1, presenca: 2 },
      amp: { ganho: 0.5, graves: 2, agudos: 1, mix: 0.8 },
    }),
  },
  {
    nome: 'Garagem Fuzz', categoria: 'Rock & Pesado', perfil: 'rock',
    descricao: 'Fuzz de transistor rasgado, misturado ao limpo para o grave não sumir.',
    baixo: b('palheta', 0.55, 0.7, 0.8),
    pedais: cadeia(['overdrive', 'eq', 'amp'], {
      overdrive: { modo: FUZZ, drive: 0.8, tone: 0.5, level: 0.65, mix: 0.6 },
      eq: { graves: 3, medios: 3, agudos: -1, presenca: 0 },
      amp: { ganho: 0.55, graves: 2, agudos: 0, mix: 0.85 },
    }),
  },
  {
    nome: 'Stoner', categoria: 'Rock & Pesado', perfil: 'rock',
    descricao: 'Sub-oitava empurrando um fuzz gordo, amp valvulado no talo.',
    baixo: b('dedos', 0.35, 0.55, 0.8),
    pedais: cadeia(['octaver', 'overdrive', 'eq', 'amp'], {
      octaver: { sub: 0.5, direto: 0.8, tom: 0.35 },
      overdrive: { modo: FUZZ, drive: 0.9, tone: 0.35, level: 0.6, mix: 0.7 },
      eq: { graves: 4, medios: 2, agudos: -4, presenca: -3 },
      amp: { ganho: 0.75, graves: 3, agudos: -2, mix: 0.9 },
    }),
  },
  {
    nome: 'Metal', categoria: 'Rock & Pesado', perfil: 'rock',
    descricao: 'Palheta, distorção dura com médios agressivos e graves apertados.',
    baixo: b('palheta', 0.8, 0.9, 0.8),
    pedais: cadeia(['compressor', 'overdrive', 'eq', 'amp'], {
      compressor: { threshold: -22, ratio: 6, attack: 3, release: 100, makeup: 1 },
      overdrive: { modo: DIST, drive: 0.75, tone: 0.65, level: 0.6, mix: 0.6 },
      eq: { graves: 2, medios: 5, agudos: 3, presenca: 4 },
      amp: { ganho: 0.6, graves: 1, agudos: 2, mix: 0.85 },
    }),
  },
  {
    nome: 'Punk', categoria: 'Rock & Pesado', perfil: 'rock',
    descricao: 'Palheta rápida, válvula saturada e muitos médios para atravessar as guitarras.',
    baixo: b('palheta', 0.65, 0.85, 0.85),
    pedais: cadeia(['overdrive', 'eq', 'amp'], {
      overdrive: { modo: VALV, drive: 0.6, tone: 0.6, level: 0.65, mix: 0.5 },
      eq: { graves: 1, medios: 6, agudos: 2, presenca: 3 },
      amp: { ganho: 0.65, graves: 1, agudos: 2, mix: 0.9 },
    }),
  },
  {
    nome: 'Indie', categoria: 'Rock & Pesado', perfil: 'pop',
    descricao: 'Palheta com chorus e um overdrive suave: brilho e movimento.',
    baixo: b('palheta', 0.5, 0.75, 0.85),
    pedais: cadeia(['compressor', 'overdrive', 'chorus', 'amp'], {
      compressor: { threshold: -20, ratio: 4, attack: 10, release: 150, makeup: 1 },
      overdrive: { modo: OD, drive: 0.3, tone: 0.55, level: 0.6, mix: 0.35 },
      chorus: { velocidade: 0.9, profundidade: 0.55, mix: 0.45 },
      amp: { ganho: 0.35, mix: 0.6 },
    }),
  },
  // ───────── Reggae & Dub
  {
    nome: 'Dub', categoria: 'Reggae & Dub', perfil: 'reggae',
    descricao: 'Sub-oitava gorda, agudos cortados, delay e reverb de fundo.',
    baixo: b('dedos', 0.1, 0.2, 0.8),
    pedais: cadeia(['compressor', 'octaver', 'eq', 'amp', 'delay', 'reverb'], {
      compressor: { threshold: -26, ratio: 4, attack: 20, release: 300, makeup: 0 },
      octaver: { sub: 0.75, direto: 0.6, tom: 0.25 },
      eq: { graves: 3, medios: -2, agudos: -8, presenca: -10 },
      amp: { ganho: 0.3, graves: 3, agudos: -6, mix: 0.7 },
      delay: { tempo: 3, feedback: 0.4, tom: 0.25, mix: 0.18 },
      reverb: { tamanho: 2.8, brilho: 0.25, mix: 0.25 },
    }),
  },
  {
    nome: 'Roots Reggae', categoria: 'Reggae & Dub', perfil: 'reggae',
    descricao: 'Cordas lisas, captador do braço, tone fechado e abafador: o grave "redondo".',
    baixo: b('dedos', 0, 0.15, 0.9, { cordas: 'lisas', abafador: 0.35 }),
    pedais: cadeia(['compressor', 'eq', 'amp'], {
      compressor: { threshold: -22, ratio: 4, attack: 25, release: 300, makeup: 1 },
      eq: { graves: 5, medios: -3, agudos: -9, presenca: -10 },
      amp: { ganho: 0.3, graves: 4, agudos: -6, mix: 0.8 },
    }),
  },
  {
    nome: 'Steppers', categoria: 'Reggae & Dub', perfil: 'reggae',
    descricao: 'Sub forte, envelope sutil e delay pontilhado: dub de pista.',
    baixo: b('dedos', 0.15, 0.3, 0.8),
    pedais: cadeia(['compressor', 'octaver', 'envelope', 'amp', 'delay'], {
      compressor: { threshold: -24, ratio: 5, attack: 15, release: 250, makeup: 0 },
      octaver: { sub: 0.85, direto: 0.5, tom: 0.2 },
      envelope: { sensibilidade: 0.4, faixa: 2.5, ressonancia: 3, mix: 0.4 },
      amp: { ganho: 0.3, graves: 3, agudos: -5, mix: 0.7 },
      delay: { tempo: 3, feedback: 0.5, tom: 0.2, mix: 0.2 },
    }),
  },
  // ───────── Jazz & MPB
  {
    nome: 'Jazz', categoria: 'Jazz & MPB', perfil: 'jazz',
    descricao: 'Cordas lisas, captador do braço, amp limpo e um pouco de sala.',
    baixo: b('dedos', 0.2, 0.45, 0.9, { cordas: 'lisas' }),
    pedais: cadeia(['amp', 'reverb'], {
      amp: { ganho: 0.25, graves: 2, agudos: -2, mix: 0.7 },
      reverb: { tamanho: 1.2, brilho: 0.3, mix: 0.12 },
    }),
  },
  {
    nome: 'Fusion na Ponte', categoria: 'Jazz & MPB', perfil: 'jazz',
    descricao: 'Captador da ponte sozinho, médios "growl", chorus leve e compressão.',
    baixo: b('dedos', 0.95, 0.85, 0.85),
    pedais: cadeia(['compressor', 'chorus', 'eq', 'amp', 'reverb'], {
      compressor: { threshold: -20, ratio: 4, attack: 10, release: 160, makeup: 1 },
      chorus: { velocidade: 0.5, profundidade: 0.35, mix: 0.3 },
      eq: { graves: 1, medios: 5, agudos: 2, presenca: 1 },
      amp: { ganho: 0.3, mix: 0.55 },
      reverb: { tamanho: 1.5, brilho: 0.4, mix: 0.12 },
    }),
  },
  {
    nome: 'Bossa', categoria: 'Jazz & MPB', perfil: 'latino',
    descricao: 'Cordas lisas, abafador leve, tone macio: notas curtas e redondas.',
    baixo: b('dedos', 0.3, 0.4, 0.9, { cordas: 'lisas', abafador: 0.3 }),
    pedais: cadeia(['compressor', 'amp', 'reverb'], {
      compressor: { threshold: -20, ratio: 3, attack: 20, release: 250, makeup: 1 },
      amp: { ganho: 0.25, graves: 2, agudos: -3, mix: 0.7 },
      reverb: { tamanho: 1, brilho: 0.3, mix: 0.1 },
    }),
  },
  {
    nome: 'Samba Rock', categoria: 'Jazz & MPB', perfil: 'latino',
    descricao: 'Dedos com ataque, médios à frente e compressão rápida para o suingue.',
    baixo: b('dedos', 0.6, 0.75, 0.85),
    pedais: cadeia(['compressor', 'eq', 'amp'], {
      compressor: { threshold: -22, ratio: 5, attack: 5, release: 110, makeup: 2 },
      eq: { graves: 2, medios: 4, agudos: 2, presenca: 2 },
      amp: { ganho: 0.3, mix: 0.55 },
    }),
  },
  // ───────── Efeitos & Synth
  {
    nome: 'Synth Bass', categoria: 'Efeitos & Synth', perfil: 'funk',
    descricao: 'Oitava abaixo + fuzz baixo + filtro de envelope: soa como um sintetizador.',
    baixo: b('dedos', 0.5, 0.7, 0.8),
    pedais: cadeia(['compressor', 'octaver', 'overdrive', 'envelope', 'amp'], {
      compressor: { threshold: -26, ratio: 8, attack: 3, release: 100, makeup: 2 },
      octaver: { sub: 0.8, direto: 0.3, tom: 0.45 },
      overdrive: { modo: FUZZ, drive: 0.5, tone: 0.4, level: 0.55, mix: 0.8 },
      envelope: { sensibilidade: 0.75, faixa: 4, ressonancia: 7, mix: 1 },
      amp: { ganho: 0.25, mix: 0.4 },
    }, ['compressor', 'octaver', 'overdrive', 'envelope']),
  },
  {
    nome: 'Chorus 80', categoria: 'Efeitos & Synth', perfil: 'pop',
    descricao: 'Palheta brilhante, compressão e chorus largo: o som das baladas dos anos 80.',
    baixo: b('palheta', 0.6, 0.9, 0.85),
    pedais: cadeia(['compressor', 'chorus', 'eq', 'amp', 'reverb'], {
      compressor: { threshold: -26, ratio: 6, attack: 5, release: 150, makeup: 2 },
      chorus: { velocidade: 1.1, profundidade: 0.75, mix: 0.55 },
      eq: { graves: 2, medios: -2, agudos: 4, presenca: 4 },
      amp: { ganho: 0.2, mix: 0.4 },
      reverb: { tamanho: 1.8, brilho: 0.5, mix: 0.15 },
    }),
  },
  {
    nome: 'Psicodélico', categoria: 'Efeitos & Synth', perfil: 'rock',
    descricao: 'Fuzz e phaser lento girando, amp valvulado e um pouco de delay.',
    baixo: b('dedos', 0.55, 0.7, 0.8),
    pedais: cadeia(['overdrive', 'phaser', 'amp', 'delay'], {
      overdrive: { modo: FUZZ, drive: 0.65, tone: 0.5, level: 0.6, mix: 0.55 },
      phaser: { velocidade: 0.35, profundidade: 0.8, ressonancia: 0.55, mix: 0.7 },
      amp: { ganho: 0.55, graves: 2, agudos: 0, mix: 0.85 },
      delay: { tempo: 4, feedback: 0.3, tom: 0.4, mix: 0.15 },
    }),
  },
  {
    nome: 'Jato', categoria: 'Efeitos & Synth', perfil: 'rock',
    descricao: 'Flanger com muita realimentação sobre um overdrive: o "avião decolando".',
    baixo: b('palheta', 0.6, 0.8, 0.8),
    pedais: cadeia(['overdrive', 'flanger', 'amp'], {
      overdrive: { modo: OD, drive: 0.5, tone: 0.55, level: 0.65, mix: 0.5 },
      flanger: { velocidade: 0.15, profundidade: 0.85, realimentacao: 0.8, mix: 0.6 },
      amp: { ganho: 0.45, mix: 0.75 },
    }),
  },
  {
    nome: 'Ambiente', categoria: 'Efeitos & Synth', perfil: 'balada',
    descricao: 'Notas longas e macias com chorus, delay e um reverb enorme.',
    baixo: b('dedos', 0.3, 0.5, 0.85),
    pedais: cadeia(['compressor', 'chorus', 'amp', 'delay', 'reverb'], {
      compressor: { threshold: -24, ratio: 4, attack: 30, release: 400, makeup: 1 },
      chorus: { velocidade: 0.3, profundidade: 0.6, mix: 0.4 },
      amp: { ganho: 0.2, mix: 0.5 },
      delay: { tempo: 5, feedback: 0.55, tom: 0.3, mix: 0.25 },
      reverb: { tamanho: 5, brilho: 0.35, mix: 0.4 },
    }),
  },
];

for (const p of PRESETS) PERFIL_DO_PRESET[p.nome] = p.perfil;
