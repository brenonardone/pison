/**
 * Arquivo de projeto .pison: cabeçalho "PISON1\n\0", tamanho do JSON (uint32 LE), JSON
 * (projeto + índice dos áudios) e os áudios originais em Float32 (sem perda).
 */
import type { Projeto } from '../tipos';
import type { LeitorAudio } from './voz';

const MAGICO = 'PISON1\n\0';

export interface AudioArquivo { id: string; sr: number; dados: Float32Array }

export async function empacotarProjeto(p: Projeto, ler: LeitorAudio): Promise<Uint8Array> {
  const audios: AudioArquivo[] = [];
  for (const id of new Set(p.tomadas.map((t) => t.audioId))) {
    const a = await ler(id);
    if (a) audios.push({ id, sr: a.sr, dados: a.dados });
  }
  let pos = 0;
  const indice = audios.map((a) => { const r = { id: a.id, sr: a.sr, inicio: pos, amostras: a.dados.length }; pos += a.dados.length * 4; return r; });
  const json = new TextEncoder().encode(JSON.stringify({ formato: 'pison', versao: 1, projeto: p, audios: indice }));
  const out = new Uint8Array(8 + 4 + json.length + pos);
  out.set(new TextEncoder().encode(MAGICO), 0);
  new DataView(out.buffer).setUint32(8, json.length, true);
  out.set(json, 12);
  const base = 12 + json.length;
  audios.forEach((a, i) => out.set(new Uint8Array(a.dados.buffer, a.dados.byteOffset, a.dados.byteLength), base + indice[i].inicio));
  return out;
}

export function desempacotarProjeto(buf: ArrayBuffer): { projeto: Projeto; audios: AudioArquivo[] } {
  const u = new Uint8Array(buf);
  if (new TextDecoder().decode(u.slice(0, 8)) !== MAGICO) throw new Error('Arquivo não é um projeto do Pison.');
  const n = new DataView(buf).getUint32(8, true);
  const cab = JSON.parse(new TextDecoder().decode(u.slice(12, 12 + n))) as {
    formato: string; versao: number; projeto: Projeto; audios: { id: string; sr: number; inicio: number; amostras: number }[];
  };
  if (cab.formato !== 'pison') throw new Error('Arquivo não é um projeto do Pison.');
  const base = 12 + n;
  const audios = cab.audios.map((a) => ({
    id: a.id, sr: a.sr,
    dados: new Float32Array(buf.slice(base + a.inicio, base + a.inicio + a.amostras * 4)),
  }));
  return { projeto: cab.projeto, audios };
}
