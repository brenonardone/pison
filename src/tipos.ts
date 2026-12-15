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
  linha?: AjustesLinha;
  baixo?: ParamsBaixo;
  /** camadas do Mix (cada uma com até 5 tomadas e escolha por compasso) */
  camadas?: Camada[];
  /** camada que recebe as próximas gravações */
  camadaAtiva?: string;
  /** cadeia de pedais, na ordem do sinal */
  pedais?: PedalEstado[];
  preset?: string;
}

/* ───────────── Marco 2: render da linha de baixo ───────────── */

export type Grade = '1/4' | '1/8' | '1/16' | '1/8t' | '1/16t';
export type Estilo = 'dedos' | 'slap' | 'palheta';
export type Perfil = 'pop' | 'funk' | 'rock' | 'reggae' | 'jazz' | 'balada' | 'latino';
export type Articulacao = 'normal' | 'ghost' | 'slide' | 'ligado' | 'mute' | 'longa';

/** Ajustes do pipeline (nada é regravado: tudo é recalculado a partir das notas cruas). */
export interface AjustesLinha {
  /** corrige o desvio geral de afinação da voz (mediana dos cents) */
  corrigirAfinacao: boolean;
  /** encaixa as notas na escala do tom detectado/escolhido */
  ajustarEscala: boolean;
  /** 'auto' ou deslocamento fixo em oitavas */
  oitava: 'auto' | number;
  /** notas menores que isso (batidas) são descartadas */
  notaMinima: number;
  /** notas de mesma altura separadas por menos que isso (batidas) viram uma */
  juntar: number;
  grade: Grade;
  /** 0..1 */
  forca: number;
  /** 0..1 (1 = tercinado) */
  swing: number;
  /** 0..1 */
  humanizar: number;
  /** detectar articulações da voz */
  articulacoes: boolean;
  /** 0..1: quanto a dinâmica cantada vira velocity (0 = tudo igual) */
  dinamica: number;
  /** 0..1: quanto o intérprete varia a linha (0 = exatamente o que foi cantado) */
  interprete?: number;
  /** estilo de interpretação ('auto' = deduzido da linha cantada) */
  perfil?: 'auto' | Perfil;
  /** muda a "ideia" do intérprete mantendo o resto (botão Outra ideia) */
  semente?: number;
}

export interface ParamsBaixo {
  /** 0 = só captador do braço, 0.5 = os dois, 1 = só ponte */
  blend: number;
  /** 0..1 (passa-baixa do knob de tone) */
  tone: number;
  /** 0..1 */
  volume: number;
  estilo: Estilo;
  /** cordas de aço (roundwound, brilhantes) ou lisas (flatwound, escuras e curtas) */
  cordas?: Cordas;
  /** 0..1: abafador de espuma perto da ponte (som curto e "thump" dos anos 60) */
  abafador?: number;
  /** braço sem trastes: ataque macio, "mwah", deslizes e ligados escorregando */
  fretless?: boolean;
  /** tipo de baixo que o som pede: escolhe o timbre (banco de samples) certo */
  instrumento?: Instrumento;
}

export type Instrumento = 'jazz' | 'precision' | 'fretless' | 'ativo' | 'rickenbacker';

export type Cordas = 'aco' | 'lisas';

export interface Posicao { corda: number; casa: number }

/** Nota pronta para tocar no baixo. */
export interface NotaBaixo {
  id: string;
  /** id da nota crua de origem */
  origem: string;
  inicio: number;   // batidas
  duracao: number;  // batidas
  midi: number;     // inteiro
  vel: number;      // 0..1
  corda: number;    // 0 = E, 1 = A, 2 = D, 3 = G
  casa: number;     // 0..20
  articulacao: Articulacao;
  /** para slide: altura de onde a nota vem */
  slideDe?: number;
  /** alterada pelo usuário no piano roll */
  editada?: boolean;
  /** criada no piano roll */
  criada?: boolean;
  /** acrescentada pelo intérprete */
  sugerida?: boolean;
  /** cantada, mas variada pelo intérprete */
  variada?: boolean;
  motivo?: string;
}


/* ───────────── Marco 3: pedais ───────────── */

export type TipoPedal =
  | 'compressor' | 'overdrive' | 'octaver' | 'envelope' | 'chorus'
  | 'eq' | 'delay' | 'reverb' | 'amp' | 'phaser' | 'flanger';

export interface PedalEstado {
  id: string;
  tipo: TipoPedal;
  ligado: boolean;
  params: Record<string, number>;
}

/* ───────────── Marco 4: edição e Mix ───────────── */

/** Edição do usuário sobre uma nota renderizada (valores finais, em batidas e MIDI). */
export interface Edicao {
  inicio?: number;
  duracao?: number;
  midi?: number;
  vel?: number;
  articulacao?: Articulacao;
  /** corda forçada (a casa sai da altura) */
  corda?: number;
  apagada?: boolean;
}

/** Nota criada no piano roll (não vem da voz). */
export interface NotaCriada {
  id: string;
  inicio: number;
  duracao: number;
  midi: number;
  vel: number;
  articulacao: Articulacao;
  corda?: number;
}

export interface Camada {
  id: string;
  nome: string;
  /** ids das tomadas (máx. 5), na ordem em que foram gravadas */
  tomadas: string[];
  /** compasso (0, 1, …) → id da tomada usada; sem escolha = a tomada mais recente */
  escolhas: Record<number, string>;
  volume: number;
  mudo: boolean;
  solo: boolean;
  /** cadeado: não grava nem edita */
  travada: boolean;
  /** ouvir a voz original desta camada junto */
  voz: boolean;
  volumeVoz: number;
  edicoes: Record<string, Edicao>;
  criadas: NotaCriada[];
}
