import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Detector } from '../tipos';

export interface Ajustes {
  latenciaSeg: number;
  latenciaMedida: boolean;
  metronomo: boolean;
  volumeMetronomoDb: number;
  contagem: boolean;
  detector: Detector;
  previaNotas: boolean;
  previaVoz: boolean;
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
      previaNotas: true,
      previaVoz: false,
      definir: (p) => set(p),
    }),
    { name: 'pison-ajustes' },
  ),
);
