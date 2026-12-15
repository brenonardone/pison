import { describe, expect, it } from 'vitest';
import { Midi } from '@tonejs/midi';
import {
  cordaPara, dePcm16, duracaoKitSeg, fatiarRender, gerarMidiKit, INICIO_SEG, KIT_NOTAS, paraPcm16, sequenciaKit,
} from '../../src/baixo/kit-render';
import { escolherSample } from '../../src/baixo/sampler-indice';
import { MODELOS_AMP, curvaPre } from '../../src/pedais/dsp-pedais';
import { PRESETS } from '../../src/pedais/presets';
import { PEDAIS as DEFINICOES } from '../../src/pedais/definicoes';
import type { NotaBaixo } from '../../src/tipos';

const SR = 22050;
const freq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** imita o render de um VST: cada nota do kit no seu horário, com atraso e ruído de fundo */
function renderSintetico(o: { atraso?: number; semSilencioInicial?: boolean; pular?: number[]; transpor?: number } = {}) {
  const atraso = o.atraso ?? 0;
  const ini = o.semSilencioInicial ? -INICIO_SEG : 0;
  const n = Math.round((duracaoKitSeg() + ini + atraso + 1) * SR);
  const x = new Float32Array(n);
  let s = 7;
  for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; x[i] = ((s / 2147483647) - 0.5) * 2e-5; }
  for (const k of sequenciaKit()) {
    if (o.pular?.includes(k.i)) continue;
    const t0 = Math.round((k.t + ini + atraso) * SR);
    const f = freq(k.midi + (o.transpor ?? 0));
    const a = k.vel / 127;
    for (let j = 0; j < 3 * SR && t0 + j < n; j++) {
      const t = j / SR;
      x[t0 + j] += a * 0.5 * Math.exp(-t * 1.5) * (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(4 * Math.PI * f * t));
    }
  }
  return x;
}

describe('kit de render', () => {
  it('o MIDI do kit tem todas as notas nos horários e forças do kit', () => {
    const m = new Midi(gerarMidiKit());
    const notas = m.tracks[0].notes;
    const seq = sequenciaKit();
    expect(notas.length).toBe(seq.length);
    expect(seq.length).toBe(KIT_NOTAS.length * 3 * 2);
    notas.forEach((n, i) => {
      expect(n.midi).toBe(seq[i].midi);
      expect(n.time).toBeCloseTo(seq[i].t, 2);
      expect(Math.round(n.velocity * 127)).toBe(seq[i].vel);
    });
    expect(m.header.tempos[0].bpm).toBeCloseTo(120);
  });

  it('corta cada nota no lugar certo, mesmo com o áudio atrasado', () => {
    const r = fatiarRender(renderSintetico({ atraso: 0.137 }), SR);
    expect(r.amostras.length).toBe(sequenciaKit().length);
    expect(r.faltando).toEqual([]);
    expect(r.foraDoTom).toEqual([]);
    expect(r.deslocamento).toBeCloseTo(0.137, 2);
    for (const a of r.amostras) {
      // o ataque está no começo do sample (primeiros 5 ms)
      let k = 0; while (Math.abs(a.dados[k]) < 0.01) k++;
      expect(k / SR).toBeLessThan(0.005);
      expect(a.corda).toBe(cordaPara(a.midi));
    }
    // camadas: a camada forte soa mais alto que a fraca
    const pk = (c: number) => Math.max(...r.amostras.filter((a) => a.midi === 40 && a.camada === c && a.rr === 1)[0].dados.map(Math.abs));
    expect(pk(3)).toBeGreaterThan(pk(1) * 2);
  });

  it('aceita o WAV sem o silêncio inicial e avisa notas faltando e fora do tom', () => {
    const r = fatiarRender(renderSintetico({ semSilencioInicial: true, pular: [10, 11] }), SR);
    expect(r.deslocamento).toBeCloseTo(-INICIO_SEG, 2);
    expect(r.faltando.map((s) => s.i)).toEqual([10, 11]);
    const t = fatiarRender(renderSintetico({ transpor: 2 }), SR);
    expect(t.foraDoTom.length).toBeGreaterThan(sequenciaKit().length * 0.8);
  });

  it('PCM 16 bits ida e volta', () => {
    const x = new Float32Array(1000).map((_, i) => 0.3 * Math.sin(i / 7));
    const { pcm, escala } = paraPcm16(x);
    const y = dePcm16(pcm, escala);
    for (let i = 0; i < x.length; i++) expect(Math.abs(x[i] - y[i])).toBeLessThan(2e-5);
  });

  it('slap usa a puxada (pop) nas cordas agudas quando o banco tem', () => {
    const ind = {
      nome: 't', licenca: '', camadas: { slap: 1, pop: 1 },
      samples: [
        { arquivo: 's', corda: 3, art: 'slap' as const, midi: 43, camada: 1, rr: 1 },
        { arquivo: 'p', corda: 3, art: 'pop' as const, midi: 43, camada: 1, rr: 1 },
      ],
    };
    const n = (corda: number): NotaBaixo => ({ id: 'x', origem: 'x', inicio: 0, duracao: 1, midi: 43, vel: 0.8, corda, casa: 0, articulacao: 'normal' });
    expect(escolherSample(ind, n(3), 'slap')!.art).toBe('pop');
    expect(escolherSample(ind, n(0), 'slap')!.art).toBe('slap');
  });
});

describe('amps e presets de baixistas', () => {
  it('cada modelo de amp tem uma curva de pré válida; os valvulados são assimétricos', () => {
    MODELOS_AMP.forEach((m) => {
      const c = curvaPre(0.6, 1024, m.mult, m.assimetria);
      expect(Math.max(...c)).toBeLessThanOrEqual(1.0001);
      expect(Math.min(...c)).toBeGreaterThanOrEqual(-1.0001);
      const assim = Math.abs(c[448] + c[575]);
      if (m.assimetria > 0) expect(assim).toBeGreaterThan(0.005); else expect(assim).toBeLessThan(1e-3);
    });
  });

  it('presets de baixistas: inspirados em alguém, parâmetros dentro das faixas e timbres variados', () => {
    const bx = PRESETS.filter((p) => p.categoria === 'Baixistas');
    expect(bx.length).toBeGreaterThanOrEqual(15);
    for (const p of bx) {
      expect(p.inspirado, p.nome).toBeTruthy();
      for (const ped of p.pedais) {
        for (const d of DEFINICOES[ped.tipo].params) {
          const v = ped.params[d.id];
          expect(v, `${p.nome}/${ped.tipo}/${d.id}`).toBeGreaterThanOrEqual(d.min);
          expect(v, `${p.nome}/${ped.tipo}/${d.id}`).toBeLessThanOrEqual(d.max);
        }
      }
    }
    expect(bx.some((p) => p.baixo.fretless)).toBe(true);
    expect(bx.some((p) => p.baixo.cordas === 'lisas')).toBe(true);
    const modelos = new Set(bx.map((p) => p.pedais.find((x) => x.tipo === 'amp')!.params.modelo));
    expect(modelos.size).toBeGreaterThanOrEqual(5);
  });
});
