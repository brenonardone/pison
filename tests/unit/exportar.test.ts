import { describe, expect, it } from 'vitest';
import { Midi } from '@tonejs/midi';
import { codificarWav, decodificarWav, reamostrar } from '../../src/export/wav';
import { vozAlinhada } from '../../src/export/voz';
import { FAIXA_BEND, gerarMidi } from '../../src/export/midi';
import { desempacotarProjeto, empacotarProjeto } from '../../src/export/projeto';
import { camadaNova, linhaDaCamada } from '../../src/midi/composicao';
import type { Camada, Edicao, NotaCrua, Projeto, Tomada } from '../../src/tipos';

const nota = (id: string, inicio: number, midi: number, duracao = 0.9): NotaCrua => ({ id, inicio, duracao, midi, vel: 0.8 });
const tomada = (id: string, notas: NotaCrua[], o: Partial<Tomada> = {}): Tomada => ({
  id, criadaEm: 0, audioId: `a-${id}`, sampleRate: 1000, duracaoSeg: 20, offsetSeg: 0, latenciaSeg: 0,
  bpmGravacao: 60, comMetronomo: true, detector: 'yin', notas, ...o,
});
const projeto = (tomadas: Tomada[], camadas: Camada[], o: Partial<Projeto> = {}): Projeto => ({
  id: 'p', nome: 'Teste', criadoEm: 0, atualizadoEm: 0, bpm: 60, compassoBatidas: 4, compassosLoop: 0,
  tomadas, camadas, camadaAtiva: camadas[0].id, linha: { grade: '1/4', forca: 1, swing: 0, humanizar: 0, dinamica: 0, corrigirAfinacao: false, articulacoes: false, ajustarEscala: false, oitava: 0, notaMinima: 0, juntar: 0 } as never, ...o,
});

describe('WAV', () => {
  const seno = (n: number, a = 0.5) => Float32Array.from({ length: n }, (_, i) => a * Math.sin((2 * Math.PI * 440 * i) / 44100));

  it('24 bits: cabeçalho correto e ida e volta com erro < 1e-6', () => {
    const x = seno(4410), y = seno(4410, -0.3);
    const buf = codificarWav([x, y], 44100, 24);
    expect(buf.byteLength).toBe(44 + 4410 * 2 * 3);
    const d = decodificarWav(buf);
    expect(d.sampleRate).toBe(44100);
    expect(d.bits).toBe(24);
    expect(d.canais.length).toBe(2);
    for (let i = 0; i < x.length; i++) {
      expect(Math.abs(d.canais[0][i] - x[i])).toBeLessThan(1e-6);
      expect(Math.abs(d.canais[1][i] - y[i])).toBeLessThan(1e-6);
    }
  });

  it('16 bits com dither: erro dentro de 2 LSB e determinístico', () => {
    const x = seno(2000);
    const a = codificarWav([x], 44100, 16), b = codificarWav([x], 44100, 16);
    expect(new Uint8Array(a)).toEqual(new Uint8Array(b));
    const d = decodificarWav(a);
    expect(d.bits).toBe(16);
    for (let i = 0; i < x.length; i++) expect(Math.abs(d.canais[0][i] - x[i])).toBeLessThan(2.5 / 32768);
  });

  it('limita valores fora de ±1 e troca NaN por silêncio', () => {
    const d = decodificarWav(codificarWav([Float32Array.from([2, -2, NaN, 0.5])], 44100, 24)).canais[0];
    expect(d[0]).toBeCloseTo(1, 5);
    expect(d[1]).toBeCloseTo(-1, 5);
    expect(d[2]).toBe(0);
  });

  it('reamostragem preserva a frequência', () => {
    const sr = 48000, f = 220;
    const x = Float32Array.from({ length: sr }, (_, i) => Math.sin((2 * Math.PI * f * i) / sr));
    const y = reamostrar(x, sr, 44100);
    expect(y.length).toBe(44100);
    let cruz = 0;
    for (let i = 1; i < y.length; i++) if (y[i - 1] < 0 && y[i] >= 0) cruz++;
    expect(Math.abs(cruz - f)).toBeLessThanOrEqual(1);
  });
});

describe('voz alinhada', () => {
  // áudio = rampa com o índice da amostra (sr 1000), para conferir de onde veio cada trecho
  const audios: Record<string, Float32Array> = {
    'a-t1': Float32Array.from({ length: 20000 }, () => 0.1),
    'a-t2': Float32Array.from({ length: 20000 }, () => 0.2),
  };
  const ler = async (id: string) => audios[id] && { sr: 1000, dados: audios[id] };

  it('batida 0 na amostra 0, offset aplicado e compasso escolhido de cada tomada', async () => {
    const t1 = tomada('t1', [nota('a', 0, 40), nota('b', 4, 40)], { offsetSeg: 0.5 });
    const t2 = tomada('t2', [nota('c', 0, 40), nota('d', 4, 40)]);
    const c: Camada = { ...camadaNova('c1', 'B', ['t1', 't2']), escolhas: { 1: 't1' } };
    const p = projeto([t1, t2], [c]);
    const { dados, ignoradas } = await vozAlinhada(p, c, ler, 1000);
    expect(ignoradas).toBe(0);
    expect(dados.length).toBe(8000); // 2 compassos de 4 s
    expect(dados[2000]).toBeCloseTo(0.2, 5); // compasso 1 → T2 (mais recente)
    expect(dados[6000]).toBeCloseTo(0.1, 5); // compasso 2 → T1
  });

  it('com offset negativo (contagem antes da gravação) o início fica em silêncio', async () => {
    const t1 = tomada('t1', [nota('a', 0, 40)], { offsetSeg: -1 });
    const c = camadaNova('c1', 'B', ['t1']);
    const { dados } = await vozAlinhada(projeto([t1], [c]), c, ler, 1000);
    expect(dados[500]).toBe(0);
    expect(dados[1500]).toBeCloseTo(0.1, 5);
  });

  it('tomada em outro BPM fica de fora', async () => {
    const t1 = tomada('t1', [nota('a', 0, 40)], { bpmGravacao: 90 });
    const c = camadaNova('c1', 'B', ['t1']);
    const r = await vozAlinhada(projeto([t1], [c]), c, ler, 1000);
    expect(r.ignoradas).toBe(1);
    expect(r.dados.every((v) => v === 0)).toBe(true);
  });
});

