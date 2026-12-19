/**
 * Núcleo do Jazz Bass por modelagem física (Karplus-Strong estendido / waveguide de
 * um laço). Puro TypeScript, sem Web Audio: roda dentro do AudioWorklet, no
 * OfflineAudioContext do export e nos testes do Node.
 *
 * - 4 cordas (2 vozes por corda, alternadas, para transições limpas)
 * - comprimento de escala 34": o comprimento vibrante muda com a casa
 * - captadores do braço e da ponte como filtros-pente pela posição (blend entre eles)
 * - posição de ataque (filtro-pente na excitação) e estilo: dedos, slap, palheta
 * - articulações: ghost, slide, ligado (hammer-on/pull-off), mute, nota longa
 * - aleatoriedade com semente: o mesmo evento gera sempre o mesmo som (export = escuta)
 */
import type { Articulacao, Estilo } from '../tipos';
import { CAPTADOR_BRACO_POL, CAPTADOR_PONTE_POL, ESCALA_POL, ESTILOS, type ParamsEstilo } from './estilos';

export interface EventoKS {
  /** tempo no relógio de áudio (s) */
  t: number;
  corda: number;
  casa: number;
  midi: number;
  vel: number;
  /** segundos até abafar */
  dur: number;
  estilo: Estilo;
  articulacao: Articulacao;
  slideDe?: number;
  semente: number;
  /** cordas lisas (flatwound): mais escuras, decaem antes, ataque menos metálico */
  cordas?: 'aco' | 'lisas';
  /** 0..1: abafador de espuma */
  abafador?: number;
  /** braço sem trastes */
  fretless?: boolean;
}

