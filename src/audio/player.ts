/**
 * Player global: um motor de baixo por camada (somados antes da cadeia de pedais), voz
 * original montada compasso a compasso e tudo agendado no Tone.Transport. Qualquer
 * mudança no projeto (BPM, grade, estilo, knobs, edições, mix) é aplicada na hora,
 * inclusive com o loop tocando.
 */
import * as Tone from 'tone';
import { iniciarAudio, retomarContexto } from './contexto';
import { criarMotor, resolverMotor, type PreferenciaMotor, type TipoMotor } from '../baixo/fabrica';
import type { BassEngine } from '../baixo/engine';
import { Agendador, fimEmCompassos } from '../midi/agendador';
import { audiveis, camadaAtivaDe, linhaDaCamada, normalizarCamadas, planoDeVoz, tomadaPorId } from '../midi/composicao';
import { baixoDe } from '../store/projeto';
import { db, ID_IR_CABINE, lerAudio } from '../db/dexie';
import { CadeiaPedais } from '../pedais/cadeia';
import { normalizarCadeia } from '../pedais/definicoes';
import { SaidaMestre } from './saida';
import { RealceAltoFalante } from './realce';
import type { Camada, NotaBaixo, Projeto } from '../tipos';

type Ouvinte = (tocando: boolean) => void;

export { linhaDoProjeto, linhasDoProjeto, planoDeVoz } from '../midi/composicao';

/** ganho de volume de camada (curva de áudio) */
export const ganhoCamada = (v: number) => Math.pow(Math.max(0, Math.min(1, v)), 2) * 1.25;

interface Faixa { motor: BassEngine; agendador: Agendador; ganho: Tone.Gain; vozGanho: Tone.Gain; vozes: Tone.Player[]; chaveVoz: string }

class Player {
  medidor: Tone.Meter | null = null;
  cadeia: CadeiaPedais | null = null;
  ir: AudioBuffer | null = null;
  private saida: SaidaMestre | null = null;
  private realce: RealceAltoFalante | null = null;
  private realceLigado = false;
  private faixas = new Map<string, Faixa>();
  private criando = new Map<string, Promise<void>>();
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  private preparando: Promise<void> | null = null;
  private projeto: Projeto | null = null;
  private ouvintes = new Set<Ouvinte>();
  tocando = false;
  vozAtiva = false;
  /** notas da camada ativa (testes e UI) */
  notas: NotaBaixo[] = [];

  /** motor da primeira camada (compatibilidade com testes) */
  get motor() { return this.faixas.values().next().value?.motor ?? null; }

  /** motor em uso (o sampler só quando há samples) */
  tipoMotor: TipoMotor = 'karplus';
  private preferencia: PreferenciaMotor = 'auto';

  /** troca o motor de todas as camadas (também com o loop tocando) */
  async definirMotor(pref: PreferenciaMotor, forcar = false) {
    this.preferencia = pref;
    const tipo = await resolverMotor(pref);
    if (tipo === this.tipoMotor && !forcar) { this.avisar(); return; }
    this.tipoMotor = tipo;
    if (!this.cadeia) { this.avisar(); return; }
    for (const f of this.faixas.values()) {
      const novo = await criarMotor(tipo);
      novo.saida.connect(f.ganho);
      const velho = f.motor;
      f.motor = novo;
      velho.parar();
      setTimeout(() => velho.dispose(), 300);
    }
    if (this.projeto) this.sincronizar(this.projeto);
    this.avisar();
  }

  /** liga/desliga o realce de graves para o alto-falante do celular (instantâneo) */
  definirRealce(on: boolean) {
    this.realceLigado = on;
    this.realce?.definir(on);
  }

