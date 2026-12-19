import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Detector } from '../tipos';
import type { PreferenciaMotor } from '../baixo/fabrica';
import { pareceCelular } from '../audio/realce';

export interface Ajustes {
  latenciaSeg: number;
  latenciaMedida: boolean;
  metronomo: boolean;
  volumeMetronomoDb: number;
  contagem: boolean;
  detector: Detector;
  /** motor do baixo: auto = samples se houver */
  motor: PreferenciaMotor;
  /** banco de timbres em uso: '' = samples da pasta do app; senão, id de um banco do aparelho */
  banco: string;
  /** o preset escolhe o timbre do tipo de baixo que ele pede (se houver um) */
  timbreAuto: boolean;
  ouvirVoz: boolean;
  /** realça os graves para o alto-falante do celular (só na escuta) */
  realce: boolean;
  /** motor de reserva (nós nativos) no lugar do sintetizador por modelagem física */
  motorSeguro: boolean;
  loop: boolean;
  definir: (p: Partial<Omit<Ajustes, 'definir'>>) => void;
}

export const useAjustes = create<Ajustes>()(
  persist(
    (set) => ({
      latenciaSeg: 0.08,
      latenciaMedida: false,
      metronomo: true,
      volumeMetronomoDb: -8,
      contagem: true,
      detector: 'yin',
      motor: 'auto',
      banco: '',
      timbreAuto: true,
      ouvirVoz: false,
      realce: pareceCelular(),
      motorSeguro: false,
      loop: true,
      definir: (p) => set(p),
    }),
    { name: 'pison-ajustes' },
  ),
);
