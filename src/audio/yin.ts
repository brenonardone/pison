/**
 * YIN (de Cheveigné & Kawahara, 2002) — estimador de f0 monofônico.
 * Puro, sem dependências: roda no worker, no afinador e nos testes.
 */
export interface OpcoesYin {
  limiar?: number;   // limiar absoluto do passo 4 (0.1–0.2)
  minHz?: number;
  maxHz?: number;
}

export interface ResultadoYin { freq: number; confianca: number }

export class Yin {
  private d: Float32Array;
  readonly tauMin: number;
  readonly tauMax: number;
  readonly limiar: number;

  /** janela = tamanho da integração; o buffer analisado precisa de janela + tauMax amostras */
  constructor(readonly sr: number, readonly janela: number, o: OpcoesYin = {}) {
    this.limiar = o.limiar ?? 0.15;
    this.tauMin = Math.max(2, Math.floor(sr / (o.maxHz ?? 1100)));
    this.tauMax = Math.ceil(sr / (o.minHz ?? 60));
    this.d = new Float32Array(this.tauMax + 2);
  }

  get tamanhoNecessario() { return this.janela + this.tauMax + 2; }

  /** analisa x a partir de `inicio` */
  analisar(x: Float32Array, inicio = 0): ResultadoYin | null {
    const { janela: W, tauMax, d } = this;
    if (inicio + W + tauMax + 1 > x.length) return null;
    // passo 2: função diferença
    d[0] = 0;
    for (let tau = 1; tau <= tauMax + 1; tau++) {
      let s = 0;
      for (let j = 0; j < W; j++) {
        const df = x[inicio + j] - x[inicio + j + tau];
        s += df * df;
      }
      d[tau] = s;
    }
    // passo 3: diferença média normalizada cumulativa
    d[0] = 1;
    let soma = 0;
    for (let tau = 1; tau <= tauMax + 1; tau++) {
      soma += d[tau];
      d[tau] = soma > 0 ? (d[tau] * tau) / soma : 1;
    }
    // passo 4: limiar absoluto
    let tauEst = -1;
    for (let tau = this.tauMin; tau <= tauMax; tau++) {
      if (d[tau] < this.limiar) {
        while (tau + 1 <= tauMax && d[tau + 1] < d[tau]) tau++;
        tauEst = tau;
        break;
      }
    }
    if (tauEst < 0) {
      // sem mínimo abaixo do limiar: pega o mínimo global (baixa confiança)
      let min = Infinity;
      for (let tau = this.tauMin; tau <= tauMax; tau++) if (d[tau] < min) { min = d[tau]; tauEst = tau; }
      if (min > 0.35) return null;
    }
    // passo 5: interpolação parabólica
    let tauFino = tauEst;
    if (tauEst > 1 && tauEst < tauMax + 1) {
      const a = d[tauEst - 1], b = d[tauEst], c = d[tauEst + 1];
      const den = a - 2 * b + c;
      if (den !== 0) tauFino = tauEst + (a - c) / (2 * den);
    }
    return { freq: this.sr / tauFino, confianca: Math.max(0, 1 - d[tauEst]) };
  }
}
