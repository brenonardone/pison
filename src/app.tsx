import { useUI, type Tela } from './store/ui';
import { Gravar } from './ui/telas/Gravar';
import { Biblioteca } from './ui/telas/Biblioteca';
import { EmBreve } from './ui/telas/EmBreve';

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
        {tela === 'baixo' && <EmBreve titulo="Baixo e pedais" marco="2 e 3" texto="Knobs do Jazz Bass (blend, tone, volume, estilo) e cadeia de pedais." />}
        {tela === 'linha' && <EmBreve titulo="Linha" marco="4" texto="Piano roll com tablatura, edição de notas e desfazer." />}
        {tela === 'mix' && <EmBreve titulo="Mix" marco="4" texto="Tomadas por compasso, volume, mudo/solo e voz original." />}
        {tela === 'exportar' && <EmBreve titulo="Exportar" marco="5" texto="WAV do baixo processado, WAV da voz, MIDI e projeto." />}
      </main>
      {aviso && <div class="aviso" role="status">{aviso}</div>}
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
