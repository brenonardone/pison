/**
 * Detecção de notas a partir da voz: trilha de altura (YIN) + segmentação.
 * Funções puras — rodam no Web Worker e nos testes. As notas saem CRUAS:
 * tempos em segundos/batidas reais e altura fracionária, sem quantizar.
 */
import { Yin } from './yin';
import { aplicarBiquad, decimar, mediana, passaAlta, removerClique } from './dsp';
import { freqParaMidi } from '../util/notas';
import type { NotaCrua } from '../tipos';

export interface Quadro { t: number; midi: number | null; conf: number; rms: number }

export interface TrilhaAltura { quadros: Quadro[]; hopSeg: number }

export interface OpcoesDeteccao {
  hopSeg?: number;
  janelaSeg?: number;
  minHz?: number;
  maxHz?: number;
  /** abaixo de (pico + gateDb) o quadro é silêncio */
  gateDb?: number;
  minNotaSeg?: number;
  /** desvio (semitons) que conta como mudança de nota */
  limiarSemitom?: number;
  comMetronomo?: boolean;
}

const PADRAO: Required<OpcoesDeteccao> = {
  hopSeg: 0.008,
  janelaSeg: 0.03,
  minHz: 60,
  maxHz: 1100,
  gateDb: -38,
  minNotaSeg: 0.06,
  limiarSemitom: 0.7,
  comMetronomo: false,
};

export function trilhaAltura(entrada: Float32Array, sr: number, opcoes: OpcoesDeteccao = {}): TrilhaAltura {
  const o = { ...PADRAO, ...opcoes };
  let x = entrada;
  if (o.comMetronomo) x = removerClique(x, sr);
  x = aplicarBiquad(x, passaAlta(45, 0.707, sr));
  const fator = Math.max(1, Math.floor(sr / 16000));
  x = decimar(x, fator);
  const srA = sr / fator;
  const W = Math.round(o.janelaSeg * srA);
  const hop = Math.max(1, Math.round(o.hopSeg * srA));
  const yin = new Yin(srA, W, { minHz: o.minHz, maxHz: o.maxHz, limiar: 0.15 });
  const quadros: Quadro[] = [];
  const total = yin.tamanhoNecessario;
  for (let i = 0; i + total <= x.length; i += hop) {
    let s = 0;
    for (let j = i; j < i + W; j++) s += x[j] * x[j];
    const energia = Math.sqrt(s / W);
    const r = energia > 1e-5 ? yin.analisar(x, i) : null;
    quadros.push({
      t: (i + W / 2) / srA,
      midi: r ? freqParaMidi(r.freq) : null,
      conf: r ? r.confianca : 0,
      rms: energia,
    });
  }
  return { quadros, hopSeg: hop / srA };
}

export interface NotaSeg { inicioSeg: number; fimSeg: number; midi: number; vel: number; contorno: number[] }

export function segmentarNotas(tr: TrilhaAltura, opcoes: OpcoesDeteccao = {}): NotaSeg[] {
  const o = { ...PADRAO, ...opcoes };
  const q = tr.quadros;
  if (!q.length) return [];
  const pico = q.reduce((acc, f) => Math.max(acc, f.rms), 0);
  if (pico < 1e-4) return [];
  const gate = Math.max(pico * Math.pow(10, o.gateDb / 20), 2e-4);

  // altura suavizada por mediana (5 quadros) só entre quadros vozeados
  const vozeado = q.map((f) => f.midi !== null && f.conf > 0.7 && f.rms > gate);
  const m = q.map((_f, i) => {
    if (!vozeado[i]) return null;
    const viz: number[] = [];
    for (let k = i - 2; k <= i + 2; k++) if (k >= 0 && k < q.length && vozeado[k]) viz.push(q[k].midi!);
    return mediana(viz);
  });

  const notas: number[][] = []; // listas de índices
  let atual: number[] = [];
  let pendente: number[] = [];
  let lacuna = 0;
  let maxRms = 0;
  let vale = Infinity;
  let idxVale = -1;
  const K = 4; // quadros estáveis para confirmar mudança de altura
  const G = 3; // quadros sem voz para fechar a nota

  const fechar = () => {
    if (atual.length) notas.push(atual);
    atual = []; pendente = []; maxRms = 0; vale = Infinity; idxVale = -1;
  };

  for (let i = 0; i < q.length; i++) {
    const mi = m[i];
    if (mi === null) {
      if (atual.length && ++lacuna >= G) fechar();
      continue;
    }
    lacuna = 0;
    if (!atual.length) { atual = [i]; maxRms = q[i].rms; continue; }

    const ref = mediana(atual.slice(-12).map((k) => m[k]!));
    if (Math.abs(mi - ref) > o.limiarSemitom) {
      pendente.push(i);
      const pm = mediana(pendente.map((k) => m[k]!));
      const coerente = pendente.every((k) => Math.abs(m[k]! - pm) <= o.limiarSemitom);
      if (!coerente) pendente = [i];
      else if (pendente.length >= K) {
        const novos = pendente;
        fechar();
        atual = novos; maxRms = Math.max(...novos.map((k) => q[k].rms));
      }
      continue;
    }
    if (pendente.length) { atual.push(...pendente); pendente = []; }

    // nova articulação na mesma altura: vale de energia seguido de retomada
    const r = q[i].rms;
    if (r < vale) { vale = r; idxVale = i; }
    if (vale < maxRms * 0.35 && r > maxRms * 0.7 && idxVale > atual[0]) {
      const corte = atual.findIndex((k) => k >= idxVale);
      const antes = corte > 0 ? atual.slice(0, corte) : atual;
      const depois = corte > 0 ? atual.slice(corte) : [];
      atual = antes; fechar();
      atual = [...depois, i]; maxRms = r;
      continue;
    }
    if (r > maxRms) { maxRms = r; vale = r; idxVale = i; }
    atual.push(i);
  }
  if (pendente.length) atual.push(...pendente);
  fechar();

  const meioHop = tr.hopSeg / 2;
  const res: NotaSeg[] = [];
  for (const idx of notas) {
    const inicioSeg = q[idx[0]].t - meioHop;
    const fimSeg = q[idx[idx.length - 1]].t + meioHop;
    if (fimSeg - inicioSeg < o.minNotaSeg) continue;
    const corte = Math.floor(idx.length * 0.15);
    const nucleo = idx.length > 6 ? idx.slice(corte, idx.length - corte) : idx;
    const midi = mediana(nucleo.map((k) => m[k]!));
    const picoNota = Math.max(...idx.map((k) => q[k].rms));
    const db = 20 * Math.log10(picoNota / pico);
    const vel = Math.min(1, Math.max(0.05, (db + 30) / 30));
    res.push({
      inicioSeg, fimSeg, midi, vel,
      contorno: idx.map((k) => Math.round(m[k]! * 100) / 100),
    });
  }
  return res;
}

/** Converte segundos (na gravação) em batidas a partir da batida 0. */
export function paraNotasCruas(segs: NotaSeg[], offsetSeg: number, bpm: number, novoId: () => string): NotaCrua[] {
  const bps = bpm / 60;
  return segs
    .map((s) => ({
      id: novoId(),
      inicio: (s.inicioSeg - offsetSeg) * bps,
      duracao: (s.fimSeg - s.inicioSeg) * bps,
      midi: s.midi,
      vel: s.vel,
      contorno: s.contorno,
    }))
    .filter((n) => n.inicio + n.duracao > -4);
}

export function detectarNotas(x: Float32Array, sr: number, o: OpcoesDeteccao = {}): NotaSeg[] {
  return segmentarNotas(trilhaAltura(x, sr, o), o);
}