  preparar(): Promise<void> {
    this.preparando ??= (async () => {
      await iniciarAudio();
      this.tipoMotor = await resolverMotor(this.preferencia);
      this.ir = await carregarIR();
      this.cadeia = new CadeiaPedais(Tone.getContext(), this.ir);
      this.saida = new SaidaMestre();
      this.medidor = new Tone.Meter({ smoothing: 0.6, channelCount: 1 });
      // camadas → pedais → volume mestre + limitador → saída (igual ao export)
      this.cadeia.saida.connect(this.saida.entrada);
      this.saida.limitador.connect(this.medidor);
      // realce para o alto-falante do celular (só na escuta; o export não passa por aqui)
      this.realce = new RealceAltoFalante();
      this.realce.definir(this.realceLigado);
      this.saida.limitador.connect(this.realce.entrada);
      this.realce.saida.toDestination();
      if (this.projeto) {
        await this.cadeia.aplicar(normalizarCadeia(this.projeto.pedais), true);
        await Promise.all(normalizarCamadas(this.projeto).map((c) => this.garantirFaixa(c.id)));
        this.sincronizar(this.projeto);
      }
    })();
    return this.preparando;
  }

  private garantirFaixa(id: string): Promise<void> {
    if (this.faixas.has(id)) return Promise.resolve();
    let p = this.criando.get(id);
    if (!p) {
      p = (async () => {
        const motor = await criarMotor(this.tipoMotor);
        const ganho = new Tone.Gain(0);
        const vozGanho = new Tone.Gain(0).toDestination();
        motor.saida.connect(ganho);
        ganho.connect(this.cadeia!.entrada);
        const faixa: Faixa = { motor, agendador: null as unknown as Agendador, ganho, vozGanho, vozes: [], chaveVoz: '' };
        faixa.agendador = new Agendador(() => faixa.motor);
        faixa.agendador.ativo = this.tocando;
        this.faixas.set(id, faixa);
        this.criando.delete(id);
        if (this.projeto) this.sincronizar(this.projeto);
      })();
      this.criando.set(id, p);
    }
    return p;
  }

  ouvir(o: Ouvinte) { this.ouvintes.add(o); return () => { this.ouvintes.delete(o); }; }
  private avisar() { this.ouvintes.forEach((o) => o(this.tocando)); }

  /** aplica o estado do projeto (barato: chamado a cada mudança) */
  sincronizar(p: Projeto) {
    this.projeto = p;
    if (!this.cadeia) return;
    const t = Tone.getTransport();
    if (Math.abs(t.bpm.value - p.bpm) > 1e-3) t.bpm.value = p.bpm;
    this.cadeia.definirBpm(p.bpm);
    void this.cadeia.aplicar(normalizarCadeia(p.pedais));
    const camadas = normalizarCamadas(p);
    const soam = audiveis(camadas);
    const params = baixoDe(p);
    let fim = p.compassoBatidas;
    const ativa = camadaAtivaDe(p).id;
    for (const c of camadas) {
      const f = this.faixas.get(c.id);
      if (!f) { void this.garantirFaixa(c.id); continue; }
      const notas = linhaDaCamada(p, c);
      if (c.id === ativa) this.notas = notas;
      f.agendador.definirNotas(notas);
      f.motor.definirParams(params);
      f.ganho.gain.setTargetAtTime(soam.has(c.id) ? ganhoCamada(c.volume) : 0, Tone.now(), 0.015);
      fim = Math.max(fim, fimEmCompassos(notas, p.compassoBatidas));
      void this.atualizarVoz(p, c, f, soam.has(c.id));
    }
    // camadas removidas
    for (const [id, f] of this.faixas) {
      if (!camadas.some((c) => c.id === id)) {
        f.agendador.dispose(); f.motor.dispose(); f.ganho.dispose(); f.vozes.forEach((v) => v.unsync().dispose()); f.vozGanho.dispose();
        this.faixas.delete(id);
      }
    }
    t.loopEnd = `${Math.round(fim * t.PPQ)}i`;
    this.agendarFim();
  }

  private fimId: number | null = null;
  /**
   * Sem loop, a reprodução para sozinha no fim da linha. O fim acompanha as edições e
   * ligar/desligar o Loop no meio da música (o evento só age quando o loop está desligado).
   */
  private agendarFim() {
    const t = Tone.getTransport();
    if (this.fimId !== null) { t.clear(this.fimId); this.fimId = null; }
    if (!this.tocando) return;
    const fim = Tone.Time(t.loopEnd).toSeconds() + 0.3;
    this.fimId = t.scheduleOnce(() => {
      this.fimId = null;
      if (!t.loop) Tone.getDraw().schedule(() => { if (this.tocando && !t.loop) this.parar(); }, Tone.now());
    }, fim);
  }

