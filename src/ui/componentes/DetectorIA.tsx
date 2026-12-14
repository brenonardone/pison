import { useEffect, useState } from 'preact/hooks';
import { estadoIA, iniciarIA, ouvirIA, type EstadoIA } from '../../audio/detectar';
import { useAjustes } from '../../store/ajustes';
import { Segmentos } from './Knob';
import type { Detector } from '../../tipos';

/** escolha do detector + estado da IA (autoteste, backend usado, falhas) */
export function DetectorIA() {
  const aj = useAjustes();
  const [ia, setIa] = useState<EstadoIA>(estadoIA);
  useEffect(() => ouvirIA(setIa), []);
  const escolher = (d: Detector) => {
    aj.definir({ detector: d });
    if (d === 'basicpitch') void iniciarIA();
  };
  const nomeBackend = (b?: string) => (b === 'webgl' ? 'GPU (WebGL)' : b === 'cpu' ? 'CPU' : b ?? '');
  return (
    <div class="detector" data-testid="detector">
      <span class="rotulo">Detector de notas</span>
      <Segmentos rotulo="detector" valor={aj.detector} aoMudar={escolher}
        opcoes={[{ valor: 'yin', rotulo: 'YIN (rápido)' }, { valor: 'basicpitch', rotulo: 'IA (basic-pitch)' }]} />
      {aj.detector === 'basicpitch' && (
        <p class="dica" data-testid="estado-ia" role="status">
          {ia.estado === 'desligado' && 'A IA carrega na primeira gravação.'}
          {ia.estado === 'carregando' && 'Carregando o modelo e rodando o autoteste…'}
          {ia.estado === 'pronto' && <>IA pronta em <b>{nomeBackend(ia.backend)}</b> (autoteste ok{ia.tentativas?.at(-1)?.ms ? `, ${ia.tentativas.at(-1)!.ms} ms` : ''}).</>}
          {ia.estado === 'falhou' && <>A IA não passou no autoteste neste aparelho; as gravações usam o YIN.</>}
          {ia.tentativas?.filter((t) => t.erro).map((t) => <span key={t.backend} class="erro-ia"><br />{nomeBackend(t.backend)}: {t.erro}</span>)}
        </p>
      )}
      {aj.detector === 'basicpitch' && <p class="dica">Ordem: GPU → CPU → YIN. Mais precisa em voz com vibrato e notas ligadas; mais lenta.</p>}
    </div>
  );
}
