/**
 * Kit de render: transforma um VST de baixo (no computador) num banco de samples do Pison.
 *
 * 1. O app gera um MIDI com todas as notas do kit, cada uma num horário fixo.
 * 2. No computador, o usuário põe esse MIDI numa trilha com o VST (uma articulação por
 *    vez: dedos, slap, palheta…) e exporta o áudio em WAV, a partir do compasso 1.
 * 3. O app lê o WAV, acha cada nota pelo horário conhecido e corta os samples sozinho.
 *
 * Funções puras (testadas no Node). Nada disso vai para o GitHub: o banco fica só no aparelho.
 */
import { Midi } from '@tonejs/midi';
import { Yin } from '../audio/yin';
import { freqParaMidi } from '../util/notas';
import type { PastaArt } from './sampler-indice';

/** notas do kit: de Mi1 a Dó#4, a cada 3 semitons (o sampler transpõe no máximo ±1,5) */
export const KIT_NOTAS = Array.from({ length: 12 }, (_, i) => 28 + i * 3);
/** camadas de força (velocity MIDI) */
export const KIT_VELS = [45, 85, 120];
/** variações por nota e camada */
export const KIT_RR = 2;
export const KIT_BPM = 120;
/** cada nota tem uma janela de 4 s: 3 s soando + 1 s de silêncio */
export const PASSO_SEG = 4;
export const NOTA_SEG = 3;
/** a primeira nota começa no compasso 2 (2 s a 120 BPM): dá folga para o VST "acordar" */
export const INICIO_SEG = 2;
/** duração guardada de cada sample */
export const SAMPLE_SEG = 3.2;

export const ARTS_KIT: { art: PastaArt; rotulo: string; dica: string }[] = [
  { art: 'dedos', rotulo: 'Dedos', dica: 'a articulação principal: comece por ela' },
  { art: 'slap', rotulo: 'Slap (polegar)', dica: 'polegar; o pop pode ir em "Pop"' },
  { art: 'pop', rotulo: 'Pop (puxada)', dica: 'opcional' },
  { art: 'palheta', rotulo: 'Palheta', dica: '' },
  { art: 'mute', rotulo: 'Mute (palm mute)', dica: 'notas curtas e abafadas' },
  { art: 'ghost', rotulo: 'Ghost (dead note)', dica: 'nota morta, sem altura' },
];

export interface SlotKit { i: number; midi: number; camada: number; rr: number; vel: number; t: number }

export function sequenciaKit(): SlotKit[] {
  const r: SlotKit[] = [];
  for (const midi of KIT_NOTAS) {
    for (let c = 0; c < KIT_VELS.length; c++) {
      for (let rr = 1; rr <= KIT_RR; rr++) {
        const i = r.length;
        r.push({ i, midi, camada: c + 1, rr, vel: KIT_VELS[c], t: INICIO_SEG + i * PASSO_SEG });
      }
    }
  }
  return r;
}

export const duracaoKitSeg = () => INICIO_SEG + sequenciaKit().length * PASSO_SEG;

/** o arquivo .mid do kit */
export function gerarMidiKit(): Uint8Array {
  const midi = new Midi();
  midi.header.setTempo(KIT_BPM);
  midi.header.timeSignatures.push({ ticks: 0, timeSignature: [4, 4] });
  midi.header.name = 'Pison - kit de render';
  const tr = midi.addTrack();
  tr.name = 'Kit Pison (exporte a partir do compasso 1)';
  tr.channel = 0;
  for (const s of sequenciaKit()) tr.addNote({ midi: s.midi, time: s.t, duration: NOTA_SEG, velocity: s.vel / 127 });
  return midi.toArray();
}

/** corda em que a nota costuma ser tocada (posição aberta / primeiras casas) */
export function cordaPara(midi: number): number {
  if (midi < 33) return 0;
  if (midi < 38) return 1;
  if (midi < 43) return 2;
  return 3;
}

export interface AmostraKit { midi: number; camada: number; rr: number; corda: number; dados: Float32Array }
export interface ResultadoFatiar {
  amostras: AmostraKit[];
  /** notas do kit que não soaram no WAV */
  faltando: SlotKit[];
  /** notas que soaram em outra altura (VST transposto? oitava trocada?) */
  foraDoTom: { slot: SlotKit; ouvido: number }[];
  /** deslocamento achado entre o WAV e o kit (s) */
  deslocamento: number;
}

