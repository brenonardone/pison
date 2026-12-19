import { baixoDe, useProjeto } from '../../store/projeto';
import { Knob, Segmentos } from '../componentes/Knob';
import { Pedalboard } from '../componentes/Pedalboard';
import { ESTILOS } from '../../baixo/estilos';
import type { Estilo } from '../../tipos';
import { useEffect, useState } from 'preact/hooks';
import { player } from '../../audio/player';
import { Timbres } from '../componentes/Timbres';
import { Diagnostico } from '../componentes/Diagnostico';

const pct = (v: number) => `${Math.round(v * 100)}%`;

export function Baixo() {
  const { projeto, definirBaixo } = useProjeto();
  const b = baixoDe(projeto);
  const [tipo, setTipo] = useState(player.tipoMotor);
  useEffect(() => player.ouvir(() => setTipo(player.tipoMotor)), []);

  return (
    <section class="tela">
      <header class="topo"><h1>Jazz Bass</h1><span class="selo" data-testid="motor">{tipo === 'sampler' ? 'Samples' : player.motorReal === 'nativo' ? 'Reserva' : 'Karplus-Strong'}</span></header>
      <Diagnostico />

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
        <div class="linha-campos">
          <span class="rotulo">Braço</span>
          <Segmentos rotulo="braço" valor={b.fretless ? 'fretless' : 'trastes'} aoMudar={(v: string) => definirBaixo(v === 'fretless' ? { fretless: true, instrumento: 'fretless' } : { fretless: false, ...(b.instrumento === 'fretless' ? { instrumento: 'jazz' as const } : {}) })}
            opcoes={[{ valor: 'trastes', rotulo: 'Com trastes' }, { valor: 'fretless', rotulo: 'Fretless' }]} />
        </div>
        <div class="knobs">
          <Knob rotulo="Abafador" valor={b.abafador ?? 0} padrao={0} tamanho={62} aoMudar={(abafador) => definirBaixo({ abafador })}
            formatar={(v) => (v < 0.02 ? 'sem' : pct(v))} />
        </div>
      </div>

      <Timbres />

      <div class="cartao">
        <h2>Pedais</h2>
        <Pedalboard />
      </div>
    </section>
  );
}
