/** API de detecção no thread principal: roda o YIN num Web Worker. */
import { detectarNotas, type NotaSeg, type OpcoesDeteccao } from './detect';
import DetectWorker from './detect.worker.ts?worker';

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
