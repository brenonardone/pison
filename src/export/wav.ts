/** WAV PCM 16 ou 24 bits (little-endian), com dither TPDF determinístico no 16 bits. */

export type Bits = 16 | 24;

export function codificarWav(canais: Float32Array[], sampleRate: number, bits: Bits = 24): ArrayBuffer {
  const nc = canais.length;
  const n = canais[0]?.length ?? 0;
  const bps = bits / 8;
  const dados = n * nc * bps;
  const buf = new ArrayBuffer(44 + dados);
  const v = new DataView(buf);
  const txt = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  txt(0, 'RIFF'); v.setUint32(4, 36 + dados, true); txt(8, 'WAVE');
  txt(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nc, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * nc * bps, true);
  v.setUint16(32, nc * bps, true); v.setUint16(34, bits, true);
  txt(36, 'data'); v.setUint32(40, dados, true);
  const max = bits === 16 ? 32767 : 8388607;
  let semente = 0x2545f491;
  const rnd = () => { semente ^= semente << 13; semente ^= semente >>> 17; semente ^= semente << 5; return (semente >>> 0) / 4294967296; };
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < nc; c++) {
      let x = canais[c][i];
      if (!Number.isFinite(x)) x = 0;
      let q = x * max;
      if (bits === 16) q += rnd() - rnd(); // TPDF ±1 LSB
      const s = Math.max(-max - 1, Math.min(max, Math.round(q)));
      if (bits === 16) v.setInt16(o, s, true);
      else { v.setUint8(o, s & 0xff); v.setUint8(o + 1, (s >> 8) & 0xff); v.setUint8(o + 2, (s >> 16) & 0xff); }
      o += bps;
    }
  }
  return buf;
}

/** leitura (testes e importação): devolve canais em float */
export function decodificarWav(buf: ArrayBuffer): { sampleRate: number; bits: number; canais: Float32Array[] } {
  const v = new DataView(buf);
  const txt = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  if (txt(0) !== 'RIFF' || txt(8) !== 'WAVE') throw new Error('não é WAV');
  let o = 12, nc = 1, sr = 44100, bits = 16, ini = -1, tam = 0;
  while (o + 8 <= v.byteLength) {
    const id = txt(o), t = v.getUint32(o + 4, true);
    if (id === 'fmt ') { nc = v.getUint16(o + 10, true); sr = v.getUint32(o + 12, true); bits = v.getUint16(o + 22, true); }
    if (id === 'data') { ini = o + 8; tam = Math.min(t, v.byteLength - ini); break; }
    o += 8 + t + (t & 1);
  }
  if (ini < 0) throw new Error('WAV sem dados');
  const bps = bits / 8, n = Math.floor(tam / (bps * nc));
  const canais = Array.from({ length: nc }, () => new Float32Array(n));
  for (let i = 0, p = ini; i < n; i++) {
    for (let c = 0; c < nc; c++, p += bps) {
      let s: number;
      if (bits === 16) s = v.getInt16(p, true) / 32768;
      else if (bits === 24) { let x = v.getUint8(p) | (v.getUint8(p + 1) << 8) | (v.getUint8(p + 2) << 16); if (x & 0x800000) x -= 0x1000000; s = x / 8388608; }
      else if (bits === 32) s = v.getFloat32(p, true);
      else s = (v.getUint8(p) - 128) / 128;
      canais[c][i] = s;
    }
  }
  return { sampleRate: sr, bits, canais };
}

/** reamostragem linear (voz gravada a 48 kHz → 44,1 kHz) */
export function reamostrar(x: Float32Array, de: number, para: number): Float32Array {
  if (de === para) return x.slice();
  const r = de / para, n = Math.round((x.length * para) / de);
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * r, k = Math.floor(p), f = p - k;
    y[i] = (x[Math.min(x.length - 1, k)] ?? 0) * (1 - f) + (x[Math.min(x.length - 1, k + 1)] ?? 0) * f;
  }
  return y;
}
