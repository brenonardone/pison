/**
 * Service worker: offline total depois do 1º acesso e atualização automática.
 * O celular só procura versão nova quando o app é aberto do zero; por isso o app também
 * procura ao voltar do segundo plano e a cada 30 min, e há o botão "Atualizar agora".
 */
import { registerSW } from 'virtual:pwa-register';
import { useUI } from './store/ui';

let registro: ServiceWorkerRegistration | undefined;
let atualizarSW: ((recarregar?: boolean) => Promise<void>) | undefined;

export const VERSAO = __VERSAO__;

export function registrarPWA() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  atualizarSW = registerSW({
    immediate: true,
    onOfflineReady() { useUI.getState().avisar('Pronto para usar offline.'); },
    onNeedRefresh() { useUI.getState().avisar('Versão nova: atualizando…'); },
    onRegisteredSW(_url, r) {
      registro = r;
      if (!r) return;
      setInterval(() => { void r.update().catch(() => {}); }, 30 * 60 * 1000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void r.update().catch(() => {});
      });
    },
    onRegisterError(e) { console.warn('service worker', e); },
  });
}

/**
 * Procura versão nova e recarrega. Se nada mudar, recarrega mesmo assim sem o cache do
 * app (os projetos e timbres no aparelho não são apagados).
 */
export async function atualizarAgora(): Promise<'nova' | 'mesma'> {
  try {
    if (registro) {
      await registro.update();
      const nova = registro.installing ?? registro.waiting;
      if (nova) {
        await new Promise<void>((ok) => {
          if (nova.state === 'installed' || nova.state === 'activated') return ok();
          nova.addEventListener('statechange', () => { if (nova.state === 'installed' || nova.state === 'activated') ok(); });
          setTimeout(ok, 20_000);
        });
        if (atualizarSW) await atualizarSW(true);
        location.reload();
        return 'nova';
      }
    }
  } catch (e) { console.warn('atualização', e); }
  // forçado: tira o service worker e o cache do app (só os arquivos do app, não os dados)
  try {
    for (const r of await navigator.serviceWorker?.getRegistrations?.() ?? []) await r.unregister();
    for (const k of await caches.keys()) if (!k.includes('pison-samples')) await caches.delete(k);
  } catch (e) { console.warn('limpeza do cache', e); }
  location.reload();
  return 'mesma';
}
