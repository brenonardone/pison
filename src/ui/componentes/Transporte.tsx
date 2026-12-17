/** Barra de transporte global: tocar/parar, loop, voz, BPM e posição (visível em todas as telas). */
import { useEffect, useRef, useState } from 'preact/hooks';
import * as Tone from 'tone';
import { player } from '../../audio/player';
import { useAjustes } from '../../store/ajustes';
import { useProjeto } from '../../store/projeto';
import { normalizarCamadas } from '../../midi/composicao';

export function Transporte() {
  const { projeto, atualizar } = useProjeto();
  const aj = useAjustes();
  const [tocando, setTocando] = useState(player.tocando);
  const pos = useRef<HTMLSpanElement>(null);
  const tem = normalizarCamadas(projeto).some((c) => c.tomadas.length || c.criadas.length);

  useEffect(() => player.ouvir(setTocando), []);
  useEffect(() => {
    if (!tocando) { if (pos.current) pos.current.textContent = '1:1'; return; }
    let raf = 0;
    const t = Tone.getTransport();
    const passo = () => {
      const b = t.ticks / t.PPQ;
      const c = Math.floor(b / projeto.compassoBatidas);
      if (pos.current) pos.current.textContent = `${c + 1}:${Math.floor(b - c * projeto.compassoBatidas) + 1}`;
      raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [tocando, projeto.compassoBatidas]);

  return (
    <div class="transporte">
      <button class="play" disabled={!tem} data-testid="play" aria-label={tocando ? 'parar' : 'tocar'}
        onClick={() => (tocando ? player.parar() : player.tocar({ loop: aj.loop, voz: aj.ouvirVoz }))}>
        {tocando ? '■' : '▶'}
      </button>
      <span class="posicao" ref={pos}>1:1</span>
      <button class={`mini ${aj.loop ? 'on' : ''}`} aria-pressed={aj.loop}
        onClick={() => { aj.definir({ loop: !aj.loop }); player.definirLoop(!aj.loop); }}>⟲ Loop</button>
      <button class={`mini ${aj.ouvirVoz ? 'on' : ''}`} aria-pressed={aj.ouvirVoz}
        onClick={() => { aj.definir({ ouvirVoz: !aj.ouvirVoz }); player.definirVoz(!aj.ouvirVoz); }}>Voz</button>
      <button class={`mini ${aj.realce ? 'on' : ''}`} aria-pressed={aj.realce} data-testid="realce"
        title="Realça os graves para o alto-falante do celular. Desligue com fone ou caixa de som."
        aria-label="realçar graves no alto-falante" onClick={() => aj.definir({ realce: !aj.realce })}>📱 Graves</button>
      <div class="bpm-mini">
        <button aria-label="BPM menos" onClick={() => atualizar({ bpm: Math.max(40, projeto.bpm - 1) })}>−</button>
        <span>{projeto.bpm}</span>
        <button aria-label="BPM mais" onClick={() => atualizar({ bpm: Math.min(240, projeto.bpm + 1) })}>+</button>
      </div>
    </div>
  );
}