const pico = (x: Float32Array, a: number, b: number) => {
  let m = 0;
  for (let i = Math.max(0, a); i < Math.min(x.length, b); i++) { const v = Math.abs(x[i]); if (v > m) m = v; }
  return m;
};

/** altura ouvida (MIDI) num trecho, ou null */
function alturaEm(x: Float32Array, sr: number, ini: number): number | null {
  const yin = new Yin(sr, Math.round(sr * 0.05), { minHz: 35, maxHz: 1000 });
  const votos: number[] = [];
  for (let k = 0; k < 6; k++) {
    const r = yin.analisar(x, ini + Math.round(k * sr * 0.03));
    if (r && r.confianca > 0.6) votos.push(freqParaMidi(r.freq));
  }
  if (votos.length < 3) return null;
  votos.sort((a, b) => a - b);
  return votos[Math.floor(votos.length / 2)];
}

/**
 * Corta o WAV do render nos samples do kit. Aceita o WAV com ou sem o silêncio inicial
 * (o primeiro ataque encontrado é a primeira nota do kit).
 */
export function fatiarRender(x: Float32Array, sr: number, opcoes: { conferirAltura?: boolean } = {}): ResultadoFatiar {
  const slots = sequenciaKit();
  const geral = pico(x, 0, x.length);
  if (geral < 1e-4) return { amostras: [], faltando: slots, foraDoTom: [], deslocamento: 0 };
  // 1º ataque do arquivo = 1ª nota do kit
  let i0 = 0;
  while (i0 < x.length && Math.abs(x[i0]) < geral * 0.02) i0++;
  const deslocamento = i0 / sr - INICIO_SEG;
  const amostras: AmostraKit[] = [], faltando: SlotKit[] = [], foraDoTom: ResultadoFatiar['foraDoTom'] = [];
  const len = Math.round(SAMPLE_SEG * sr);
  const fade = Math.round(0.08 * sr);
  for (const s of slots) {
    const ini = Math.round((s.t + deslocamento - 0.15) * sr);
    const fimJanela = Math.round((s.t + deslocamento + PASSO_SEG - 0.3) * sr);
    const p = pico(x, ini, Math.min(fimJanela, ini + Math.round(0.8 * sr)));
    if (p < Math.max(1e-4, geral * 0.003)) { faltando.push(s); continue; }
    let a = ini;
    while (a < fimJanela && Math.abs(x[a]) < p * 0.05) a++;
    a = Math.max(0, a - Math.round(0.002 * sr));
    const n = Math.min(len, fimJanela - a, x.length - a);
    if (n < sr * 0.1) { faltando.push(s); continue; }
    const d = x.slice(a, a + n);
    for (let k = 0; k < Math.min(fade, n); k++) d[n - 1 - k] *= k / fade;
    if (opcoes.conferirAltura !== false) {
      const ouvido = alturaEm(d, sr, Math.round(0.06 * sr));
      if (ouvido !== null) {
        const dif = ouvido - s.midi;
        // tolera erro de oitava do detector nas notas graves (harmônico forte)
        const resto = Math.abs(dif - 12 * Math.round(dif / 12));
        if (resto > 0.6 || Math.abs(dif) > 12.6) foraDoTom.push({ slot: s, ouvido });
      }
    }
    amostras.push({ midi: s.midi, camada: s.camada, rr: s.rr, corda: cordaPara(s.midi), dados: d });
  }
  return { amostras, faltando, foraDoTom, deslocamento };
}

/** Float32 → PCM 16 bits (o banco no aparelho ocupa metade) */
export function paraPcm16(x: Float32Array): { pcm: Int16Array; escala: number } {
  let m = 0;
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
  const escala = m > 0 ? m : 1;
  const pcm = new Int16Array(x.length);
  for (let i = 0; i < x.length; i++) pcm[i] = Math.round((x[i] / escala) * 32767);
  return { pcm, escala };
}

export function dePcm16(pcm: Int16Array, escala: number): Float32Array {
  const x = new Float32Array(pcm.length);
  const k = escala / 32767;
  for (let i = 0; i < pcm.length; i++) x[i] = pcm[i] * k;
  return x;
}
