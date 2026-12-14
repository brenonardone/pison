/**
 * Player global: motor do baixo + agendador + voz original, tudo no Tone.Transport.
 * Qualquer mudança no projeto (BPM, grade, swing, estilo, knobs, notas) é aplicada
 * na hora, inclusive com o loop tocando.
 */
import * as Tone from 'tone';
import { iniciarAudio } from './contexto';
import type { BassEngine } from '../baixo/engine';
import { MotorKarplus } from '../baixo/karplus';
import { Agendador, fimEmCompassos } from '../midi/agendador';
import { renderizarLinha } from '../midi/render';
import { baixoDe, linhaDe, tomadaAtiva } from '../store/projeto';
import { db, ID_IR_CABINE, lerAudio } from '../db/dexie';
import { CadeiaPedais } from '../pedais/cadeia';
import { normalizarCadeia } from '../pedais/definicoes';
import { SaidaMestre } from './saida';
import type { NotaBaixo, Projeto } from '../tipos';

type Ouvinte = (tocando: boolean) => void;

export function linhaDoProjeto(p: Projeto): NotaBaixo[] {
  const t = tomadaAtiva(p);
  if (!t) return [];
  return renderizarLinha(t.notas, linhaDe(p), { tom: p.tom, forcar: p.forcar });
}

class Player {
  motor: BassEngine | null = null;
  medidor: Tone.Meter | null = null;
  cadeia: CadeiaPedais | null = null;
  ir: AudioBuffer | null = null;
  private saida: SaidaMestre | null = null;
  private agendador: Agendador | null = null;
  private voz: Tone.Player | null = null;
  private vozId: string | null = null;
  private preparando: Promise<void> | null = null;
  private projeto: Projeto | null = null;
  private ouvintes = new Set<Ouvinte>();
  tocando = false;
  vozAtiva = false;
  notas: NotaBaixo[] = [];

  preparar(): Promise<void> {
    this.preparando ??= (async () => {
      await iniciarAudio();
      this.motor = await MotorKarplus.criar();
      this.ir = await carregarIR();
      this.cadeia = new CadeiaPedais(Tone.getContext(), this.ir);
      this.saida = new SaidaMestre();
      this.medidor = new Tone.Meter({ smoothing: 0.6, channelCount: 1 });
      // motor → pedais → volume mestre + limitador → saída (igual ao export)
      this.motor.saida.connect(this.cadeia.entrada);
      this.cadeia.saida.connect(this.saida.entrada);
      this.saida.limitador.connect(this.medidor);
      this.saida.limitador.toDestination();
      if (this.projeto) await this.cadeia.aplicar(normalizarCadeia(this.projeto.pedais), true);
      this.agendador = new Agendador(() => this.motor);
      this.agendador.ativo = false;
      if (this.projeto) this.sincronizar(this.projeto);
    })();
    return this.preparando;
  }

  ouvir(o: Ouvinte) { this.ouvintes.add(o); return () => { this.ouvintes.delete(o); }; }
  private avisar() { this.ouvintes.forEach((o) => o(this.tocando)); }

  /** aplica o estado do projeto (barato: chamado a cada mudança) */
  sincronizar(p: Projeto) {
    this.projeto = p;
    if (!this.motor || !this.agendador) return;
    const t = Tone.getTransport();
    if (Math.abs(t.bpm.value - p.bpm) > 1e-3) t.bpm.value = p.bpm;
    this.motor.definirParams(baixoDe(p));
    this.cadeia?.definirBpm(p.bpm);
    void this.cadeia?.aplicar(normalizarCadeia(p.pedais));
    this.notas = linhaDoProjeto(p);
    this.agendador.definirNotas(this.notas);
    const fim = fimEmCompassos(this.notas, p.compassoBatidas);
    t.loopEnd = `${Math.round(fim * t.PPQ)}i`;
    this.atualizarVoz();
  }

  private async atualizarVoz() {
    const p = this.projeto;
    const tomada = p && tomadaAtiva(p);
    if (this.voz) this.voz.mute = !this.tocando || !this.vozAtiva || !tomada || Math.abs(p!.bpm - tomada.bpmGravacao) > 0.5;
    if (!tomada || tomada.audioId === this.vozId) return;
    this.vozId = tomada.audioId;
    const a = await lerAudio(tomada.audioId);
    if (!a || this.vozId !== tomada.audioId) return;
    const buf = Tone.getContext().createBuffer(1, a.dados.length, a.sr);
    buf.copyToChannel(a.dados as Float32Array<ArrayBuffer>, 0);
    this.voz?.unsync().dispose();
    this.voz = new Tone.Player(buf).toDestination();
    this.voz.sync().start(0, Math.max(0, tomada.offsetSeg));
    this.voz.mute = !this.tocando || !this.vozAtiva || Math.abs(p!.bpm - tomada.bpmGravacao) > 0.5;
  }

  /** troca a IR da cabine (null = curva de EQ) */
  async definirIR(ir: AudioBuffer | null) {
    this.ir = ir;
    if (this.cadeia && this.projeto) await this.cadeia.definirIR(ir, normalizarCadeia(this.projeto.pedais));
  }

  definirVoz(ativa: boolean) { this.vozAtiva = ativa; void this.atualizarVoz(); }

  async tocar(o: { loop: boolean; voz: boolean }) {
    await this.preparar();
    const t = Tone.getTransport();
    t.stop();
    this.vozAtiva = o.voz;
    this.tocando = true;
    if (this.projeto) this.sincronizar(this.projeto);
    t.loop = o.loop;
    t.loopStart = 0;
    t.position = 0;
    this.agendador!.ativo = true;
    t.start('+0.06');
    this.tocando = true;
    this.avisar();
    if (!o.loop) {
      const fim = Tone.Time(t.loopEnd).toSeconds();
      const id = t.scheduleOnce(() => Tone.getDraw().schedule(() => { t.clear(id); this.parar(); }, Tone.now()), fim + 0.3);
    }
  }

  definirLoop(loop: boolean) { Tone.getTransport().loop = loop; }

  parar() {
    const t = Tone.getTransport();
    t.stop();
    if (this.agendador) this.agendador.ativo = false;
    this.motor?.parar();
    this.tocando = false;
    void this.atualizarVoz();
    this.avisar();
  }
}

/** IR da cabine guardada pelo usuário (Dexie) */
export async function carregarIR(): Promise<AudioBuffer | null> {
  try {
    const a = await db.arquivos.get(ID_IR_CABINE);
    if (!a) return null;
    return await Tone.getContext().decodeAudioData(a.dados.slice(0));
  } catch (e) {
    console.warn('IR inválida', e);
    return null;
  }
}

export const player = new Player();
