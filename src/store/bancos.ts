/** Lista dos timbres do aparelho e o timbre que está tocando agora (e por quê). */
import { create } from 'zustand';
import { listarBancos, type ResumoBanco } from '../db/bancos';
import type { EscolhaTimbre } from '../baixo/timbre';

interface EstadoBancos {
  lista: ResumoBanco[];
  carregado: boolean;
  escolha: EscolhaTimbre | null;
  recarregar: () => Promise<void>;
}

export const useBancos = create<EstadoBancos>((set) => ({
  lista: [],
  carregado: false,
  escolha: null,
  recarregar: async () => {
    try { set({ lista: await listarBancos(), carregado: true }); }
    catch (e) { console.error(e); set({ carregado: true }); }
  },
}));
