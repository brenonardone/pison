/**
 * Intérprete: deduz a intenção da linha cantada (estilo, frases, harmonia de cada
 * compasso) e toca como um baixista tocaria — sem trocar a ideia:
 *
 *  - as notas cantadas ficam (altura e lugar; só a oitava pode "pular" numa repetição);
 *  - os tempos 1 de cada compasso e as notas longas são âncoras: não saem do lugar;
 *  - o que entra são enfeites (aproximações, ghost notes, slides, viradas, walking) e
 *    o jeito de tocar (acentos, duração, micro-tempo), na medida da Criatividade;
 *  - repetições de um compasso ganham variações: a primeira vez fica como foi cantada.
 *
 * Puro e determinístico (mesma entrada + semente = mesma saída): a escuta, o export e o
 * MIDI saem iguais. Notas editadas ou criadas no piano roll nunca são alteradas.
 */
import type { Articulacao, Perfil, Tom } from '../tipos';
import type { NotaPre } from './render';
import { MIDI_MAX, MIDI_MIN } from './tessitura';
import { aleatorioEstavel } from './quantizacao';
import { classesDaEscala } from './afinacao-escala';
import { detectarTom } from '../audio/tom-bpm';

export const PERFIS: Perfil[] = ['pop', 'funk', 'rock', 'reggae', 'jazz', 'balada', 'latino'];
export const NOME_PERFIL: Record<Perfil, string> = {
  pop: 'Pop', funk: 'Funk / Soul', rock: 'Rock', reggae: 'Reggae / Dub', jazz: 'Jazz (walking)', balada: 'Balada', latino: 'Samba / Bossa',
};

/** como cada estilo toca: probabilidades (0..1, multiplicadas pela criatividade) e feel */
interface Receita {
  aproximacao: number; ghost: number; oitava: number; slide: number; virada: number; walking: number;
  antecipacao: number; dividir: number;
  /** passo das notas de enfeite (batidas) */
  passo: number;
  /** aproximação cromática (true) ou pela escala */
  cromatica: number;
  /** duração das notas curtas: 1 = como cantou, 0.5 = bem curto */
  duracao: number;
  /** encosta as notas na seguinte (legato) quando a pausa é pequena */
  legato: number;
  /** atraso (+) ou adianto (−) em batidas no tempo fraco */
  atraso: number;
  /** acento por posição de semicolcheia no tempo (0, e, &, a) e reforço do 2 e 4 */
  acentos: [number, number, number, number];
  contratempo: number;
}

export const RECEITAS: Record<Perfil, Receita> = {
  pop:    { aproximacao: 0.35, ghost: 0.12, oitava: 0.08, slide: 0.15, virada: 0.45, walking: 0, antecipacao: 0.3, dividir: 0.25, passo: 0.5, cromatica: 0.4, duracao: 0.9, legato: 0.5, atraso: 0, acentos: [1.12, 0.9, 1, 0.9], contratempo: 1 },
  funk:   { aproximacao: 0.3, ghost: 0.55, oitava: 0.45, slide: 0.15, virada: 0.5, walking: 0, antecipacao: 0.45, dividir: 0.4, passo: 0.25, cromatica: 0.6, duracao: 0.55, legato: 0, atraso: -0.006, acentos: [1.2, 0.8, 1.05, 0.9], contratempo: 1.05 },
  rock:   { aproximacao: 0.2, ghost: 0.05, oitava: 0.15, slide: 0.25, virada: 0.4, walking: 0, antecipacao: 0.35, dividir: 0.55, passo: 0.5, cromatica: 0.3, duracao: 0.82, legato: 0, atraso: 0, acentos: [1.12, 0.95, 1.05, 0.95], contratempo: 1 },
  reggae: { aproximacao: 0.3, ghost: 0.08, oitava: 0.05, slide: 0.3, virada: 0.3, walking: 0, antecipacao: 0.2, dividir: 0.15, passo: 0.5, cromatica: 0.3, duracao: 0.6, legato: 0, atraso: 0.025, acentos: [1.05, 0.9, 1.05, 0.9], contratempo: 1.1 },
  jazz:   { aproximacao: 0.6, ghost: 0.15, oitava: 0.05, slide: 0.1, virada: 0.35, walking: 0.75, antecipacao: 0.2, dividir: 0.1, passo: 1, cromatica: 0.7, duracao: 0.95, legato: 0.9, atraso: 0.012, acentos: [1.05, 0.95, 1, 0.95], contratempo: 1.05 },
  balada: { aproximacao: 0.3, ghost: 0, oitava: 0.05, slide: 0.35, virada: 0.3, walking: 0, antecipacao: 0.15, dividir: 0.1, passo: 0.5, cromatica: 0.2, duracao: 1, legato: 1, atraso: 0.02, acentos: [1.1, 0.95, 1, 0.95], contratempo: 0.95 },
  latino: { aproximacao: 0.35, ghost: 0.35, oitava: 0.15, slide: 0.15, virada: 0.4, walking: 0, antecipacao: 0.45, dividir: 0.35, passo: 0.25, cromatica: 0.35, duracao: 0.7, legato: 0.2, atraso: -0.004, acentos: [1.15, 0.85, 1, 1.05], contratempo: 1 },
};

