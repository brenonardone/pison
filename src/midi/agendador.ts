/**
 * Agenda as notas do baixo no Tone.Transport (o único relógio). As posições ficam em
 * ticks, então trocar o BPM com o loop tocando mantém tudo no lugar. Trocar as notas
 * (quantização, swing, edição…) substitui os eventos na hora, sem parar o transporte.
 * O mesmo agendador serve ao tempo real e ao render offline do export.
 */
import * as Tone from 'tone';
import type { NotaBaixo } from '../tipos';
import type { BassEngine } from '../baixo/engine';

export class Agendador {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private parte: Tone.Part<any>;
  private transporte: ReturnType<typeof Tone.getTransport>;
  /** fora da reprodução (ex.: gravando) o Transport roda mas o baixo fica mudo */
  ativo = true;

  constructor(private motor: () => BassEngine | null, ctx: Tone.BaseContext = Tone.getContext()) {
    this.transporte = ctx.transport;
    this.parte = new Tone.Part({
      context: ctx,
      callback: (tempo: number, valor: unknown) => {
        if (!this.ativo) return;
        const n = valor as NotaBaixo;
        const spb = 60 / this.transporte.bpm.getValueAtTime(tempo);
        this.motor()?.tocar(n, tempo, Math.max(0.03, n.duracao * spb));
      },
    });
    this.parte.start(0);
  }

  definirNotas(notas: NotaBaixo[]) {
    const ppq = this.transporte.PPQ;
    this.parte.clear();
    for (const n of notas) {
      if (n.inicio < 0) continue;
      this.parte.add(`${Math.round(n.inicio * ppq)}i`, n);
    }
  }

  dispose() { this.parte.dispose(); }
}

/** fim da linha arredondado para o compasso, em batidas */
export function fimEmCompassos(notas: NotaBaixo[], porCompasso: number, minimoCompassos = 1): number {
  const fim = notas.reduce((m, n) => Math.max(m, n.inicio + n.duracao), 0);
  return Math.max(minimoCompassos, Math.ceil(fim / porCompasso - 1e-6)) * porCompasso;
}
