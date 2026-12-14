/** service worker: offline total depois do 1º acesso, atualização automática */
import { registerSW } from 'virtual:pwa-register';
import { useUI } from './store/ui';

export function registrarPWA() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  registerSW({
    immediate: true,
    onOfflineReady() { useUI.getState().avisar('Pronto para usar offline.'); },
    onRegisterError(e) { console.warn('service worker', e); },
  });
}
