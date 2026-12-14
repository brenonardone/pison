import type { NotaCrua } from '../../tipos';
import { cents, nomeNota } from '../../util/notas';

/** compasso:tempo (ex.: 2:3.50 = compasso 2, meio do tempo 3) */
const posicao = (b: number, porCompasso: number) => {
  const r2 = Math.round(b * 100) / 100;
  const c = Math.floor(r2 / porCompasso);
  const r = r2 - c * porCompasso;
  return `${c + 1}:${(r + 1).toFixed(2)}`;
};

export function ListaNotas({ notas, porCompasso }: { notas: NotaCrua[]; porCompasso: number }) {
  if (!notas.length) return <p class="dica">Nenhuma nota detectada. Cante mais perto do microfone, com sílabas claras (dá, dum, ti…).</p>;
  return (
    <table class="notas" data-testid="lista-notas">
      <thead><tr><th>Nota</th><th>Desvio</th><th>Posição</th><th>Duração</th><th>Força</th></tr></thead>
      <tbody>
        {notas.map((n) => (
          <tr key={n.id} data-nota={nomeNota(n.midi, true)}>
            <td class="forte">{nomeNota(n.midi)}</td>
            <td>{cents(n.midi) > 0 ? '+' : ''}{cents(n.midi)}¢</td>
            <td>{posicao(n.inicio, porCompasso)}</td>
            <td>{n.duracao.toFixed(2)} bt</td>
            <td><div class="vel"><div style={{ width: `${Math.round(n.vel * 100)}%` }} /></div></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
