/** Pedalboard: presets, cadeia ordenável (arrastar ou ↑↓), liga/desliga e knobs. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { useProjeto } from '../../store/projeto';
import { useUI } from '../../store/ui';
import { normalizarCadeia, PEDAIS } from '../../pedais/definicoes';
import { CATEGORIAS, PRESETS, type Categoria } from '../../pedais/presets';
import { NOME_PERFIL } from '../../midi/interprete';
import { player } from '../../audio/player';
import { db, ID_IR_CABINE } from '../../db/dexie';
import { iniciarAudio } from '../../audio/contexto';
import type { PedalEstado } from '../../tipos';
import { Knob, Segmentos } from './Knob';
import * as Tone from 'tone';

export function Pedalboard() {
  const { projeto, definirPedal, moverPedal, aplicarPreset } = useProjeto();
  const cadeia = normalizarCadeia(projeto.pedais);
  const [aberto, setAberto] = useState<string | null>(null);
  const [arraste, setArraste] = useState<{ id: string; y0: number; dy: number; alvo: number } | null>(null);
  const lista = useRef<HTMLOListElement>(null);
  const atual = PRESETS.find((p) => p.nome === projeto.preset);
  const [categoria, setCategoria] = useState<Categoria>(atual?.categoria ?? 'Clássicos');

  const alvoPorY = (y: number) => {
    const itens = [...(lista.current?.children ?? [])] as HTMLElement[];
    let alvo = itens.length - 1;
    for (let i = 0; i < itens.length; i++) {
      const r = itens[i].getBoundingClientRect();
      if (y < r.top + r.height / 2) { alvo = i; break; }
    }
    return alvo;
  };

  return (
    <div class="pedalboard">
      <div class="categorias" role="tablist" aria-label="categorias de preset">
        {CATEGORIAS.map((c) => (
          <button key={c} role="tab" aria-selected={categoria === c} class={`cat ${categoria === c ? 'on' : ''} ${atual?.categoria === c ? 'tem' : ''}`}
            onClick={() => setCategoria(c)}>{c}</button>
        ))}
      </div>
      <div class="presets" role="group" aria-label="presets">
        {PRESETS.filter((p) => p.categoria === categoria).map((p) => (
          <button key={p.nome} class={`chip ${projeto.preset === p.nome ? 'on' : ''}`} title={p.descricao}
            onClick={() => aplicarPreset(p.nome)}>{p.nome}</button>
        ))}
      </div>
      <p class="dica" data-testid="preset-descricao">{atual ? <>{atual.inspirado && <b>Inspirado em {atual.inspirado}. </b>}{atual.descricao} <span class="selo-mini">intérprete: {NOME_PERFIL[atual.perfil]}</span></> : 'Ajuste livre. Toque num preset para recomeçar.'}</p>
      {categoria === 'Baixistas' && <p class="dica pequena">Aproximações feitas a partir do equipamento e da técnica conhecidos de cada baixista, num Jazz Bass. Sem relação com os artistas. Com samples dos seus VSTs a fidelidade sobe bastante.</p>}
      <ol class="pedais" ref={lista}>
        {cadeia.map((p, i) => {
          const def = PEDAIS[p.tipo];
          const arrastando = arraste?.id === p.id;
          const indicador = arraste && !arrastando && arraste.alvo === i ? (cadeia.findIndex((x) => x.id === arraste.id) < i ? 'alvo-depois' : 'alvo-antes') : '';
          return (
            <li key={p.id} class={`pedal ${p.ligado ? 'ligado' : ''} ${arrastando ? 'arrastando' : ''} ${indicador}`}
              style={{ '--cor': def.cor, transform: arrastando ? `translateY(${arraste!.dy}px)` : undefined } as Record<string, string>}
              data-pedal={p.tipo}>
              <div class="pedal-topo">
                <span class="alca" aria-label={`arrastar ${def.nome}`}
                  onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); setArraste({ id: p.id, y0: e.clientY, dy: 0, alvo: i }); }}
                  onPointerMove={(e) => { if (arraste?.id === p.id) setArraste({ ...arraste, dy: e.clientY - arraste.y0, alvo: alvoPorY(e.clientY) }); }}
                  onPointerUp={() => { if (arraste?.id === p.id && arraste.alvo !== i) moverPedal(p.id, arraste.alvo); setArraste(null); }}
                  onPointerCancel={() => setArraste(null)}>⠿</span>
                <button class="pedal-led" role="switch" aria-checked={p.ligado} aria-label={def.nome}
                  onClick={() => definirPedal(p.id, { ligado: !p.ligado })}><span class="led" /></button>
                <button class="pedal-nome" aria-expanded={aberto === p.id} onClick={() => setAberto(aberto === p.id ? null : p.id)}>
                  {def.nome}<span class="seta">{aberto === p.id ? '▴' : '▾'}</span>
                </button>
                <button class="mover" aria-label={`subir ${def.nome}`} disabled={i === 0} onClick={() => moverPedal(p.id, i - 1)}>↑</button>
                <button class="mover" aria-label={`descer ${def.nome}`} disabled={i === cadeia.length - 1} onClick={() => moverPedal(p.id, i + 1)}>↓</button>
              </div>
              {aberto === p.id && <CorpoPedal p={p} aoMudar={(params) => definirPedal(p.id, { params })} />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function CorpoPedal({ p, aoMudar }: { p: PedalEstado; aoMudar: (params: Record<string, number>) => void }) {
  const def = PEDAIS[p.tipo];
  return (
    <div class="pedal-corpo">
      {def.params.filter((d) => d.opcoes).map((d) => (
        <Segmentos key={d.id} rotulo={d.rotulo} valor={Math.round(p.params[d.id])} aoMudar={(v: number) => aoMudar({ [d.id]: v })}
          opcoes={d.opcoes!.map((o, i) => ({ valor: i, rotulo: o }))} />
      ))}
      <div class="knobs">
        {def.params.filter((d) => !d.opcoes).map((d) => (
          <Knob key={d.id} rotulo={d.rotulo} valor={p.params[d.id]} min={d.min} max={d.max} padrao={d.padrao} passo={d.passo}
            formatar={d.formato} tamanho={60} aoMudar={(v) => aoMudar({ [d.id]: v })} />
        ))}
      </div>
      {p.tipo === 'amp' && <CargaIR />}
    </div>
  );
}

function CargaIR() {
  const avisar = useUI((s) => s.avisar);
  const [nome, setNome] = useState<string | null>(null);
  useEffect(() => { db.arquivos.get(ID_IR_CABINE).then((a) => setNome(a?.nome ?? null)); }, []);
  return (
    <div class="ir">
      <span class="dica">Cabine: {nome ? <b>IR “{nome}”</b> : 'curva de EQ de uma 4x10 (sem IR)'}</span>
      <div class="previa">
        <label class="botao secundario">
          Carregar IR (.wav)
          <input type="file" accept="audio/wav,audio/x-wav,.wav" hidden onChange={async (e) => {
            const f = (e.target as HTMLInputElement).files?.[0];
            if (!f) return;
            try {
              await iniciarAudio();
              const dados = await f.arrayBuffer();
              const buf = await Tone.getContext().decodeAudioData(dados.slice(0));
              if (buf.duration > 2) { avisar('IR muito longa (máx. 2 s).'); return; }
              await db.arquivos.put({ id: ID_IR_CABINE, nome: f.name, dados });
              await player.definirIR(buf);
              setNome(f.name);
              avisar('IR da cabine carregada.');
            } catch {
              avisar('Não consegui ler esse WAV.');
            }
          }} />
        </label>
        {nome && <button class="botao secundario" onClick={async () => {
          await db.arquivos.delete(ID_IR_CABINE); await player.definirIR(null); setNome(null);
        }}>Remover IR</button>}
      </div>
    </div>
  );
}
