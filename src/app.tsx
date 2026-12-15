import { useUI, type Tela } from './store/ui';
import { Gravar } from './ui/telas/Gravar';
import { Biblioteca } from './ui/telas/Biblioteca';
import { Exportar } from './ui/telas/Exportar';
import { Mix } from './ui/telas/Mix';
import { Baixo } from './ui/telas/Baixo';
import { Linha } from './ui/telas/Linha';
import { Transporte } from './ui/componentes/Transporte';
import { player } from './audio/player';
import { definirFonteBanco } from './baixo/sampler';
import { useProjeto } from './store/projeto';
import { useAjustes } from './store/ajustes';
import { PRESETS } from './pedais/presets';
import { renderizarOffline } from './audio/offline';
import { estadoIA, iniciarIA } from './audio/detectar';
import { linhaDoProjeto } from './audio/player';

// toda mudança no projeto chega ao player na hora (BPM, grade, estilo, knobs…)
player.sincronizar(useProjeto.getState().projeto);
useProjeto.subscribe((s) => player.sincronizar(s.projeto));
// motor do baixo (samples reais ou sintetizador) e banco de timbres escolhido
definirFonteBanco(useAjustes.getState().banco);
void player.definirMotor(useAjustes.getState().motor);
useAjustes.subscribe((s, antes) => {
  if (s.banco !== antes.banco) { definirFonteBanco(s.banco); void player.definirMotor(s.motor, true); }
  else if (s.motor !== antes.motor) void player.definirMotor(s.motor);
});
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
