/**
 * Índice dos samples (manifest.json) e escolha do sample de cada nota: mesma corda e
 * articulação, sample mais próximo em altura (transposto por playbackRate), camada de
 * velocity pela força e round-robin determinístico pelo id da nota (export = escuta).
 */
import type { Estilo, NotaBaixo } from '../tipos';
import { NOMES_EN } from '../util/notas';
import { aleatorioEstavel } from '../midi/quantizacao';

export const PASTAS_ART = ['dedos', 'slap', 'pop', 'palheta', 'ghost', 'mute', 'slide'] as const;
export type PastaArt = (typeof PASTAS_ART)[number];
const CORDAS = ['E', 'A', 'D', 'G'];

export interface ManifestoSamples {
  nome?: string;
  licenca?: string;
  sampleRate?: number;
  arquivos: string[];
}

export interface Sample { arquivo: string; corda: number; art: PastaArt; midi: number; camada: number; rr: number }
export interface IndiceSamples { nome: string; licenca: string; samples: Sample[]; camadas: Partial<Record<PastaArt, number>> }

/** "E1" "F#2" → MIDI (C4 = 60) */
export function nomeParaMidi(nome: string): number | null {
  const m = /^([A-G])(#?)(-?\d)$/.exec(nome);
  if (!m) return null;
  const pc = NOMES_EN.indexOf(m[1] + m[2]);
  return pc < 0 ? null : pc + 12 * (Number(m[3]) + 1);
}

/** "E/dedos/E1_v1_rr2.wav" → Sample */
export function lerCaminho(arquivo: string): Sample | null {
  const m = /^([EADG])\/([a-z]+)\/([A-G]#?-?\d)_v(\d+)_rr(\d+)\.(wav|flac|ogg|mp3|m4a)$/i.exec(arquivo.trim());
  if (!m) return null;
  const art = m[2].toLowerCase() as PastaArt;
  const midi = nomeParaMidi(m[3].toUpperCase());
  if (!PASTAS_ART.includes(art) || midi === null) return null;
  return { arquivo, corda: CORDAS.indexOf(m[1].toUpperCase()), art, midi, camada: Number(m[4]), rr: Number(m[5]) };
}

export function criarIndice(man: ManifestoSamples): { indice: IndiceSamples; ignorados: string[] } {
  const samples: Sample[] = [], ignorados: string[] = [];
  for (const a of man.arquivos ?? []) {
    const s = lerCaminho(a);
    if (s) samples.push(s); else ignorados.push(a);
  }
  const camadas: IndiceSamples['camadas'] = {};
  for (const s of samples) camadas[s.art] = Math.max(camadas[s.art] ?? 0, s.camada);
  return { indice: { nome: man.nome ?? 'Samples', licenca: man.licenca ?? '', samples, camadas }, ignorados };
}

export interface Escolha { sample: Sample; taxa: number; ganho: number; art: PastaArt }

/** pasta preferida para a nota (com as alternativas, em ordem) */
function pastas(n: NotaBaixo, estilo: Estilo): PastaArt[] {
  const base: PastaArt = estilo === 'slap' ? 'slap' : estilo === 'palheta' ? 'palheta' : 'dedos';
  if (n.articulacao === 'ghost') return ['ghost', 'mute', base, 'dedos'];
  if (n.articulacao === 'mute') return ['mute', base, 'dedos'];
  if (n.articulacao === 'slide') return ['slide', base, 'dedos'];
  // slap: polegar nas cordas graves, puxada (pop) nas agudas
  if (estilo === 'slap' && n.corda >= 2) return ['pop', 'slap', 'dedos', 'palheta'];
  return [base, 'dedos', 'palheta', 'slap'];
}

export function escolherSample(ind: IndiceSamples, n: NotaBaixo, estilo: Estilo): Escolha | null {
  for (const art of pastas(n, estilo)) {
    const daArt = ind.samples.filter((s) => s.art === art);
    if (!daArt.length) continue;
    // mesma corda se houver; senão qualquer corda
    const naCorda = daArt.filter((s) => s.corda === n.corda);
    const grupo = naCorda.length ? naCorda : daArt;
    // ghost: sem altura definida, não transpõe além de ±5 semitons
    const dist = (s: Sample) => Math.abs(s.midi - n.midi);
    const melhor = Math.min(...grupo.map(dist));
    const perto = grupo.filter((s) => dist(s) === melhor);
    // camada de velocity
    const nCamadas = ind.camadas[art] ?? 1;
    const alvo = Math.min(nCamadas, Math.max(1, Math.ceil(n.vel * nCamadas)));
    const camadasDisp = [...new Set(perto.map((s) => s.camada))];
    const camada = camadasDisp.reduce((a, b) => (Math.abs(b - alvo) < Math.abs(a - alvo) ? b : a));
    const rrs = perto.filter((s) => s.camada === camada).sort((a, b) => a.rr - b.rr);
    const sample = rrs[Math.floor(aleatorioEstavel(n.id, 17) * rrs.length) % rrs.length];
    let semitons = n.midi - sample.midi;
    if (art === 'ghost') semitons = Math.max(-5, Math.min(5, semitons));
    // a camada cobre uma faixa de força; o resto do ajuste fino vem do ganho
    const centro = (camada - 0.5) / nCamadas;
    const ganho = Math.max(0.25, Math.min(1.6, (0.35 + n.vel) / (0.35 + centro)));
    return { sample, taxa: Math.pow(2, semitons / 12), ganho, art };
  }
  return null;
}
