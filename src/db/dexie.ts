import Dexie, { type Table } from 'dexie';
import type { Projeto } from '../tipos';

export interface AudioSalvo {
  id: string;
  projetoId: string;
  sr: number;
  /** PCM mono Float32 */
  dados: ArrayBuffer;
}

export interface ArquivoSalvo { id: string; nome: string; dados: ArrayBuffer }

class PisonDB extends Dexie {
  projetos!: Table<Projeto, string>;
  audios!: Table<AudioSalvo, string>;
  /** arquivos do usuário (ex.: IR da cabine) */
  arquivos!: Table<ArquivoSalvo, string>;
  constructor() {
    super('pison');
    this.version(1).stores({ projetos: 'id, atualizadoEm', audios: 'id, projetoId' });
    this.version(2).stores({ projetos: 'id, atualizadoEm', audios: 'id, projetoId', arquivos: 'id' });
  }
}

export const ID_IR_CABINE = 'ir-cabine';

export const db = new PisonDB();

export async function salvarAudio(a: { id: string; projetoId: string; sr: number; dados: Float32Array }) {
  await db.audios.put({ id: a.id, projetoId: a.projetoId, sr: a.sr, dados: a.dados.slice().buffer as ArrayBuffer });
}

export async function lerAudio(id: string): Promise<{ sr: number; dados: Float32Array } | undefined> {
  const a = await db.audios.get(id);
  return a && { sr: a.sr, dados: new Float32Array(a.dados) };
}

export async function apagarProjeto(id: string) {
  await db.transaction('rw', db.projetos, db.audios, async () => {
    await db.audios.where('projetoId').equals(id).delete();
    await db.projetos.delete(id);
  });
}

export const listarProjetos = () => db.projetos.orderBy('atualizadoEm').reverse().toArray();
