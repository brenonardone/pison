/**
 * Microfone: captura via AudioWorklet (fallback ScriptProcessor), sem
 * processamento do navegador. Cada pacote vem marcado com o tempo do
 * relógio de áudio — o mesmo relógio do Tone.Transport.
 */
import * as Tone from 'tone';
import workletUrl from './recorder-worklet.ts?worker&url';
import { adicionarModuloWorklet, definirSessaoAudio } from './contexto';

export interface Gravacao { dados: Float32Array; inicioCtx: number; sr: number }

type Ouvinte = (dados: Float32Array, t: number) => void;

export class Microfone {
  readonly sr: number;
  modo: 'worklet' | 'scriptprocessor' = 'worklet';
  nivel = 0; // pico recente (0..1)
  private ouvintes = new Set<Ouvinte>();
  private gravando = false;
  private pedacos: Float32Array[] = [];
  private inicioCtx = -1;
  private anel = new Float32Array(4096);
  private posAnel = 0;
  private desligar: () => void = () => {};

  private constructor(private stream: MediaStream) {
    this.sr = Tone.getContext().sampleRate;
  }

  /** o sistema pode encerrar o microfone (segundo plano, ligação, outro app) */
  get ativo() { return this.stream.getAudioTracks().some((t) => t.readyState === 'live'); }

  static async abrir(): Promise<Microfone> {
    definirSessaoAudio('play-and-record');
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1,
      },
    });
    const mic = new Microfone(stream);
    await mic.conectar();
    return mic;
  }

  private async conectar() {
    const ctx = Tone.getContext();
    const raw = ctx.rawContext as unknown as AudioContext;
    const fonte = ctx.createMediaStreamSource(this.stream) as unknown as AudioNode;
    const mudo = ctx.createGain() as unknown as GainNode;
    mudo.gain.value = 0;
    (mudo as AudioNode).connect(raw.destination as AudioNode);
    const receber = (dados: Float32Array, t: number) => this.receber(dados, t);
    try {
      await adicionarModuloWorklet(ctx, workletUrl);
      const no = ctx.createAudioWorkletNode('pison-gravador', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 }) as unknown as AudioWorkletNode;
      no.port.onmessage = (e) => receber(e.data.dados, e.data.t);
      fonte.connect(no);
      no.connect(mudo);
      this.modo = 'worklet';
      this.desligar = () => { fonte.disconnect(); no.disconnect(); no.port.onmessage = null; };
    } catch (err) {
      console.warn('AudioWorklet indisponível, usando ScriptProcessor', err);
      const tam = 2048;
      const sp = raw.createScriptProcessor(tam, 1, 1);
      sp.onaudioprocess = (e) => {
        // playbackTime é quando a saída toca; a entrada é um buffer anterior
        receber(new Float32Array(e.inputBuffer.getChannelData(0)), e.playbackTime - tam / this.sr);
      };
      fonte.connect(sp);
      sp.connect(mudo);
      this.modo = 'scriptprocessor';
      this.desligar = () => { fonte.disconnect(); sp.disconnect(); sp.onaudioprocess = null; };
    }
  }

  private receber(dados: Float32Array, t: number) {
    let pico = 0;
    for (let i = 0; i < dados.length; i++) {
      const v = Math.abs(dados[i]);
      if (v > pico) pico = v;
      this.anel[this.posAnel] = dados[i];
      this.posAnel = (this.posAnel + 1) % this.anel.length;
    }
    this.nivel = Math.max(pico, this.nivel * 0.9);
    if (this.gravando) {
      if (this.inicioCtx < 0) this.inicioCtx = t;
      this.pedacos.push(dados);
    }
    this.ouvintes.forEach((o) => o(dados, t));
  }

  /** últimas N amostras (para o afinador) */
  ultimas(n = 2048): Float32Array {
    const out = new Float32Array(n);
    const L = this.anel.length;
    for (let i = 0; i < n; i++) out[i] = this.anel[(this.posAnel - n + i + L * 2) % L];
    return out;
  }

  ouvir(o: Ouvinte) { this.ouvintes.add(o); return () => this.ouvintes.delete(o); }

  iniciarGravacao() {
    this.pedacos = [];
    this.inicioCtx = -1;
    this.gravando = true;
  }

  pararGravacao(): Gravacao {
    this.gravando = false;
    const total = this.pedacos.reduce((s, p) => s + p.length, 0);
    const dados = new Float32Array(total);
    let o = 0;
    for (const p of this.pedacos) { dados.set(p, o); o += p.length; }
    this.pedacos = [];
    return { dados, inicioCtx: this.inicioCtx, sr: this.sr };
  }

  fechar() {
    this.desligar();
    this.stream.getTracks().forEach((t) => t.stop());
  }
}
