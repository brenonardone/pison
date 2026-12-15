/**
 * Qual timbre toca: a escolha manual do usuário ou, com "o preset escolhe o timbre"
 * ligado, o banco cujo tipo de baixo é o que o preset pede (Precision para o Jamerson,
 * fretless para o Jaco…). Função pura: a mesma decisão na escuta e no export.
 */
import type { Instrumento } from '../tipos';
import type { PreferenciaMotor } from './fabrica';

export const INSTRUMENTOS: { id: Instrumento; rotulo: string }[] = [
  { id: 'jazz', rotulo: 'Jazz Bass' },
  { id: 'precision', rotulo: 'Precision' },
  { id: 'fretless', rotulo: 'Fretless' },
  { id: 'ativo', rotulo: 'Ativo (moderno)' },
  { id: 'rickenbacker', rotulo: 'Rickenbacker' },
];
export const NOME_INSTRUMENTO = Object.fromEntries(INSTRUMENTOS.map((i) => [i.id, i.rotulo])) as Record<Instrumento, string>;

export interface BancoTipo { id: string; nome: string; instrumento?: Instrumento; atualizadoEm: number }
export interface EscolhaTimbre {
  motor: PreferenciaMotor;
  /** '' = samples da pasta do app */
  banco: string;
  /** por que este timbre */
  motivo: 'manual' | 'preset' | 'fretless-sintetizador';
}

/**
 * @param manual escolha feita à mão na lista de timbres
 * @param pede tipo de baixo que o som atual pede (vem do preset)
 */
export function escolherTimbre(
  manual: { motor: PreferenciaMotor; banco: string },
  auto: boolean,
  pede: Instrumento | undefined,
  bancos: BancoTipo[],
): EscolhaTimbre {
  if (!auto || !pede) return { ...manual, motivo: 'manual' };
  const iguais = bancos.filter((b) => b.instrumento === pede).sort((a, b) => b.atualizadoEm - a.atualizadoEm);
  // a escolha manual vence quando ela já é do tipo pedido
  const atual = iguais.find((b) => b.id === manual.banco && manual.motor !== 'karplus');
  if (atual) return { motor: 'sampler', banco: atual.id, motivo: 'manual' };
  if (iguais.length) return { motor: 'sampler', banco: iguais[0].id, motivo: 'preset' };
  // sem samples fretless, o sintetizador é mais fiel (o fretless dele é de verdade;
  // com samples trasteados o fretless seria só um filtro)
  if (pede === 'fretless') return { motor: 'karplus', banco: manual.banco, motivo: 'fretless-sintetizador' };
  return { ...manual, motivo: 'manual' };
}
