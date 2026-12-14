/**
 * Mix: camadas de baixo (até 4), cada uma com até 5 tomadas. A grade tomada × compasso
 * escolhe de qual tomada vem cada compasso. Volume, mudo/solo, cadeado e a voz original.
 */
import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import type { Camada } from '../../tipos';
import { useProjeto } from '../../store/projeto';
import { MAX_CAMADAS, MAX_TOMADAS, audiveis, compassosDaCamada, normalizarCamadas, tomadaDoCompasso } from '../../midi/composicao';
import { Knob } from '../componentes/Knob';
import { Alternar } from '../componentes/Passo';

const pct = (v: number) => `${Math.round(v * 100)}%`;

export function Mix() {
  const { projeto, novaCamada } = useProjeto();
  const camadas = normalizarCamadas(projeto);
  const soam = audiveis(camadas);
  return (
    <section class="tela">
      <header class="topo"><h1>Mix</h1></header>
      {camadas.map((c) => <CartaoCamada key={c.id} c={c} ativa={c.id === (projeto.camadaAtiva ?? camadas[0].id)} soa={soam.has(c.id)} sozinha={camadas.length === 1} />)}
      <button class="botao secundario" disabled={camadas.length >= MAX_CAMADAS} onClick={novaCamada}>
        + Nova camada ({camadas.length}/{MAX_CAMADAS})
      </button>
      <p class="dica">A camada ativa é a que recebe as gravações e aparece no piano roll.</p>
    </section>
  );
}

function CartaoCamada({ c, ativa, soa, sozinha }: { c: Camada; ativa: boolean; soa: boolean; sozinha: boolean }) {
  const { projeto, definirCamada, escolherTomada, apagarTomada, removerCamada, atualizar } = useProjeto();
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const compassos = compassosDaCamada(projeto, c);
  const lista = Array.from({ length: compassos }, (_, i) => i);
  return (
    <div class={`cartao camada ${ativa ? 'ativa' : ''} ${soa ? '' : 'calada'}`} data-camada={c.id}>
      <div class="camada-topo">
        <button class={`radio ${ativa ? 'on' : ''}`} role="radio" aria-checked={ativa} aria-label={`ativar ${c.nome}`}
          onClick={() => atualizar({ camadaAtiva: c.id })} />
        <input class="nome" value={c.nome} aria-label="nome da camada" disabled={c.travada}
          onChange={(e) => definirCamada(c.id, { nome: (e.target as HTMLInputElement).value || c.nome })} />
        <button class={`ms ${c.mudo ? 'mudo' : ''}`} aria-pressed={c.mudo} aria-label={`mudo ${c.nome}`} onClick={() => definirCamada(c.id, { mudo: !c.mudo })}>M</button>
        <button class={`ms ${c.solo ? 'solo' : ''}`} aria-pressed={c.solo} aria-label={`solo ${c.nome}`} onClick={() => definirCamada(c.id, { solo: !c.solo })}>S</button>
        <button class={`ms ${c.travada ? 'on' : ''}`} aria-pressed={c.travada} aria-label={`cadeado ${c.nome}`} onClick={() => definirCamada(c.id, { travada: !c.travada })}>{c.travada ? '🔒' : '🔓'}</button>
      </div>
      <div class="knobs">
        <Knob rotulo="Baixo" valor={c.volume} padrao={0.8} formatar={pct} tamanho={62} aoMudar={(volume) => definirCamada(c.id, { volume })} />
        <Knob rotulo="Voz" valor={c.volumeVoz} padrao={0.8} formatar={pct} tamanho={62} aoMudar={(volumeVoz) => definirCamada(c.id, { volumeVoz })} />
      </div>
      <div class="alternadores"><Alternar rotulo="Ouvir voz original junto" ativo={c.voz} aoMudar={(voz) => definirCamada(c.id, { voz })} /></div>

      {c.tomadas.length === 0 ? <p class="dica">Sem tomadas. {ativa ? 'Grave na aba Gravar.' : 'Ative esta camada e grave.'}</p> : (
        <>
          <span class="rotulo">Tomadas ({c.tomadas.length}/{MAX_TOMADAS}) · toque no compasso para escolher</span>
          <div class="comping" style={{ gridTemplateColumns: `auto repeat(${compassos}, minmax(34px, 1fr))` }} data-testid={`comping-${c.id}`}>
            <span />
            {lista.map((m) => <span key={m} class="cab">{m + 1}</span>)}
            {c.tomadas.map((tid, i) => (
              <Fragment key={tid}>
                <button class="tomada-nome" disabled={c.travada}
                  aria-label={`usar tomada ${i + 1} em todos`}
                  onClick={() => escolherTomada(c.id, 'todos', tid)}>T{i + 1}</button>
                {lista.map((m) => {
                  const on = tomadaDoCompasso(c, m) === tid;
                  return <button key={`${tid}-${m}`} class={`celula ${on ? 'on' : ''}`} disabled={c.travada}
                    aria-label={`tomada ${i + 1} compasso ${m + 1}`} aria-pressed={on}
                    onClick={() => escolherTomada(c.id, m, tid)} />;
                })}
              </Fragment>
            ))}
          </div>
          <div class="chips">
            {c.tomadas.map((tid, i) => (
              confirmar === tid
                ? <button key={tid} class="chip perigo" onClick={() => { apagarTomada(c.id, tid); setConfirmar(null); }}>Apagar T{i + 1}?</button>
                : <button key={tid} class="chip" disabled={c.travada} onClick={() => setConfirmar(tid)}>✕ T{i + 1}</button>
            ))}
          </div>
        </>
      )}
      {!sozinha && !c.travada && (
        <button class="botao secundario pequeno" onClick={() => confirm(`Remover ${c.nome}?`) && removerCamada(c.id)}>Remover camada</button>
      )}
    </div>
  );
}
