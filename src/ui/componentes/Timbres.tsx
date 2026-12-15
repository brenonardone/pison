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
import { apagarBanco, listarBancos, salvarArticulacao, type ResumoBanco } from '../../db/bancos';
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
  const [bancos, setBancos] = useState<ResumoBanco[] | null>(null);
  const [pasta, setPasta] = useState(false);
  const [ativo, setAtivo] = useState<Banco | null | undefined>(undefined);
  const [tipo, setTipo] = useState(player.tipoMotor);
  const [nome, setNome] = useState('Meu baixo');
  const [art, setArt] = useState<PastaArt>('dedos');
  const [trabalhando, setTrabalhando] = useState('');
  const [relatorio, setRelatorio] = useState('');

  const recarregar = async () => {
    setBancos(await listarBancos());
    setAtivo(await carregarBanco());
  };
  useEffect(() => { void recarregar(); void haSamples().then(setPasta); }, [aj.banco]);
  useEffect(() => player.ouvir(() => setTipo(player.tipoMotor)), []);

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
      const id = await salvarArticulacao(nomeBanco, art, r.amostras, buf.sampleRate);
      const total = sequenciaKit().length;
      const linhas = [`"${nomeBanco}" · ${NOME_ART[art]}: ${r.amostras.length} de ${total} notas.`];
      if (r.faltando.length) linhas.push(`Faltaram ${r.faltando.length} (ex.: ${r.faltando.slice(0, 4).map((s) => nomeNota(s.midi)).join(', ')}). O render cobriu os ${duracaoKitSeg().toFixed(0)} s do kit?`);
      if (r.foraDoTom.length) linhas.push(`${r.foraDoTom.length} nota(s) soaram em outra altura (ex.: esperado ${nomeNota(r.foraDoTom[0].slot.midi)}, ouvi ${nomeNota(Math.round(r.foraDoTom[0].ouvido))}). O VST está transposto?`);
      if (Math.abs(r.deslocamento) > 0.05) linhas.push(`O áudio estava ${Math.abs(r.deslocamento).toFixed(2)} s ${r.deslocamento > 0 ? 'atrasado' : 'adiantado'}: corrigi.`);
      setRelatorio(linhas.join(' '));
      aj.definir({ motor: 'sampler', banco: id });
      // mesmo banco já em uso: recarrega as amostras novas
      if (fonteBanco() === id) await player.definirMotor('sampler', true);
      await recarregar();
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
    await recarregar();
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
              {b.nome}
            </button>
            <span class="dica">{Object.entries(b.arts).map(([a, n]) => `${NOME_ART[a] ?? a} ${n}`).join(' · ')} · {mb(b.bytes)}</span>
            <button class="mini" aria-label={`apagar timbre ${b.nome}`} onClick={() => apagar(b)}>✕</button>
          </span>
        ))}
      </div>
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
          <span class="rotulo">Articulação deste WAV</span>
          <Segmentos rotulo="articulação do render" valor={art} aoMudar={setArt} opcoes={ARTS_KIT.map((a) => ({ valor: a.art, rotulo: a.rotulo }))} />
          <label class={`botao largo arquivo ${trabalhando ? 'desligado' : ''}`}>
            {trabalhando || '⇧ Importar o WAV do render'}
            <input type="file" data-testid="importar-render" onChange={importar} hidden disabled={!!trabalhando} />
          </label>
        </li>
      </ol>
      {relatorio && <p class="dica" role="status" data-testid="relatorio-render">{relatorio}</p>}
      <p class="dica pequena">O timbre fica só neste aparelho (não vai para a internet). Importe uma articulação por vez com o mesmo nome para juntar tudo no mesmo timbre. Os presets usam a articulação do estilo escolhido (dedos, slap, palheta).</p>
    </details>
  );
}