export interface Analise {
  perfil: Perfil;
  confianca: number;
  /** pontuação de cada estilo (para a UI explicar a dedução) */
  pontos: Record<Perfil, number>;
  densidade: number;
  sincope: number;
  semicolcheias: number;
  compassos: number;
  frase: number;
  tom?: Tom;
}

export interface Resumo { aproximacoes: number; ghosts: number; oitavas: number; slides: number; viradas: number; walking: number; antecipacoes: number; divisoes: number }

export interface Interpretacao { notas: NotaPre[]; analise: Analise | null; resumo: Resumo }

export interface OpcoesInterprete {
  criatividade: number;
  perfil?: 'auto' | Perfil;
  semente?: number;
  porCompasso: number;
  bpm: number;
  tom?: Tom;
  /** dica externa (estilo de toque ou preset) para a dedução automática */
  dica?: Perfil;
}

const EPS = 1e-6;
/** tolerância de posição: as notas cantadas vêm humanizadas, nunca exatamente na grade */
const TOL = 0.06;
const frac = (x: number) => x - Math.floor(x + EPS);
/** distância (em batidas) até a batida inteira mais próxima */
const foraDaBatida = (t: number) => Math.abs(t - Math.round(t));

/* ───────────── dedução ───────────── */

export function analisar(notas: NotaPre[], o: Pick<OpcoesInterprete, 'porCompasso' | 'bpm' | 'tom' | 'dica'>): Analise | null {
  const ns = notas.filter((n) => n.inicio >= 0).sort((a, b) => a.inicio - b.inicio);
  if (ns.length < 2) return null;
  const fim = Math.max(...ns.map((n) => n.inicio + n.duracao));
  const compassos = Math.max(1, Math.ceil(fim / o.porCompasso - EPS));
  const batidas = compassos * o.porCompasso;
  const densidade = ns.length / batidas;
  const fora = ns.filter((n) => frac(n.inicio) > 0.05 && frac(n.inicio) < 0.95);
  const sincope = fora.length / ns.length;
  const semicolcheias = ns.filter((n) => { const f = frac(n.inicio); return Math.abs(f - 0.25) < 0.06 || Math.abs(f - 0.75) < 0.06; }).length / ns.length;
  const contratempo = ns.filter((n) => Math.abs(frac(n.inicio) - 0.5) < 0.06).length / ns.length;
  const durMedia = ns.reduce((s, n) => s + n.duracao, 0) / ns.length;
  let passos = 0, repetidas = 0;
  for (let i = 1; i < ns.length; i++) {
    const d = Math.abs(ns[i].midi - ns[i - 1].midi);
    if (d === 0) repetidas++;
    else if (d <= 2) passos++;
  }
  const repet = repetidas / (ns.length - 1), grau = passos / (ns.length - 1);
  const semiminimas = ns.filter((n) => frac(n.inicio) < 0.05 || frac(n.inicio) > 0.95).length / ns.length;
  const bpm = o.bpm;
  const sino = (x: number, c: number, l: number) => Math.max(0, 1 - Math.abs(x - c) / l);

  const pontos: Record<Perfil, number> = {
    pop: 0.45 + 0.2 * sino(bpm, 105, 30),
    funk: 1.4 * semicolcheias + 0.6 * Math.min(1, densidade / 2) + 0.4 * sincope + 0.3 * sino(bpm, 105, 25),
    rock: 0.9 * repet + 0.5 * (1 - sincope) * Math.min(1, densidade / 1.6) + 0.35 * (bpm > 110 ? 1 : 0),
    reggae: 1.1 * contratempo + 0.5 * (densidade < 1.2 ? 1 : 0) + 0.4 * sino(bpm, 75, 20),
    jazz: 0.9 * semiminimas * Math.min(1, densidade) * grau + 0.4 * (bpm > 110 ? 1 : 0) + 0.3 * (durMedia > 0.7 && durMedia < 1.2 ? 1 : 0),
    balada: 0.8 * Math.min(1, durMedia / 2) + 0.5 * (bpm < 80 ? 1 : 0) + 0.3 * (densidade < 0.8 ? 1 : 0),
    latino: 0.7 * sincope * (semicolcheias > 0.1 ? 1 : 0.4) + 0.35 * sino(bpm, 100, 30) + 0.2 * (bpm > 125 ? 1 : 0),
  };
  if (o.dica) pontos[o.dica] += 0.45;
  const ordem = (Object.keys(pontos) as Perfil[]).sort((a, b) => pontos[b] - pontos[a]);
  const total = ordem.reduce((s, p) => s + pontos[p], 0) || 1;
  const tom = o.tom ?? detectarTom(ns.map((n) => ({ midi: n.midi, duracao: n.duracao })));
  return {
    perfil: ordem[0], confianca: pontos[ordem[0]] / total, pontos, densidade, sincope, semicolcheias,
    compassos, frase: compassos >= 8 ? 4 : compassos >= 4 ? (compassos % 4 === 0 ? 4 : 2) : compassos >= 2 ? 2 : 1, tom,
  };
}

