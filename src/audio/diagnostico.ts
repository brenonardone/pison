/** Registro de eventos de áudio para o painel de diagnóstico (o que aconteceu no aparelho). */
export interface Registro { t: number; tipo: 'erro' | 'aviso' | 'info'; msg: string }

const MAX = 40;
const lista: Registro[] = [];
const ouvintes = new Set<() => void>();

export function registrar(tipo: Registro['tipo'], msg: string) {
  lista.push({ t: Date.now(), tipo, msg: msg.slice(0, 300) });
  if (lista.length > MAX) lista.shift();
  ouvintes.forEach((o) => o());
}
export const registros = () => lista.slice();
export function ouvirRegistros(o: () => void) { ouvintes.add(o); return () => { ouvintes.delete(o); }; }

let instalado = false;
/** captura erros soltos da página (chamar uma vez) */
export function capturarErros() {
  if (instalado || typeof window === 'undefined') return;
  instalado = true;
  window.addEventListener('error', (e) => registrar('erro', `${e.message} @ ${String(e.filename ?? '').split('/').pop()}:${e.lineno}`));
  window.addEventListener('unhandledrejection', (e) => registrar('erro', `promessa: ${String((e.reason as Error)?.message ?? e.reason)}`));
}
