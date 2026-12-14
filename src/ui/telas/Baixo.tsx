import { baixoDe, useProjeto } from '../../store/projeto';
import { Knob, Segmentos } from '../componentes/Knob';
import { Pedalboard } from '../componentes/Pedalboard';
import { ESTILOS } from '../../baixo/estilos';
import type { Estilo } from '../../tipos';

const pct = (v: number) => `${Math.round(v * 100)}%`;

export function Baixo() {
  const { projeto, definirBaixo } = useProjeto();
  const b = baixoDe(projeto);

  return (
    <section class="tela">
      <header class="topo"><h1>Jazz Bass</h1><span class="selo">Karplus-Strong</span></header>

      <div class="cartao">
        <Segmentos rotulo="estilo" valor={b.estilo} aoMudar={(estilo: Estilo) => definirBaixo({ estilo })}
          opcoes={(Object.keys(ESTILOS) as Estilo[]).map((e) => ({ valor: e, rotulo: ESTILOS[e].rotulo }))} />
        <div class="knobs">
          <Knob rotulo="Volume" valor={b.volume} padrao={0.8} aoMudar={(volume) => definirBaixo({ volume })} />
          <Knob rotulo="Blend" valor={b.blend} padrao={0.5} aoMudar={(blend) => definirBaixo({ blend })}
            pontas={['Braço', 'Ponte']} formatar={(v) => (Math.abs(v - 0.5) < 0.02 ? 'os dois' : v < 0.5 ? `braço ${pct(1 - v)}` : `ponte ${pct(v)}`)} />
          <Knob rotulo="Tone" valor={b.tone} padrao={0.7} aoMudar={(tone) => definirBaixo({ tone })} />
        </div>
      </div>

      <div class="cartao">
        <h2>Pedais</h2>
        <Pedalboard />
      </div>
    </section>
  );
}
