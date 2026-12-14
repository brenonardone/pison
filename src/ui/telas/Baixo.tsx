import { useMemo } from 'preact/hooks';
import { baixoDe, linhaDe, useProjeto } from '../../store/projeto';
import { linhaDoProjeto } from '../../audio/player';
import { Knob, Segmentos } from '../componentes/Knob';
import { Alternar } from '../componentes/Passo';
import { ESTILOS } from '../../baixo/estilos';
import { NOMES_CORDAS } from '../../midi/tessitura';
import { NOMES, nomeNota } from '../../util/notas';
import type { Articulacao, Estilo, Grade } from '../../tipos';

const pct = (v: number) => `${Math.round(v * 100)}%`;
const ART: Record<Articulacao, string> = { normal: '', ghost: 'ghost', slide: 'slide', ligado: 'ligado', mute: 'mute', longa: 'longa' };

export function Baixo() {
  const { projeto, definirBaixo, definirLinha, atualizar } = useProjeto();
  const b = baixoDe(projeto);
  const l = linhaDe(projeto);
  const notas = useMemo(() => linhaDoProjeto(projeto), [projeto]);

  return (
    <section class="tela">
      <header class="topo"><h1>Jazz Bass</h1><span class="selo">Karplus-Strong</span></header>

      <div class="cartao">
        <Segmentos rotulo="estilo" valor={b.estilo} aoMudar={(estilo: Estilo) => definirBaixo({ estilo })}
          opcoes={(Object.keys(ESTILOS) as Estilo[]).map((e) => ({ valor: e, rotulo: ESTILOS[e].rotulo }))} />
        <div class="knobs">
          <Knob rotulo="Volume" valor={b.volume} padrao={0.8} aoMudar={(volume) => definirBaixo({ volume })} />
          <Knob rotulo="Blend" valor={b.blend} padrao={0.5} aoMudar={(blend) => definirBaixo({ blend })}
            pontas={['Braço', 'Ponte']} formatar={(v) => (Math.abs(v - 0.5) < 0.02 ? 'os dois' : v < 0.5 ? `braço ${pct(1 - v)}` : `ponte ${pct(v)}`)} />
          <Knob rotulo="Tone" valor={b.tone} padrao={0.7} aoMudar={(tone) => definirBaixo({ tone })} />
        </div>
      </div>

      <div class="cartao">
        <h2>Groove</h2>
        <Segmentos rotulo="grade de quantização" valor={l.grade} aoMudar={(grade: Grade) => definirLinha({ grade })}
          opcoes={(['1/4', '1/8', '1/16', '1/8t', '1/16t'] as Grade[]).map((g) => ({ valor: g, rotulo: g.replace('t', '³') }))} />
        <div class="knobs">
          <Knob rotulo="Força" valor={l.forca} padrao={0.8} formatar={pct} aoMudar={(forca) => definirLinha({ forca })} tamanho={72} />
          <Knob rotulo="Swing" valor={l.swing} padrao={0} formatar={pct} aoMudar={(swing) => definirLinha({ swing })} tamanho={72} />
          <Knob rotulo="Humanizar" valor={l.humanizar} padrao={0.2} formatar={pct} aoMudar={(humanizar) => definirLinha({ humanizar })} tamanho={72} />
          <Knob rotulo="Dinâmica" valor={l.dinamica} padrao={0.7} formatar={pct} aoMudar={(dinamica) => definirLinha({ dinamica })} tamanho={72} />
        </div>
      </div>

      <div class="cartao">
        <h2>Notas</h2>
        <div class="alternadores">
          <Alternar rotulo="Corrigir afinação" ativo={l.corrigirAfinacao} aoMudar={(corrigirAfinacao) => definirLinha({ corrigirAfinacao })} />
          <Alternar rotulo="Articulações" ativo={l.articulacoes} aoMudar={(articulacoes) => definirLinha({ articulacoes })} />
          <Alternar rotulo="Ajustar à escala" ativo={l.ajustarEscala} aoMudar={(ajustarEscala) => definirLinha({ ajustarEscala })} />
        </div>
        {l.ajustarEscala && (
          <div class="linha-campos">
            <label>Tom
              <select value={projeto.tom?.tonica ?? 0} onChange={(e) => atualizar({ tom: { tonica: Number((e.target as HTMLSelectElement).value), modo: projeto.tom?.modo ?? 'maior', confianca: 1 } })}>
                {NOMES.map((n, i) => <option key={n} value={i}>{n}</option>)}
              </select>
            </label>
            <Segmentos rotulo="modo" valor={projeto.tom?.modo ?? 'maior'}
              aoMudar={(modo: 'maior' | 'menor') => atualizar({ tom: { tonica: projeto.tom?.tonica ?? 0, modo, confianca: 1 } })}
              opcoes={[{ valor: 'maior', rotulo: 'Maior' }, { valor: 'menor', rotulo: 'Menor' }]} />
          </div>
        )}
        <div class="linha-campos">
          <span class="rotulo">Oitava</span>
          <Segmentos rotulo="oitava" valor={String(l.oitava)} aoMudar={(v: string) => definirLinha({ oitava: v === 'auto' ? 'auto' : Number(v) })}
            opcoes={['auto', '-2', '-1', '0', '1'].map((v) => ({ valor: v, rotulo: v === 'auto' ? 'Auto' : v === '0' ? '0' : `${Number(v) > 0 ? '+' : ''}${v}` }))} />
        </div>
      </div>

      <details class="cartao" open={notas.length > 0 && notas.length <= 12}>
        <summary>Linha do baixo ({notas.length} notas)</summary>
        {notas.length === 0 ? <p class="dica">Grave uma linha na aba Gravar.</p> : (
          <table class="notas" data-testid="notas-baixo">
            <thead><tr><th>Nota</th><th>Corda</th><th>Casa</th><th>Tempo</th><th>Art.</th></tr></thead>
            <tbody>
              {notas.map((n) => (
                <tr key={n.id}>
                  <td class="forte">{nomeNota(n.midi)}</td>
                  <td>{NOMES_CORDAS[n.corda]}</td>
                  <td>{n.casa}</td>
                  <td>{(Math.floor(n.inicio / projeto.compassoBatidas) + 1)}:{((n.inicio % projeto.compassoBatidas) + 1).toFixed(2)}</td>
                  <td class="art">{ART[n.articulacao]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </details>

      <div class="cartao vazio"><p>Pedais (compressor, drive, octaver, envelope, chorus, EQ, delay, reverb, amp) chegam no marco 3.</p></div>
    </section>
  );
}
