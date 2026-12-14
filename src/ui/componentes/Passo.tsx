/** Controle numérico grande com − e + (fácil de usar com o dedo). */
export function Passo({ rotulo, valor, min, max, passo = 1, aoMudar, sufixo }: {
  rotulo: string; valor: number; min: number; max: number; passo?: number; sufixo?: string;
  aoMudar: (v: number) => void;
}) {
  const lim = (v: number) => Math.min(max, Math.max(min, v));
  return (
    <div class="passo">
      <span class="rotulo">{rotulo}</span>
      <div class="passo-linha">
        <button aria-label={`diminuir ${rotulo}`} onClick={() => aoMudar(lim(valor - passo))}>−</button>
        <input
          type="number" inputMode="numeric" value={valor} min={min} max={max}
          aria-label={rotulo}
          onChange={(e) => { const v = Number((e.target as HTMLInputElement).value); if (!Number.isNaN(v)) aoMudar(lim(v)); }}
        />
        <button aria-label={`aumentar ${rotulo}`} onClick={() => aoMudar(lim(valor + passo))}>+</button>
      </div>
      {sufixo && <span class="dica">{sufixo}</span>}
    </div>
  );
}

export function Alternar({ rotulo, ativo, aoMudar }: { rotulo: string; ativo: boolean; aoMudar: (v: boolean) => void }) {
  return (
    <button class={`alternar ${ativo ? 'on' : ''}`} role="switch" aria-checked={ativo} onClick={() => aoMudar(!ativo)}>
      <span class="led" />{rotulo}
    </button>
  );
}
