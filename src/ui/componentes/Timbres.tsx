/**
 * Biblioteca de timbres: escolher o motor/banco e criar bancos a partir de renders de VST
 * (kit MIDI → WAV exportado no computador → samples cortados aqui, guardados no aparelho).
 */
import { useEffect, useState } from 'preact/hooks';
import { useAjustes } from '../../store/ajustes';
import { useUI } from '../../store/ui';
import { player } from '../../audio/player';
import { carregarBanco, fonteBanco, haSamples, type Banco } from '../../baixo/sampler';
import { ARTS_KIT, duracaoKitSeg, fatiarRender, gerarMidiKit, sequenciaKit } from '../../baixo/kit-render';
import { apagarBanco, definirInstrumentoBanco, salvarArticulacao, type ResumoBanco } from '../../db/bancos';
import { useBancos } from '../../store/bancos';
import { baixoDe, useProjeto } from '../../store/projeto';
import { INSTRUMENTOS, NOME_INSTRUMENTO } from '../../baixo/timbre';
import { recarregarTimbre } from '../../audio/timbre-ativo';
import { Alternar } from './Passo';
import type { Instrumento } from '../../tipos';
import { baixar } from '../../export/baixar';
import { nomeNota } from '../../util/notas';
import type { PastaArt } from '../../baixo/sampler-indice';
import type { PreferenciaMotor } from '../../baixo/fabrica';
import { Segmentos } from './Knob';

const SR_BANCO = 44100;
const mb = (b: number) => `${(b / 1048576).toFixed(1)} MB`;
const NOME_ART: Record<string, string> = Object.fromEntries(ARTS_KIT.map((a) => [a.art, a.rotulo]));

