/**
 * Render offline (Tone.Offline): mesma linha, mesmo motor, mesma cadeia de pedais e
 * mesmo estágio final da escuta. Usado no export (marco 5) e nos testes.
 */
import * as Tone from 'tone';
import { MotorKarplus, eventoDe } from '../baixo/karplus';
import { CadeiaPedais } from '../pedais/cadeia';
import { normalizarCadeia } from '../pedais/definicoes';
import { SaidaMestre } from './saida';
import { ganhoCamada, linhasDoProjeto } from './player';
import { audiveis } from '../midi/composicao';
import { baixoDe } from '../store/projeto';
import { fimEmCompassos } from '../midi/agendador';
import type { Projeto } from '../tipos';

export interface OpcoesRender { sampleRate?: number; caudaSeg?: number; ir?: AudioBuffer | null }

export async function renderizarOffline(p: Projeto, o: OpcoesRender = {}): Promise<AudioBuffer> {
  const linhas = linhasDoProjeto(p);
  const soam = audiveis(linhas.map((l) => l.camada));
  const spb = 60 / p.bpm;
  const todas = linhas.flatMap((l) => l.notas).filter((n) => n.inicio >= 0);
  const fim = fimEmCompassos(todas, p.compassoBatidas) * spb;
  const duracao = fim + (o.caudaSeg ?? 2);
  const params = baixoDe(p);
  const faixas = linhas.filter((l) => soam.has(l.camada.id)).map((l) => ({
    ganho: ganhoCamada(l.camada.volume),
    eventos: l.notas.filter((n) => n.inicio >= 0).map((n) => eventoDe(n, n.inicio * spb, Math.max(0.03, n.duracao * spb), params.estilo)),
  }));
  const buf = await Tone.Offline(async ({ transport }) => {
    const ctx = Tone.getContext();
    transport.bpm.value = p.bpm;
    const cadeia = new CadeiaPedais(ctx, o.ir ?? null);
    cadeia.definirBpm(p.bpm);
    await cadeia.aplicar(normalizarCadeia(p.pedais), true);
    const saida = new SaidaMestre(ctx);
    // um motor por camada audível, com o volume da camada (como na escuta)
    for (const f of faixas) {
      const motor = await MotorKarplus.criar(ctx, f.eventos);
      const g = new Tone.Gain({ context: ctx, gain: f.ganho });
      motor.saida.connect(g);
      g.connect(cadeia.entrada);
      motor.definirParams(params);
    }
    cadeia.saida.connect(saida.entrada);
    saida.limitador.toDestination();
    transport.start(0);
  }, duracao, 2, o.sampleRate ?? 44100);
  return buf.get() as AudioBuffer;
}
