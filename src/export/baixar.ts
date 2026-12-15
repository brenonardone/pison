/** último arquivo exportado: o botão "Compartilhar" usa ele num toque novo do usuário */
export let ultimoArquivo: File | null = null;

/** salva um arquivo no aparelho (download; no celular vai para Downloads/Arquivos) */
export function baixar(nome: string, dados: ArrayBuffer | Uint8Array, tipo: string) {
  const blob = new Blob([dados as BlobPart], { type: tipo });
  try { ultimoArquivo = new File([blob], nome, { type: tipo }); } catch { ultimoArquivo = null; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nome; a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** o aparelho consegue compartilhar arquivos (WhatsApp, Arquivos, Drive…)? */
export function podeCompartilhar(f: File | null = ultimoArquivo): boolean {
  const n = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (!f || !n.share || !n.canShare) return false;
  try { return n.canShare({ files: [f] }); } catch { return false; }
}

/**
 * Abre a folha de compartilhamento do sistema com o arquivo. No iPhone com o app
 * instalado o download direto costuma não funcionar: este é o caminho que funciona.
 */
export async function compartilhar(f: File | null = ultimoArquivo): Promise<boolean> {
  if (!f || !podeCompartilhar(f)) return false;
  try {
    await navigator.share({ files: [f], title: f.name });
    return true;
  } catch (e) {
    if ((e as Error).name === 'AbortError') return true; // o usuário fechou a folha
    throw e;
  }
}

export const nomeArquivo = (s: string) =>
  (s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'pison');
