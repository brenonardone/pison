/** Teste de latência: toca cliques pelo alto-falante, grava e correlaciona. */
import * as Tone from 'tone';
import { cliqueTeste, estimarLatencia, type ResultadoLatencia } from './latencia';
import type { Microfone } from './recorder';

export async function medirLatencia(mic: Microfone): Promise<ResultadoLatencia | null> {
  const ctx = Tone.getContext();
  const sr = ctx.sampleRate;
  const tpl = cliqueTeste(sr);
  const buf = ctx.createBuffer(1, tpl.length, sr);
  buf.copyToChannel(tpl as Float32Array<ArrayBuffer>, 0);
  const tbuf = new Tone.ToneAudioBuffer(buf);
  const ganho = new Tone.Gain(0.9).toDestination();

  const t = Tone.getTransport();
  t.stop(); t.loop = false; t.position = 0;
  const vezes = [0.3, 0.75, 1.2, 1.65, 2.1, 2.55];
  const ids = vezes.map((v) => t.scheduleOnce((tempo) => {
    new Tone.ToneBufferSource(tbuf).connect(ganho).start(tempo);
  }, v));

  mic.iniciarGravacao();
  await new Promise((r) => setTimeout(r, 80)); // garante o primeiro pacote
  const inicio = Tone.now() + 0.05;
  t.start(inicio);
  await new Promise((r) => setTimeout(r, 3300));
  t.stop();
  ids.forEach((id) => t.clear(id));
  const g = mic.pararGravacao();
  ganho.dispose();
  const esperados = vezes.map((v) => inicio + v - g.inicioCtx);
  return estimarLatencia(g.dados, g.sr, esperados);
}
