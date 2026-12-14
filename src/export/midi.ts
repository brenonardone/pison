/**
 * MIDI de canal único (canal 1), uma faixa por camada audível. Slides viram pitch bend:
 * a nota começa na altura de origem e desliza até a nota real (faixa de bend ±12,
 * definida por RPN 0). Estilo → programa GM (dedos 33, palheta 34, slap 36).
 */
import { Midi } from '@tonejs/midi';
import type { NotaBaixo, Projeto } from '../tipos';
import { audiveis, camadaAtivaDe, linhasDoProjeto } from '../midi/composicao';


export const FAIXA_BEND = 12;
/** @tonejs/midi grava o valor do bend cru (−8192..8191), mas lê dividido por 8192 */
const bendCru = (v: number) => Math.max(-8192, Math.min(8191, Math.round(v * 8192)));
const PROGRAMA = { dedos: 33, palheta: 34, slap: 36 } as const;

export function gerarMidi(p: Projeto, apenasAtiva = false): Uint8Array {
  const midi = new Midi();
  midi.header.setTempo(p.bpm);
  midi.header.timeSignatures.push({ ticks: 0, timeSignature: [p.compassoBatidas, 4] });
  midi.header.name = p.nome;
  const ppq = midi.header.ppq;
  const linhas = linhasDoProjeto(p);
  const soam = audiveis(linhas.map((l) => l.camada));
  const ativa = camadaAtivaDe(p).id;
  const escolhidas = linhas.filter((l) => apenasAtiva ? l.camada.id === ativa : soam.has(l.camada.id));
  const estilo = p.baixo?.estilo ?? 'dedos';
  for (const l of escolhidas) {
    const tr = midi.addTrack();
    tr.name = l.camada.nome;
    tr.channel = 0;
    tr.instrument.number = PROGRAMA[estilo];
    // RPN 0 (faixa de pitch bend) = 12 semitons
    for (const [num, val] of [[101, 0], [100, 0], [6, FAIXA_BEND], [38, 0], [101, 127], [100, 127]] as const) {
      tr.addCC({ number: num, value: val / 127, ticks: 0 });
    }
    escreverNotas(tr, l.notas.filter((n) => n.inicio >= 0), ppq, p.bpm);
  }
  return midi.toArray();
}

type Faixa = ReturnType<Midi['addTrack']>;

function escreverNotas(tr: Faixa, notas: NotaBaixo[], ppq: number, bpm: number) {
  const tk = (b: number) => Math.round(b * ppq);
  let bendAtivo = false;
  for (const n of notas) {
    const ini = tk(n.inicio);
    let dur = Math.max(1, tk(n.duracao));
    if (n.articulacao === 'mute') dur = Math.max(1, Math.min(dur, tk(0.25)));
    const vel = n.articulacao === 'ghost' ? Math.min(n.vel, 0.25) : n.vel;
    if (n.articulacao === 'slide' && n.slideDe !== undefined && n.slideDe !== n.midi) {
      const dist = Math.max(-FAIXA_BEND, Math.min(FAIXA_BEND, n.slideDe - n.midi));
      // ~90 ms de deslize, no máximo 40% da nota
      const passos = 8;
      const tempo = Math.max(1, Math.min(Math.round(dur * 0.4), tk(0.09 * bpm / 60)));
      for (let i = 0; i <= passos; i++) {
        tr.addPitchBend({ ticks: ini + Math.round((tempo * i) / passos), value: bendCru((dist / FAIXA_BEND) * (1 - i / passos)) });
      }
      bendAtivo = true;
    } else if (bendAtivo) {
      tr.addPitchBend({ ticks: ini, value: bendCru(0) });
      bendAtivo = false;
    }
    tr.addNote({ midi: n.midi, ticks: ini, durationTicks: dur, velocity: Math.max(0.05, Math.min(1, vel)) });
  }
}
