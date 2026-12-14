/** Medidor de nível + afinador de voz, lidos do microfone a cada quadro. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Microfone } from '../../audio/recorder';
import { Yin } from '../../audio/yin';
import { cents, freqParaMidi, nomeNota } from '../../util/notas';

export function Monitor({ mic }: { mic: Microfone }) {
  const barra = useRef<HTMLDivElement>(null);
  const [afinacao, setAfinacao] = useState<{ midi: number } | null>(null);

  useEffect(() => {
    const yin = new Yin(mic.sr, 1024, { minHz: 60, maxHz: 1000 });
    let raf = 0;
    let quadro = 0;
    const passo = () => {
      const db = 20 * Math.log10(Math.max(mic.nivel, 1e-4));
      const pct = Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
      if (barra.current) {
        barra.current.style.width = `${pct}%`;
        barra.current.classList.toggle('clip', mic.nivel > 0.95);
      }
      if (++quadro % 3 === 0) {
        const buf = mic.ultimas(yin.tamanhoNecessario);
        const r = mic.nivel > 0.01 ? yin.analisar(buf) : null;
        setAfinacao(r && r.confianca > 0.8 ? { midi: freqParaMidi(r.freq) } : null);
      }
      raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [mic]);

  const c = afinacao ? cents(afinacao.midi) : 0;
  return (
    <div class="monitor">
      <div class="nivel" aria-label="nível do microfone"><div ref={barra} class="nivel-barra" /></div>
      <div class="afinador">
        <span class="afinador-nota">{afinacao ? nomeNota(afinacao.midi) : '—'}</span>
        <div class="afinador-escala">
          <div class="afinador-centro" />
          {afinacao && <div class={`afinador-agulha ${Math.abs(c) < 10 ? 'ok' : ''}`} style={{ left: `${50 + c}%` }} />}
        </div>
        <span class="afinador-cents">{afinacao ? `${c > 0 ? '+' : ''}${c}¢` : ''}</span>
      </div>
    </div>
  );
}