/* ───────────── interpretação ───────────── */

const vazio = (): Resumo => ({ aproximacoes: 0, ghosts: 0, oitavas: 0, slides: 0, viradas: 0, walking: 0, antecipacoes: 0, divisoes: 0 });

export function interpretar(entrada: NotaPre[], o: OpcoesInterprete): Interpretacao {
  const crit = Math.max(0, Math.min(1, o.criatividade));
  const resumo = vazio();
  const base = [...entrada].sort((a, b) => a.inicio - b.inicio);
  const analise = analisar(base, o);
  if (crit < 0.01 || !analise) return { notas: base, analise, resumo };

  const perfil = o.perfil && o.perfil !== 'auto' ? o.perfil : analise.perfil;
  const r = RECEITAS[perfil];
  const sem = o.semente ?? 1;
  const P = o.porCompasso;
  const sorte = (chave: string) => aleatorioEstavel(`${sem}:${chave}`, 31);
  const chance = (prob: number, chave: string) => sorte(chave) < Math.min(0.95, prob * crit * 1.5);
  const escala = analise.tom ? classesDaEscala(analise.tom) : null;
  const naEscala = (m: number) => !escala || escala.has(((m % 12) + 12) % 12);
  const fixa = (n: NotaPre) => !!(n.editada || n.criada);
  const noUm = (t: number) => Math.abs(t / P - Math.round(t / P)) * P < TOL;
  const ancora = (n: NotaPre) => noUm(n.inicio) || n.duracao >= 1.5 || fixa(n);
  const doCompassoC = (n: NotaPre, c: number) => n.inicio >= c * P - TOL && n.inicio < (c + 1) * P - TOL;
  const limite = (m: number) => Math.max(MIDI_MIN, Math.min(MIDI_MAX, m));

  let ns: NotaPre[] = base.map((n) => ({ ...n }));
  const extras: NotaPre[] = [];
  const maxExtrasPorCompasso = Math.round(1 + crit * 4);
  const extrasNoCompasso = new Map<number, number>();
  const cabe = (c: number) => (extrasNoCompasso.get(c) ?? 0) < maxExtrasPorCompasso;
  const contar = (c: number) => extrasNoCompasso.set(c, (extrasNoCompasso.get(c) ?? 0) + 1);

  /** espaço livre [a, b) entre as notas (considerando extras já postos) */
  const livre = (a: number, b: number) => a >= 0 && [...ns, ...extras].every((n) => n.inicio + n.duracao <= a + EPS || n.inicio >= b - EPS);
  /** encurta a nota que invade [a, …) se ela puder (não é âncora longa e fica ≥ 1/4 de batida) */
  const abrir = (a: number) => {
    for (const n of ns) {
      if (n.inicio < a - EPS && n.inicio + n.duracao > a + EPS) {
        if (fixa(n) || a - n.inicio < 0.25) return false;
        n.duracao = a - n.inicio;
      }
    }
    return livre(a, a + 0.01);
  };
  const extra = (n: Omit<NotaPre, 'vel' | 'articulacao'> & { vel?: number; articulacao?: Articulacao }, motivo: string): NotaPre =>
    ({ vel: 0.6, articulacao: 'normal', ...n, sugerida: true, motivo });

  /* 1. variações nas repetições de um compasso (a 1ª vez fica como foi cantada) */
  const assinatura = (c: number) => ns.filter((n) => doCompassoC(n, c))
    .map((n) => `${Math.round((n.inicio - c * P) * 8) / 8}:${n.midi}`).join('|');
  const vistos = new Map<string, number>();
  /** compassos que são a 1ª aparição de uma ideia: a altura das notas não muda */
  const primeiraVez = new Set<number>();
  for (let c = 0; c < analise.compassos; c++) {
    const a = assinatura(c);
    if (!a) continue;
    const vezes = vistos.get(a) ?? 0;
    vistos.set(a, vezes + 1);
    if (vezes === 0) { primeiraVez.add(c); continue; }
    const doCompasso = ns.filter((n) => doCompassoC(n, c) && !fixa(n));
    // nota longa (≥ 1 batida, fora do tempo 1) dividida: repete no contratempo
    const longa = doCompasso.find((n) => n.duracao >= 1 && !noUm(n.inicio));
    if (longa && chance(r.dividir, `div:${c}`) && cabe(c)) {
      const meio = longa.inicio + Math.max(0.5, Math.floor(longa.duracao / 2 / 0.5) * 0.5);
      const resto = longa.inicio + longa.duracao - meio;
      if (resto >= 0.25) {
        longa.duracao = meio - longa.inicio;
        extras.push(extra({ id: `div-${longa.id}`, inicio: meio, duracao: resto, midi: longa.midi, vel: longa.vel * 0.85, articulacao: longa.articulacao === 'longa' ? 'normal' : longa.articulacao }, 'divisão'));
        resumo.divisoes++; contar(c);
      }
    }
    // oitava na repetição: uma nota repetida (fora do tempo 1) pula uma oitava
    const repetida = doCompasso.find((n, i) => i > 0 && n.midi === doCompasso[i - 1].midi && !noUm(n.inicio));
    if (repetida && chance(r.oitava, `oit:${c}`) && repetida.midi + 12 <= MIDI_MAX) {
      repetida.midi += 12; repetida.variada = true; repetida.motivo = 'oitava';
      resumo.oitavas++;
    }
    // antecipação: a nota do tempo 1 deste compasso vem meio tempo antes
    const um = doCompasso.find((n) => Math.abs(n.inicio - c * P) < TOL);
    if (um && c > 0 && chance(r.antecipacao, `ant:${c}`) && livre(c * P - 0.5, c * P)) {
      um.inicio -= 0.5; um.duracao += 0.5; um.variada = true; um.motivo = 'antecipação';
      resumo.antecipacoes++;
    }
  }
  ns.sort((a, b) => a.inicio - b.inicio);

  /* 2. oitavas no funk/latino também fora das repetições (notas repetidas no contratempo) */
  for (let i = 1; i < ns.length; i++) {
    const n = ns[i], a = ns[i - 1];
    if (fixa(n) || n.variada || n.midi !== a.midi || foraDaBatida(n.inicio) < 0.2 || primeiraVez.has(Math.floor(n.inicio / P + TOL))) continue;
    if (r.oitava >= 0.3 && chance(r.oitava * 0.5, `oit2:${n.id}`) && n.midi + 12 <= MIDI_MAX) {
      n.midi += 12; n.variada = true; n.motivo = 'oitava'; resumo.oitavas++;
    }
  }

  /* 3. aproximações: chega nas notas importantes por um passo (cromático ou da escala) */
  for (let i = 1; i < ns.length; i++) {
    const alvo = ns[i], ant = ns[i - 1];
    const importante = foraDaBatida(alvo.inicio) < TOL || alvo.duracao >= 1;
    if (!importante || alvo.midi === ant.midi) continue;
    const c = Math.floor(alvo.inicio / P + TOL);
    const ini = Math.round(alvo.inicio / r.passo) * r.passo - r.passo;
    if (ini <= ant.inicio + 0.25 - EPS || !cabe(c) || !chance(r.aproximacao, `apr:${alvo.id}`)) continue;
    if (!abrir(ini) || !livre(ini, alvo.inicio)) continue;
    const deBaixo = ant.midi < alvo.midi;
    let m = alvo.midi + (deBaixo ? -1 : 1);
    if (sorte(`aprc:${alvo.id}`) > r.cromatica) {
      // passo da escala
      m = alvo.midi + (deBaixo ? -1 : 1);
      for (let k = 1; k <= 2; k++) { const x = alvo.midi + (deBaixo ? -k : k); if (naEscala(x)) { m = x; break; } }
    }
    m = limite(m);
    if (m === alvo.midi) continue;
    extras.push(extra({ id: `apr-${alvo.id}`, inicio: ini, duracao: r.passo * 0.9, midi: m, vel: Math.min(0.9, alvo.vel * 0.75) }, 'aproximação'));
    resumo.aproximacoes++; contar(c);
  }

  /* 4. walking (jazz): pausas longas viram semínimas caminhando até a próxima nota */
  if (r.walking > 0) {
    for (let i = 0; i + 1 < ns.length; i++) {
      const a = ns[i], b = ns[i + 1];
      const desde = Math.ceil(a.inicio + Math.max(a.duracao, 1) - TOL);
      const ate = Math.round(b.inicio) - r.passo;
      if (ate - desde < 1 - EPS || !chance(r.walking, `walk:${a.id}`)) continue;
      const n = Math.floor(ate - desde + EPS) + 1;
      if (!abrir(desde)) continue;
      for (let k = 0; k < n; k++) {
        const t = desde + k;
        if (!livre(t, t + 1) || !cabe(Math.floor(t / P))) continue;
        // caminha de a para b passando pela escala
        const alvoM = a.midi + ((b.midi - a.midi) * (k + 1)) / (n + 1);
        let m = Math.round(alvoM);
        for (let d = 0; d < 3 && !naEscala(m); d++) m += b.midi >= a.midi ? 1 : -1;
        m = limite(m);
        extras.push(extra({ id: `walk-${a.id}-${k}`, inicio: t, duracao: 0.9, midi: m, vel: a.vel * 0.85 }, 'walking'));
        resumo.walking++; contar(Math.floor(t / P));
      }
    }
  }

  /* 5. viradas no fim das frases: corrida até a primeira nota da frase seguinte */
  const frase = analise.frase;
  for (let c = frase - 1; c < analise.compassos; c += frase) {
    if (!chance(r.virada, `vir:${c}`)) continue;
    const fimC = (c + 1) * P;
    const proxima = ns.find((n) => n.inicio >= fimC - TOL) ?? ns[0];
    const passos = r.passo <= 0.25 ? 4 : r.passo >= 1 ? 2 : 3;
    const ini = fimC - passos * r.passo;
    if (!abrir(ini) || !livre(ini, fimC)) continue;
    const de = [...ns].reverse().find((n) => n.inicio < ini)?.midi ?? proxima.midi;
    const direcao = sorte(`vird:${c}`) < 0.5 ? -1 : 1;
    // desce ou sobe pela escala e cai na próxima nota por um passo
    let m = proxima.midi - direcao * passos;
    if (Math.abs(m - de) > 9) m = de;
    const notasVirada: number[] = [];
    for (let k = 0; k < passos; k++) {
      let x = Math.round(m + ((proxima.midi - m) * k) / passos);
      for (let d = 0; d < 2 && !naEscala(x); d++) x += direcao;
      notasVirada.push(limite(x));
    }
    notasVirada.forEach((x, k) => {
      extras.push(extra({ id: `vir-${c}-${k}`, inicio: ini + k * r.passo, duracao: r.passo * 0.85, midi: x, vel: 0.55 + 0.1 * k, articulacao: k > 0 && r.passo <= 0.25 && sorte(`virl:${c}:${k}`) < 0.4 ? 'ligado' : 'normal' }, 'virada'));
    });
    resumo.viradas++; contar(c);
  }

  /* 6. ghost notes nas semicolcheias vazias (funk, latino, pop) */
  if (r.ghost > 0) {
    for (const n of [...ns]) {
      if (n.articulacao === 'ghost') continue;
      for (const desloc of [0.25, 0.75]) {
        const t = Math.round(n.inicio) + desloc;
        if (t <= n.inicio + 0.2) continue;
        const c = Math.floor(t / P + TOL);
        if (!cabe(c) || !chance(r.ghost, `gh:${n.id}:${desloc}`)) continue;
        if (!abrir(t) || !livre(t, t + 0.2)) continue;
        extras.push(extra({ id: `gh-${n.id}-${desloc}`, inicio: t, duracao: 0.12, midi: n.midi, vel: 0.25, articulacao: 'ghost' }, 'ghost'));
        resumo.ghosts++; contar(c);
      }
    }
  }

  /* 7. slides no começo das frases (depois de uma pausa) */
  for (let i = 1; i < ns.length; i++) {
    const n = ns[i], a = ns[i - 1];
    if (fixa(n) || n.articulacao !== 'normal' || Math.abs(n.midi - a.midi) < 2 || Math.abs(n.midi - a.midi) > 7) continue;
    const pausa = n.inicio - (a.inicio + a.duracao);
    if (pausa < 0.4 && !noUm(n.inicio)) continue;
    if (!chance(r.slide, `sl:${n.id}`)) continue;
    n.articulacao = 'slide'; n.variada = true; n.motivo = 'slide'; resumo.slides++;
  }

  /* 8. jeito de tocar: acentos, duração, legato e micro-tempo (não muda a ideia) */
  const todas = [...ns, ...extras].sort((a, b) => a.inicio - b.inicio);
  for (let i = 0; i < todas.length; i++) {
    const n = todas[i];
    if (fixa(n)) continue;
    const pos16 = Math.round(frac(n.inicio) * 4) % 4;
    const batida = ((Math.round(n.inicio) % P) + P) % P;
    let acento = r.acentos[pos16];
    if (pos16 === 0 && batida % 2 === 1) acento *= r.contratempo;
    if (pos16 === 0 && batida === 0) acento *= 1.06;
    if (n.articulacao !== 'ghost') n.vel = Math.max(0.08, Math.min(1, n.vel * (1 + (acento - 1) * crit * 1.4)));
    const prox = todas[i + 1];
    const vao = prox ? prox.inicio - (n.inicio + n.duracao) : Infinity;
    if (r.legato > 0 && prox && vao > 0 && vao <= 0.5 && n.articulacao !== 'ghost' && n.articulacao !== 'mute') {
      n.duracao += vao * r.legato * crit;
    } else if (n.duracao < 1 && r.duracao < 1 && n.articulacao !== 'longa') {
      n.duracao = Math.max(0.08, n.duracao * (1 - (1 - r.duracao) * crit));
    }
    if (!ancora(n) && pos16 !== 0) n.inicio = Math.max(0, n.inicio + r.atraso * crit);
  }
  return { notas: todas, analise: { ...analise, perfil }, resumo };
}

export function textoResumo(r: Resumo): string {
  const partes: string[] = [];
  const add = (n: number, um: string, varios: string) => { if (n) partes.push(`${n} ${n === 1 ? um : varios}`); };
  add(r.aproximacoes, 'aproximação', 'aproximações');
  add(r.ghosts, 'ghost note', 'ghost notes');
  add(r.viradas, 'virada', 'viradas');
  add(r.walking, 'nota de walking', 'notas de walking');
  add(r.slides, 'slide', 'slides');
  add(r.oitavas, 'salto de oitava', 'saltos de oitava');
  add(r.antecipacoes, 'antecipação', 'antecipações');
  add(r.divisoes, 'nota dividida', 'notas divididas');
  return partes.length ? partes.join(', ') : 'só o jeito de tocar (acentos, duração e tempo)';
}