describe('MIDI', () => {
  const base = () => {
    const t = tomada('t1', [nota('a', 0, 36), nota('b', 1, 38), nota('c', 2, 43), nota('d', 3, 45)]);
    return { t, c: camadaNova('c1', 'Baixo 1', ['t1']) };
  };

  it('tempo, compasso, canal único e notas iguais à linha', () => {
    const { t, c } = base();
    const p = projeto([t], [c], { bpm: 96 });
    const m = new Midi(gerarMidi(p));
    expect(m.header.tempos[0].bpm).toBeCloseTo(96, 3);
    expect(m.header.timeSignatures[0].timeSignature).toEqual([4, 4]);
    expect(m.tracks.length).toBe(1);
    const tr = m.tracks[0];
    expect(tr.channel).toBe(0);
    expect(tr.instrument.number).toBe(33);
    const linha = linhaDaCamada(p, c);
    expect(tr.notes.map((n) => n.midi)).toEqual(linha.map((n) => n.midi));
    tr.notes.forEach((n, i) => expect(n.ticks).toBe(Math.round(linha[i].inicio * m.header.ppq)));
    // RPN 0 = 12 semitons
    expect(tr.controlChanges[6]?.[0].value).toBeCloseTo(FAIXA_BEND / 127, 3);
  });

  it('slide vira pitch bend da nota de origem até a nota real', () => {
    const { t, c } = base();
    const ed: Record<string, Edicao> = { c: { articulacao: 'slide' } };
    const p = projeto([t], [{ ...c, edicoes: ed }]);
    const m = new Midi(gerarMidi(p));
    const tr = m.tracks[0];
    const linha = linhaDaCamada(p, p.camadas![0]);
    const sl = linha.find((n) => n.articulacao === 'slide')!;
    const ini = Math.round(sl.inicio * m.header.ppq);
    const fim = ini + Math.round(sl.duracao * m.header.ppq);
    const bends = tr.pitchBends.filter((b) => b.ticks >= ini && b.ticks < fim);
    expect(bends[0].ticks).toBe(ini);
    expect(bends[0].value).toBeCloseTo((sl.slideDe! - sl.midi) / FAIXA_BEND, 2);
    expect(bends[bends.length - 1].value).toBeCloseTo(0, 3);
    expect(bends.length).toBe(9);
  });

  it('camadas audíveis viram faixas; mudo fica de fora; estilo vira programa', () => {
    const { t } = base();
    const t2 = tomada('t2', [nota('x', 0, 40)]);
    const c1 = camadaNova('c1', 'Baixo 1', ['t1']);
    const c2 = { ...camadaNova('c2', 'Baixo 2', ['t2']) };
    let m = new Midi(gerarMidi(projeto([t, t2], [c1, c2], { baixo: { estilo: 'slap' } as never })));
    expect(m.tracks.map((x) => x.name)).toEqual(['Baixo 1', 'Baixo 2']);
    expect(m.tracks[0].instrument.number).toBe(36);
    m = new Midi(gerarMidi(projeto([t, t2], [c1, { ...c2, mudo: true }])));
    expect(m.tracks.length).toBe(1);
    m = new Midi(gerarMidi(projeto([t, t2], [c1, c2], { camadaAtiva: 'c2' }), true));
    expect(m.tracks.map((x) => x.name)).toEqual(['Baixo 2']);
  });
});

describe('arquivo de projeto', () => {
  it('ida e volta sem perda do projeto e do áudio', async () => {
    const t = tomada('t1', [nota('a', 0, 36)]);
    const p = projeto([t], [camadaNova('c1', 'B', ['t1'])]);
    const audio = Float32Array.from({ length: 1234 }, (_, i) => Math.sin(i) * 0.3);
    const bytes = await empacotarProjeto(p, async (id) => (id === 'a-t1' ? { sr: 48000, dados: audio } : undefined));
    const r = desempacotarProjeto(bytes.slice().buffer);
    expect(r.projeto).toEqual(p);
    expect(r.audios.length).toBe(1);
    expect(r.audios[0].sr).toBe(48000);
    expect(r.audios[0].dados).toEqual(audio);
  });

  it('recusa arquivo que não é do Pison', () => {
    expect(() => desempacotarProjeto(new Uint8Array(40).buffer)).toThrow(/Pison/);
  });
});
