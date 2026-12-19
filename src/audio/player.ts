/**
 * Player global: um motor de baixo por camada (somados antes da cadeia de pedais), voz
 * original montada compasso a compasso e tudo agendado no Tone.Transport. Qualquer
 * mudança no projeto (BPM, grade, estilo, knobs, edições, mix) é aplicada na hora,
 * inclusive com o loop tocando.
 */
import * as Tone from 'tone';
import { iniciarAudio, retomarContexto } from './contexto';
import { criarMotor, definirModoSeguro, emModoSeguro, resolverMotor, type PreferenciaMotor, type TipoMotor } from '../baixo/fabrica';
import { MotorKarplus } from '../baixo/karplus';
import { registrar } from './diagnostico';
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

  /** cadeia de pedais → saída mestre → realce → alto-falante, com sondas de NaN */
  private sondas: AnalyserNode[] = [];
  private montarSaida() {
    this.cadeia = new CadeiaPedais(Tone.getContext(), this.ir);
    this.saida = new SaidaMestre();
    this.medidor ??= new Tone.Meter({ smoothing: 0.6, channelCount: 1 });
    // camadas → pedais → volume mestre + limitador → saída (igual ao export)
    this.cadeia.saida.connect(this.saida.entrada);
    this.saida.limitador.connect(this.medidor);
    // realce para o alto-falante do celular (só na escuta; o export não passa por aqui)
    this.realce = new RealceAltoFalante();
    this.realce.definir(this.realceLigado);
    this.saida.limitador.connect(this.realce.entrada);
    this.realce.saida.toDestination();
    const raw = Tone.getContext().rawContext as unknown as BaseAudioContext;
    this.sondas = [this.cadeia.saida, this.realce.saida].map((n) => {
      const a = raw.createAnalyser(); a.fftSize = 512;
      Tone.connect(n, a as unknown as AudioNode);
      return a;
    });
    if (!this.vigia) this.vigia = setInterval(() => this.vigiar(), 1000);
  }

  /**
   * Vigia: um valor inválido (NaN) que chega a um filtro do navegador o deixa mudo para
   * sempre. Se aparecer, remonta motores, pedais e saída em vez de ficar em silêncio.
   */
  private vigia: ReturnType<typeof setInterval> | null = null;
  private bufSonda = new Float32Array(512);
  private remontando = false;
  private vigiar() {
    if (!this.tocando || this.remontando || !this.sondas.length) return;
    for (const a of this.sondas) {
      a.getFloatTimeDomainData(this.bufSonda);
      for (const x of this.bufSonda) if (!Number.isFinite(x)) { void this.remontar('valor inválido (NaN) no som do baixo'); return; }
    }
  }

  /** desmonta e monta de novo todo o caminho do baixo (recuperação) */
  async remontar(motivo: string) {
    if (this.remontando || !this.cadeia) return;
    this.remontando = true;
    registrar('aviso', `${motivo}: caminho do baixo remontado`);
    try {
      const velhos = { cadeia: this.cadeia, saida: this.saida, realce: this.realce, sondas: this.sondas };
      for (const f of this.faixas.values()) f.ganho.disconnect();
      this.montarSaida();
      for (const f of this.faixas.values()) f.ganho.connect(this.cadeia!.entrada);
      if (this.projeto) await this.cadeia!.aplicar(normalizarCadeia(this.projeto.pedais), true);
      await this.definirMotor(this.preferencia, true);
      setTimeout(() => {
        velhos.sondas.forEach((a) => a.disconnect());
        velhos.cadeia.dispose();
        velhos.saida?.dispose(); velhos.realce?.dispose();
      }, 300);
    } catch (e) {
      registrar('erro', `falha ao remontar: ${String((e as Error)?.message ?? e)}`);
    } finally {
      setTimeout(() => { this.remontando = false; }, 1500);
    }
  }

  /** usa o motor de reserva (nós nativos, sem AudioWorklet) */
  async definirModoSeguro(on: boolean) {
    if (on === emModoSeguro()) return;
    definirModoSeguro(on);
    registrar('info', on ? 'motor de reserva ligado' : 'sintetizador principal ligado');
    await this.definirMotor(this.preferencia, true);
  }

  /**
   * Teste do baixo (diagnóstico): toca 4 notas num motor novo, pela cadeia de pedais
   * atual, e mede o pico em cada etapa: motor → pedais → saída do alto-falante.
   */
  async testarBaixo(): Promise<{ motor: number; pedais: number; final: number; nan: boolean; tipo: string }> {
    await this.preparar();
    await retomarContexto();
    const motor = await criarMotor(this.tipoMotor);
    if (this.projeto) motor.definirParams(baixoDe(this.projeto));
    const raw = Tone.getContext().rawContext as unknown as BaseAudioContext;
    const sonda = (n: Tone.ToneAudioNode) => { const a = raw.createAnalyser(); a.fftSize = 1024; Tone.connect(n, a as unknown as AudioNode); return a; };
    const g = new Tone.Gain(1);
    motor.saida.connect(g);
    g.connect(this.cadeia!.entrada);
    const sondas = [sonda(motor.saida), sonda(this.cadeia!.saida), sonda(this.realce!.saida)];
    const t0 = Tone.getContext().currentTime + 0.15;
    [28, 33, 38, 43].forEach((midi, i) => motor.tocar({
      id: `teste${i}`, origem: `teste${i}`, inicio: 0, duracao: 1, midi, vel: 0.8, corda: i, casa: 0, articulacao: 'normal',
    } as unknown as NotaBaixo, t0 + i * 0.35, 0.3));
    const picos = [0, 0, 0];
    let nan = false;
    const b = new Float32Array(1024);
    const fim = performance.now() + 1900;
    while (performance.now() < fim) {
      await new Promise((r) => setTimeout(r, 40));
      sondas.forEach((a, k) => {
        a.getFloatTimeDomainData(b);
        for (const x of b) { if (!Number.isFinite(x)) nan = true; else if (Math.abs(x) > picos[k]) picos[k] = Math.abs(x); }
      });
    }
    sondas.forEach((a) => a.disconnect());
    motor.parar();
    setTimeout(() => { g.disconnect(); motor.dispose(); g.dispose(); }, 400);
    const r = { motor: picos[0], pedais: picos[1], final: picos[2], nan, tipo: motor.tipo };
    registrar(nan ? 'erro' : 'info', `teste do baixo (${motor.tipo}): motor ${r.motor.toFixed(3)} · pedais ${r.pedais.toFixed(3)} · saída ${r.final.toFixed(3)}${nan ? ' · NaN' : ''}`);
    if (nan) void this.remontar('teste encontrou valor inválido');
    return r;
  }

  /** estado das camadas para o diagnóstico */
  resumoCamadas() {
    return [...this.faixas.entries()].map(([id, f]) => ({ id: id.slice(0, 6), motor: f.motor.tipo, volume: +f.ganho.gain.value.toFixed(2) }));
  }

  /** avisado quando o app liga o motor de reserva sozinho (para salvar a escolha) */
  aoModoSeguroAutomatico: (() => void) | null = null;

  /** motor que está soando de fato na primeira camada */
  get motorReal(): string { return this.motor?.tipo ?? this.tipoMotor; }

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
      this.montarSaida();
      if (this.projeto && this.cadeia) {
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

// o sintetizador principal falhou de vez no aparelho: passa para o motor de reserva
MotorKarplus.aoFalhar = () => {
  if (emModoSeguro()) return;
  registrar('aviso', 'trocando para o motor de reserva');
  void player.definirModoSeguro(true).then(() => player.aoModoSeguroAutomatico?.());
};