  /** o celular suspende o áudio em segundo plano ou numa ligação: retoma quando dá */
  async retomarAudio() { await retomarContexto(); }

  private buffer(audioId: string): Promise<AudioBuffer | null> {
    let b = this.buffers.get(audioId);
    if (!b) {
      b = lerAudio(audioId).then((a) => {
        if (!a) return null;
        const buf = Tone.getContext().createBuffer(1, a.dados.length, a.sr);
        buf.copyToChannel(a.dados as Float32Array<ArrayBuffer>, 0);
        return buf;
      });
      this.buffers.set(audioId, b);
    }
    return b;
  }

  /** voz original da camada, trecho por trecho conforme a tomada de cada compasso */
  private async atualizarVoz(p: Projeto, c: Camada, f: Faixa, soa: boolean) {
    const ligada = this.tocando && this.vozAtiva && c.voz && soa;
    f.vozGanho.gain.setTargetAtTime(ligada ? ganhoCamada(c.volumeVoz) : 0, Tone.now(), 0.015);
    const spb = 60 / p.bpm;
    const plano = planoDeVoz(p, c).filter((s) => {
      const t = tomadaPorId(p, s.tomadaId);
      return t && Math.abs(t.bpmGravacao - p.bpm) < 0.5; // voz só no BPM da gravação
    });
    const chave = JSON.stringify([plano, p.bpm, p.compassoBatidas]);
    if (chave === f.chaveVoz) return;
    f.chaveVoz = chave;
    const novos: Tone.Player[] = [];
    for (const s of plano) {
      const t = tomadaPorId(p, s.tomadaId)!;
      const buf = await this.buffer(t.audioId);
      if (f.chaveVoz !== chave) { novos.forEach((v) => v.dispose()); return; }
      if (!buf) continue;
      const ini = s.de * p.compassoBatidas * spb;
      const dur = (s.ate - s.de) * p.compassoBatidas * spb;
      const offset = t.offsetSeg + ini;
      if (offset >= buf.duration) continue;
      const v = new Tone.Player(buf).connect(f.vozGanho);
      v.fadeIn = 0.005; v.fadeOut = 0.01;
      if (offset >= 0) v.sync().start(ini, offset, dur);
      else v.sync().start(ini - offset, 0, dur + offset);
      novos.push(v);
    }
    f.vozes.forEach((v) => v.unsync().dispose());
    f.vozes = novos;
  }

  /** troca a IR da cabine (null = curva de EQ) */
  async definirIR(ir: AudioBuffer | null) {
    this.ir = ir;
    if (this.cadeia && this.projeto) await this.cadeia.definirIR(ir, normalizarCadeia(this.projeto.pedais));
  }

  definirVoz(ativa: boolean) { this.vozAtiva = ativa; if (this.projeto) this.sincronizar(this.projeto); }

  /** volume atual de cada camada (testes) */
  ganhos(): Record<string, number> {
    return Object.fromEntries([...this.faixas].map(([id, f]) => [id, f.ganho.gain.value]));
  }

  async tocar(o: { loop: boolean; voz: boolean }) {
    await this.preparar();
    await iniciarAudio();
    await this.retomarAudio();
    const t = Tone.getTransport();
    t.stop();
    this.vozAtiva = o.voz;
    this.tocando = true;
    for (const f of this.faixas.values()) f.agendador.ativo = true;
    if (this.projeto) this.sincronizar(this.projeto);
    t.loop = o.loop;
    t.loopStart = 0;
    t.position = 0;
    t.start('+0.06');
    this.agendarFim();
    this.avisar();
  }

  definirLoop(loop: boolean) {
    const t = Tone.getTransport();
    t.loop = loop;
    // desligou o loop depois do fim (ex.: numa edição que encurtou a linha): para já
    if (!loop && this.tocando && t.seconds > Tone.Time(t.loopEnd).toSeconds() + 0.3) this.parar();
  }

  parar() {
    const t = Tone.getTransport();
    t.stop();
    this.tocando = false;
    if (this.fimId !== null) { t.clear(this.fimId); this.fimId = null; }
    for (const f of this.faixas.values()) { f.agendador.ativo = false; f.motor.parar(); }
    if (this.projeto) this.sincronizar(this.projeto);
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
