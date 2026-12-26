'use client';

/** Tomar una pausa o alargarla: se elige cuánto y rige al confirmar. Nadie la acorta. */
import { useState } from 'react';
import { hastaPausa, type OpcionPausa, type TuControl } from '@clover/datos-compradores';
import { GrupoOpciones, Opcion, useIdioma } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { Modal, avisar } from '../f3/comunes';
import { Nota, SiFalla, useAccion, useTexto } from './piezas';

export function ElegirPausa({ control, alCerrar }: { control: TuControl; alCerrar: () => void }) {
  const repo = useRepositorio();
  const { t } = useIdioma();
  const texto = useTexto();
  const { ocupado, fallo, hacer, olvidarFallo } = useAccion();
  const [elegida, setElegida] = useState<OpcionPausa | null>(null);
  const [enReserva] = useState(control.enReserva > 0);
  // Con la pausa ya puesta cambia el estado: lo que se dice es lo de antes de confirmar.
  const [alarga] = useState(control.estado === 'pausa');
  const [opciones] = useState(() => control.opciones.pausas.filter((p) => !control.pausa || Date.parse(p.hasta) > Date.parse(control.pausa.hasta)));
  const empezar = async () => {
    if (!elegida || !(await hacer(() => repo.tomarPausa(elegida.horas, 'web')))) return;
    avisar(texto(alarga ? 'Alargaste tu pausa' : 'Tu pausa ya empezó'));
    alCerrar();
  };
  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t(alarga ? 'Alarga tu pausa' : 'Toma una pausa')}
      pie={
        <>
          <button type="button" className="cl-btn cl-btn--secundario" onClick={alCerrar}>
            {t('Ahora no')}
          </button>
          {opciones.length > 0 && (
            <button type="button" className="cl-btn" disabled={!elegida || ocupado} onClick={() => void empezar()}>
              {t(alarga ? 'Alargar la pausa' : 'Empezar la pausa')}
            </button>
          )}
        </>
      }
    >
      <p>{texto(alarga ? 'Se cuenta desde hoy. Tus boletos siguen en juego.' : 'No puedes comprar ni ves rifas en venta hasta que termine. Tus boletos siguen en juego.')}</p>
      {opciones.length > 0 ? (
        <GrupoOpciones etiqueta={t('Cuánto tiempo')} className="cw-ctl__opciones">
          {opciones.map((p) => (
            <Opcion
              key={p.horas}
              seleccionada={elegida?.horas === p.horas}
              alElegir={() => {
                olvidarFallo();
                setElegida(p);
              }}
              descripcion={texto(hastaPausa(new Date(), p.hasta))}
            >
              {t(p.nombre)}
            </Opcion>
          ))}
        </GrupoOpciones>
      ) : (
        <Nota>{t('Ya tienes la pausa más larga. Si necesitas más tiempo, está la autoexclusión.')}</Nota>
      )}
      {!alarga && enReserva && <Nota icono="reloj">{t('Tienes una reserva sin pagar. Queda libre.')}</Nota>}
      <Nota icono="candado" menta>
        {t('No se puede acortar, ni pidiéndolo a soporte.')}
      </Nota>
      <SiFalla>{fallo}</SiFalla>
    </Modal>
  );
}
