'use client';

/** Láminas 02 y 21: lo que se revisa antes de salir. En computador se elige además con qué se transmite. */
import { useState } from 'react';
import { formatearCantidad } from '@clover/datos-rifadores';
import { Icono, Qr } from '@clover/ui-web';
import { Dialogo } from '@/locales/kit';
import type { Internet } from './sala';
import { FilaAparato, FilaVivo, Renglon } from './piezas';
import type { FotoTransmision, Transmision } from './transmision';

const INTERNET: Record<Internet, { celular: string; computador: string }> = {
  midiendo: { celular: 'Lo estamos midiendo', computador: 'Lo estamos midiendo' },
  bueno: { celular: 'Rápido. Mejor si usas wifi', computador: 'Rápido y estable' },
  regular: { celular: 'Regular. Acércate al wifi', computador: 'Regular. El video puede verse borroso' },
  malo: { celular: 'Lento. El video se puede cortar', computador: 'Lento. El video se puede cortar' },
};

function comoTeVemos(foto: FotoTransmision, oido: boolean | null): string {
  if (!foto.video) return 'Tu cámara está apagada';
  if (!foto.micro) return 'Te vemos. Tu micrófono está apagado';
  if (oido === null) return 'Te vemos bien';
  return oido ? 'Te vemos y te oímos bien' : 'Te vemos. Di algo para saber si te oímos';
}

export function Revision({
  foto,
  t,
  oido,
  tactil,
  seguidores,
  avisar,
  alAvisar,
  ruta,
}: {
  foto: FotoTransmision;
  t: Transmision;
  /** `null`: este navegador no deja medir la voz. */
  oido: boolean | null;
  tactil: boolean;
  seguidores: number;
  avisar: boolean;
  alAvisar: (si: boolean) => void;
  ruta: string;
}) {
  const [codigo, setCodigo] = useState(false);
  const lista = foto.camara === 'lista';
  const bien = lista && foto.video && foto.micro && oido !== false;
  const internet = INTERNET[foto.internet];
  const conRed = foto.sala === 'abierta';
  const filas = (
    <>
      <Renglon className="rv-solo-celular" marca={bien ? 'bien' : 'espera'} titulo="Cámara y micrófono" apoyo={lista ? comoTeVemos(foto, oido) : 'Los estamos prendiendo'} />
      <Renglon
        marca={conRed && foto.internet === 'bueno' ? 'bien' : conRed && foto.internet !== 'midiendo' ? 'negra' : 'espera'}
        icono={foto.internet === 'bueno' ? 'check' : 'alerta'}
        titulo="Internet"
        apoyo={foto.sala === 'caida' ? 'Se fue. Estamos intentando volver' : tactil ? internet.celular : internet.computador}
      />
      {seguidores > 0 ? (
        <Renglon marca="negra" icono="notificaciones" titulo={seguidores === 1 ? 'Avisar a tu seguidor' : `Avisar a tus ${formatearCantidad(seguidores)} seguidores`} apoyo={tactil ? 'Les llega un aviso al celular' : 'Les llega al celular'}>
          <input type="checkbox" role="switch" className="cl-interruptor" aria-label="Avisar a tus seguidores" checked={avisar} aria-checked={avisar} onChange={(e) => alAvisar(e.target.checked)} />
        </Renglon>
      ) : null}
    </>
  );
  return (
    <>
      {tactil ? null : (
        <section className="rv-tarjeta">
          <h2>Con qué transmites</h2>
          <ul>
            <FilaAparato tipo="video" aparatos={foto.aparatos.video} usando={foto.usando.video} alElegir={(id) => t.elegir('video', id)} />
            <FilaAparato tipo="audio" aparatos={foto.aparatos.audio} usando={foto.usando.audio} alElegir={(id) => t.elegir('audio', id)} />
            <FilaVivo icono="celular" titulo="Usar mi celular" apoyo="Escaneas un código y sigues allá" alElegir={() => setCodigo(true)} final={<Icono nombre="adelante" tamano={20} />} />
          </ul>
        </section>
      )}
      <ul className="rv-tarjeta rv-listo">{filas}</ul>
      <Dialogo abierto={codigo} alCerrar={() => setCodigo(false)} titulo="Sigue desde tu celular" ancho={440}>
        <p>Escanéalo con la cámara de tu celular y entra con tu misma cuenta. Cuando prendas la cámara allá, se apaga la de aquí.</p>
        {codigo ? <Qr className="rv-qr" valor={`${window.location.origin}${ruta}`} etiqueta="Código para seguir en tu celular" /> : null}
      </Dialogo>
    </>
  );
}
