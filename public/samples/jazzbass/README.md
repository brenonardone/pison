# Samples de Fender Jazz Bass

> **Tem VSTs de baixo no computador?** O jeito mais fácil não é esta pasta: é o
> **kit de render** dentro do app (aba Baixo → Timbres). Veja a seção
> [Timbres a partir de VST](#timbres-a-partir-de-vst) no fim deste arquivo.

Esta pasta fica **vazia de propósito**. O Pison não distribui samples protegidos por
direitos autorais. Enquanto ela estiver vazia, o app usa o **sintetizador Karplus-Strong**
embutido, então tudo funciona sem samples.

Quando você colocar aqui arquivos que tem direito de usar e criar o `manifest.json`, o
motor `Sampler` passa a ser usado automaticamente (o carregamento chega no marco 6).

## Estrutura esperada

```
public/samples/jazzbass/
├─ manifest.json
├─ E/                  ← corda Mi (E1)
│  ├─ dedos/
│  │  ├─ E1_v1_rr1.wav
│  │  ├─ E1_v1_rr2.wav
│  │  ├─ E1_v2_rr1.wav
│  │  └─ ...
│  ├─ slap/  palheta/  ghost/  mute/  slide/
├─ A/                  ← corda Lá (A1)
├─ D/                  ← corda Ré (D2)
└─ G/                  ← corda Sol (G2)
```

Nome do arquivo: `{NOTA}{OITAVA}_v{camada}_rr{variação}.wav`

| Parte | Significado |
|---|---|
| `NOTA`/`OITAVA` | nota em inglês e oitava científica (`E1`, `F#1`, `A#2`, `G3`…). Use `#`, nunca bemol. |
| `v1…v3` | camada de velocity: `v1` = fraco, `v2` = médio, `v3` = forte |
| `rr1…rr4` | round-robin: gravações diferentes da mesma nota e força, para não soar "metralhadora" |

Articulações (subpastas): `dedos`, `slap` (polegar), `pop` (puxada, opcional), `palheta`,
`ghost` (nota abafada percussiva, sem altura definida: um arquivo por corda basta),
`mute` (palm mute/staccato) e `slide` (opcional: o app também faz slide por pitch shift).

Não precisa gravar todas as notas: a cada **3 semitons** já fica bom, porque o sampler
transpõe os vizinhos. Recomendo, no mínimo, as cordas soltas e as casas 3, 6, 9, 12, 15 e
18 de cada corda, com 2 camadas e 2 round-robins em `dedos`.

## Formato do áudio

- WAV PCM mono, 44,1 kHz ou 48 kHz, 16 ou 24 bits
- Corte o silêncio do início: o ataque deve começar nos primeiros 2 ms
- Deixe a nota soar até o fim (ou até uns 4 s), com fade-out curto
- Normalize **por camada**, não por arquivo (a diferença de volume entre v1 e v3 importa)
- Grave direto da DI, sem compressor, sem EQ e sem efeitos: os pedais do app fazem isso

## manifest.json

```json
{
  "nome": "Meu Jazz Bass 1975",
  "licenca": "CC-BY 4.0 — Fulano de Tal",
  "sampleRate": 48000,
  "afinacao": ["E1", "A1", "D2", "G2"],
  "articulacoes": {
    "dedos": { "camadas": 2, "roundRobin": 2 },
    "slap": { "camadas": 2, "roundRobin": 1 },
    "ghost": { "camadas": 1, "roundRobin": 3 }
  },
  "arquivos": [
    "E/dedos/E1_v1_rr1.wav",
    "E/dedos/E1_v1_rr2.wav"
  ]
}
```

A lista `arquivos` diz ao app exatamente o que baixar; depois do primeiro uso os samples
ficam guardados no aparelho e funcionam offline. Os campos `sampleRate`, `afinacao` e
`articulacoes` são informativos: o app lê corda, articulação, nota, camada e round-robin
do nome de cada arquivo.

Não precisa escrever a lista à mão: coloque os arquivos nas pastas e rode

```bash
npm run samples
```

que gera (ou atualiza) o `manifest.json`, mantendo `nome` e `licenca`, e lista os arquivos
fora do padrão.

## Como o sampler usa os arquivos

- **Corda:** usa a corda escolhida pela atribuição de corda/casa; se ela não tiver
  samples, usa a mais próxima de outra corda.
- **Altura:** escolhe o sample mais próximo e transpõe (playbackRate). `ghost` transpõe
  no máximo ±5 semitons.
- **Força:** a camada `v1…vN` vem do volume cantado; o ganho faz o ajuste fino.
- **Round-robin:** escolhido pelo id da nota (sempre o mesmo para a mesma nota), então o
  WAV exportado é igual ao que você ouve.
- **Estilo:** `dedos`/`slap`/`palheta` conforme o estilo; ghost → `ghost` (ou `mute`),
  mute → `mute`, slide → `slide` (ou o estilo, com o deslize feito por playbackRate).
- **Knobs:** blend vira EQ (braço mais grave, ponte mais médio), tone é o mesmo
  passa-baixa do sintetizador. Os níveis são normalizados pelo pico do pacote.

## Onde conseguir samples livres ou licenciados

Verifique sempre a licença de cada pacote antes de usar, principalmente se você for
publicar o app com os samples dentro.

- **Freesound.org**: procure "jazz bass", "fender bass", "bass DI"; filtre por licença CC0
  ou CC-BY (e dê o crédito, no caso da CC-BY).
- **Pacotes SFZ/SF2 gratuitos**: há baixos elétricos multisample com licença livre nas
  comunidades SFZ (sfzinstruments.github.io), muitas vezes em CC0. Converta para WAV
  com os nomes acima.
- **Bibliotecas comerciais**: muitas permitem uso em produções, mas **não** redistribuição
  dos samples crus. Nesse caso, use só no seu aparelho e não faça commit dos arquivos.
- **Grave o seu**: um Jazz Bass direto numa interface (DI), afinado, cordas novas, uma nota
  por vez. É o caminho com melhor resultado e sem dúvida de licença.

> Dica: se os samples forem só para uso pessoal, adicione `public/samples/jazzbass/*/` ao
> `.gitignore` para não publicá-los por engano no GitHub Pages.


## Timbres a partir de VST

Funciona com qualquer VST ou instrumento virtual de baixo (sampleado ou por modelagem):
o app não lê os arquivos internos do VST (que costumam ser criptografados), ele usa o
**áudio que o VST toca**.

1. No app, aba **Baixo → Timbres → ⇩ Baixar o MIDI do kit** (`pison-kit-render.mid`):
   72 notas, de Mi1 a Dó#4 a cada 3 semitons, 3 forças (velocity 45, 85 e 120) e 2
   variações de cada, uma nota a cada 4 s (cerca de 5 min a 120 BPM).
2. No computador, abra a DAW (Reaper, FL Studio, Ableton, Cubase, Studio One…), crie uma
   trilha com o VST e arraste o MIDI para o compasso 1.
3. No VST, escolha **uma** articulação (dedos, por exemplo) e desligue tudo o que não é o
   baixo cru: amp, cabine, compressor, EQ, reverb e "humanize" de tempo. Se o VST deixa
   escolher o captador, deixe os dois (o knob Blend do app faz o resto).
4. Exporte o áudio da trilha em **WAV** (44,1 ou 48 kHz, 16 ou 24 bits, mono ou estéreo)
   **desde o compasso 1 até o fim**. Não normalize por nota.
5. Passe o WAV para o celular (ou abra o app no navegador do próprio computador).
6. No app: dê um nome ao timbre, escolha a articulação que você exportou e toque em
   **⇧ Importar o WAV do render**. O app acha as 72 notas, corta, confere a afinação e
   avisa se faltou alguma ou se o VST estava transposto.
   Diga também **que baixo é o VST** (Jazz Bass, Precision, Fretless, Ativo ou
   Rickenbacker): os presets de baixistas usam isso para escolher o timbre sozinhos.
7. Repita os passos 3 a 6 para as outras articulações (slap, pop, palheta, mute, ghost)
   **com o mesmo nome**: elas entram no mesmo timbre.

Dicas:

- Se o VST tem keyswitches de articulação, eles **não** estão no MIDI do kit: escolha a
  articulação no painel do VST antes de exportar.
- Muitos VSTs escolhem a corda sozinhos. O app guarda cada nota na corda mais natural
  (Mi até Lá♭1, Lá até Ré♭2, Ré até Sol♭2, Sol daí para cima).
- O timbre fica **só no aparelho** em que você importou (IndexedDB). Ele não vai para o
  GitHub nem para a internet, o que respeita a licença da maioria dos VSTs: usar o som nas
  suas músicas pode; redistribuir os samples, em geral, não. Por isso **não** coloque
  renders de VST comercial nesta pasta, que é publicada no GitHub Pages.
