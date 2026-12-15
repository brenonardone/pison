# Pison

**Simulador de Fender Jazz Bass por solfejo.** Você canta a linha, e o Pison a transforma
numa linha de baixo tocada, que passa por pedais e sai em WAV. Roda 100% no navegador do
celular, sem servidor, e salva tudo no aparelho.

App: **https://brenonardone.github.io/pison/**

## Status dos marcos

| Marco | Conteúdo | Status |
|---|---|---|
| 1 | Captura + YIN + MIDI cru, teste de latência, tom e BPM, biblioteca | ✅ |
| 2 | Sintetizador de baixo Karplus-Strong tocando a linha (quantização, tessitura, articulações, corda/casa) | ✅ |
| 3 | Pedais (cadeia ordenável) e presets | ✅ |
| 4 | Piano roll + tablatura, Mix com tomadas | ✅ |
| 5 | Exportação WAV (16/24 bits) / MIDI / projeto | ✅ |
| 6 | Sampler real, basic-pitch (IA), PWA offline, deploy final | ✅ |

## Instalar no celular (funciona offline)

Abra **https://brenonardone.github.io/pison/** uma vez com internet. Depois:

- **Android (Chrome):** menu ⋮ → **Instalar app** (ou "Adicionar à tela inicial").
- **iPhone (Safari):** botão **Compartilhar** → **Adicionar à Tela de Início**.

Na primeira visita o app guarda tudo no aparelho (inclusive o modelo de IA, ~1 MB) e
avisa "Pronto para usar offline". A partir daí abre e funciona sem internet; quando há
versão nova, ela é baixada sozinha e entra na próxima abertura.

## Como usar

1. Abra o app no celular e toque em **Ativar microfone** (permita o acesso).
2. Opcional: abra **Precisão, latência e detector** e toque em **Testar latência**, sem fone, com o
   volume alto e em silêncio. O app toca 6 cliques, grava e mede o atraso do aparelho.
3. Escolha o BPM (ou use **Tap**) e decida entre:
   - **Metrônomo ligado:** há um compasso de contagem e as notas ficam alinhadas à grade.
     Use fone para o clique não vazar. Se vazar, um filtro na frequência do clique o remove.
   - **Metrônomo desligado (livre):** cante à vontade. O BPM e o tempo 1 são detectados;
     use **½×** e **2×** se o andamento vier pela metade ou em dobro.
4. Em **Compassos**, `0` grava livremente; um número N para a gravação sozinha depois
   de N compassos e a prévia toca em loop.
5. Toque no botão vermelho, cante (sílabas claras: "dum", "dá", "ti") e toque de novo para parar.
6. Aparecem as notas **cruas**: altura com o desvio em cents, posição em
   `compasso:tempo`, duração em batidas e força.
7. Toque **▶** na barra de baixo para ouvir a linha no **Jazz Bass**. **Loop** repete,
   **Voz** toca a sua voz original junto (só no BPM da gravação) e **− / +** mudam o BPM
   na hora.
