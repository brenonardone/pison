/**
 * Render offline (Tone.Offline): mesma linha, mesmo motor, mesma cadeia de pedais e
 * mesmo estágio final da escuta. Usado no export (marco 5) e nos testes.
 */
import * as Tone from 'tone';
import { MotorKarplus, eventoDe } from '../baixo/karplus';
import { CadeiaPedais } from '../pedais/cadeia';
import { normalizarCadeia } from '../pedais/definicoes';
import { SaidaMestre } from './saida';
import { linhaDoProjeto } from './player';
import { baixoDe } from '../store/projeto';
import { fimEmCompassos } from '../midi/agendador';
import type { Projeto } from '../tipos';

export interface OpcoesRender { sampleRate?: number; caudaSeg?: number; ir?: AudioBuffer | null }

export async function renderizarOffline(p: Projeto, o: OpcoesRender = {}): Promise<AudioBuffer> {
  const notas = linhaDoProjeto(p).filter((n) => n.inicio >= 0);
  const spb = 60 / p.bpm;
  const fim = fimEmCompassos(notas, p.compassoBatidas) * spb;
  const duracao = fim + (o.caudaSeg ?? 2);
  const params = baixoDe(p);
  const eventos = notas.map((n) => eventoDe(n, n.inicio * spb, Math.max(0.03, n.duracao * spb), params.estilo));
  const buf = await Tone.Offline(async ({ transport }) => {
    const ctx = Tone.getContext();
    transport.bpm.value = p.bpm;
    const motor = await MotorKarplus.criar(ctx, eventos);
    const cadeia = new CadeiaPedais(ctx, o.ir ?? null);
    cadeia.definirBpm(p.bpm);
    await cadeia.aplicar(normalizarCadeia(p.pedais), true);
    const saida = new SaidaMestre(ctx);
    motor.saida.connect(cadeia.entrada);
    cadeia.saida.connect(saida.entrada);
    saida.limitador.toDestination();
    motor.definirParams(params);
    transport.start(0);
  }, duracao, 2, o.sampleRate ?? 44100);
  return buf.get() as AudioBuffer;
}
