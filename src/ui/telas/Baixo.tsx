import { baixoDe, useProjeto } from '../../store/projeto';
import { Knob, Segmentos } from '../componentes/Knob';
import { Pedalboard } from '../componentes/Pedalboard';
import { ESTILOS } from '../../baixo/estilos';
import type { Estilo } from '../../tipos';
import { useEffect, useState } from 'preact/hooks';
import { useAjustes } from '../../store/ajustes';
import { player } from '../../audio/player';
import { carregarBanco, type Banco } from '../../baixo/sampler';
import type { PreferenciaMotor } from '../../baixo/fabrica';

const pct = (v: number) => `${Math.round(v * 100)}%`;

export function Baixo() {
  const { projeto, definirBaixo } = useProjeto();
  const b = baixoDe(projeto);
  const aj = useAjustes();
  const [tipo, setTipo] = useState(player.tipoMotor);
  const [banco, setBanco] = useState<Banco | null | undefined>(undefined);
  useEffect(() => player.ouvir(() => setTipo(player.tipoMotor)), []);
  useEffect(() => { void carregarBanco().then(setBanco); }, []);

  return (
    <section class="tela">
      <header class="topo"><h1>Jazz Bass</h1><span class="selo" data-testid="motor">{tipo === 'sampler' ? 'Samples' : 'Karplus-Strong'}</span></header>

      <div class="cartao">
        <Segmentos rotulo="estilo" valor={b.estilo} aoMudar={(estilo: Estilo) => definirBaixo({ estilo })}
          opcoes={(Object.keys(ESTILOS) as Estilo[]).map((e) => ({ valor: e, rotulo: ESTILOS[e].rotulo }))} />
        <div class="knobs">
          <Knob rotulo="Volume" valor={b.volume} padrao={0.8} aoMudar={(volume) => definirBaixo({ volume })} />
          <Knob rotulo="Blend" valor={b.blend} padrao={0.5} aoMudar={(blend) => definirBaixo({ blend })}
            pontas={['Braço', 'Ponte']} formatar={(v) => (Math.abs(v - 0.5) < 0.02 ? 'os dois' : v < 0.5 ? `braço ${pct(1 - v)}` : `ponte ${pct(v)}`)} />
          <Knob rotulo="Tone" valor={b.tone} padrao={0.7} aoMudar={(tone) => definirBaixo({ tone })} />
        </div>
        <div class="linha-campos">
          <span class="rotulo">Cordas</span>
          <Segmentos rotulo="cordas" valor={b.cordas ?? 'aco'} aoMudar={(cordas: 'aco' | 'lisas') => definirBaixo({ cordas })}
            opcoes={[{ valor: 'aco', rotulo: 'Aço (brilhantes)' }, { valor: 'lisas', rotulo: 'Lisas (flat)' }]} />
        </div>
        <div class="knobs">
          <Knob rotulo="Abafador" valor={b.abafador ?? 0} padrao={0} tamanho={62} aoMudar={(abafador) => definirBaixo({ abafador })}
            formatar={(v) => (v < 0.02 ? 'sem' : pct(v))} />
        </div>
      </div>

      <details class="cartao">
        <summary>Motor do instrumento</summary>
        <Segmentos rotulo="motor" valor={aj.motor} aoMudar={(motor: PreferenciaMotor) => aj.definir({ motor })}
          opcoes={[{ valor: 'auto', rotulo: 'Automático' }, { valor: 'sampler', rotulo: 'Samples' }, { valor: 'karplus', rotulo: 'Sintetizador' }]} />
        <p class="dica" data-testid="banco">
          {banco === undefined && 'Procurando samples…'}
          {banco === null && <>Nenhum sample instalado: o baixo é o sintetizador por modelagem física. Para usar samples reais, veja <code>public/samples/jazzbass/README.md</code>.</>}
          {banco && <>Samples: <b>{banco.indice.nome}</b> · {banco.indice.samples.length} arquivos{banco.indice.licenca ? ` · ${banco.indice.licenca}` : ''}{banco.ignorados.length ? ` · ${banco.ignorados.length} ignorado(s)` : ''}</>}
        </p>
      </details>

      <div class="cartao">
        <h2>Pedais</h2>
        <Pedalboard />
      </div>
    </section>
  );
}