8. Na aba **Baixo**, tudo vale na hora, até com o loop tocando:
   - **Estilo** (Dedos, Slap, Palheta) e os knobs **Volume**, **Blend** (captador do
     braço ⟷ ponte) e **Tone**. Arraste o knob para cima ou para baixo; toque duas vezes
     para voltar ao padrão.
   - **Cordas:** Aço (brilhantes, o som moderno) ou Lisas (flatwound: escuras, curtas, o
     som dos anos 60/70). **Abafador:** a espuma sob a ponte; quanto mais alto, mais curta
     e "tum" fica a nota.
   - **Braço:** com trastes ou **Fretless** (ataque macio, "mwah" e notas escorregando).
   - **Presets (44, em 7 categorias):**
     - Baixistas (inspirados no equipamento e na técnica de cada um, sem afiliação):
       Jamerson, Carol Kaye, Jaco, Marcus Miller, Flea, Geddy Lee, Larry Graham, Bootsy,
       Pino (neo-soul), Pino (fretless 80), Victor Wooten, Lemmy, Cliff Burton,
       John Paul Jones, Family Man, Robbie (dub), Arthur Maia, Nico Assumpção
     - Clássicos: Limpo, Motown, Estúdio 70, Pop Moderno
     - Funk & Soul: Funk, Slap Brilhante, Envelope Funk, Soul Lisas
     - Rock & Pesado: Rock, Garagem Fuzz, Stoner, Metal, Punk, Indie
     - Reggae & Dub: Dub, Roots Reggae, Steppers
     - Jazz & MPB: Jazz, Fusion na Ponte, Bossa, Samba Rock
     - Efeitos & Synth: Synth Bass, Chorus 80, Psicodélico, Jato, Ambiente

     Cada preset ajusta o instrumento (estilo, cordas, abafador, knobs), a cadeia inteira
     e sugere um estilo ao Intérprete.
   - **Pedais:** o LED liga ou desliga (bypass sem estalo), o nome abre os knobs, e a
     alça ⠿ arrasta para reordenar (também há os botões ↑ ↓). Os pedais são Compressor,
     Overdrive (4 modos: Overdrive, Fuzz, Distorção e Válvula, com mistura dry/wet para
     manter os graves limpos), Octaver, Envelope Filter, Chorus, Phaser, Flanger (os três
     só acima dos graves), EQ de 4 bandas, Amp/Cabine 4x10, Delay (sincronizado ao BPM) e
     Reverb.
   - **Amp/Cabine:** 6 modelos (Moderno, Flip-top 1x15, Válvula 8x10, Acoustic 360,
     Transistor brilhante, Growl). Em **Carregar IR (.wav)** você usa a resposta de impulso de uma caixa
     4x10. Sem IR, o app usa uma curva de EQ que imita uma 4x10.
   - **Timbres:** escolha entre o sintetizador e bancos de samples. Para criar um banco a
     partir de um **VST de baixo** do seu computador, baixe o MIDI do kit, exporte o
     áudio do VST tocando esse MIDI e importe o WAV: o app corta as notas sozinho. O
     passo a passo está em `public/samples/jazzbass/README.md`. O banco fica só no
     aparelho. Ao importar, diga que baixo é o VST (Jazz Bass, Precision, Fretless,
     Ativo ou Rickenbacker): com **O preset escolhe o timbre** ligado, cada preset usa o
     timbre do tipo que ele pede (Precision para o Jamerson, Fretless para o Jaco,
     Rickenbacker para o Lemmy). Sem um timbre fretless, os presets fretless tocam no
     sintetizador, que faz o fretless de verdade.
9. Na aba **Linha**, tudo também vale na hora:
   - **Groove:** grade (1/4, 1/8, 1/16, tercinas), **Força** da quantização, **Swing**,
     **Humanizar** e **Dinâmica** (quanto do volume cantado vira velocity).
   - **Notas:** corrigir a afinação geral, detectar articulações, ajustar à escala do tom e
     escolher a oitava.
   - **Intérprete:** em vez de tocar a linha "reta", ele deduz o estilo do que você cantou
     (densidade, síncopes, semicolcheias, contratempos, repetição, BPM e o preset) e toca
     como um baixista tocaria: notas de aproximação, ghost notes, oitavas, viradas no fim
     das frases, slides, walking no jazz, acentos e um leve "empurra/segura" no tempo.
     As notas cantadas continuam no lugar (só podem ganhar oitava), o tempo forte de cada
     compasso e as notas longas são âncoras, e a primeira vez de cada ideia fica como
     você cantou; as variações aparecem nas repetições.
     - **Criatividade:** 0 toca exatamente o cantado; no máximo, ele ousa mais.
     - **Estilo:** Auto (deduzido) ou Pop, Funk/Soul, Rock, Reggae/Dub, Jazz, Balada, Latino.
     - **Entendi:** explica o que ele deduziu e o que acrescentou.
     - **🎲 Outra ideia** sorteia outra variação; **📌 Fixar esta versão** transforma o que
       ele tocou em notas normais e desliga o intérprete.
     - No piano roll, as notas sugeridas aparecem em roxo; tocar numa mostra o motivo.
       Dá para editar ou apagar qualquer uma.
     - Ele roda no aparelho, offline. Não é uma rede neural: é um conjunto de regras
       musicais com sorteio controlado, então a mesma ideia sempre soa igual até você
       pedir outra.
   - O **piano roll** mostra as notas e, embaixo, a tablatura (G D A E) no mesmo eixo de
     tempo. Ferramentas: **Ver** (arrastar a vista), **Sel.** (toque ou laço),
     **Mover** (arraste; a borda direita da nota muda a duração), **Apagar**, **Criar**
     (toque, ou toque e arraste para o tamanho) e **Colar** (depois de **Copiar**).
     ↶ ↷ desfazem e refazem. Tudo encaixa na grade escolhida.
   - Com **uma nota selecionada**: forçar a corda (E/A/D/G, com a casa ao lado), trocar a
     articulação (ghost, slide, ligado, mute, longa) ou **Restaurar voz**.
   - Qualquer edição re-renderiza o áudio na hora, até com o loop tocando. As edições ficam
     guardadas por nota, então mexer no groove depois não as perde.
   - A **lista do baixo** mostra cada nota com corda, casa, tempo e articulação.
