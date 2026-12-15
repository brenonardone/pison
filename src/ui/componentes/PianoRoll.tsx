/**
 * Piano roll em canvas + tablatura (mesmo eixo de tempo). Ferramentas: ver (arrastar a
 * vista), selecionar (toque ou laço), mover (arrastar; a borda direita muda a duração),
 * apagar, criar (toque e arraste para o tamanho) e colar. Toda edição vira um registro
 * de edição da camada: o áudio é re-renderizado na hora.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import * as Tone from 'tone';
import type { Articulacao, NotaBaixo } from '../../tipos';
import { AFINACAO, CASAS, MIDI_MAX, MIDI_MIN, NOMES_CORDAS } from '../../midi/tessitura';
import { TAMANHO_GRADE } from '../../midi/quantizacao';
import { apagarNotas, colarNotas, criarNota, editar, moverNotas, redimensionar, restaurar } from '../../midi/edicao';
import { camadaAtivaDe } from '../../midi/composicao';
import { linhaDe, useProjeto } from '../../store/projeto';
import { linhaDoProjeto, player } from '../../audio/player';
import { nomeNota } from '../../util/notas';
import { Segmentos } from './Knob';

export type Ferramenta = 'ver' | 'selecionar' | 'mover' | 'apagar' | 'criar' | 'colar';

const FERRAMENTAS: { valor: Ferramenta; rotulo: string }[] = [
  { valor: 'ver', rotulo: '✋ Ver' },
  { valor: 'selecionar', rotulo: '⬚ Sel.' },
  { valor: 'mover', rotulo: '✥ Mover' },
  { valor: 'apagar', rotulo: '⌫ Apagar' },
  { valor: 'criar', rotulo: '✚ Criar' },
  { valor: 'colar', rotulo: '⎘ Colar' },
];

const ARTS: { valor: Articulacao; rotulo: string; sigla: string }[] = [
  { valor: 'normal', rotulo: 'Normal', sigla: '' },
  { valor: 'ghost', rotulo: 'Ghost', sigla: 'x' },
  { valor: 'slide', rotulo: 'Slide', sigla: '/' },
  { valor: 'ligado', rotulo: 'Ligado', sigla: 'h' },
  { valor: 'mute', rotulo: 'Mute', sigla: 'm' },
  { valor: 'longa', rotulo: 'Longa', sigla: '~' },
];

const TECLAS = 34;     // coluna dos nomes
const CAB = 20;        // régua de compassos
const LINHA_H = 11;    // altura de um semitom
const TAB_CORDA = 22;  // espaçamento das cordas na tablatura
const TAB_TOPO = 14;
const N_ALTURAS = MIDI_MAX - MIDI_MIN + 1;
const ALT_ROLL = CAB + N_ALTURAS * LINHA_H;
const ALT_TAB = TAB_TOPO + TAB_CORDA * 4 + 6;
const ALTURA = ALT_ROLL + ALT_TAB;
const PRETA = new Set([1, 3, 6, 8, 10]);

interface Gesto {
  tipo: 'pan' | 'laco' | 'mover' | 'duracao' | 'criar';
  x0: number; y0: number; x: number; y: number;
  vistaX0?: number;
  origem?: string;
}

export function PianoRoll() {
  const { projeto, editarLinha, desfazer, refazer, podeDesfazer, podeRefazer } = useProjeto();
  const camada = camadaAtivaDe(projeto);
  const notas = useMemo(() => linhaDoProjeto(projeto), [projeto]);
  const grade = TAMANHO_GRADE[linhaDe(projeto).grade];
  const porCompasso = projeto.compassoBatidas;
  const [ferramenta, setFerramenta] = useState<Ferramenta>('selecionar');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [ppb, setPpb] = useState(56);  // pixels por batida
  const [vistaX, setVistaX] = useState(0); // batida no canto esquerdo
  const [gesto, setGesto] = useState<Gesto | null>(null);
  const [copia, setCopia] = useState<NotaBaixo[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(360);
  const travada = camada.travada;
  const editar1 = (fn: Parameters<typeof editarLinha>[1]) => editarLinha(camada.id, fn);

  // seleção só com notas que ainda existem
  const selecionadas = notas.filter((n) => sel.has(n.origem));

  useEffect(() => {
    const ro = new ResizeObserver(() => setLargura(caixa.current?.clientWidth ?? 360));
    if (caixa.current) ro.observe(caixa.current);
    return () => ro.disconnect();
  }, []);

  // conversões
  const xDe = (b: number) => TECLAS + (b - vistaX) * ppb;
  const bDe = (x: number) => (x - TECLAS) / ppb + vistaX;
  const yDe = (m: number) => CAB + (MIDI_MAX - m) * LINHA_H;
  const mDe = (y: number) => MIDI_MAX - Math.floor((y - CAB) / LINHA_H);
  const yCorda = (c: number) => ALT_ROLL + TAB_TOPO + (3 - c) * TAB_CORDA;
  const encaixe = (b: number) => Math.round(b / grade) * grade;

  // deslocamento em pré-visualização (mover)
  const previa = (() => {
    if (!gesto) return null;
    const db = encaixe((gesto.x - gesto.x0) / ppb);
    const ds = -Math.round((gesto.y - gesto.y0) / LINHA_H);
    return { db, ds };
  })();

  // para os testes e2e: posição de cada nota na tela
  useEffect(() => {
    const w = window as unknown as { __pison?: Record<string, unknown> };
    if (!w.__pison) return;
    w.__pison.roll = {
      coordsNota: (origem: string) => {
        const n = notas.find((x) => x.origem === origem);
        const r = canvas.current?.getBoundingClientRect();
        if (!n || !r) return null;
        return { x: r.left + xDe(n.inicio) + Math.min(8, (n.duracao * ppb) / 2), y: r.top + yDe(n.midi) + LINHA_H / 2 };
      },
      coordsPonto: (b: number, m: number) => {
        const r = canvas.current!.getBoundingClientRect();
        return { x: r.left + xDe(b) + 2, y: r.top + yDe(m) + LINHA_H / 2 };
      },
      passoSemitom: LINHA_H,
      ppb,
    };
  });

  // desenho
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(largura * dpr);
    cv.height = Math.round(ALTURA * dpr);
    const g = cv.getContext('2d')!;
    let raf = 0;
    const desenhar = () => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = '#121419';
      g.fillRect(0, 0, largura, ALTURA);
      // linhas de altura
      for (let m = MIDI_MIN; m <= MIDI_MAX; m++) {
        g.fillStyle = PRETA.has(m % 12) ? '#16191f' : '#1b1e25';
        g.fillRect(TECLAS, yDe(m), largura - TECLAS, LINHA_H - 1);
      }
      // grade de tempo
      const bIni = Math.floor(vistaX / grade) * grade;
      for (let b = bIni; xDe(b) < largura; b += grade) {
        const x = xDe(b);
        if (x < TECLAS) continue;
        const ehCompasso = Math.abs(b / porCompasso - Math.round(b / porCompasso)) < 1e-6;
        const ehBatida = Math.abs(b - Math.round(b)) < 1e-6;
        g.fillStyle = ehCompasso ? '#4a4f5a' : ehBatida ? '#2d313a' : '#22252c';
        g.fillRect(x, CAB, ehCompasso ? 1.5 : 1, ALT_ROLL - CAB);
        g.fillRect(x, ALT_ROLL, ehCompasso ? 1.5 : 1, ALT_TAB);
        if (ehCompasso) {
          g.fillStyle = '#8b8f98'; g.font = '11px system-ui';
          g.fillText(String(Math.round(b / porCompasso) + 1), x + 3, 14);
        }
      }
      // tablatura: cordas
      g.fillStyle = '#0f1115';
      g.fillRect(0, ALT_ROLL, largura, ALT_TAB);
      for (let c = 0; c < 4; c++) {
        g.fillStyle = '#3a3e47';
        g.fillRect(TECLAS, yCorda(c), largura - TECLAS, 1);
        g.fillStyle = '#8b8f98'; g.font = 'bold 11px system-ui';
        g.fillText(NOMES_CORDAS[c], 12, yCorda(c) + 4);
      }
      // notas
      const mov = gesto?.tipo === 'mover' && previa ? previa : null;
      const dur = gesto?.tipo === 'duracao' ? encaixe((gesto.x - gesto.x0) / ppb) : 0;
      let anterior: { x: number; y: number } | null = null;
      for (const n of notas) {
        const selecionada = sel.has(n.origem);
        const ini = n.inicio + (mov && selecionada ? mov.db : 0);
        const midi = Math.max(MIDI_MIN, Math.min(MIDI_MAX, n.midi + (mov && selecionada ? mov.ds : 0)));
        const d = Math.max(grade / 2, n.duracao + (gesto?.tipo === 'duracao' && gesto.origem === n.origem ? dur : 0));
        const x = xDe(ini), y = yDe(midi), w = Math.max(3, d * ppb - 1);
        if (n.articulacao === 'slide' && anterior) {
          g.strokeStyle = '#ffcd73'; g.lineWidth = 1.5;
          g.beginPath(); g.moveTo(anterior.x, anterior.y); g.lineTo(x, y + LINHA_H / 2); g.stroke();
        }
        anterior = { x: x + w, y: y + LINHA_H / 2 };
        if (x + w < TECLAS || x > largura) continue;
        const alfa = 0.45 + 0.55 * n.vel;
        g.fillStyle = n.sugerida ? `rgba(167,139,250,${alfa})` : n.criada ? `rgba(18,165,148,${alfa})` : `rgba(232,163,61,${alfa})`;
        g.fillRect(x, y, w, LINHA_H - 1);
        if (n.variada) { g.fillStyle = '#c4b5fd'; g.fillRect(x, y, 3, LINHA_H - 1); }
        if (n.articulacao === 'ghost') {
          g.strokeStyle = '#121419'; g.lineWidth = 1.5;
          g.beginPath(); g.moveTo(x + 2, y + 2); g.lineTo(x + 10, y + LINHA_H - 3); g.moveTo(x + 10, y + 2); g.lineTo(x + 2, y + LINHA_H - 3); g.stroke();
        }
        if (n.editada) { g.fillStyle = '#fff'; g.fillRect(x + w - 4, y + 2, 2, 2); }
        if (selecionada) { g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, w - 2, LINHA_H - 3); }
        const sigla = ARTS.find((a) => a.valor === n.articulacao)?.sigla;
        if (sigla && w > 14) { g.fillStyle = '#121419'; g.font = 'bold 10px system-ui'; g.fillText(sigla, x + 3, y + LINHA_H - 3); }
        // tablatura
        const yc = yCorda(n.corda);
        const txt = n.articulacao === 'ghost' ? 'x' : String(n.casa);
        g.font = 'bold 12px system-ui';
        const tw = g.measureText(txt).width + 6;
        g.fillStyle = selecionada ? '#ffffff' : n.sugerida ? '#a78bfa' : n.criada ? '#12a594' : '#e8a33d';
        g.fillRect(x - 1, yc - 8, tw, 16);
        g.fillStyle = '#121419';
        g.fillText(txt, x + 2, yc + 4);
      }
      // nota sendo criada
      if (gesto?.tipo === 'criar') {
        const b = encaixe(bDe(gesto.x0) - grade / 2);
        const d = Math.max(grade, encaixe(bDe(gesto.x) - b));
        g.strokeStyle = '#12a594'; g.lineWidth = 2;
        g.strokeRect(xDe(b), yDe(mDe(gesto.y0)), d * ppb, LINHA_H - 1);
      }
      // laço de seleção
      if (gesto?.tipo === 'laco') {
        g.strokeStyle = '#ffcd73'; g.setLineDash([4, 3]); g.lineWidth = 1;
        g.strokeRect(Math.min(gesto.x0, gesto.x), Math.min(gesto.y0, gesto.y), Math.abs(gesto.x - gesto.x0), Math.abs(gesto.y - gesto.y0));
        g.setLineDash([]);
      }
      // coluna de nomes
      g.fillStyle = '#17191e';
      g.fillRect(0, 0, TECLAS, ALT_ROLL);
      for (let m = MIDI_MIN; m <= MIDI_MAX; m++) {
        if (m % 12 === 0 || m === MIDI_MIN) { g.fillStyle = '#8b8f98'; g.font = '10px system-ui'; g.fillText(nomeNota(m), 2, yDe(m) + 10); }
      }
      // cursor de reprodução
      if (player.tocando) {
        const t = Tone.getTransport();
        const x = xDe(t.ticks / t.PPQ);
        if (x >= TECLAS && x <= largura) { g.fillStyle = '#e5484d'; g.fillRect(x, CAB, 2, ALTURA - CAB); }
        raf = requestAnimationFrame(desenhar);
      }
    };
    desenhar();
    const desliga = player.ouvir(() => { cancelAnimationFrame(raf); desenhar(); });
    return () => { cancelAnimationFrame(raf); desliga(); };
  });

  // acerto de toque
  const notaEm = (x: number, y: number): { n: NotaBaixo; borda: boolean } | null => {
    if (y >= ALT_ROLL) {
      for (const n of notas) {
        const nx = xDe(n.inicio);
        if (x >= nx - 4 && x <= nx + 22 && Math.abs(y - yCorda(n.corda)) <= 10) return { n, borda: false };
      }
      return null;
    }
    // a linha de um semitom é fina para o dedo: aceita a nota de um semitom ao lado
    const yf = (y - CAB) / LINHA_H;
    let melhor: { n: NotaBaixo; borda: boolean } | null = null, dist = Infinity;
    for (const n of notas) {
      const nx = xDe(n.inicio), w = Math.max(3, n.duracao * ppb);
      if (x < nx - 6 || x > nx + w + 6) continue;
      const d = Math.abs(yf - (MIDI_MAX - n.midi + 0.5));
      if (d <= 1.5 && d < dist) { dist = d; melhor = { n, borda: x > nx + w - 12 && w > 24 }; }
    }
    return melhor;
  };

  const ponto = (e: PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const aoPressionar = (e: PointerEvent) => {
    if (!e.isPrimary) return; // segundo dedo não atrapalha o gesto em curso
    const { x, y } = ponto(e);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const alvo = notaEm(x, y);
    const base = { x0: x, y0: y, x, y };
    if (ferramenta === 'ver' || (travada && ferramenta !== 'selecionar')) { setGesto({ tipo: 'pan', ...base, vistaX0: vistaX }); return; }
    if (ferramenta === 'selecionar') {
      if (alvo) setSel(new Set(e.shiftKey ? [...sel, alvo.n.origem] : [alvo.n.origem]));
      else setGesto({ tipo: 'laco', ...base });
      return;
    }
    if (ferramenta === 'mover') {
      if (!alvo) { setGesto({ tipo: 'pan', ...base, vistaX0: vistaX }); return; }
      if (!sel.has(alvo.n.origem)) setSel(new Set([alvo.n.origem]));
      setGesto({ tipo: alvo.borda ? 'duracao' : 'mover', ...base, origem: alvo.n.origem });
      return;
    }
    if (ferramenta === 'apagar') {
      if (!alvo) return;
      const ids = sel.has(alvo.n.origem) ? [...sel] : [alvo.n.origem];
      editar1((est) => apagarNotas(est, ids));
      setSel(new Set());
      return;
    }
    if (ferramenta === 'criar') {
      if (alvo) { setSel(new Set([alvo.n.origem])); return; }
      if (y < CAB || y >= ALT_ROLL) return;
      setGesto({ tipo: 'criar', ...base });
      return;
    }
    if (ferramenta === 'colar') {
      if (!copia.length || y >= ALT_ROLL) return;
      const destino = Math.max(0, encaixe(bDe(x) - grade / 2));
      editar1((est) => colarNotas(est, copia, destino));
    }
  };

  const aoMover = (e: PointerEvent) => {
    if (!gesto || !e.isPrimary) return;
    const { x, y } = ponto(e);
    if (gesto.tipo === 'pan') setVistaX(Math.max(-0.5, (gesto.vistaX0 ?? 0) - (x - gesto.x0) / ppb));
    setGesto({ ...gesto, x, y });
  };

  const aoSoltar = () => {
    const g = gesto;
    setGesto(null);
    if (!g) return;
    if (g.tipo === 'laco') {
      const b1 = bDe(Math.min(g.x0, g.x)), b2 = bDe(Math.max(g.x0, g.x));
      const m1 = mDe(Math.max(g.y0, g.y)), m2 = mDe(Math.min(g.y0, g.y));
      if (Math.abs(g.x - g.x0) < 4 && Math.abs(g.y - g.y0) < 4) { setSel(new Set()); return; }
      setSel(new Set(notas.filter((n) => n.inicio + n.duracao >= b1 && n.inicio <= b2 && n.midi >= m1 && n.midi <= m2).map((n) => n.origem)));
    } else if (g.tipo === 'mover' && previa && (previa.db || previa.ds)) {
      const ids = [...sel];
      editar1((est) => moverNotas(est, notas, ids, previa.db, previa.ds));
    } else if (g.tipo === 'duracao' && g.origem) {
      const n = notas.find((x) => x.origem === g.origem);
      const d = encaixe((g.x - g.x0) / ppb);
      if (n && d) editar1((est) => redimensionar(est, notas, n.origem, n.duracao + d));
    } else if (g.tipo === 'criar') {
      const b = Math.max(0, encaixe(bDe(g.x0) - grade / 2));
      const d = Math.max(grade, encaixe(bDe(g.x) - b));
      const midi = mDe(g.y0);
      editar1((est) => criarNota(est, { inicio: b, duracao: d, midi }));
    }
  };

  const uma = selecionadas.length === 1 ? selecionadas[0] : null;

  return (
    <div class="roll">
      <Segmentos rotulo="ferramenta" valor={ferramenta} aoMudar={setFerramenta} opcoes={FERRAMENTAS} />
      <div class="roll-barra">
        <button class="mini" aria-label="desfazer" disabled={!podeDesfazer} onClick={desfazer}>↶</button>
        <button class="mini" aria-label="refazer" disabled={!podeRefazer} onClick={refazer}>↷</button>
        <button class="mini" disabled={!selecionadas.length} onClick={() => { setCopia(selecionadas); setFerramenta('colar'); }}>Copiar{copia.length ? ` (${copia.length})` : ''}</button>
        <span class="espaco" />
        <button class="mini" aria-label="menos zoom" onClick={() => setPpb((v) => Math.max(14, v / 1.4))}>−</button>
        <button class="mini" aria-label="mais zoom" onClick={() => setPpb((v) => Math.min(200, v * 1.4))}>+</button>
      </div>
      {travada && <p class="dica">🔒 {camada.nome} está travada: só visualização. Destrave no Mix.</p>}
      <div class="roll-caixa" ref={caixa}>
        <canvas
          ref={canvas}
          data-testid="piano-roll"
          // em Ver e Sel. o dedo na vertical rola a página (o roll ocupa quase a tela toda)
          style={{ width: `${largura}px`, height: `${ALTURA}px`, touchAction: ferramenta === 'ver' || ferramenta === 'selecionar' ? 'pan-y' : 'none' }}
          onPointerDown={aoPressionar}
          onPointerMove={aoMover}
          onPointerUp={(e) => { if (e.isPrimary) aoSoltar(); }}
          onPointerCancel={() => setGesto(null)}
        />
      </div>
      {selecionadas.length > 0 && (
        <div class="roll-sel" data-testid="selecao">
          {uma ? (
            <>
              <div class="linha-titulo">
                <b>{nomeNota(uma.midi)} · {NOMES_CORDAS[uma.corda]}{uma.casa}</b>
                <span class="dica">{uma.sugerida ? `intérprete: ${uma.motivo}` : uma.criada ? 'criada' : uma.editada ? 'editada' : uma.variada ? `da voz (${uma.motivo})` : 'da voz'}</span>
              </div>
              <span class="rotulo">Corda</span>
              <div class="segmentos" role="radiogroup" aria-label="corda">
                {[0, 1, 2, 3].map((c) => {
                  const casa = uma.midi - AFINACAO[c];
                  const ok = casa >= 0 && casa <= CASAS;
                  return (
                    <button key={c} role="radio" aria-checked={uma.corda === c} class={uma.corda === c ? 'on' : ''} disabled={!ok || travada}
                      onClick={() => editar1((est) => editar(est, [uma.origem], () => ({ corda: c }), notas))}>
                      {NOMES_CORDAS[c]}{ok ? <small> {casa}</small> : ''}
                    </button>
                  );
                })}
              </div>
              <span class="rotulo">Articulação</span>
              <div class="chips">
                {ARTS.map((a) => (
                  <button key={a.valor} class={`chip ${uma.articulacao === a.valor ? 'on' : ''}`} disabled={travada}
                    onClick={() => editar1((est) => editar(est, [uma.origem], () => ({ articulacao: a.valor }), notas))}>{a.rotulo}</button>
                ))}
              </div>
            </>
          ) : <b>{selecionadas.length} notas selecionadas</b>}
          <div class="previa">
            <button class="botao secundario" disabled={travada} onClick={() => { const ids = [...sel]; editar1((est) => apagarNotas(est, ids)); setSel(new Set()); }}>Apagar</button>
            <button class="botao secundario" disabled={travada || !selecionadas.some((n) => n.editada || n.criada)}
              onClick={() => { const ids = [...sel]; editar1((est) => restaurar(est, ids)); }}>Restaurar voz</button>
          </div>
        </div>
      )}
    </div>
  );
}
