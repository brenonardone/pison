/** Gerador de "voz" sintética para testes: harmônicos, vibrato, ataque, ruído. */
export interface NotaTeste { midi: number; inicio: number; dur: number; amp?: number }

export function vozSintetica(notas: NotaTeste[], sr: number, totalSeg: number, opts: { ruido?: number; vibrato?: number; semente?: number } = {}) {
  const x = new Float32Array(Math.ceil(totalSeg * sr));
  let seed = opts.semente ?? 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (const n of notas) {
    const f0 = 440 * Math.pow(2, (n.midi - 69) / 12);
    const i0 = Math.round(n.inicio * sr);
    const len = Math.round(n.dur * sr);
    const amp = n.amp ?? 0.3;
    let fase = 0;
    for (let i = 0; i < len && i0 + i < x.length; i++) {
      const t = i / sr;
      const vib = 1 + (opts.vibrato ?? 0.004) * Math.sin(2 * Math.PI * 5.5 * t);
      fase += (2 * Math.PI * f0 * vib) / sr;
      const ataque = Math.min(1, t / 0.02);
      const soltura = Math.min(1, (len - i) / sr / 0.03);
      let s = 0;
      for (let h = 1; h <= 6; h++) s += Math.sin(h * fase) / (h * 1.3);
      x[i0 + i] += amp * ataque * soltura * s * 0.6;
    }
  }
  const r = opts.ruido ?? 0.002;
  for (let i = 0; i < x.length; i++) x[i] += r * rnd();
  return x;
}

export function seno(freq: number, sr: number, seg: number, amp = 0.5) {
  const x = new Float32Array(Math.round(sr * seg));
  for (let i = 0; i < x.length; i++) x[i] = amp * Math.sin((2 * Math.PI * freq * i) / sr);
  return x;
}
