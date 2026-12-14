import { useEffect, useRef, useState } from 'preact/hooks';
import * as Tone from 'tone';
import { iniciarAudio } from '../../audio/contexto';
import { abrirMicrofone, comecarGravacao, microfoneAtual, pararGravacao } from '../../audio/sessao';
import { medirLatencia } from '../../audio/teste-latencia';
import { Previa } from '../../audio/previa';
import type { Microfone } from '../../audio/recorder';
import { lerAudio } from '../../db/dexie';
import { useAjustes } from '../../store/ajustes';
import { salvarAgora, tomadaAtiva, useProjeto } from '../../store/projeto';
import { useUI } from '../../store/ui';
import { nomeTom } from '../../audio/tom-bpm';
import { Monitor } from '../componentes/Monitor';
import { ListaNotas } from '../componentes/ListaNotas';
import { Alternar, Passo } from '../componentes/Passo';

type Estado = 'parado' | 'gravando' | 'processando';

let previa: Previa | null = null;

export function Gravar() {
  const { projeto, atualizar, adicionarTomada, escalarBpm } = useProjeto();
  const aj = useAjustes();
  const avisar = useUI((s) => s.avisar);
  const [mic, setMic] = useState<Microfone | null>(microfoneAtual());
  const [estado, setEstado] = useState<Estado>('parado');
  const [batida, setBatida] = useState<number | null>(null);
  const [tocando, setTocando] = useState(false);
  const [medindo, setMedindo] = useState(false);
  const [bpmLivre, setBpmLivre] = useState(false);
  const toques = useRef<number[]>([]);
  const tomada = tomadaAtiva(projeto);

  useEffect(() => () => { previa?.parar(); }, []);

  const ativarMic = async () => {
    try {
      await iniciarAudio();
      setMic(await abrirMicrofone());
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
      adicionarTomada(r.tomada);
      setBpmLivre(!r.tomada.comMetronomo);
      await salvarAgora(useProjeto.getState().projeto);
      avisar(`${r.tomada.notas.length} notas detectadas.`);
    } catch (e) {
      console.error(e);
      avisar('Erro ao detectar as notas.');
    } finally {
      setEstado('parado');
    }
  };

  const gravar = async () => {
    if (estado === 'gravando') return parar();
    if (estado !== 'parado') return;
    previa?.parar(); setTocando(false);
    await iniciarAudio();
    if (!mic) await ativarMic();
    await comecarGravacao({
      bpm: projeto.bpm,
      batidasPorCompasso: projeto.compassoBatidas,
      comMetronomo: aj.metronomo,
      contagem: aj.contagem,
      compassosLoop: projeto.compassosLoop,
      volumeMetronomoDb: aj.volumeMetronomoDb,
      latenciaSeg: aj.latenciaSeg,
      aoBater: (b) => { if (aj.metronomo) setBatida(b); },
      aoFimAutomatico: () => { void pararRef.current(); },
    });
    setEstado('gravando');
  };
  // o fim automático chama a versão atual de `parar`
  const pararRef = useRef(parar);
  pararRef.current = parar;

  const tocarPrevia = async () => {
    if (tocando) { previa?.parar(); setTocando(false); return; }
    if (!tomada) return;
    await iniciarAudio();
    previa ??= new Previa();
    let voz = null;
    if (aj.previaVoz) {
      const a = await lerAudio(tomada.audioId);
      if (a) {
        const buf = Tone.getContext().createBuffer(1, a.dados.length, a.sr);
        buf.copyToChannel(a.dados as Float32Array<ArrayBuffer>, 0);
        voz = { buffer: buf, offsetSeg: tomada.offsetSeg };
      }
      if (Math.abs(projeto.bpm - tomada.bpmGravacao) > 0.5) avisar('A voz original toca no BPM em que foi gravada.');
    }
    previa.tocar({
      notas: tomada.notas, bpm: projeto.bpm, batidasPorCompasso: projeto.compassoBatidas,
      voz, tocarNotas: aj.previaNotas, loop: projeto.compassosLoop > 0,
      aoTerminar: () => setTocando(false),
    });
    setTocando(true);
  };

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
          {estado === 'parado' && <span class="dica">{aj.metronomo ? 'Toque para gravar com metrônomo' : 'Gravação livre: o BPM será detectado'}</span>}
        </div>
      </div>

      {tomada && (
        <div class="cartao">
          <div class="linha-titulo">
            <h2>Tomada {projeto.tomadas.indexOf(tomada) + 1}</h2>
            {projeto.tomadas.length > 1 && (
              <div class="chips">
                {projeto.tomadas.map((t, i) => (
                  <button key={t.id} class={t.id === tomada.id ? 'chip on' : 'chip'} onClick={() => atualizar({ tomadaAtiva: t.id })}>{i + 1}</button>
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
          <div class="previa">
            <button class="botao" onClick={tocarPrevia} data-testid="previa">{tocando ? '■ Parar' : '▶ Ouvir'}</button>
            <Alternar rotulo="Notas" ativo={aj.previaNotas} aoMudar={(previaNotas) => aj.definir({ previaNotas })} />
            <Alternar rotulo="Voz" ativo={aj.previaVoz} aoMudar={(previaVoz) => aj.definir({ previaVoz })} />
          </div>
          <ListaNotas notas={tomada.notas} porCompasso={projeto.compassoBatidas} />
        </div>
      )}

      <details class="cartao">
        <summary>Precisão e latência</summary>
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
        <p class="dica">Detector: YIN (rápido). A IA (basic-pitch) chega no marco 6. Captura: {mic?.modo ?? '—'}.</p>
      </details>
    </section>
  );
}
