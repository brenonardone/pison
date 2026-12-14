/**
 * basic-pitch (Spotify, TensorFlow.js) num Web Worker. Backends em ordem: WebGL (GPU) → CPU.
 * Cada backend passa por um autoteste com voz sintética antes de ser usado.
 */
import * as tf from '@tensorflow/tfjs';
import { BasicPitch, addPitchBendsToNoteEvents, noteFramesToTime, outputToNotesPoly } from '@spotify/basic-pitch';
import { autotesteOk, bpParaSegmentos, sinalAutoteste, SR_BASIC_PITCH, type NotaBP } from './basicpitch-notas';
import { paraTaxa, removerClique } from './dsp';

let modelo: BasicPitch | null = null;
let backend: string | null = null;

async function rodar(x: Float32Array) {
  if (!modelo) throw new Error('modelo não carregado');
  const frames: number[][] = [], onsets: number[][] = [], contornos: number[][] = [];
  await modelo.evaluateModel(x, (f, o, c) => { frames.push(...f); onsets.push(...o); contornos.push(...c); }, () => {});
  const notas = noteFramesToTime(addPitchBendsToNoteEvents(contornos, outputToNotesPoly(frames, onsets, 0.5, 0.3, 11, true, null, null, true))) as NotaBP[];
  return bpParaSegmentos(notas);
}

async function iniciar(urlModelo: string, preferidos: string[]) {
  const tentativas: { backend: string; erro?: string; ms?: number }[] = [];
  for (const b of preferidos) {
    const t0 = performance.now();
    try {
      if (!(await tf.setBackend(b))) throw new Error('backend indisponível');
      await tf.ready();
      modelo = new BasicPitch(tf.loadGraphModel(urlModelo));
      await modelo.model;
      const segs = await rodar(sinalAutoteste());
      if (!autotesteOk(segs)) throw new Error(`autoteste falhou (${segs.map((s) => Math.round(s.midi)).join(',') || 'nenhuma nota'})`);
      backend = b;
      tentativas.push({ backend: b, ms: Math.round(performance.now() - t0) });
      return { ok: true, backend: b, tentativas };
    } catch (e) {
      tentativas.push({ backend: b, erro: String((e as Error).message ?? e) });
      modelo = null;
    }
  }
  return { ok: false, backend: null, tentativas };
}

self.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  try {
    if (m.tipo === 'iniciar') postMessage({ id: m.id, ...(await iniciar(m.url, m.backends)) });
    else if (m.tipo === 'detectar') {
      if (!backend) throw new Error('basic-pitch não iniciado');
      let x: Float32Array = m.dados;
      if (m.comMetronomo) x = removerClique(x, m.sr);
      x = paraTaxa(x, m.sr, SR_BASIC_PITCH);
      postMessage({ id: m.id, segs: await rodar(x), backend });
    }
  } catch (err) {
    postMessage({ id: m.id, erro: String((err as Error).message ?? err) });
  }
};
