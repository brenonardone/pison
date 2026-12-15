/** Bancos de timbres do usuário (renders de VST), guardados só neste aparelho. */
import { db, type AmostraSalva, type BancoSalvo } from './dexie';
import { paraPcm16, type AmostraKit } from '../baixo/kit-render';
import type { PastaArt } from '../baixo/sampler-indice';
import { novoId } from '../util/notas';
import type { Instrumento } from '../tipos';

export interface ResumoBanco extends BancoSalvo { arts: Partial<Record<string, number>>; total: number; bytes: number }

export async function listarBancos(): Promise<ResumoBanco[]> {
  const bancos = await db.bancos.toArray();
  const r: ResumoBanco[] = [];
  for (const b of bancos) {
    const arts: Partial<Record<string, number>> = {};
    let total = 0, bytes = 0;
    await db.amostras.where('bancoId').equals(b.id).each((a) => { arts[a.art] = (arts[a.art] ?? 0) + 1; total++; bytes += a.pcm.byteLength; });
    r.push({ ...b, arts, total, bytes });
  }
  return r.sort((a, b) => b.atualizadoEm - a.atualizadoEm);
}

/** guarda as amostras de uma articulação; substitui as que já existiam nela */
export async function salvarArticulacao(nome: string, art: PastaArt, amostras: AmostraKit[], sr: number, instrumento?: Instrumento, bancoId?: string): Promise<string> {
  const agora = Date.now();
  let id = bancoId;
  if (!id) {
    const existente = (await db.bancos.where('nome').equals(nome).first());
    id = existente?.id ?? novoId();
  }
  const bid = id;
  await db.transaction('rw', db.bancos, db.amostras, async () => {
    const b = await db.bancos.get(bid);
    await db.bancos.put({ id: bid, nome, criadoEm: b?.criadoEm ?? agora, atualizadoEm: agora, instrumento: instrumento ?? b?.instrumento });
    await db.amostras.where('[bancoId+art]').equals([bid, art]).delete();
    const linhas: AmostraSalva[] = amostras.map((a) => {
      const { pcm, escala } = paraPcm16(a.dados);
      return { id: novoId(), bancoId: bid, art, corda: a.corda, midi: a.midi, camada: a.camada, rr: a.rr, sr, escala, pcm: pcm.buffer as ArrayBuffer };
    });
    await db.amostras.bulkPut(linhas);
  });
  return bid;
}

export async function apagarBanco(id: string) {
  await db.transaction('rw', db.bancos, db.amostras, async () => {
    await db.amostras.where('bancoId').equals(id).delete();
    await db.bancos.delete(id);
  });
}

/** tipo de baixo do timbre (o preset que pede este tipo passa a usá-lo) */
export async function definirInstrumentoBanco(id: string, instrumento: Instrumento | undefined) {
  await db.bancos.update(id, { instrumento });
}

export const amostrasDoBanco = (id: string) => db.amostras.where('bancoId').equals(id).toArray();
export const bancoPorId = (id: string) => db.bancos.get(id);
