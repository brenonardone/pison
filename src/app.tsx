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
import { useAjustes } from './store/ajustes';
import { PRESETS } from './pedais/presets';
import { renderizarOffline } from './audio/offline';
import { estadoIA, iniciarIA } from './audio/detectar';
import { linhaDoProjeto } from './audio/player';
import { RealceAltoFalante } from './audio/realce';
import { capturarErros } from './audio/diagnostico';
import { definirModoSeguro } from './baixo/fabrica';

// toda mudança no projeto chega ao player na hora (BPM, grade, estilo, knobs…)
player.sincronizar(useProjeto.getState().projeto);
useProjeto.subscribe((s) => player.sincronizar(s.projeto));
// motor do baixo e timbre (o escolhido à mão ou o que o preset pede)
iniciarTimbre();
// alto-falante do celular não toca os graves do baixo: realce de harmônicos (só na escuta)
player.definirRealce(useAjustes.getState().realce);
useAjustes.subscribe((s) => player.definirRealce(s.realce));
// motor de reserva (escolhido à mão ou ligado sozinho quando o sintetizador falha)
capturarErros();
definirModoSeguro(useAjustes.getState().motorSeguro);
useAjustes.subscribe((s, a) => { if (s.motorSeguro !== a.motorSeguro) void player.definirModoSeguro(s.motorSeguro); });
player.aoModoSeguroAutomatico = () => useAjustes.getState().definir({ motorSeguro: true });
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
  /** energia acima de 150 Hz (o que o alto-falante do celular toca) de um Mi grave, com e sem realce */
  testarRealce: async (on: boolean) => {
    const buf = await Tone.Offline(({ transport }) => {
      void transport;
      const r = new RealceAltoFalante();
      r.definir(on);
      const hp = new Tone.Filter({ type: 'highpass', frequency: 150, rolloff: -48 });
      const osc = new Tone.Oscillator({ frequency: 41.2, type: 'sine', volume: -6 });
      osc.connect(r.entrada); r.saida.connect(hp); hp.toDestination();
      osc.start(0);
    }, 1);
    const d = buf.getChannelData(0); let e = 0;
    for (let i = 4410; i < d.length; i++) e += d[i] * d[i];
    return 10 * Math.log10(e / (d.length - 4410) + 1e-12);
  },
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
