import { useMemo } from 'preact/hooks';
import { linhaDe, useProjeto } from '../../store/projeto';
import { camadaAtivaDe, interpretarCamada, linhaDaCamada, normalizarCamadas } from '../../midi/composicao';
import { NOME_PERFIL, PERFIS, textoResumo } from '../../midi/interprete';
import { fixarInterpretacao } from '../../midi/edicao';
import { nomeTom } from '../../audio/tom-bpm';
import { Knob } from './Knob';
import type { Perfil } from '../../tipos';

const pct = (v: number) => (v < 0.01 ? 'desligado' : `${Math.round(v * 100)}%`);

/** O intérprete: deduz o estilo da linha cantada e toca com variação, sem sair da ideia. */
export function Interprete() {
  const { projeto, definirLinha, editarLinha } = useProjeto();
  const l = linhaDe(projeto);
  const crit = l.interprete ?? 0;
  const perfil = l.perfil ?? 'auto';
  const camada = camadaAtivaDe(projeto);
  const r = useMemo(() => interpretarCamada(projeto, camada), [projeto, camada]);
  const a = r.analise;

  const fixar = () => {
    for (const c of normalizarCamadas(projeto)) {
      if (c.travada) continue;
      const notas = linhaDaCamada(projeto, c);
      editarLinha(c.id, (est) => fixarInterpretacao(est, notas));
    }
    definirLinha({ interprete: 0 });
  };

  return (
    <div class="interprete" data-testid="interprete">
      <div class="linha-titulo">
        <h2>Intérprete</h2>
        <span class="dica">deduz o estilo e varia sem sair da ideia</span>
      </div>
      <div class="knobs">
        <Knob rotulo="Criatividade" valor={crit} padrao={0.4} formatar={pct} tamanho={84} aoMudar={(interprete) => definirLinha({ interprete })} />
      </div>
      <span class="rotulo">Estilo</span>
      <div class="barra-perfil" role="radiogroup" aria-label="estilo do intérprete">
        <button role="radio" aria-checked={perfil === 'auto'} class={`chip ${perfil === 'auto' ? 'on' : ''}`} onClick={() => definirLinha({ perfil: 'auto' })}>
          Auto{a && perfil === 'auto' ? ` (${NOME_PERFIL[a.perfil]})` : ''}
        </button>
        {PERFIS.map((p: Perfil) => (
          <button key={p} role="radio" aria-checked={perfil === p} class={`chip ${perfil === p ? 'on' : ''}`} onClick={() => definirLinha({ perfil: p })}>{NOME_PERFIL[p]}</button>
        ))}
      </div>
      {a ? (
        <p class="entendi" data-testid="entendi" role="status">
          Entendi: <b>{NOME_PERFIL[a.perfil]}</b>{perfil === 'auto' ? ` (${Math.round(a.confianca * 100)}% de certeza)` : ' (escolhido por você)'},
          {' '}{a.compassos} compasso{a.compassos > 1 ? 's' : ''} em frases de {a.frase}{a.tom ? `, ${nomeTom(a.tom)}` : ''}.
          <br />
          {crit < 0.01 ? 'Intérprete desligado: o baixo toca exatamente o que você cantou.' : <>Acrescentei: {textoResumo(r.resumo)}.</>}
        </p>
      ) : <p class="dica">Grave uma linha para o intérprete entender a ideia.</p>}
      <div class="previa">
        <button class="botao secundario" disabled={crit < 0.01} onClick={() => definirLinha({ semente: (l.semente ?? 1) + 1 })}>🎲 Outra ideia</button>
        <button class="botao secundario" disabled={crit < 0.01 || camada.travada} onClick={fixar}>📌 Fixar esta versão</button>
      </div>
      <details class="ajuda">
        <summary>Como funciona</summary>
        <p class="dica">No piano roll, as notas do intérprete aparecem em roxo: dá para apagar, mover ou trocar a corda delas. "Fixar" transforma tudo em notas normais e desliga o intérprete.</p>
      </details>
    </div>
  );
}
