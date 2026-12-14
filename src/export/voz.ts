/**
 * Voz original alinhada ao projeto: a batida 0 cai na amostra 0 (como o WAV do baixo),
 * e cada compasso vem da tomada escolhida no Mix. Só tomadas no BPM do projeto
 * (com outro BPM a voz não acompanharia a grade).
 */
import type { Camada, Projeto } from '../tipos';
import { planoDeVoz, tomadaPorId } from '../midi/composicao';
import { reamostrar } from './wav';

export type LeitorAudio = (id: string) => Promise<{ sr: number; dados: Float32Array } | undefined>;

export async function vozAlinhada(p: Projeto, c: Camada, ler: LeitorAudio, sr = 44100): Promise<{ dados: Float32Array; ignoradas: number }> {
  const spb = 60 / p.bpm;
  const plano = planoDeVoz(p, c);
  const fimSeg = plano.length ? plano[plano.length - 1].ate * p.compassoBatidas * spb : 0;
  const saida = new Float32Array(Math.ceil(fimSeg * sr));
  const cache = new Map<string, Float32Array | null>();
  let ignoradas = 0;
  const fade = Math.round(0.005 * sr);
  for (const s of plano) {
    const t = tomadaPorId(p, s.tomadaId);
    if (!t) continue;
    if (Math.abs(t.bpmGravacao - p.bpm) >= 0.5) { ignoradas++; continue; }
    if (!cache.has(t.audioId)) {
      const a = await ler(t.audioId);
      cache.set(t.audioId, a ? reamostrar(a.dados, a.sr, sr) : null);
    }
    const audio = cache.get(t.audioId);
    if (!audio) continue;
    const ini = Math.round(s.de * p.compassoBatidas * spb * sr);
    const fim = Math.round(s.ate * p.compassoBatidas * spb * sr);
    const off = Math.round(t.offsetSeg * sr);
    for (let i = ini; i < fim && i < saida.length; i++) {
      const j = i + off;
      if (j < 0 || j >= audio.length) continue;
      // cross-fade curto nas emendas entre tomadas
      const g = Math.min(1, (i - ini + 1) / fade, (fim - i) / fade);
      saida[i] += audio[j] * g;
    }
  }
  return { dados: saida, ignoradas };
}
