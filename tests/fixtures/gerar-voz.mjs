// Gera tests/fixtures/voz.wav: "solfejo" sintético (Dó3 Mi3 Sol3 Dó4 ...) para o microfone simulado.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const sr = 48000;
const notas = [48, 52, 55, 60, 55, 52];
const dur = 0.45, pausa = 0.15, inicio = 0.4;
const total = inicio + notas.length * (dur + pausa) + 0.6;
const x = new Float32Array(Math.ceil(total * sr));
notas.forEach((m, k) => {
  const f0 = 440 * 2 ** ((m - 69) / 12);
  const i0 = Math.round((inicio + k * (dur + pausa)) * sr);
  let fase = 0;
  for (let i = 0; i < dur * sr; i++) {
    const t = i / sr;
    fase += (2 * Math.PI * f0 * (1 + 0.004 * Math.sin(2 * Math.PI * 5.5 * t))) / sr;
    const env = Math.min(1, t / 0.02) * Math.min(1, (dur - t) / 0.03);
    let s = 0;
    for (let h = 1; h <= 6; h++) s += Math.sin(h * fase) / (h * 1.3);
    x[i0 + i] = 0.25 * env * s;
  }
});
const buf = Buffer.alloc(44 + x.length * 2);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + x.length * 2, 4); buf.write('WAVE', 8);
buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(x.length * 2, 40);
x.forEach((v, i) => buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), 44 + i * 2));
writeFileSync(fileURLToPath(new URL('./voz.wav', import.meta.url)), buf);
console.log(`voz.wav: ${total.toFixed(2)} s`);
