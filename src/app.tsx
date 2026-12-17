import * as Tone from 'tone';
import { useUI, type Tela } from './store/ui';
import { Gravar } from './ui/telas/Gravar';
import { Biblioteca } from './ui/telas/Biblioteca';
import { Exportar } from './ui/telas/Exportar';
import { Mix } from './ui/telas/Mix';
import { Baixo } from './ui/telas/Baixo';
import { Linha } from './ui/telas/Linha';
import { Transporte } from './ui/componentes/Transporte';
import { player } from './audio/player';
import { iniciarTimbre } from './audio/timbre-ativo';
import { useProjeto } from './store/projeto';
import { PRESETS } from './pedais/presets';
import { renderizarOffline } from './audio/offline';
import { estadoIA, iniciarIA } from './audio/detectar';
import { linhaDoProjeto } from './audio/player';

// toda mudança no projeto chega ao player na hora (BPM, grade, estilo, knobs…)
player.sincronizar(useProjeto.getState().projeto);
useProjeto.subscribe((s) => player.sincronizar(s.projeto));
// motor do baixo e timbre (o escolhido à mão ou o que o preset pede)
iniciarTimbre();
// ganchos para os testes e2e
(window as unknown as { __pison: unknown }).__pison = {
  player,
  projeto: () => useProjeto.getState().projeto,
  aplicarPreset: (n: string) => useProjeto.getState().aplicarPreset(n),
  linha: () => linhaDoProjeto(useProjeto.getState().projeto),
  store: useProjeto,
  presets: () => PRESETS.map((p) => ({ nome: p.nome, categoria: p.categoria })),
  iniciarIA: (b?: string[]) => iniciarIA(b),
  estadoIA: () => estadoIA,
  renderizarOffline: (p: Parameters<typeof renderizarOffline>[0]) => renderizarOffline(p),
  /** nível (dB) de tudo o que sai no alto-falante: metrônomo, baixo e voz */
  nivelSaida: () => {
    const w = window as unknown as { __medidorSaida?: Tone.Meter };
    if (!w.__medidorSaida) { w.__medidorSaida = new Tone.Meter({ smoothing: 0.5 }); Tone.getDestination().connect(w.__medidorSaida); }
    return w.__medidorSaida.getValue() as number;
  },
};

const ABAS: { id: Tela; rotulo: string; icone: string }[] = [
  { id: 'gravar', rotulo: 'Gravar', icone: '●' },
  { id: 'baixo', rotulo: 'Baixo', icone: '◎' },
  { id: 'linha', rotulo: 'Linha', icone: '▤' },
  { id: 'mix', rotulo: 'Mix', icone: '≡' },
  { id: 'exportar', rotulo: 'Exportar', icone: '⇩' },
  { id: 'biblioteca', rotulo: 'Projetos', icone: '▦' },
];

export function App() {
  const { tela, irPara, aviso } = useUI();
  return (
    <div class="app">
      <main class="conteudo">
        {tela === 'gravar' && <Gravar />}
        {tela === 'biblioteca' && <Biblioteca />}
        {tela === 'baixo' && <Baixo />}
        {tela === 'linha' && <Linha />}
        {tela === 'mix' && <Mix />}
        {tela === 'exportar' && <Exportar />}
      </main>
      {aviso && <div class="aviso" role="status">{aviso}</div>}
      <Transporte />
      <nav class="abas">
        {ABAS.map((a) => (
          <button key={a.id} class={tela === a.id ? 'ativa' : ''} onClick={() => irPara(a.id)} data-aba={a.id}>
            <span class="icone">{a.icone}</span>
            <span>{a.rotulo}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
