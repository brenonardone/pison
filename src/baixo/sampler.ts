/**
 * Sampler de Jazz Bass: samples reais de /samples/jazzbass/ (ver o README da pasta).
 * Mesma interface do sintetizador (BassEngine), mesmos knobs: o blend vira uma curva de
 * EQ (braço = mais grave e redondo, ponte = mais médio e agudo), o tone é o mesmo
 * passa-baixa e o volume a mesma curva.
 */
import * as Tone from 'tone';
import type { BassEngine } from './engine';
import { corteTone, ganhoVolume, PARAMS_BAIXO_PADRAO } from './engine';
import { suave } from '../pedais/pedal';
import { criarIndice, escolherSample, type IndiceSamples, type ManifestoSamples, type Sample } from './sampler-indice';
import { amostrasDoBanco, bancoPorId } from '../db/bancos';
import { dePcm16 } from './kit-render';
import type { NotaBaixo, ParamsBaixo } from '../tipos';

export interface Banco { indice: IndiceSamples; buffers: Map<string, AudioBuffer>; escala: number; ignorados: string[] }

export const baseSamples = () => `${import.meta.env.BASE_URL}samples/jazzbass/`;

/** true se há um manifest.json de verdade (não o index.html de um fallback) */
export async function haSamples(base = baseSamples()): Promise<boolean> {
  try {
    const r = await fetch(`${base}manifest.json`, { cache: 'no-cache' });
    return r.ok && (r.headers.get('content-type') ?? '').includes('json');
  } catch {
    return false;
  }
}

let bancoCache: Promise<Banco | null> | null = null;
/** '' = samples da pasta do app; senão, id de um banco de timbres do usuário (no aparelho) */
let fonte = '';
export const fonteBanco = () => fonte;
export function definirFonteBanco(id: string) {
  if (id === fonte) return;
  fonte = id;
  bancoCache = null;
}

/** banco feito de um render de VST, guardado no IndexedDB */
async function carregarBancoLocal(id: string): Promise<Banco | null> {
  const [b, linhas] = await Promise.all([bancoPorId(id), amostrasDoBanco(id)]);
  if (!b || !linhas.length) return null;
  const buffers = new Map<string, AudioBuffer>();
  const samples: Sample[] = [];
  const camadas: IndiceSamples['camadas'] = {};
  let pico = 0;
  const dec = new OfflineAudioContext(1, 1, linhas[0].sr);
  for (const a of linhas) {
    const arquivo = `${a.art}/${a.corda}/${a.midi}_v${a.camada}_rr${a.rr}`;
    const dados = dePcm16(new Int16Array(a.pcm), a.escala);
    const buf = dec.createBuffer(1, dados.length, a.sr);
    buf.copyToChannel(dados as Float32Array<ArrayBuffer>, 0);
    buffers.set(arquivo, buf);
    pico = Math.max(pico, a.escala);
    const art = a.art as Sample['art'];
    samples.push({ arquivo, corda: a.corda, art, midi: a.midi, camada: a.camada, rr: a.rr });
    camadas[art] = Math.max(camadas[art] ?? 0, a.camada);
  }
  return { indice: { nome: b.nome, licenca: 'render do seu VST (só neste aparelho)', samples, camadas }, buffers, escala: 0.35 / Math.max(pico, 1e-3), ignorados: [] };
}

/** carrega e decodifica todos os samples uma vez (null se não houver samples) */
export function carregarBanco(base = baseSamples(), progresso?: (feito: number, total: number) => void): Promise<Banco | null> {
  if (fonte) {
    bancoCache ??= carregarBancoLocal(fonte).catch((e) => { console.error(e); return null; });
    return bancoCache;
  }
  bancoCache ??= (async () => {
    if (!(await haSamples(base))) return null;
    const man = (await (await fetch(`${base}manifest.json`, { cache: 'no-cache' })).json()) as ManifestoSamples;
    const { indice, ignorados } = criarIndice(man);
    if (!indice.samples.length) return null;
    const dec = new OfflineAudioContext(1, 1, 44100);
    const buffers = new Map<string, AudioBuffer>();
    let feito = 0, pico = 0;
    const fila = [...indice.samples];
    // 6 downloads em paralelo
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let s = fila.shift(); s; s = fila.shift()) {
        try {
          const r = await fetch(base + s.arquivo.split('/').map(encodeURIComponent).join('/'));
          if (!r.ok) throw new Error(String(r.status));
          const buf = await dec.decodeAudioData(await r.arrayBuffer());
          buffers.set(s.arquivo, buf);
          const d = buf.getChannelData(0);
          for (let i = 0; i < d.length; i += 4) pico = Math.max(pico, Math.abs(d[i]));
        } catch {
          ignorados.push(s.arquivo);
        }
        progresso?.(++feito, indice.samples.length);
      }
    }));
    indice.samples = indice.samples.filter((s) => buffers.has(s.arquivo));
    if (!indice.samples.length) return null;
    // nível parecido com o do sintetizador, seja qual for a normalização dos arquivos
    return { indice, buffers, escala: 0.35 / Math.max(pico, 1e-3), ignorados };
  })().catch(() => null);
  return bancoCache;
}

/** só para testes: esquece o banco carregado */
export function esquecerBanco() { bancoCache = null; }

interface Voz { src: AudioBufferSourceNode; g: GainNode; fim: number }