const TAM = 8192;
const MASCARA = TAM - 1;
const freqDe = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function rng(semente: number) {
  let a = semente >>> 0 || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Voz {
  buf = new Float32Array(TAM);
  w = 0;
  atraso = 100;
  alvo = 100;
  passo = 0;
  g = 0.99;
  perda = 0.4;
  anterior = 0;
  exc: Float32Array | null = null;
  excPos = 0;
  trans: Float32Array | null = null;
  transPos = 0;
  ativa = false;
  fimAbs = Infinity;
  t60Abafar = 0.07;
  perdaAbafar = 0.6;
  buzz = 0;
  buzzRestante = 0;
  razaoBraco = 0.16;
  razaoPonte = 0.05;
  ganho = 1;
  energia = 0;
  f0 = 41.2;

  constructor(readonly corda: number) {}

  limpar() { this.buf.fill(0); this.anterior = 0; this.energia = 0; }

  definirAltura(midi: number, casa: number, sr: number, perda: number) {
    this.f0 = freqDe(midi);
    // atraso do laço = período - atraso de grupo do filtro de perda
    this.alvo = sr / this.f0 - perda;
    const lvib = ESCALA_POL * Math.pow(2, -Math.max(0, casa) / 12);
    this.razaoBraco = Math.min(0.95, CAPTADOR_BRACO_POL / lvib);
    this.razaoPonte = Math.min(0.95, CAPTADOR_PONTE_POL / lvib);
  }

  definirDecaimento(t60: number) {
    // ganho por passagem no laço para cair 60 dB em t60
    this.g = Math.pow(10, -3 / (Math.max(0.005, t60) * this.f0));
  }

  private ler(atraso: number): number {
    const pos = this.w - atraso;
    const i0 = Math.floor(pos);
    const fr = pos - i0;
    const a = this.buf[i0 & MASCARA];
    const b = this.buf[(i0 + 1) & MASCARA];
    return a + (b - a) * fr;
  }

  /** um sample; retorna [braço, ponte] somados no acumulador */
  passo1(gBraco: number, gPonte: number, abs: number, sr: number): number {
    if (abs >= this.fimAbs) {
      this.definirDecaimento(this.t60Abafar);
      this.perda = this.perdaAbafar;
      this.fimAbs = Infinity;
    }
    if (this.passo !== 0) {
      this.atraso += this.passo;
      if ((this.passo > 0 && this.atraso >= this.alvo) || (this.passo < 0 && this.atraso <= this.alvo)) {
        this.atraso = this.alvo; this.passo = 0;
      }
    }
    const r = this.ler(this.atraso);
    let y = this.g * ((1 - this.perda) * r + this.perda * this.anterior);
    this.anterior = r;
    if (this.buzzRestante > 0) {
      // corda batendo nos trastes (slap): limitação suave da amplitude no laço
      const lim = this.buzz;
      const ay = Math.abs(y);
      if (ay > lim) y = Math.sign(y) * (lim + (ay - lim) * 0.35);
      this.buzzRestante--;
    }
    if (this.exc) {
      y += this.exc[this.excPos++];
      if (this.excPos >= this.exc.length) this.exc = null;
    }
    this.buf[this.w & MASCARA] = y;
    // captador: deslocamento no ponto do captador ≈ onda - onda atrasada (pente)
    const braco = y - this.ler(this.atraso * this.razaoBraco + 0);
    const ponte = y - this.ler(this.atraso * this.razaoPonte + 0);
    this.w++;
    let s = ((gBraco * braco + gPonte * ponte * 1.8) / (gBraco + gPonte)) * this.ganho;
    if (this.trans) {
      s += this.trans[this.transPos++];
      if (this.transPos >= this.trans.length) this.trans = null;
    }
    this.energia = this.energia * 0.999 + Math.abs(y) * 0.001;
    if (this.energia < 1e-6 && !this.exc && !this.trans && abs > 0) this.ativa = false;
    void sr;
    return s;
  }
}

export class MotorKS {
  /** 0 = captador do braço, 1 = da ponte */
  blend = 0.5;
  private vozes: Voz[] = [];
  private fila: EventoKS[] = [];
  private proximaPorCorda = [0, 0, 0, 0];
  private atualPorCorda: (Voz | null)[] = [null, null, null, null];
  private dcX = 0;
  private dcY = 0;
  private abafarEm = -1;

  constructor(readonly sr: number) {
    for (let c = 0; c < 4; c++) this.vozes.push(new Voz(c), new Voz(c));
  }

  /** vezes em que a síntese saiu do controle e foi zerada (diagnóstico) */
  falhas = 0;

  agendar(bruto: EventoKS) {
    const e = sanearEvento(bruto);
    if (!e) return;
    // fila ordenada por tempo
    let i = this.fila.length;
    while (i > 0 && this.fila[i - 1].t > e.t) i--;
    this.fila.splice(i, 0, e);
  }

  /** abafa tudo (parar o transporte) e descarta eventos futuros */
  pararTudo(t = 0) {
    this.fila = this.fila.filter((e) => e.t < t);
    this.abafarEm = Math.round(t * this.sr);
  }

  get ativas() { return this.vozes.filter((v) => v.ativa).length; }

  private iniciar(e: EventoKS, abs: number) {
    const base = ESTILOS[e.estilo] ?? ESTILOS.dedos;
    // cordas lisas: ataque mais macio e escuro (sem o "zing" do enrolamento)
    let est = e.cordas === 'lisas'
      ? { ...base, escuro: Math.min(1, base.escuro + 0.35), larguraPulso: base.larguraPulso * 1.5, transiente: base.transiente * 0.5 }
      : base;
    // fretless: a ponta do dedo é o "traste" (macia): ataque arredondado, sem buzz nem ruído de traste
    if (e.fretless) est = { ...est, larguraPulso: est.larguraPulso * 1.3, transiente: est.transiente * 0.3, buzz: 0 };
    const sr = this.sr;
    const rand = rng(e.semente);
    const anterior = this.atualPorCorda[e.corda];
    const continua = (e.articulacao === 'slide' || e.articulacao === 'ligado') && anterior && anterior.ativa;

    // abafa as outras cordas (técnica de mão do baixista: uma nota por vez)
    for (const v of this.vozes) {
      if (v.ativa && v !== anterior) { v.t60Abafar = 0.04; v.fimAbs = abs; }
    }

    let v: Voz;
    if (continua) {
      v = anterior!;
    } else {
      if (anterior?.ativa) { anterior.t60Abafar = 0.03; anterior.fimAbs = abs; }
      const idx = e.corda * 2 + this.proximaPorCorda[e.corda];
      this.proximaPorCorda[e.corda] ^= 1;
      v = this.vozes[idx];
      v.limpar();
    }

    let perda = est.perda;
    let t60 = est.t60 * Math.pow(41.2 / freqDe(e.midi), 0.45);
    if (e.articulacao === 'mute') { t60 = 0.22; perda = 0.62; }
    if (e.articulacao === 'ghost') { t60 = 0.035; perda = 0.65; }
    if (e.articulacao === 'longa') t60 *= 1.4;
    // o filtro de perda é mais escuro em 0,5: lisas e abafador puxam a perda para lá
    if (e.cordas === 'lisas') { perda += (0.5 - perda) * 0.7; t60 *= 0.72; }
    // fretless: a corda roça no espelho e os harmônicos médios crescem e sustentam ("mwah")
    if (e.fretless) { perda *= 0.7; t60 *= 0.85; }
    const abaf = Math.max(0, Math.min(1, e.abafador ?? 0));
    if (abaf > 0) { perda += (0.5 - perda) * 0.6 * abaf; t60 *= 1 - 0.82 * abaf; }

    const deAltura = e.articulacao === 'slide' && e.slideDe !== undefined ? e.slideDe : e.midi;
    v.perda = perda;
    v.definirAltura(e.midi, e.casa, sr, perda);
    const alvo = v.alvo;
    if (e.articulacao === 'slide') {
      if (!continua) { v.definirAltura(deAltura, e.casa, sr, perda); v.atraso = v.alvo; v.definirAltura(e.midi, e.casa, sr, perda); }
      const tSlide = e.fretless ? Math.min(0.2, Math.max(0.05, e.dur * 0.5)) : Math.min(0.11, Math.max(0.03, e.dur * 0.4));
      v.alvo = alvo;
      v.passo = (alvo - v.atraso) / (tSlide * sr);
      if (v.passo === 0) v.atraso = alvo;
    } else if (continua) {
      // hammer-on / pull-off: muda a altura quase instantaneamente (≈ 1 ms); no fretless escorrega (≈ 25 ms)
      v.passo = (alvo - v.atraso) / Math.max(1, (e.fretless ? 0.025 : 0.001) * sr);
      if (v.passo === 0) v.atraso = alvo;
    } else {
      v.atraso = alvo; v.passo = 0;
    }
    v.definirDecaimento(t60);
    v.t60Abafar = e.articulacao === 'longa' ? est.t60Abafar * 2 : est.t60Abafar;
    v.perdaAbafar = Math.max(0.55, perda);
    v.fimAbs = abs + Math.max(1, Math.round(e.dur * sr));
    v.ganho = est.ganho;

    // slap: polegar nas cordas graves, puxada (pop) nas agudas
    const pop = e.estilo === 'slap' && e.corda >= 2;
    v.buzz = est.buzz * (pop ? 1.3 : 1);
    v.buzzRestante = est.buzz > 0 ? Math.round(0.16 * sr) : 0;

    const periodo = sr / freqDe(continua && e.articulacao === 'slide' ? e.midi : deAltura);
    let amp = 0.42 * Math.pow(e.vel, 1.25);
    if (continua) amp *= e.articulacao === 'ligado' ? 0.28 : 0.05;
    if (e.articulacao === 'ghost') amp = 0.2 * Math.max(0.3, e.vel);
    if (pop) amp *= 1.15;
    v.exc = this.excitacao(periodo, est, e, amp, rand, pop);
    v.excPos = 0;
    v.trans = this.transiente(est, e, rand, pop);
    v.transPos = 0;
    v.ativa = true;
    this.atualPorCorda[e.corda] = v;
  }

  private excitacao(periodo: number, est: ParamsEstilo, e: EventoKS, amp: number, rand: () => number, pop: boolean): Float32Array {
    const n = Math.max(8, Math.round(periodo));
    const x = new Float32Array(n);
    const ghost = e.articulacao === 'ghost';
    const pulso = ghost ? 0.2 : est.pulso;
    const largura = Math.max(2, Math.round(n * (pop ? 0.04 : est.larguraPulso)));
    // ataque mais forte = mais brilhante
    const escuro = Math.min(0.97, Math.max(0, est.escuro + (0.5 - e.vel) * 0.25 + (ghost ? 0.2 : 0)));
    let lp = 0;
    for (let i = 0; i < n; i++) {
      lp = lp * escuro + (rand() * 2 - 1) * (1 - escuro);
      const p = i < largura ? Math.sin((Math.PI * i) / largura) : 0;
      x[i] = pulso * p + (1 - pulso) * lp * 3;
    }
    // filtro-pente da posição de ataque
    const lvib = ESCALA_POL * Math.pow(2, -Math.max(0, e.casa) / 12);
    const posAtaque = pop ? 8.5 : est.posicaoAtaque;
    // limitado a 28%: atacar no meio da corda cancelaria a fundamental
    const d = Math.max(1, Math.round(n * Math.min(0.28, posAtaque / lvib)));
    const y = new Float32Array(n);
    for (let i = 0; i < n; i++) y[i] = x[i] - (i >= d ? x[i - d] : 0) * 0.9;
    let media = 0, pico = 0;
    for (let i = 0; i < n; i++) media += y[i];
    media /= n;
    for (let i = 0; i < n; i++) { y[i] -= media; pico = Math.max(pico, Math.abs(y[i])); }
    const k = pico > 0 ? amp / pico : 0;
    for (let i = 0; i < n; i++) y[i] *= k;
    return y;
  }

  /** ruído de dedo/trasteira, clique de palheta, estalo de slap (fora do laço) */
  private transiente(est: ParamsEstilo, e: EventoKS, rand: () => number, pop: boolean): Float32Array | null {
    const amp = est.transiente * e.vel * (pop ? 1.6 : 1) * (e.articulacao === 'ghost' ? 2.5 : 1);
    if (amp <= 0) return null;
    const n = Math.round(this.sr * (e.estilo === 'slap' || e.articulacao === 'ghost' ? 0.018 : 0.008));
    const x = new Float32Array(n);
    let ant = 0;
    for (let i = 0; i < n; i++) {
      const r = rand() * 2 - 1;
      const hp = r - ant; ant = r; // passa-alta simples: ruído de "estalo"
      x[i] = amp * hp * Math.exp((-6 * i) / n);
    }
    return x;
  }

  /** preenche `saida` (mono); t0 = tempo do relógio de áudio do primeiro sample */
  processar(saida: Float32Array, t0: number) {
    const sr = this.sr;
    const abs0 = Math.round(t0 * sr);
    const gBraco = Math.min(1, 2 * (1 - this.blend));
    const gPonte = Math.min(1, 2 * this.blend);
    if (this.abafarEm >= 0 && this.abafarEm < abs0 + saida.length) {
      for (const v of this.vozes) if (v.ativa) { v.t60Abafar = 0.03; v.fimAbs = Math.max(abs0, this.abafarEm); }
      this.abafarEm = -1;
    }
    for (let i = 0; i < saida.length; i++) {
      const abs = abs0 + i;
      while (this.fila.length && Math.round(this.fila[0].t * sr) <= abs) this.iniciar(this.fila.shift()!, abs);
      let s = 0;
      for (const v of this.vozes) if (v.ativa) s += v.passo1(gBraco, gPonte, abs, sr);
      // bloqueador de DC
      let y = s - this.dcX + 0.995 * this.dcY;
      // valor inválido ou absurdo: zera tudo em vez de envenenar os filtros seguintes
      // (um NaN que chega a um filtro do navegador o deixa mudo para sempre)
      if (!(Math.abs(y) < 8)) { this.zerar(); y = 0; s = 0; }
      this.dcX = s; this.dcY = y;
      const o = y * 0.45;
      saida[i] = o > 1.5 ? 1.5 : o < -1.5 ? -1.5 : o;
    }
  }

  /** silencia e limpa todas as cordas (recuperação de falha) */
  zerar() {
    this.falhas++;
    for (const v of this.vozes) { v.limpar(); v.ativa = false; v.exc = null; v.trans = null; v.passo = 0; }
    this.dcX = 0; this.dcY = 0;
  }
}

const fin = (x: unknown, padrao: number, min: number, max: number) => {
  const n = typeof x === 'number' && Number.isFinite(x) ? x : padrao;
  return Math.min(max, Math.max(min, n));
};

/** evento com todos os números válidos (um NaN aqui calaria o baixo inteiro); null = descartar */
export function sanearEvento(e: EventoKS): EventoKS | null {
  if (!e || typeof e.t !== 'number' || !Number.isFinite(e.t)) return null;
  const midi = fin(e.midi, NaN, 12, 108);
  if (!Number.isFinite(midi)) return null;
  return {
    ...e,
    midi,
    corda: Math.round(fin(e.corda, 0, 0, 3)),
    casa: Math.round(fin(e.casa, 0, 0, 24)),
    vel: fin(e.vel, 0.7, 0.05, 1),
    dur: fin(e.dur, 0.25, 0.01, 30),
    abafador: fin(e.abafador, 0, 0, 1),
    slideDe: e.slideDe === undefined ? undefined : fin(e.slideDe, midi, 12, 108),
    semente: Math.floor(fin(e.semente, 1, 1, 2 ** 31)),
  };
}
