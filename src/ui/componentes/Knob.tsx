/**
 * Knob grande para o dedo: arraste para cima/baixo (ou para os lados), toque duplo
 * volta ao padrão, setas do teclado ajustam. Mudança contínua e imediata.
 */
import { useRef } from 'preact/hooks';

interface Props {
  rotulo: string;
  valor: number;
  aoMudar: (v: number) => void;
  min?: number;
  max?: number;
  padrao?: number;
  passo?: number;
  formatar?: (v: number) => string;
  /** rótulos nas pontas (ex.: Braço / Ponte) */
  pontas?: [string, string];
  tamanho?: number;
}

const ANG = 135;

function arco(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => [cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180)];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  const grande = Math.abs(a1 - a0) > 180 ? 1 : 0;
  return `M ${x0} ${y0} A ${r} ${r} 0 ${grande} ${a1 > a0 ? 1 : 0} ${x1} ${y1}`;
}

export function Knob({ rotulo, valor, aoMudar, min = 0, max = 1, padrao, passo, formatar, pontas, tamanho = 84 }: Props) {
  const arraste = useRef<{ x: number; y: number; v: number } | null>(null);
  const ultimoToque = useRef(0);
  const faixa = max - min;
  const frac = (valor - min) / faixa;
  const ang = -ANG + frac * 2 * ANG;
  const lim = (v: number) => {
    let x = Math.min(max, Math.max(min, v));
    if (passo) x = Math.round(x / passo) * passo;
    return x;
  };
  const texto = formatar ? formatar(valor) : `${Math.round(frac * 10 * 10) / 10}`;
  const c = tamanho / 2;

  return (
    <div class="knob" style={{ width: `${tamanho + 16}px` }}>
      <div
        class="knob-corpo"
        role="slider"
        tabIndex={0}
        aria-label={rotulo}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={valor}
        aria-valuetext={texto}
        style={{ width: `${tamanho}px`, height: `${tamanho}px` }}
        onPointerDown={(e) => {
          const agora = performance.now();
          if (agora - ultimoToque.current < 300 && padrao !== undefined) { aoMudar(padrao); ultimoToque.current = 0; return; }
          ultimoToque.current = agora;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          arraste.current = { x: e.clientX, y: e.clientY, v: valor };
        }}
        onPointerMove={(e) => {
          const a = arraste.current;
          if (!a) return;
          const d = (a.y - e.clientY + (e.clientX - a.x)) / 200;
          aoMudar(lim(a.v + d * faixa));
        }}
        onPointerUp={() => { arraste.current = null; }}
        onPointerCancel={() => { arraste.current = null; }}
        onKeyDown={(e) => {
          const p = passo ?? faixa / 50;
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { aoMudar(lim(valor + p)); e.preventDefault(); }
          if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { aoMudar(lim(valor - p)); e.preventDefault(); }
        }}
      >
        <svg viewBox={`0 0 ${tamanho} ${tamanho}`} width={tamanho} height={tamanho}>
          <path d={arco(c, c, c - 6, -ANG, ANG)} class="knob-trilho" />
          {frac > 0.001 && <path d={arco(c, c, c - 6, -ANG, ang)} class="knob-valor" />}
          <circle cx={c} cy={c} r={c - 14} class="knob-tampa" />
          <line x1={c} y1={c} x2={c + (c - 20) * Math.sin((ang * Math.PI) / 180)} y2={c - (c - 20) * Math.cos((ang * Math.PI) / 180)} class="knob-ponteiro" />
        </svg>
      </div>
      <span class="knob-valor-texto">{texto}</span>
      <span class="rotulo">{rotulo}</span>
      {pontas && <span class="knob-pontas"><span>{pontas[0]}</span><span>{pontas[1]}</span></span>}
    </div>
  );
}

export function Segmentos<T extends string | number>({ opcoes, valor, aoMudar, rotulo }: {
  opcoes: { valor: T; rotulo: string }[]; valor: T; aoMudar: (v: T) => void; rotulo: string;
}) {
  return (
    <div class="segmentos" role="radiogroup" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button key={String(o.valor)} role="radio" aria-checked={o.valor === valor} class={o.valor === valor ? 'on' : ''} onClick={() => aoMudar(o.valor)}>
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}