export function Timbres() {
  const aj = useAjustes();
  const avisar = useUI((s) => s.avisar);
  const bancos = useBancos((x) => x.lista);
  const escolha = useBancos((x) => x.escolha);
  const pede = baixoDe(useProjeto((x) => x.projeto)).instrumento;
  const [instr, setInstr] = useState<Instrumento>('jazz');
  const [pasta, setPasta] = useState(false);
  const [ativo, setAtivo] = useState<Banco | null | undefined>(undefined);
  const [tipo, setTipo] = useState(player.tipoMotor);
  const [nome, setNome] = useState('Meu baixo');
  const [art, setArt] = useState<PastaArt>('dedos');
  const [trabalhando, setTrabalhando] = useState('');
  const [relatorio, setRelatorio] = useState('');

  useEffect(() => { void haSamples().then(setPasta); }, []);
  // o banco tocando muda (escolha manual, preset, importação): mostra o nome certo
  useEffect(() => player.ouvir(() => { setTipo(player.tipoMotor); void carregarBanco().then(setAtivo); }), []);
  useEffect(() => { void carregarBanco().then(setAtivo); }, [escolha?.banco, escolha?.motor]);

  const escolher = (v: string) => {
    if (v === 'karplus') { aj.definir({ motor: 'karplus' }); return; }
    aj.definir({ motor: 'sampler' as PreferenciaMotor, banco: v === 'pasta' ? '' : v });
  };
  const escolhido = aj.motor === 'karplus' ? 'karplus' : aj.banco || (pasta ? 'pasta' : 'karplus');

  const importar = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    const nomeBanco = nome.trim() || 'Meu baixo';
    setRelatorio('');
    try {
      setTrabalhando('Lendo o WAV…');
      const ctx = new OfflineAudioContext(1, 1, SR_BANCO);
      const buf = await ctx.decodeAudioData(await f.arrayBuffer());
      // mono: média dos canais
      const x = new Float32Array(buf.length);
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < x.length; i++) x[i] += d[i] / buf.numberOfChannels;
      }
      setTrabalhando('Cortando as notas…');
      await new Promise((r) => setTimeout(r, 30));
      const r = fatiarRender(x, buf.sampleRate, { conferirAltura: art !== 'ghost' });
      if (!r.amostras.length) throw new Error('não achei nenhuma nota no arquivo. Confira se é o render do MIDI do kit.');
      setTrabalhando('Guardando no aparelho…');
      const id = await salvarArticulacao(nomeBanco, art, r.amostras, buf.sampleRate, instr);
      const total = sequenciaKit().length;
      const linhas = [`"${nomeBanco}" · ${NOME_ART[art]}: ${r.amostras.length} de ${total} notas.`];
      if (r.faltando.length) linhas.push(`Faltaram ${r.faltando.length} (ex.: ${r.faltando.slice(0, 4).map((s) => nomeNota(s.midi)).join(', ')}). O render cobriu os ${duracaoKitSeg().toFixed(0)} s do kit?`);
      if (r.foraDoTom.length) linhas.push(`${r.foraDoTom.length} nota(s) soaram em outra altura (ex.: esperado ${nomeNota(r.foraDoTom[0].slot.midi)}, ouvi ${nomeNota(Math.round(r.foraDoTom[0].ouvido))}). O VST está transposto?`);
      if (Math.abs(r.deslocamento) > 0.05) linhas.push(`O áudio estava ${Math.abs(r.deslocamento).toFixed(2)} s ${r.deslocamento > 0 ? 'atrasado' : 'adiantado'}: corrigi.`);
      setRelatorio(linhas.join(' '));
      aj.definir({ motor: 'sampler', banco: id });
      await useBancos.getState().recarregar();
      // mesmo banco já em uso: recarrega as amostras novas
      if (fonteBanco() === id) recarregarTimbre();
    } catch (err) {
      console.error(err);
      avisar(`Não consegui importar: ${(err as Error).message}`);
    } finally {
      setTrabalhando('');
    }
  };

  const apagar = async (b: ResumoBanco) => {
    if (!confirm(`Apagar o timbre "${b.nome}" deste aparelho?`)) return;
    if (aj.banco === b.id) aj.definir({ banco: '' });
    await apagarBanco(b.id);
    await useBancos.getState().recarregar();
  };

  return (
    <details class="cartao timbres" data-testid="timbres">
      <summary>Timbres (samples){' '}<span class="selo-mini" data-testid="motor-timbre">{tipo === 'sampler' ? (ativo?.indice.nome ?? 'Samples') : 'Sintetizador'}</span></summary>

      <span class="rotulo">Tocar com</span>
      <div class="lista-timbres" role="radiogroup" aria-label="timbre">
        <button role="radio" aria-checked={escolhido === 'karplus'} class={`chip ${escolhido === 'karplus' ? 'on' : ''}`} onClick={() => escolher('karplus')}>Sintetizador (modelagem física)</button>
        {pasta && <button role="radio" aria-checked={escolhido === 'pasta'} class={`chip ${escolhido === 'pasta' ? 'on' : ''}`} onClick={() => escolher('pasta')}>Samples do app</button>}
        {bancos?.map((b) => (
          <span key={b.id} class="timbre">
            <button role="radio" aria-checked={escolhido === b.id} class={`chip ${escolhido === b.id ? 'on' : ''}`} onClick={() => escolher(b.id)}>
              {b.nome}{escolha && escolha.motor !== 'karplus' && escolha.banco === b.id && escolha.motivo === 'preset' ? ' · pelo preset' : ''}
            </button>
            <select class="tipo-baixo" aria-label={`tipo de baixo de ${b.nome}`} value={b.instrumento ?? ''}
              onChange={async (e) => {
                const v = (e.target as HTMLSelectElement).value as Instrumento | '';
                await definirInstrumentoBanco(b.id, v || undefined);
                await useBancos.getState().recarregar();
              }}>
              <option value="">tipo?</option>
              {INSTRUMENTOS.map((i) => <option key={i.id} value={i.id}>{i.rotulo}</option>)}
            </select>
            <span class="dica">{Object.entries(b.arts).map(([a, n]) => `${NOME_ART[a] ?? a} ${n}`).join(' · ')} · {mb(b.bytes)}</span>
            <button class="mini" aria-label={`apagar timbre ${b.nome}`} onClick={() => apagar(b)}>✕</button>
          </span>
        ))}
      </div>
      <Alternar rotulo="O preset escolhe o timbre" ativo={aj.timbreAuto} aoMudar={(timbreAuto) => aj.definir({ timbreAuto })} />
      <p class="dica" data-testid="timbre-agora">
        {aj.timbreAuto && pede ? <>Este som pede um <b>{NOME_INSTRUMENTO[pede]}</b>. </> : null}
        {escolha?.motivo === 'preset' && <>Tocando <b>{ativo?.indice.nome ?? '…'}</b>, o seu timbre de {NOME_INSTRUMENTO[pede!]}.</>}
        {escolha?.motivo === 'fretless-sintetizador' && <>Sem timbre fretless no aparelho: tocando no sintetizador, que faz o fretless de verdade.</>}
        {escolha?.motivo === 'manual' && aj.timbreAuto && pede && <>{bancos.some((b) => b.instrumento === pede) ? 'Tocando o timbre escolhido acima.' : `Nenhum timbre marcado como ${NOME_INSTRUMENTO[pede]}: tocando o escolhido acima.`}</>}
      </p>
      {aj.motor !== 'karplus' && ativo === null && aj.banco && <p class="dica">Este timbre não tem samples: tocando no sintetizador.</p>}
      {ativo && <p class="dica" data-testid="banco">Samples: <b>{ativo.indice.nome}</b> · {ativo.indice.samples.length} arquivos{ativo.indice.licenca ? ` · ${ativo.indice.licenca}` : ''}{ativo.ignorados.length ? ` · ${ativo.ignorados.length} ignorado(s)` : ''}</p>}

      <h3>Criar um timbre a partir de um VST</h3>
      <ol class="passos">
        <li>
          <button class="botao secundario" data-testid="baixar-kit" onClick={() => baixar('pison-kit-render.mid', gerarMidiKit(), 'audio/midi')}>⇩ Baixar o MIDI do kit</button>
          <span class="dica"> {sequenciaKit().length} notas, {Math.round(duracaoKitSeg() / 60)} min a 120 BPM.</span>
        </li>
        <li class="dica">No computador, coloque o MIDI numa trilha com o VST de baixo, escolha a articulação no VST e exporte em WAV desde o compasso 1, sem efeitos nem amp (DI).</li>
        <li>
          <label class="rotulo" for="nome-timbre">Nome do timbre</label>
          <input id="nome-timbre" class="campo" value={nome} onInput={(e) => setNome((e.target as HTMLInputElement).value)} />
          <span class="rotulo">Que baixo é este VST?</span>
          <Segmentos rotulo="tipo de baixo do render" valor={instr} aoMudar={setInstr} opcoes={INSTRUMENTOS.map((i) => ({ valor: i.id, rotulo: i.rotulo }))} />
          <span class="rotulo">Articulação deste WAV</span>
          <Segmentos rotulo="articulação do render" valor={art} aoMudar={setArt} opcoes={ARTS_KIT.map((a) => ({ valor: a.art, rotulo: a.rotulo }))} />
          <label class={`botao largo arquivo ${trabalhando ? 'desligado' : ''}`}>
            {trabalhando || '⇧ Importar o WAV do render'}
            <input type="file" data-testid="importar-render" onChange={importar} hidden disabled={!!trabalhando} />
          </label>
        </li>
      </ol>
      {relatorio && <p class="dica" role="status" data-testid="relatorio-render">{relatorio}</p>}
      <p class="dica pequena">O timbre fica só neste aparelho (não vai para a internet). Importe uma articulação por vez com o mesmo nome para juntar tudo no mesmo timbre. Com "O preset escolhe o timbre" ligado, cada preset de baixista usa o seu timbre do tipo que ele pede (Precision para o Jamerson, Fretless para o Jaco, Rickenbacker para o Lemmy…).</p>
    </details>
  );
}
