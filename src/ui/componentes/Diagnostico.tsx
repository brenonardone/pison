/** "O baixo não soa?": testa cada etapa do som no aparelho e gera um relatório para copiar. */
import { useEffect, useState } from 'preact/hooks';
import * as Tone from 'tone';
import { player } from '../../audio/player';
import { ouvirRegistros, registros } from '../../audio/diagnostico';
import { temWorklet } from '../../baixo/fabrica';
import { useAjustes } from '../../store/ajustes';
import { useProjeto } from '../../store/projeto';
import { normalizarCadeia } from '../../pedais/definicoes';
import { VERSAO } from '../../pwa';

type Resultado = Awaited<ReturnType<typeof player.testarBaixo>>;
const db = (x: number) => (x > 0 ? `${(20 * Math.log10(x)).toFixed(0)} dB` : 'silêncio');
const SOM = 0.003;

function veredito(r: Resultado): string {
  if (r.nan) return 'O som do baixo travou com um valor inválido. O app remontou o caminho do baixo: toque em Testar de novo.';
  if (r.motor < SOM) return 'O sintetizador não gerou som neste aparelho. Ligue o "Motor de reserva" abaixo e teste de novo.';
  if (r.pedais < SOM) return 'O baixo sai do instrumento, mas os pedais estão calando o som. Escolha o preset "Limpo" e teste de novo.';
  if (r.final < SOM) return 'O baixo passa pelos pedais, mas não chega à saída. Toque em Testar de novo; se repetir, copie o relatório e me mande.';
  return 'O baixo está saindo do app. Se você não ouviu as 4 notas: aumente o volume de MÍDIA do celular, tire do silencioso e deixe o "📱 Graves" ligado (ou use fone).';
}

export function Diagnostico() {
  const aj = useAjustes();
  const projeto = useProjeto((s) => s.projeto);
  const [r, setR] = useState<Resultado | null>(null);
  const [testando, setTestando] = useState(false);
  const [, setN] = useState(0);
  const [copiado, setCopiado] = useState(false);
  useEffect(() => ouvirRegistros(() => setN((n) => n + 1)), []);

  const testar = async () => {
    setTestando(true);
    try { setR(await player.testarBaixo()); } finally { setTestando(false); }
  };

  const relatorio = () => {
    const raw = Tone.getContext().rawContext as unknown as AudioContext;
    const pedais = normalizarCadeia(projeto.pedais).filter((p) => p.ligado).map((p) => p.tipo).join(', ') || 'nenhum';
    return [
      `Pison ${VERSAO}`,
      `Aparelho: ${navigator.userAgent}`,
      `Áudio: ${raw.state} · ${raw.sampleRate} Hz · latência ${((raw.baseLatency ?? 0) * 1000).toFixed(0)} ms · AudioWorklet ${temWorklet() ? 'sim' : 'NÃO'}`,
      `Motor: ${player.motorReal}${aj.motorSeguro ? ' (reserva)' : ''} · preferência ${aj.motor} · realce ${aj.realce ? 'ligado' : 'desligado'}`,
      `Linha: ${player.notas.length} notas · camadas ${JSON.stringify(player.resumoCamadas())}`,
      `Pedais ligados: ${pedais}`,
      r ? `Teste: motor ${db(r.motor)} · pedais ${db(r.pedais)} · saída ${db(r.final)}${r.nan ? ' · NaN' : ''}` : 'Teste: não rodado',
      'Registros:',
      ...registros().slice(-15).map((x) => `  ${new Date(x.t).toLocaleTimeString()} [${x.tipo}] ${x.msg}`),
    ].join('\n');
  };

  const copiar = async () => {
    const txt = relatorio();
    try { await navigator.clipboard.writeText(txt); setCopiado(true); setTimeout(() => setCopiado(false), 2000); }
    catch { if (navigator.share) void navigator.share({ text: txt }).catch(() => undefined); }
  };

  const regs = registros().slice(-6).reverse();
  return (
    <details class="cartao" data-testid="diagnostico">
      <summary>🩺 O baixo não soa? Diagnóstico</summary>
      <p class="dica">Toca 4 notas e mede o som em cada etapa: instrumento → pedais → alto-falante.</p>
      <button class="primario" disabled={testando} data-testid="testar-baixo" onClick={testar}>{testando ? 'Testando…' : '🔊 Testar o baixo'}</button>
      {r && (
        <div data-testid="resultado-teste">
          <ul class="etapas">
            <li class={r.motor >= SOM ? 'ok' : 'falha'}>Instrumento: {db(r.motor)}</li>
            <li class={r.pedais >= SOM ? 'ok' : 'falha'}>Pedais: {db(r.pedais)}</li>
            <li class={r.final >= SOM ? 'ok' : 'falha'}>Saída: {db(r.final)}</li>
          </ul>
          <p class="aviso-texto" data-testid="veredito">{veredito(r)}</p>
        </div>
      )}
      <label class="linha-campos">
        <input type="checkbox" checked={aj.motorSeguro} data-testid="motor-seguro" onChange={(e) => aj.definir({ motorSeguro: (e.target as HTMLInputElement).checked })} />
        <span>Motor de reserva (mais simples, funciona em qualquer celular)</span>
      </label>
      <p class="dica">Notas na linha: {player.notas.length}. {player.notas.length === 0 ? 'Sem notas não há baixo: grave de novo cantando mais perto do microfone.' : ''}</p>
      {regs.length > 0 && (
        <ul class="registros" data-testid="registros">
          {regs.map((x) => <li class={x.tipo}>{new Date(x.t).toLocaleTimeString()} · {x.msg}</li>)}
        </ul>
      )}
      <button class="mini" data-testid="copiar-relatorio" onClick={copiar}>{copiado ? '✓ Copiado' : '📋 Copiar relatório'}</button>
    </details>
  );
}
