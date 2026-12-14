import { detectarNotas, type OpcoesDeteccao } from './detect';

self.onmessage = (e: MessageEvent<{ id: number; dados: Float32Array; sr: number; opcoes: OpcoesDeteccao }>) => {
  const { id, dados, sr, opcoes } = e.data;
  try {
    postMessage({ id, segs: detectarNotas(dados, sr, opcoes) });
  } catch (err) {
    postMessage({ id, erro: String(err) });
  }
};
