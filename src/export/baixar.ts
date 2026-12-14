/** salva um arquivo no aparelho (download; no celular vai para Downloads/Arquivos) */
export function baixar(nome: string, dados: ArrayBuffer | Uint8Array, tipo: string) {
  const url = URL.createObjectURL(new Blob([dados as BlobPart], { type: tipo }));
  const a = document.createElement('a');
  a.href = url; a.download = nome; a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export const nomeArquivo = (s: string) =>
  (s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'pison');
