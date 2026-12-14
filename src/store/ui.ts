import { create } from 'zustand';

export type Tela = 'gravar' | 'baixo' | 'linha' | 'mix' | 'exportar' | 'biblioteca';

interface EstadoUI {
  tela: Tela;
  aviso: string | null;
  irPara: (t: Tela) => void;
  avisar: (m: string) => void;
}

let timer: ReturnType<typeof setTimeout> | undefined;

export const useUI = create<EstadoUI>((set) => ({
  tela: 'gravar',
  aviso: null,
  irPara: (tela) => set({ tela }),
  avisar: (aviso) => {
    clearTimeout(timer);
    set({ aviso });
    timer = setTimeout(() => set({ aviso: null }), 3500);
  },
}));