export class MotorSampler implements BassEngine {
  readonly tipo = 'sampler' as const;
  readonly saida: Tone.Gain;
  private soma: Tone.Gain;
  private graves: Tone.Filter;
  private agudos: Tone.Filter;
  private tone: Tone.Filter;
  private mwah: Tone.Filter;
  private params: ParamsBaixo = { ...PARAMS_BAIXO_PADRAO };
  private vozes: Voz[] = [];
  private raw: BaseAudioContext;
  /**
   * Entrada das vozes: um DelayNode de atraso zero. A cada conexão a biblioteca de áudio
   * procura ciclos percorrendo todos os caminhos até a saída; com a cadeia de pedais isso
   * explode. A busca para num DelayNode, então cada nota conecta em tempo constante.
   */
  private porta: DelayNode;

  constructor(private ctx: Tone.BaseContext, private banco: Banco) {
    this.raw = ctx.rawContext as unknown as BaseAudioContext;
    this.soma = new Tone.Gain({ context: ctx, gain: banco.escala });
    this.graves = new Tone.Filter({ context: ctx, type: 'lowshelf', frequency: 180, gain: 0 });
    this.agudos = new Tone.Filter({ context: ctx, type: 'highshelf', frequency: 1400, gain: 0 });
    this.tone = new Tone.Filter({ context: ctx, type: 'lowpass', frequency: corteTone(this.params.tone), Q: 0.8, rolloff: -12 });
    this.saida = new Tone.Gain({ context: ctx, gain: ganhoVolume(this.params.volume) });
    this.mwah = new Tone.Filter({ context: ctx, type: 'peaking', frequency: 950, Q: 1.4, gain: 0 });
    this.soma.chain(this.graves, this.agudos, this.mwah, this.tone, this.saida);
    this.porta = this.raw.createDelay(0.01);
    this.porta.delayTime.value = 0;
    Tone.connect(this.porta, this.soma);
    this.definirParams(this.params);
  }

  definirParams(p: ParamsBaixo) {
    this.params = { ...p };
    // blend 0 = só braço (gordo), 1 = só ponte (médio, "nasal")
    suave(this.graves.gain, (0.5 - p.blend) * 7, this.ctx, 0.02);
    suave(this.agudos.gain, (p.blend - 0.5) * 9, this.ctx, 0.02);
    suave(this.tone.frequency, corteTone(p.tone) * (p.cordas === 'lisas' ? 0.5 : 1), this.ctx, 0.02);
    // samples trasteados: o fretless vira só a formante de médios (aproximação)
    suave(this.mwah.gain, p.fretless ? 4 : 0, this.ctx, 0.02);
    suave(this.saida.gain, ganhoVolume(p.volume), this.ctx, 0.02);
  }

  tocar(n: NotaBaixo, tempo: number, durSeg: number) {
    const e = escolherSample(this.banco.indice, n, this.params.estilo);
    if (!e) return;
    const buf = this.banco.buffers.get(e.sample.arquivo)!;
    // baixo é monofônico: a voz anterior é abafada no ataque desta
    this.abafar(tempo, 0.006);
    const src = this.raw.createBufferSource();
    src.buffer = buf;
    if (n.articulacao === 'slide' && n.slideDe !== undefined && n.slideDe !== n.midi) {
      const de = e.taxa * Math.pow(2, (n.slideDe - n.midi) / 12);
      src.playbackRate.setValueAtTime(de, tempo);
      src.playbackRate.exponentialRampToValueAtTime(e.taxa, tempo + Math.min(0.09, durSeg * 0.4));
    } else {
      src.playbackRate.setValueAtTime(e.taxa, tempo);
    }
    const g = this.raw.createGain();
    const dur = n.articulacao === 'mute' ? Math.min(durSeg, 0.18) : durSeg;
    const solta = n.articulacao === 'ghost' ? 0.03 : n.articulacao === 'longa' ? 0.25 : n.articulacao === 'mute' ? 0.04 : 0.07;
    const fim = tempo + dur;
    g.gain.setValueAtTime(0, tempo);
    g.gain.linearRampToValueAtTime(e.ganho, tempo + 0.002);
    // abafador de espuma e cordas lisas: a nota morre antes
    const abaf = Math.max(0, Math.min(1, this.params.abafador ?? 0)) + (this.params.cordas === 'lisas' ? 0.25 : 0);
    let noFim = e.ganho;
    if (abaf > 0 && dur > 0.03) {
      const tau = 0.07 + Math.pow(1 - Math.min(1, abaf), 2) * 1.8;
      g.gain.setTargetAtTime(0, tempo + 0.02, tau);
      noFim = e.ganho * Math.exp(-(dur - 0.02) / tau);
    }
    g.gain.setValueAtTime(noFim, fim);
    g.gain.linearRampToValueAtTime(0, fim + solta);
    src.connect(g);
    g.connect(this.porta);
    src.start(tempo);
    src.stop(fim + solta + 0.02);
    const voz: Voz = { src, g, fim: fim + solta };
    src.onended = () => { g.disconnect(); this.vozes = this.vozes.filter((v) => v !== voz); };
    this.vozes.push(voz);
  }

  private abafar(tempo: number, tau: number) {
    for (const v of this.vozes) {
      if (v.fim <= tempo) continue;
      v.g.gain.cancelScheduledValues(tempo);
      v.g.gain.setTargetAtTime(0, tempo, tau);
      try { v.src.stop(tempo + tau * 8); } catch { /* já parada */ }
      v.fim = tempo;
    }
  }

  parar(tempo = this.ctx.currentTime) { this.abafar(tempo, 0.01); }

  dispose() {
    this.vozes.forEach((v) => { try { v.src.stop(); } catch { /* ok */ } v.g.disconnect(); });
    this.vozes = [];
    this.porta.disconnect();
    this.soma.dispose(); this.graves.dispose(); this.agudos.dispose(); this.tone.dispose(); this.mwah.dispose(); this.saida.dispose();
  }
}
