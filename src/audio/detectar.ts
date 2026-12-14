/** API de detecção no thread principal: roda o YIN num Web Worker. */
import { detectarNotas, type NotaSeg, type OpcoesDeteccao } from './detect';
import DetectWorker from './detect.worker.ts?worker';
import BasicPitchWorker from './basicpitch.worker.ts?worker';
import type { Detector } from '../tipos';

let worker: Worker | null = null;
let seq = 0;

export function detectarNoWorker(dados: Float32Array, sr: number, opcoes: OpcoesDeteccao = {}): Promise<NotaSeg[]> {
  try {
    worker ??= new DetectWorker();
  } catch {
    return Promise.resolve(detectarNotas(dados, sr, opcoes));
  }
  const id = ++seq;
  const w = worker;
  return new Promise((ok, falha) => {
    const ouvir = (e: MessageEvent) => {
      if (e.data.id !== id) return;
      w.removeEventListener('message', ouvir);
      if (e.data.erro) falha(new Error(e.data.erro));
      else ok(e.data.segs);
    };
    w.addEventListener('message', ouvir);
    w.postMessage({ id, dados, sr, opcoes });
  });
}

/* ───────────── basic-pitch (IA) com autoteste e fallback GPU → CPU → YIN ───────────── */

export interface EstadoIA {
  estado: 'desligado' | 'carregando' | 'pronto' | 'falhou';
  backend?: string;
  tentativas?: { backend: string; erro?: string; ms?: number }[];
}

type OuvinteIA = (e: EstadoIA) => void;
const ouvintesIA = new Set<OuvinteIA>();
export let estadoIA: EstadoIA = { estado: 'desligado' };
const mudarIA = (e: EstadoIA) => { estadoIA = e; ouvintesIA.forEach((f) => f(e)); };
export const ouvirIA = (f: OuvinteIA) => { ouvintesIA.add(f); return () => { ouvintesIA.delete(f); }; };

let bp: Worker | null = null;
let iniciando: Promise<boolean> | null = null;
export const URL_MODELO = () => new URL(`${import.meta.env.BASE_URL}models/basic-pitch/model.json`, location.href).href;

function pedir<T>(w: Worker, msg: Record<string, unknown>, transferir: Transferable[] = []): Promise<T> {
  const id = ++seq;
  return new Promise((ok, falha) => {
    const ouvir = (e: MessageEvent) => {
      if (e.data.id !== id) return;
      w.removeEventListener('message', ouvir);
      if (e.data.erro) falha(new Error(e.data.erro)); else ok(e.data as T);
    };
    w.addEventListener('message', ouvir);
    w.postMessage({ id, ...msg }, transferir);
  });
}

/** tempo máximo do autoteste por backend (a GPU de alguns aparelhos trava em vez de falhar) */
export const LIMITE_AUTOTESTE_MS = 25_000;

/**
 * Carrega o modelo e roda o autoteste, um backend por vez (WebGL, depois CPU), cada um
 * num worker novo: se um travar, o worker é encerrado e o próximo é tentado.
 */
export function iniciarIA(backends = ['webgl', 'cpu']): Promise<boolean> {
  if (estadoIA.estado === 'pronto') return Promise.resolve(true);
  if (iniciando) return iniciando;
  mudarIA({ estado: 'carregando' });
  iniciando = (async () => {
    const tentativas: NonNullable<EstadoIA['tentativas']> = [];
    for (const b of backends) {
      bp?.terminate();
      bp = new BasicPitchWorker();
      try {
        let timer = 0;
        const limite = new Promise<never>((_, falha) => { timer = window.setTimeout(() => falha(new Error('tempo esgotado')), LIMITE_AUTOTESTE_MS); });
        const r = await Promise.race([pedir<{ ok: boolean; tentativas: NonNullable<EstadoIA['tentativas']> }>(bp, { tipo: 'iniciar', url: URL_MODELO(), backends: [b] }), limite]);
        clearTimeout(timer);
        tentativas.push(...r.tentativas);
        if (r.ok) { mudarIA({ estado: 'pronto', backend: b, tentativas }); return true; }
      } catch (e) {
        tentativas.push({ backend: b, erro: String((e as Error).message) });
      }
      mudarIA({ estado: 'carregando', tentativas });
    }
    bp?.terminate();
    bp = null;
    mudarIA({ estado: 'falhou', tentativas });
    return false;
  })().finally(() => { iniciando = null; });
  return iniciando;
}

export interface ResultadoDeteccao { segs: NotaSeg[]; detector: Detector; aviso?: string }

/** detecta com o detector escolhido; se a IA falhar, cai no YIN e avisa */
export async function detectar(dados: Float32Array, sr: number, opcoes: OpcoesDeteccao, detector: Detector): Promise<ResultadoDeteccao> {
  if (detector === 'basicpitch') {
    try {
      if (!(await iniciarIA())) throw new Error('IA indisponível neste aparelho');
      const r = await pedir<{ segs: NotaSeg[] }>(bp!, { tipo: 'detectar', dados, sr, comMetronomo: !!opcoes.comMetronomo });
      return { segs: r.segs, detector: 'basicpitch' };
    } catch (e) {
      return { segs: await detectarNoWorker(dados, sr, opcoes), detector: 'yin', aviso: `IA falhou (${(e as Error).message}); usei o YIN.` };
    }
  }
  return { segs: await detectarNoWorker(dados, sr, opcoes), detector: 'yin' };
}
