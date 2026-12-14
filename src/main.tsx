import { render } from 'preact';
import { App } from './app';
import { registrarPWA } from './pwa';
import './styles.css';

render(<App />, document.getElementById('app')!);
registrarPWA();
