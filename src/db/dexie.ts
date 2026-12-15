import Dexie, { type Table } from 'dexie';
import type { Instrumento, Projeto } from '../tipos';

export interface AudioSalvo {
  id: string;
  projetoId: string;
  sr: number;
  /** PCM mono Float32 */
  dados: ArrayBuffer;
}

export interface ArquivoSalvo { id: string; nome: string; dados: ArrayBuffer }

/** banco de timbres feito pelo usuário (render de VST): fica só neste aparelho */
export interface BancoSalvo { id: string; nome: string; criadoEm: number; atualizadoEm: number; instrumento?: Instrumento }
export interface AmostraSalva {
  id: string; bancoId: string;
  art: string; corda: number; midi: number; camada: number; rr: number;
  sr: number; escala: number;
  /** PCM 16 bits mono */
  pcm: ArrayBuffer;
}

class PisonDB extends Dexie {
  projetos!: Table<Projeto, string>;
  audios!: Table<AudioSalvo, string>;
  /** arquivos do usuário (ex.: IR da cabine) */
  arquivos!: Table<ArquivoSalvo, string>;
  bancos!: Table<BancoSalvo, string>;
  amostras!: Table<AmostraSalva, string>;
  constructor() {
    super('pison');
    this.version(1).stores({ projetos: 'id, atualizadoEm', audios: 'id, projetoId' });
    this.version(2).stores({ projetos: 'id, atualizadoEm', audios: 'id, projetoId', arquivos: 'id' });
    this.version(3).stores({ projetos: 'id, atualizadoEm', audios: 'id, projetoId', arquivos: 'id', bancos: 'id, nome', amostras: 'id, bancoId, [bancoId+art]' });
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

/**
 * Importa um projeto (.pison) como cópia: novo id para o projeto e para cada áudio,
 * para nunca sobrescrever nem compartilhar áudio com um projeto existente.
 */
export async function importarProjeto(
  projeto: Projeto,
  audios: { id: string; sr: number; dados: Float32Array }[],
  novoId: () => string,
): Promise<Projeto> {
  const pid = novoId();
  const mapa = new Map(audios.map((a) => [a.id, novoId()]));
  const p: Projeto = {
    ...projeto,
    id: pid,
    nome: projeto.nome,
    atualizadoEm: Date.now(),
    tomadas: projeto.tomadas.filter((t) => mapa.has(t.audioId)).map((t) => ({ ...t, audioId: mapa.get(t.audioId)! })),
  };
  await db.transaction('rw', db.projetos, db.audios, async () => {
    for (const a of audios) await salvarAudio({ id: mapa.get(a.id)!, projetoId: pid, sr: a.sr, dados: a.dados });
    await db.projetos.put(p);
  });
  return p;
}