10. Na aba **Mix**:
   - Até **4 camadas** de baixo, cada uma com até **5 tomadas**. A camada ativa (bolinha)
     recebe as gravações e aparece no piano roll.
   - A grade **tomada × compasso** escolhe de qual tomada vem cada compasso; tocar em
     **T1/T2…** usa aquela tomada em todos.
   - Volume do baixo e da voz, **M**udo, **S**olo, **cadeado** (trava edição e escolha de
     tomadas) e **Ouvir voz original junto** (segue a tomada escolhida em cada compasso).
11. Na aba **Exportar**:
   - **Baixo com pedais (WAV)**, 44,1 kHz, 16 bits (com dither) ou 24 bits. É o mesmo
     motor, a mesma cadeia e o mesmo estágio final da escuta, renderizados offline: o
     arquivo soa igual ao que você ouve. Entram todas as camadas audíveis (mudo/solo valem).
   - **Voz original (WAV)** da camada ativa, montada com a tomada escolhida em cada
     compasso e alinhada à batida 1, como o baixo: os dois encaixam lado a lado numa DAW.
   - **MIDI (.mid)**: canal 1, uma faixa por camada audível (ou só a ativa), programa GM do
     estilo (dedos, palheta, slap), ghost com velocity baixa e slides como pitch bend
     (faixa ±12 semitons, definida por RPN no início do arquivo).
   - **Projeto (.pison)**: tudo, incluindo o áudio original sem perda. **Abrir projeto**
     importa um .pison como cópia nova.
12. Os projetos ficam salvos no aparelho (aba **Projetos**), com a cadeia de pedais.

## Desenvolvimento

```bash
npm install
npm run dev          # http://localhost:5173 (e na rede local, para testar no celular)
npm test             # vitest (unitários)
npm run e2e          # Playwright com microfone simulado
npm run build        # checagem de tipos + build de produção em dist/
```

Para testar no celular sem fazer deploy, rode `npm run dev` e abra o endereço de rede
mostrado. O microfone exige HTTPS fora de `localhost`; o caminho mais simples é usar a
versão publicada no GitHub Pages.

Os samples reais (opcionais) ficam em `public/samples/jazzbass/`; depois de copiar os
arquivos, rode `npm run samples` para gerar o `manifest.json`.

### Deploy

Cada push na `main` roda os testes (tipos, vitest e Playwright), faz o build e publica no
GitHub Pages. No repositório, em **Settings → Pages → Source**, escolha **GitHub Actions**
(só precisa ser feito uma vez).

## Arquitetura

- **Relógio único:** o `Tone.Transport` controla metrônomo, contagem, loop, prévia e
  gravação. Cada pacote do microfone sai do AudioWorklet marcado com o tempo do relógio de
  áudio, e a batida 0 é calculada no mesmo relógio, mais a latência medida.
- **Notas cruas:** em batidas, com altura fracionária e um contorno de altura a cada ~8 ms
  (usado nos marcos seguintes para detectar slide e ligado). Nada é quantizado na gravação:
  o render recalcula tudo a cada reprodução ou exportação.
- **Detecção:** YIN num Web Worker. O áudio é decimado para ~16 kHz, passa por um
  passa-alta de 45 Hz e, com metrônomo, por notches nas frequências do clique. Depois vem
  a segmentação por voz/silêncio, por mudança estável de altura (legato) e por vale de
  energia (notas repetidas).
- **Detecção com IA (opcional):** o basic-pitch (Spotify, Apache-2.0) roda em
  TensorFlow.js num Web Worker, com o modelo em `public/models/basic-pitch/`. Antes do
  primeiro uso, cada backend passa por um autoteste com voz sintética (duas notas
  conhecidas, ±1 semitom), num worker próprio com limite de tempo: **GPU (WebGL) → CPU →
  YIN**. A saída polifônica vira uma nota por vez (a oitava fantasma some, a nota nova
  corta a anterior) e os bends do modelo viram o contorno usado para slides.
- **Tom:** Krumhansl-Schmuckler. **BPM:** autocorrelação dos ataques mais o ajuste de fase.
- **Render da linha** (`midi/render.ts`), uma função pura recalculada a cada mudança, com
  estas etapas:
  1. correção da afinação geral (média circular dos cents) e ajuste à escala;
  2. oitava automática para a tessitura E1–D#4 (4 cordas, 20 casas);
  3. monofonia, nota mínima e junção de notas;
  4. articulações (ghost, slide, ligado, mute, longa), detectadas pelo contorno e pelo
     tempo real;
  5. quantização com força, swing e humanização determinística;
  6. velocity;
  7. corda e casa por Viterbi (menor salto de mão, casas baixas, slides na mesma corda,
     respeitando posições forçadas).
- **Agendamento:** um `Tone.Part` com posições em ticks. Trocar o BPM mantém tudo no
  lugar e trocar as notas substitui os eventos sem parar o loop.
