/** Baixo = uma nota por vez: remove sobreposições, notas mínimas e junta notas próximas. */
export interface NotaLinha { id: string; inicio: number; duracao: number; midi: number; vel: number; contorno?: number[] }

export function monofonizar<T extends NotaLinha>(entrada: T[], notaMinima: number, juntar: number): T[] {
  const ord = [...entrada].sort((a, b) => a.inicio - b.inicio);
  const saida: T[] = [];
  for (const n of ord) {
    if (n.duracao < notaMinima) continue;
    const ant = saida[saida.length - 1];
    if (ant) {
      const fimAnt = ant.inicio + ant.duracao;
      const vao = n.inicio - fimAnt;
      if (ant.midi === n.midi && vao < juntar && vao > -ant.duracao) {
        // mesma altura quase colada: uma nota só
        saida[saida.length - 1] = { ...ant, duracao: Math.max(fimAnt, n.inicio + n.duracao) - ant.inicio, vel: Math.max(ant.vel, n.vel) };
        continue;
      }
      if (vao < 0) {
        // sobreposição: a anterior termina quando a nova começa
        const dur = n.inicio - ant.inicio;
        if (dur < notaMinima) {
          // a anterior ficaria curta demais: fica a mais forte
          if (n.vel > ant.vel) saida[saida.length - 1] = n;
          continue;
        }
        saida[saida.length - 1] = { ...ant, duracao: dur };
      }
    }
    saida.push({ ...n });
  }
  return saida;
}
