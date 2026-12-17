import { useEffect, useRef, useState } from 'preact/hooks';
import { iniciarAudio } from '../../audio/contexto';
import { abrirMicrofone, comecarGravacao, microfoneAtual, pararGravacao } from '../../audio/sessao';
import { medirLatencia } from '../../audio/teste-latencia';
import { player } from '../../audio/player';
import type { Microfone } from '../../audio/recorder';
import { useAjustes } from '../../store/ajustes';
import { bloqueioGravacao, salvarAgora, useProjeto } from '../../store/projeto';
import { camadaAtivaDe, tomadaPorId } from '../../midi/composicao';
import { useUI } from '../../store/ui';
import { nomeTom } from '../../audio/tom-bpm';
import { Monitor } from '../componentes/Monitor';
import { ListaNotas } from '../componentes/ListaNotas';
import { Alternar, Passo } from '../componentes/Passo';
import { DetectorIA } from '../componentes/DetectorIA';

type Estado = 'parado' | 'gravando' | 'processando';

export function Gravar() {
  const { projeto, atualizar, adicionarTomada, escalarBpm } = useProjeto();
  const aj = useAjustes();
  const avisar = useUI((s) => s.avisar);
  const [mic, setMic] = useState<Microfone | null>(microfoneAtual());
  const [estado, setEstado] = useState<Estado>('parado');
  const [batida, setBatida] = useState<number | null>(null);
  const [medindo, setMedindo] = useState(false);
  const [bpmLivre, setBpmLivre] = useState(false);
  const toques = useRef<number[]>([]);
  const camada = camadaAtivaDe(projeto);
  const [vendo, setVendo] = useState<string | null>(null);
  const tomada = tomadaPorId(projeto, vendo && camada.tomadas.includes(vendo) ? vendo : camada.tomadas[camada.tomadas.length - 1]);

  useEffect(() => { if (tomada) void player.preparar().catch(console.error); }, [tomada?.id]);

  const ativarMic = async () => {
    try {
      await iniciarAudio();
      setMic(await abrirMicrofone());
      void player.preparar().catch(console.error);
    } catch (e) {
      avisar('Não consegui acessar o microfone. Verifique a permissão do navegador.');
      console.error(e);
    }
  };

  const parar = async () => {
    if (estado !== 'gravando') return;
    setEstado('processando');
    setBatida(null);
    try {
      const r = await pararGravacao(projeto.id);
      if (!r) { avisar('Gravação curta demais.'); return; }
      if (r.bpmDetectado) atualizar({ bpm: r.bpmDetectado });
      void player.preparar().catch(console.error);
      adicionarTomada(r.tomada);
      setVendo(null);
      setBpmLivre(!r.tomada.comMetronomo);
      await salvarAgora(useProjeto.getState().projeto);
      avisar(r.aviso ?? `${r.tomada.notas.length} notas detectadas${r.tomada.detector === 'basicpitch' ? ' (IA)' : ''}.`);
    } catch (e) {
      console.error(e);
      avisar('Erro ao detectar as notas.');
    } finally {
      setEstado('parado');
    }
  };

  const iniciando = useRef(false);
  const gravar = async () => {
    if (estado === 'gravando') return parar();
    if (estado !== 'parado' || iniciando.current) return; // toque duplo não abre duas gravações
    iniciando.current = true;
    try { await iniciarGravacao(); } catch (e) {
      console.error(e);
      avisar('Não consegui começar a gravação. Tente de novo.');
    } finally { iniciando.current = false; }
  };
  const iniciarGravacao = async () => {
    const bloqueio = bloqueioGravacao(projeto);
    if (bloqueio) { avisar(bloqueio); return; }
    player.parar();
    await iniciarAudio();
    try {
      setMic(await abrirMicrofone()); // reabre se o sistema encerrou o microfone
    } catch (e) {
      console.error(e);
      avisar('Não consegui acessar o microfone. Verifique a permissão do navegador.');
      return;
    }
    const { somOk } = await comecarGravacao({
      bpm: projeto.bpm,
      batidasPorCompasso: projeto.compassoBatidas,
      comMetronomo: aj.metronomo,
      contagem: aj.contagem,
      compassosLoop: projeto.compassosLoop,
      volumeMetronomoDb: aj.volumeMetronomoDb,
      latenciaSeg: aj.latenciaSeg,
      detector: aj.detector,
      aoBater: (b) => { if (aj.metronomo) setBatida(b); },
      aoFimAutomatico: () => { void pararRef.current(); },
    });
    setEstado('gravando');
    if (!somOk && aj.metronomo) avisar('O celular bloqueou o som: o metrônomo pode não tocar. Toque em parar e grave de novo.');
  };
  // o fim automático chama a versão atual de `parar`
  const pararRef = useRef(parar);
  pararRef.current = parar;
  // saiu da tela no meio da gravação: para e guarda a tomada (senão ela se perderia)
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  useEffect(() => () => { if (estadoRef.current === 'gravando') void pararRef.current(); }, []);

  const tap = () => {
    const agora = performance.now();
    const t = toques.current.filter((x) => agora - x < 3000);
    t.push(agora);
    toques.current = t;
    if (t.length >= 3) {
      const media = (t[t.length - 1] - t[0]) / (t.length - 1);
      atualizar({ bpm: Math.round(60000 / media) });
    }
  };

  const testarLatencia = async () => {
    await iniciarAudio();
    const m = mic ?? (await abrirMicrofone());
    setMic(m);
    setMedindo(true);
    try {
      const r = await medirLatencia(m);
      if (!r) avisar('Não ouvi os cliques. Tire o fone, aumente o volume e tente de novo em silêncio.');
      else {
        aj.definir({ latenciaSeg: r.latenciaSeg, latenciaMedida: true });
        avisar(`Latência: ${Math.round(r.latenciaSeg * 1000)} ms (±${Math.round(r.desvioSeg * 1000)} ms)`);
      }
    } finally {
      setMedindo(false);
    }
  };

  return (
    <section class="tela">
      <header class="topo">
        <input class="nome-projeto" value={projeto.nome} aria-label="nome do projeto"
          onChange={(e) => atualizar({ nome: (e.target as HTMLInputElement).value })} />
        <div class="info">
          {projeto.tom && <span class="selo">{nomeTom(projeto.tom)}</span>}
          <span class="selo">{projeto.bpm} BPM</span>
        </div>
      </header>

      <div class="cartao grade-controles">
        <Passo rotulo="BPM" valor={projeto.bpm} min={40} max={240} aoMudar={(bpm) => atualizar({ bpm })} />
        <button class="botao secundario" onClick={tap}>Tap</button>
        <Passo rotulo="Compassos" valor={projeto.compassosLoop} min={0} max={32}
          aoMudar={(compassosLoop) => atualizar({ compassosLoop })}
          sufixo={projeto.compassosLoop === 0 ? 'livre' : 'loop'} />
        <div class="alternadores">
          <Alternar rotulo="Metrônomo" ativo={aj.metronomo} aoMudar={(metronomo) => aj.definir({ metronomo })} />
          <Alternar rotulo="Contagem" ativo={aj.contagem} aoMudar={(contagem) => aj.definir({ contagem })} />
        </div>
      </div>

      {mic ? <Monitor mic={mic} /> : (
        <button class="botao secundario largo" onClick={ativarMic}>Ativar microfone</button>
      )}

      <div class="area-rec">
        <button
          class={`rec ${estado}`}
          onClick={gravar}
          disabled={estado === 'processando'}
          aria-label={estado === 'gravando' ? 'parar gravação' : 'gravar'}
          data-testid="rec"
        >
          {estado === 'gravando' ? <span class="quadrado" /> : estado === 'processando' ? '…' : <span class="bola" />}
        </button>
        <div class="contador" aria-live="polite">
          {estado === 'gravando' && batida !== null && (batida < 0
            ? <span class="contagem">{batida + projeto.compassoBatidas + 1}</span>
            : <span>{Math.floor(batida / projeto.compassoBatidas) + 1}.{(batida % projeto.compassoBatidas) + 1}</span>)}
          {estado === 'gravando' && batida === null && <span>gravando…</span>}
          {estado === 'processando' && <span>detectando notas…</span>}
          {estado === 'parado' && <span class="dica">{aj.metronomo ? 'Toque para gravar com metrônomo' : 'Gravação livre: o BPM será detectado'} · grava em <b>{camada.nome}</b> ({camada.tomadas.length}/5)</span>}
        </div>
      </div>

      {tomada && (
        <div class="cartao">
          <div class="linha-titulo">
            <h2>{camada.nome} · tomada {camada.tomadas.indexOf(tomada.id) + 1}</h2>
            {camada.tomadas.length > 1 && (
              <div class="chips">
                {camada.tomadas.map((id, i) => (
                  <button key={id} class={id === tomada.id ? 'chip on' : 'chip'} onClick={() => setVendo(id)}>{i + 1}</button>
                ))}
              </div>
            )}
          </div>
          {(bpmLivre || !tomada.comMetronomo) && (
            <div class="bpm-detectado">
              <span>BPM detectado: <b>{projeto.bpm}</b></span>
              <button class="chip" onClick={() => escalarBpm(0.5)}>½×</button>
              <button class="chip" onClick={() => escalarBpm(2)}>2×</button>
            </div>
          )}
          <p class="dica">Toque ▶ na barra de baixo para ouvir a linha no Jazz Bass. Timbre e pedais na aba Baixo; groove na aba Linha.</p>
          <h3 class="subtitulo">Notas cruas da voz</h3>
          <ListaNotas notas={tomada.notas} porCompasso={projeto.compassoBatidas} />
        </div>
      )}

      <details class="cartao">
        <summary>Precisão, latência e detector</summary>
        <p class="dica">
          Mede o atraso de ida e volta do aparelho (alto-falante → microfone). Use sem fone,
          volume alto e em silêncio. Valor atual: <b>{Math.round(aj.latenciaSeg * 1000)} ms</b>
          {aj.latenciaMedida ? ' (medido)' : ' (estimado)'}.
        </p>
        <div class="previa">
          <button class="botao secundario" onClick={testarLatencia} disabled={medindo}>{medindo ? 'Medindo…' : 'Testar latência'}</button>
        </div>
        <Passo rotulo="Ajuste fino (ms)" valor={Math.round(aj.latenciaSeg * 1000)} min={0} max={600} passo={5}
          aoMudar={(v) => aj.definir({ latenciaSeg: v / 1000 })} />
        <DetectorIA />
        <p class="dica">Captura: {mic?.modo ?? '—'}.</p>
      </details>
    </section>
  );
}
