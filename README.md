# Pison

**Simulador de Fender Jazz Bass por solfejo.** Você canta a linha, e o Pison a transforma
numa linha de baixo tocada, que passa por pedais e sai em WAV. Roda 100% no navegador do
celular, sem servidor, e salva tudo no aparelho.

App: **https://brenonardone.github.io/pison/**

## Status dos marcos

| Marco | Conteúdo | Status |
|---|---|---|
| 1 | Captura + YIN + MIDI cru, teste de latência, tom e BPM, biblioteca | ✅ |
| 2 | Sintetizador de baixo Karplus-Strong tocando a linha (quantização, tessitura, articulações, corda/casa) | ⏳ |
| 3 | Pedais (cadeia ordenável) e presets | ⏳ |
| 4 | Piano roll + tablatura, Mix com tomadas | ⏳ |
| 5 | Exportação WAV (16/24 bits) / MIDI / projeto | ⏳ |
| 6 | Sampler real, basic-pitch (IA), PWA offline, deploy final | ⏳ |

## Como usar (marco 1)

1. Abra o app no celular e toque em **Ativar microfone** (permita o acesso).
2. Opcional: abra **Precisão e latência** e toque em **Testar latência**, sem fone, com o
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
   `compasso:tempo`, duração em batidas e força. Em **▶ Ouvir** você escuta as notas
   detectadas e/ou a voz original, ambas sincronizadas pelo `Tone.Transport`.
7. Os projetos ficam salvos no aparelho (aba **Projetos**).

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
- **Tom:** Krumhansl-Schmuckler. **BPM:** autocorrelação dos ataques mais o ajuste de fase.

```
src/
├─ audio/   recorder (+worklet), metronomo, sessao, detect (+worker), yin, dsp,
│           latencia (+teste), tom-bpm, previa, contexto
├─ midi/    render, quantização, atribuição de corda (marco 2)
├─ baixo/   BassEngine, Karplus-Strong, sampler, estilos (marcos 2 e 6)
├─ pedais/  um arquivo por pedal + cadeia (marco 3)
├─ ui/      telas e componentes (Preact)
├─ store/   Zustand: projeto, ajustes, ui
└─ db/      Dexie: projetos + áudio original
tests/
├─ unit/    vitest (YIN ±50 cents, notas ±80 ms, tom, BPM, latência, filtro do clique)
└─ e2e/     Playwright com microfone simulado (tests/fixtures/voz.wav é gerado)
```

## Samples

Veja [`public/samples/jazzbass/README.md`](public/samples/jazzbass/README.md).
