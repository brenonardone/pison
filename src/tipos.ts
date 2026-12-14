/** Nota crua detectada da voz: tempo em BATIDAS (semínimas), sem quantizar. */
export interface NotaCrua {
  id: string;
  /** início em batidas a partir do tempo 1 do compasso 1 (pode ser negativo: anacruse) */
  inicio: number;
  /** duração em batidas */
  duracao: number;
  /** altura MIDI fracionária (não arredondada) */
  midi: number;
  /** intensidade 0..1, pelo volume cantado */
  vel: number;
  /** contorno de altura (MIDI fracionário) a cada ~10 ms, para slides/ligados */
  contorno?: number[];
}

export type Detector = 'yin' | 'basicpitch';

export interface Tomada {
  id: string;
  criadaEm: number;
  /** chave do áudio original no IndexedDB */
  audioId: string;
  sampleRate: number;
  duracaoSeg: number;
  /** posição (s) na gravação que corresponde à batida 0, já com latência compensada */
  offsetSeg: number;
  latenciaSeg: number;
  bpmGravacao: number;
  comMetronomo: boolean;
  detector: Detector;
  notas: NotaCrua[];
}

export interface Tom {
  tonica: number; // 0 = Dó
  modo: 'maior' | 'menor';
  confianca: number;
}

export interface Projeto {
  id: string;
  nome: string;
  criadoEm: number;
  atualizadoEm: number;
  bpm: number;
  compassoBatidas: number;
  /** 0 = livre */
  compassosLoop: number;
  tom?: Tom;
  cifra?: string;
  tomadas: Tomada[];
  tomadaAtiva?: string;
}
