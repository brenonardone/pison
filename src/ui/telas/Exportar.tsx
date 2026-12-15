import { useState } from 'preact/hooks';
import { useProjeto } from '../../store/projeto';
import { useUI } from '../../store/ui';
import { renderizarOffline } from '../../audio/offline';
import { player } from '../../audio/player';
import { codificarWav, type Bits } from '../../export/wav';
import { vozAlinhada } from '../../export/voz';
import { gerarMidi } from '../../export/midi';
import { empacotarProjeto, desempacotarProjeto } from '../../export/projeto';
import { baixar, compartilhar, nomeArquivo, podeCompartilhar, ultimoArquivo } from '../../export/baixar';
import { importarProjeto, lerAudio } from '../../db/dexie';
import { camadaAtivaDe, normalizarCamadas } from '../../midi/composicao';
import { novoId } from '../../util/notas';
import { Segmentos } from '../componentes/Knob';

const SR = 44100;
type Tarefa = 'baixo' | 'voz' | 'midi' | 'projeto' | 'importar';

export function Exportar() {
  const { projeto, abrir } = useProjeto();
  const avisar = useUI((s) => s.avisar);
  const [bits, setBits] = useState<Bits>(24);
  const [cauda, setCauda] = useState(2);
  const [midiAtiva, setMidiAtiva] = useState(false);
  const [ocupado, setOcupado] = useState<Tarefa | null>(null);
  const [info, setInfo] = useState<string>('');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const nome = nomeArquivo(projeto.nome);
  const camada = camadaAtivaDe(projeto);
  const vazio = projeto.tomadas.length === 0 && normalizarCamadas(projeto).every((c) => !c.criadas.length);

  const rodar = async (t: Tarefa, fn: () => Promise<string | void>) => {
    setOcupado(t); setInfo(''); setArquivo(null);
    try {
      const r = await fn();
      if (r) setInfo(r);
      if (t !== 'importar' && podeCompartilhar()) setArquivo(ultimoArquivo);
    }
    catch (e) { console.error(e); avisar(`Erro ao exportar: ${(e as Error).message}`); }
    finally { setOcupado(null); }
  };

  const wavBaixo = () => rodar('baixo', async () => {
    const buf = await renderizarOffline(projeto, { sampleRate: SR, caudaSeg: cauda, ir: player.ir, motor: player.tipoMotor });
    const canais = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
    let pico = 0;
    for (const ch of canais) for (let i = 0; i < ch.length; i++) pico = Math.max(pico, Math.abs(ch[i]));
    baixar(`${nome}-baixo.wav`, codificarWav(canais, SR, bits), 'audio/wav');
    return `Baixo: ${buf.duration.toFixed(1)} s, ${bits} bits, pico ${(20 * Math.log10(pico || 1e-9)).toFixed(1)} dBFS.`;
  });

  const wavVoz = () => rodar('voz', async () => {
    const { dados, ignoradas } = await vozAlinhada(projeto, camada, lerAudio, SR);
    if (!dados.length) throw new Error('esta camada não tem voz gravada no BPM atual');
    baixar(`${nome}-voz.wav`, codificarWav([dados], SR, bits), 'audio/wav');
    return `Voz de ${camada.nome}: ${(dados.length / SR).toFixed(1)} s` + (ignoradas ? ` (${ignoradas} trecho(s) em outro BPM ficaram de fora)` : '') + '.';
  });

  const mid = () => rodar('midi', async () => {
    baixar(`${nome}.mid`, gerarMidi(projeto, midiAtiva), 'audio/midi');
    return 'MIDI salvo (canal 1, slides em pitch bend ±12).';
  });

  const proj = () => rodar('projeto', async () => {
    const bytes = await empacotarProjeto(projeto, lerAudio);
    baixar(`${nome}.pison`, bytes, 'application/octet-stream');
    return `Projeto salvo (${(bytes.length / 1048576).toFixed(1)} MB, com o áudio original).`;
  });

  const importar = (e: Event) => {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    void rodar('importar', async () => {
      const { projeto: p, audios } = desempacotarProjeto(await f.arrayBuffer());
      const novo = await importarProjeto(p, audios, novoId);
      await abrir(novo.id);
      return `Projeto "${novo.nome}" importado e aberto.`;
    });
  };

  return (
    <section class="tela">
      <header class="topo"><h1>Exportar</h1></header>
      {vazio && <div class="cartao vazio"><p>Grave uma linha primeiro.</p></div>}

      <div class="cartao">
        <h2>Áudio</h2>
        <span class="rotulo">Resolução (44,1 kHz)</span>
        <Segmentos rotulo="bits" valor={String(bits)} aoMudar={(v: string) => setBits(Number(v) as Bits)}
          opcoes={[{ valor: '16', rotulo: '16 bits' }, { valor: '24', rotulo: '24 bits' }]} />
        <span class="rotulo">Cauda depois da última nota</span>
        <Segmentos rotulo="cauda" valor={String(cauda)} aoMudar={(v: string) => setCauda(Number(v))}
          opcoes={['0.5', '2', '4'].map((v) => ({ valor: v, rotulo: `${v.replace('.', ',')} s` }))} />
        <button class="botao largo" data-testid="exportar-baixo" disabled={vazio || !!ocupado} onClick={wavBaixo}>
          {ocupado === 'baixo' ? 'Renderizando…' : '⇩ Baixo com pedais (WAV)'}
        </button>
        <p class="dica">Mesma cadeia e mesmo estágio final do que você ouve, renderizado offline. Inclui todas as camadas audíveis (mudo/solo valem).</p>
        <button class="botao secundario largo" data-testid="exportar-voz" disabled={vazio || !!ocupado} onClick={wavVoz}>
          {ocupado === 'voz' ? 'Preparando…' : `⇩ Voz original de ${camada.nome} (WAV)`}
        </button>
        <p class="dica">Alinhada à batida 1, como o baixo: os dois arquivos encaixam lado a lado num editor de áudio.</p>
      </div>

      <div class="cartao">
        <h2>MIDI</h2>
        <Segmentos rotulo="camadas do midi" valor={midiAtiva ? 'ativa' : 'todas'} aoMudar={(v: string) => setMidiAtiva(v === 'ativa')}
          opcoes={[{ valor: 'todas', rotulo: 'Camadas audíveis' }, { valor: 'ativa', rotulo: 'Só a ativa' }]} />
        <button class="botao secundario largo" data-testid="exportar-midi" disabled={vazio || !!ocupado} onClick={mid}>⇩ Arquivo MIDI (.mid)</button>
      </div>

      <div class="cartao">
        <h2>Projeto</h2>
        <button class="botao secundario largo" data-testid="exportar-projeto" disabled={vazio || !!ocupado} onClick={proj}>
          {ocupado === 'projeto' ? 'Empacotando…' : '⇩ Salvar projeto (.pison)'}
        </button>
        <label class="botao secundario largo arquivo">
          {ocupado === 'importar' ? 'Importando…' : '⇧ Abrir projeto (.pison)'}
          {/* sem filtro de tipo: no Android o seletor bloqueia extensões que ele não conhece */}
          <input type="file" data-testid="importar-projeto" onChange={importar} hidden />
        </label>
        <p class="dica">O projeto leva tudo: tomadas com a voz original, edições, camadas, baixo e pedais.</p>
      </div>
      {info && <p class="dica" data-testid="exportar-info" role="status">{info}</p>}
      {arquivo && (
        <div class="cartao compartilhar">
          <p class="dica">Se o arquivo não apareceu nos Downloads, compartilhe (Arquivos, WhatsApp, Drive…):</p>
          <button class="botao largo" data-testid="compartilhar" onClick={() => {
            compartilhar(arquivo).catch((e) => { console.error(e); avisar('Não consegui compartilhar este arquivo.'); });
          }}>📤 Compartilhar {arquivo.name}</button>
        </div>
      )}
    </section>
  );
}
