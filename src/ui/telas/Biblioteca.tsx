import { useEffect, useState } from 'preact/hooks';
import { apagarProjeto, listarProjetos } from '../../db/dexie';
import { descartarPendente, useProjeto } from '../../store/projeto';
import { useUI } from '../../store/ui';
import type { Projeto } from '../../tipos';
import { nomeTom } from '../../audio/tom-bpm';
import { atualizarAgora, VERSAO } from '../../pwa';

export function Biblioteca() {
  const [lista, setLista] = useState<Projeto[] | null>(null);
  const { projeto, abrir, novo } = useProjeto();
  const irPara = useUI((s) => s.irPara);
  const [atualizando, setAtualizando] = useState(false);
  const recarregar = () => listarProjetos().then(setLista);
  useEffect(() => { void recarregar(); }, []);

  return (
    <section class="tela">
      <header class="topo"><h1>Projetos</h1>
        <button class="botao" onClick={() => { novo(); irPara('gravar'); }}>+ Novo</button>
      </header>
      {lista === null && <p class="dica">Carregando…</p>}
      {lista?.length === 0 && <div class="cartao vazio"><p>Nenhum projeto salvo ainda. Grave uma linha para começar.</p></div>}
      <ul class="projetos">
        {lista?.map((p) => (
          <li key={p.id} class={`cartao projeto ${p.id === projeto.id ? 'atual' : ''}`}>
            <button class="abrir" onClick={async () => { await abrir(p.id); irPara('gravar'); }}>
              <b>{p.nome}</b>
              <span class="dica">
                {p.tomadas.length} tomada(s) · {p.bpm} BPM{p.tom ? ` · ${nomeTom(p.tom)}` : ''} · {new Date(p.atualizadoEm).toLocaleString('pt-BR')}
              </span>
            </button>
            <button class="apagar" aria-label={`apagar ${p.nome}`} onClick={async () => {
              if (!confirm(`Apagar "${p.nome}"?`)) return;
              if (p.id === projeto.id) { descartarPendente(); novo(); }
              await apagarProjeto(p.id);
              void recarregar();
            }}>✕</button>
          </li>
        ))}
      </ul>
      <div class="cartao versao">
        <p class="dica" data-testid="versao">Versão do app: <b>{VERSAO}</b></p>
        <button class="botao secundario largo" disabled={atualizando} onClick={async () => { setAtualizando(true); await atualizarAgora(); }}>
          {atualizando ? 'Atualizando…' : '⟳ Atualizar agora'}
        </button>
        <p class="dica pequena">Baixa a versão mais nova do app. Seus projetos e timbres continuam no aparelho.</p>
      </div>
    </section>
  );
}