- **Jazz Bass (Karplus-Strong em AudioWorklet)** (`baixo/karplus-core.ts`), em TypeScript
  puro, usado no worklet, nos testes e no export:
  - laço com atraso fracionário e filtro de perda;
  - escala de 34" (o comprimento vibrante muda com a casa);
  - posição de ataque e captadores do braço e da ponte como filtros-pente, com blend;
  - duas vozes por corda;
  - estilos dedos, slap (polegar/pop com buzz de traste) e palheta, mais o ruído de
    ataque;
  - semente fixa por nota: o export soa igual ao que se ouve;
  - depois do worklet: ressonância do captador, passa-baixa do knob de tone e volume.
- **Pedais** (`pedais/`, um arquivo por pedal):
  - cada pedal fica num slot com caminhos seco e molhado, e o liga/desliga é um crossfade
    de 20 ms;
  - `CadeiaPedais.aplicar(estado)` só aplica o que mudou, então dá para chamar a cada
    movimento de knob; reordenar religa apenas as conexões entre slots;
  - o octaver é um divisor flip-flop em AudioWorklet;
  - a IR do reverb é sintética com semente fixa, e o LFO do chorus segue o Transport, para
    o export soar igual à escuta.
- **Estágio final** (o mesmo na escuta e no export): volume mestre, limitador rápido e um
  saturador de teto que nunca passa de 0,9 (≈ −0,9 dBFS).
- **Render offline** (`audio/offline.ts`): `Tone.Offline` com o mesmo motor, a mesma
  cadeia e o mesmo estágio final. Os eventos de nota vão junto na criação do worklet, sem
  depender de mensagens.

```
src/
├─ audio/   recorder (+worklet), metronomo, sessao, detect (+worker), yin, dsp,
│           latencia (+teste), tom-bpm, player, saida, offline, contexto,
│           basicpitch (+worker, notas), detectar (YIN/IA com fallback)
├─ midi/    render, interprete, afinacao-escala, tessitura, monofonia, articulacoes, quantizacao,
│           velocity, atribuicao-corda, agendador, edicao (desfazer), composicao (tomadas)
├─ baixo/   engine (BassEngine), karplus-core, karplus-worklet, karplus, estilos,
│           sampler, sampler-indice, fabrica (escolha do motor)
├─ export/  wav (16/24 bits), voz (alinhada), midi (pitch bend), projeto (.pison), baixar
├─ pedais/  compressor, overdrive, octaver (+worklet), envelope, chorus, eq, delay,
│           reverb, amp, cadeia, presets, definicoes, dsp-pedais
├─ ui/      telas e componentes (Preact)
├─ store/   Zustand: projeto, ajustes, ui
├─ pwa.ts   service worker (vite-plugin-pwa): offline total
└─ db/      Dexie: projetos + áudio original
tests/
├─ unit/    vitest (YIN ±50 cents, notas ±80 ms, tom, BPM, latência, filtro do clique,
│           afinação/escala, tessitura, monofonia, quantização, articulações, corda/casa,
│           afinação do sintetizador ±15 cents, render sem clipping, determinismo, timbre,
│           definições/presets/ordem da cadeia, curvas de drive, IR, octaver, teto final,
│           edições/desfazer, composição de tomadas por compasso, mudo/solo, WAV 16/24,
│           voz alinhada, MIDI com pitch bend, arquivo de projeto, índice e escolha de
│           samples, basic-pitch → notas, autoteste, reamostragem)
└─ e2e/     Playwright com microfone simulado (tests/fixtures/voz.wav é gerado): gravar,
            baixo, pedais, piano roll, mix, exportar, IA, sampler (samples sintéticos
            servidos pelo teste) e PWA offline
```

## Samples

O app funciona sem samples (sintetizador por modelagem física). Para usar um Jazz Bass
gravado, veja [`public/samples/jazzbass/README.md`](public/samples/jazzbass/README.md):
formato das pastas e nomes, onde conseguir samples livres e `npm run samples`. Com samples
instalados, a aba **Baixo → Motor do instrumento** em **Automático** passa a usá-los, na
escuta e no export.

## Licenças de terceiros

- Modelo do basic-pitch © Spotify AB, Apache-2.0 (`public/models/basic-pitch/LICENSE`).

## IR de cabine

Qualquer WAV de resposta ao impulso de até 2 s serve (o ideal é uma 4x10 de baixo, mono,
de 44,1 ou 48 kHz). Carregue o arquivo pelo pedal **Amp / Cabine**: ele fica guardado no
aparelho. Há IRs gratuitas de cabines de baixo em comunidades de IR. Confira a licença de
cada uma.
