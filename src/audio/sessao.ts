/**
 * Orquestra a gravação: Transport (contagem + metrônomo) → microfone → detecção → tomada.
 * Tudo referenciado ao relógio de áudio do Tone.
 */
import * as Tone from 'tone';
import { Microfone } from './recorder';
import { retomarContexto } from './contexto';
import { Metronomo } from './metronomo';
import { detectar } from './detectar';
import { paraNotasCruas } from './detect';
import { detectarBpm } from './tom-bpm';
import { salvarAudio } from '../db/dexie';
import { novoId } from '../util/notas';
import type { Detector, Tomada } from '../tipos';

let mic: Microfone | null = null;
let metronomo: Metronomo | null = null;

export async function abrirMicrofone(): Promise<Microfone> {
  if (mic && !mic.ativo) { mic.fechar(); mic = null; } // microfone encerrado pelo sistema: reabre
  mic ??= await Microfone.abrir();
  return mic;
}
export const microfoneAtual = () => mic;

export interface ConfigGravacao {
  bpm: number;
  batidasPorCompasso: number;
  comMetronomo: boolean;
  contagem: boolean;
  compassosLoop: number;
  volumeMetronomoDb: number;
  latenciaSeg: number;
  detector: Detector;
  aoBater: (batidaMusical: number) => void;
  aoFimAutomatico: () => void;
}

interface Ativa { cfg: ConfigGravacao; batidaZeroCtx: number; fimId: number | null }
let ativa: Ativa | null = null;

export async function comecarGravacao(cfg: ConfigGravacao) {
  const m = await abrirMicrofone();
  metronomo ??= new Metronomo();
  metronomo.ativo = cfg.comMetronomo;
  metronomo.volumeDb = cfg.volumeMetronomoDb;
  const t = Tone.getTransport();
  t.stop(); t.loop = false; t.position = 0;
  t.bpm.value = cfg.bpm;
  const contagem = cfg.comMetronomo && cfg.contagem ? cfg.batidasPorCompasso : 0;
  metronomo.agendar(cfg.batidasPorCompasso, (b) => cfg.aoBater(b - contagem));
  let fimId: number | null = null;
  if (cfg.compassosLoop > 0) {
    const fimBatidas = contagem + cfg.compassosLoop * cfg.batidasPorCompasso;
    fimId = t.scheduleOnce(() => Tone.getDraw().schedule(cfg.aoFimAutomatico, Tone.now()), (fimBatidas * 60) / cfg.bpm);
  }
  // abrir o microfone pode ter suspendido o áudio: sem isto o metrônomo fica mudo
  const somOk = await retomarContexto();
  m.iniciarGravacao();
  const inicio = Tone.now() + 0.1;
  t.start(inicio);
  ativa = { cfg, batidaZeroCtx: inicio + (contagem * 60) / cfg.bpm, fimId };
  return { somOk };
}

export async function pararGravacao(projetoId: string): Promise<{ tomada: Tomada; bpmDetectado?: number; aviso?: string } | null> {
  const t = Tone.getTransport();
  t.stop();
  metronomo?.cancelar();
  if (!mic || !ativa) return null;
  const { cfg, batidaZeroCtx, fimId } = ativa;
  if (fimId !== null) t.clear(fimId);
  ativa = null;
  const g = mic.pararGravacao();
  if (g.dados.length < g.sr * 0.3 || g.inicioCtx < 0) return null;

  const det = await detectar(g.dados, g.sr, { comMetronomo: cfg.comMetronomo }, cfg.detector);
  const segs = det.segs;
  let bpm = cfg.bpm;
  let offsetSeg = batidaZeroCtx - g.inicioCtx + cfg.latenciaSeg;
  let bpmDetectado: number | undefined;
  if (!cfg.comMetronomo) {
    // gravação livre: BPM e batida 0 vêm dos ataques cantados
    const r = detectarBpm(segs.map((s) => ({ t: s.inicioSeg, peso: s.vel })));
    if (r) { bpm = r.bpm; offsetSeg = r.fase; bpmDetectado = r.bpm; }
    else if (segs.length) offsetSeg = segs[0].inicioSeg;
  }
  const audioId = novoId();
  await salvarAudio({ id: audioId, projetoId, sr: g.sr, dados: g.dados });
  const tomada: Tomada = {
    id: novoId(),
    criadaEm: Date.now(),
    audioId,
    sampleRate: g.sr,
    duracaoSeg: g.dados.length / g.sr,
    offsetSeg,
    latenciaSeg: cfg.latenciaSeg,
    bpmGravacao: bpm,
    comMetronomo: cfg.comMetronomo,
    detector: det.detector,
    notas: paraNotasCruas(segs, offsetSeg, bpm, novoId),
  };
  return { tomada, bpmDetectado, aviso: det.aviso };
}
