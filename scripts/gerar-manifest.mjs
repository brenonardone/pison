#!/usr/bin/env node
/**
 * Gera public/samples/jazzbass/manifest.json a partir dos arquivos da pasta.
 * Mantém "nome" e "licenca" de um manifest existente. Uso: npm run samples
 */
import { readdir, readFile, writeFile, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

const pasta = new URL('../public/samples/jazzbass/', import.meta.url).pathname;
const padrao = /^[EADG]\/(dedos|slap|pop|palheta|ghost|mute|slide)\/[A-G]#?-?\d_v\d+_rr\d+\.(wav|flac|ogg|mp3|m4a)$/i;

async function listar(dir) {
  const r = [];
  for (const e of await readdir(dir)) {
    const c = join(dir, e);
    if ((await stat(c)).isDirectory()) r.push(...(await listar(c)));
    else r.push(relative(pasta, c).split(sep).join('/'));
  }
  return r;
}

const todos = (await listar(pasta)).filter((a) => !a.endsWith('.md') && a !== 'manifest.json');
const arquivos = todos.filter((a) => padrao.test(a)).sort();
const fora = todos.filter((a) => !padrao.test(a));
let antigo = {};
try { antigo = JSON.parse(await readFile(join(pasta, 'manifest.json'), 'utf8')); } catch { /* novo */ }
const man = { nome: antigo.nome ?? 'Meu Jazz Bass', licenca: antigo.licenca ?? '', arquivos };
await writeFile(join(pasta, 'manifest.json'), JSON.stringify(man, null, 2) + '\n');
console.log(`manifest.json: ${arquivos.length} samples.`);
if (fora.length) console.log(`Fora do padrão (ignorados):\n  ${fora.join('\n  ')}`);
