import { render } from 'preact';
import { App } from './app';
import { registrarPWA } from './pwa';
import { salvarPendente, useProjeto } from './store/projeto';
import { player } from './audio/player';
import './styles.css';

render(<App />, document.getElementById('app')!);
void useProjeto.getState().retomar();
// o celular pode fechar o app a qualquer momento em segundo plano: salva já
addEventListener('pagehide', () => { void salvarPendente(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void salvarPendente();
  else if (player.tocando) void player.retomarAudio();
});
registrarPWA();
