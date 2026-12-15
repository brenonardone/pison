import { describe, expect, it } from 'vitest';
import { escolherTimbre } from '../../src/baixo/timbre';
import { PRESETS } from '../../src/pedais/presets';

const bancos = [
  { id: 'j', nome: 'Meu Jazz', instrumento: 'jazz' as const, atualizadoEm: 1 },
  { id: 'p1', nome: 'P velho', instrumento: 'precision' as const, atualizadoEm: 1 },
  { id: 'p2', nome: 'P novo', instrumento: 'precision' as const, atualizadoEm: 5 },
  { id: 'x', nome: 'Sem tipo', atualizadoEm: 9 },
];
const manual = { motor: 'auto' as const, banco: 'x' };

describe('o preset escolhe o timbre', () => {
  it('usa o banco do tipo pedido (o mais recente)', () => {
    expect(escolherTimbre(manual, true, 'precision', bancos)).toEqual({ motor: 'sampler', banco: 'p2', motivo: 'preset' });
    expect(escolherTimbre(manual, true, 'jazz', bancos).banco).toBe('j');
  });
  it('a escolha manual vence quando já é do tipo pedido', () => {
    expect(escolherTimbre({ motor: 'sampler', banco: 'p1' }, true, 'precision', bancos)).toEqual({ motor: 'sampler', banco: 'p1', motivo: 'manual' });
  });
  it('sem banco do tipo: fica a escolha manual; fretless sem banco vai para o sintetizador', () => {
    expect(escolherTimbre(manual, true, 'rickenbacker', bancos)).toEqual({ ...manual, motivo: 'manual' });
    expect(escolherTimbre(manual, true, 'fretless', bancos).motor).toBe('karplus');
    expect(escolherTimbre(manual, true, 'fretless', [...bancos, { id: 'f', nome: 'F', instrumento: 'fretless', atualizadoEm: 1 }]).banco).toBe('f');
  });
  it('desligado ou sem pedido: sempre a escolha manual', () => {
    expect(escolherTimbre(manual, false, 'precision', bancos)).toEqual({ ...manual, motivo: 'manual' });
    expect(escolherTimbre(manual, true, undefined, bancos)).toEqual({ ...manual, motivo: 'manual' });
  });
  it('todo preset pede um tipo de baixo coerente com o braço', () => {
    for (const p of PRESETS) {
      expect(p.baixo.instrumento, p.nome).toBeTruthy();
      expect(p.baixo.instrumento === 'fretless', p.nome).toBe(!!p.baixo.fretless);
    }
    const pede = (n: string) => PRESETS.find((p) => p.nome === n)!.baixo.instrumento;
    expect(pede('Jamerson')).toBe('precision');
    expect(pede('Jaco')).toBe('fretless');
    expect(pede('Lemmy')).toBe('rickenbacker');
  });
});
