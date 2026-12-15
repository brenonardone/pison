/** DSP puro dos pedais (sem Web Audio): testável no Node e usado nos worklets. */

/** modos do pedal de drive */
export const MODO_DRIVE = { overdrive: 0, fuzz: 1, distorcao: 2, valvula: 3 } as const;

/**
 * Curva do WaveShaper:
 *  0 overdrive: tanh simétrico (diodos em paralelo);
 *  1 fuzz: transistor saturando, corte duro e assimétrico (harmônicos pares);
 *  2 distorção: ganho alto e corte duro simétrico (op-amp + diodos para o terra);
 *  3 válvula: saturação suave e assimétrica, comprime antes de cortar.
 */
export function curvaDrive(drive: number, modo: boolean | number, n = 2048): Float32Array<ArrayBuffer> {
  const m = typeof modo === 'boolean' ? (modo ? 1 : 0) : Math.round(modo);
  const c = new Float32Array(n);
  const d = Math.max(0, Math.min(1, drive));
  const k = 1 + d * [30, 80, 120, 12][m] ;
  const norm = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const y = k * x;
    if (m === 1) c[i] = y >= 0 ? Math.min(1, y) : Math.max(-0.7, y * 0.85);
    else if (m === 2) c[i] = Math.max(-1, Math.min(1, Math.tanh(y) * 1.05));
    else if (m === 3) c[i] = y >= 0 ? Math.tanh(y) / norm : Math.tanh(y * 0.6) / Math.tanh(k * 0.6) * 0.85;
    else c[i] = Math.tanh(y) / norm;
  }
  return c;
}

/** saturação suave do pré do amp */
export function curvaPre(ganho: number, n = 1024): Float32Array<ArrayBuffer> {
  const c = new Float32Array(n);
  const k = 1 + ganho * 8;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(k * x) / Math.tanh(k);
  }
  return c;
}

function rng(semente: number) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Resposta ao impulso de reverb sintética e DETERMINÍSTICA (semente fixa): ruído com
 * decaimento exponencial, agudos morrendo antes (brilho) e estéreo descorrelacionado.
 * Mesmo resultado na escuta e no export.
 */
export function gerarIR(sr: number, tamanhoSeg: number, brilho: number): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const n = Math.max(1, Math.round(sr * Math.min(8, tamanhoSeg + 0.1)));
  const canais: [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] = [new Float32Array(n), new Float32Array(n)];
  const preDelay = Math.round(0.012 * sr);
  canais.forEach((x, c) => {
    const r = rng(1234 + c * 777);
    let lp = 0;
    for (let i = preDelay; i < n; i++) {
      const t = (i - preDelay) / sr;
      const env = Math.pow(10, (-3 * t) / tamanhoSeg); // -60 dB em `tamanhoSeg`
      // passa-baixa que fecha com o tempo: cauda escurece (mais rápido com brilho baixo)
      const a = Math.min(0.97, (1 - brilho) * 0.6 + (t / tamanhoSeg) * 0.4 * (1.2 - brilho));
      lp = lp * a + (r() * 2 - 1) * (1 - a);
      x[i] = lp * env;
    }
    // normaliza a energia para o mix soar parecido em qualquer tamanho
    let e = 0;
    for (let i = 0; i < n; i++) e += x[i] * x[i];
    const k = e > 0 ? 0.6 / Math.sqrt(e) : 0;
    for (let i = 0; i < n; i++) x[i] *= k;
  });
  return canais;
}

/**
 * Octaver analógico (divisor flip-flop): segue a fundamental por cruzamentos de zero
 * com histerese, divide a frequência por 2, aplica o envelope da entrada e filtra.
 */
export class OctaverCore {
  private lp1 = 0; private lp2 = 0;
  private env = 0;
  private estado = 1;
  private sinalAnt = 0;
  private armado = true;
  private s1 = 0; private s2 = 0;
  private dcX = 0; private dcY = 0;

  constructor(readonly sr: number) {}

  /** tom 0..1 → corte do sub de 80 a 600 Hz */
  processar(x: Float32Array, saida: Float32Array, sub: number, direto: number, tom: number) {
    const aTrack = Math.exp((-2 * Math.PI * 260) / this.sr);
    const aEnvSobe = Math.exp(-1 / (0.002 * this.sr));
    const aEnvDesce = Math.exp(-1 / (0.06 * this.sr));
    const corte = 80 * Math.pow(7.5, tom);
    const aSub = Math.exp((-2 * Math.PI * corte) / this.sr);
    for (let i = 0; i < x.length; i++) {
      const v = x[i];
      // rastreio: passa-baixa de 2 polos para ficar com a fundamental
      this.lp1 = this.lp1 * aTrack + v * (1 - aTrack);
      this.lp2 = this.lp2 * aTrack + this.lp1 * (1 - aTrack);
      const r = this.lp2;
      const av = Math.abs(v);
      this.env = av > this.env ? this.env * aEnvSobe + av * (1 - aEnvSobe) : this.env * aEnvDesce + av * (1 - aEnvDesce);
      // histerese: só conta o cruzamento depois de passar do limiar negativo
      const lim = this.env * 0.08 + 1e-5;
      if (r < -lim) this.armado = true;
      if (this.armado && r > lim && this.sinalAnt <= lim) { this.estado = -this.estado; this.armado = false; }
      this.sinalAnt = r;
      const quad = this.estado * this.env * 1.6;
      this.s1 = this.s1 * aSub + quad * (1 - aSub);
      this.s2 = this.s2 * aSub + this.s1 * (1 - aSub);
      const y = this.s2 - this.dcX + 0.997 * this.dcY;
      this.dcX = this.s2; this.dcY = y;
      saida[i] = direto * v + sub * y;
    }
  }
}

/**
 * Curva do estágio final: linear até `joelho`, depois satura suavemente sem nunca
 * passar de `teto`. Garante export sem clipping digital, transparente no uso normal.
 */
export function curvaTeto(joelho = 0.7, teto = 0.9, n = 4096): Float32Array<ArrayBuffer> {
  const c = new Float32Array(n);
  const faixa = teto - joelho;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 4 - 2; // cobre entradas até ±2 (6 dB acima do fundo de escala)
    const a = Math.abs(x);
    const y = a <= joelho ? a : joelho + faixa * Math.tanh((a - joelho) / faixa);
    c[i] = Math.sign(x) * y;
  }
  return c;
}
