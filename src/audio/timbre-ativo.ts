/** Liga a escolha de timbre (ajustes + preset + bancos do aparelho) ao player. */
import { player } from './player';
import { definirFonteBanco, esquecerBanco } from '../baixo/sampler';
import { escolherTimbre } from '../baixo/timbre';
import { useBancos } from '../store/bancos';
import { useAjustes } from '../store/ajustes';
import { baixoDe, useProjeto } from '../store/projeto';

let aplicado: { motor: string; banco: string | null } = { motor: '', banco: null };
function aplicarTimbre(forcar = false) {
  const aj = useAjustes.getState();
  const pede = baixoDe(useProjeto.getState().projeto).instrumento;
  const e = escolherTimbre({ motor: aj.motor, banco: aj.banco }, aj.timbreAuto, pede, useBancos.getState().lista);
  if (useBancos.getState().escolha?.motivo !== e.motivo || useBancos.getState().escolha?.banco !== e.banco || useBancos.getState().escolha?.motor !== e.motor) useBancos.setState({ escolha: e });
  if (!forcar && e.motor === aplicado.motor && e.banco === aplicado.banco) return;
  const bancoMudou = forcar || e.banco !== aplicado.banco;
  aplicado = { motor: e.motor, banco: e.banco };
  if (forcar) esquecerBanco();
  definirFonteBanco(e.banco);
  void player.definirMotor(e.motor, bancoMudou);
}
export function iniciarTimbre() {
  aplicarTimbre();
  void useBancos.getState().recarregar();
  useAjustes.subscribe((s, a) => { if (s.motor !== a.motor || s.banco !== a.banco || s.timbreAuto !== a.timbreAuto) aplicarTimbre(); });
  useProjeto.subscribe((s, a) => { if (baixoDe(s.projeto).instrumento !== baixoDe(a.projeto).instrumento) aplicarTimbre(); });
  useBancos.subscribe((s, a) => { if (s.lista !== a.lista) aplicarTimbre(); });
}
/** o conteúdo de um banco mudou (nova articulação importada): recarrega as amostras */
export const recarregarTimbre = () => aplicarTimbre(true);