'use client';

/** Lo que ofrece el Asistente cuando alguien le cuenta que no puede parar: una pausa ya mismo y con quién hablar. */
import Link from 'next/link';
import { useState } from 'react';
import { enDias, fechaCorta, type TuControl } from '@clover/datos-compradores';
import { useControl } from '@/datos/control';
import { useRepositorio } from '@/datos/proveedor';
import { RUTA, SiFalla, TarjetaLinea, useAccion, useTexto } from './piezas';

const SEMANA = 168;

export function AyudaDelAsistente({ linea, vieja }: { linea: string; /** De otro día: la pausa se toma desde «Tu control». */ vieja?: boolean }) {
  const repo = useRepositorio();
  const { control } = useControl();
  const t = useTexto();
  const { ocupado, fallo, hacer } = useAccion();
  const [quedo, setQuedo] = useState<TuControl | null>(null);
  const [enUnaSemana] = useState(() => enDias(new Date(), SEMANA / 24));
  const pausa = quedo?.pausa ?? control?.pausa;
  const excluida = control?.estado === 'autoexclusion';
  return (
    <div className="cw-ctl-ia">
      {!excluida && !vieja && control && (
        <div className="cw-tarjeta">
          <h3>{t(pausa ? 'Estás en pausa' : 'Pausa de 7 días')}</h3>
          <p className="cw-apoyo">{t(`No puedes comprar hasta el ${fechaCorta(pausa?.hasta ?? enUnaSemana)}`)}</p>
          {pausa ? (
            <Link className="cl-btn cl-btn--secundario cl-btn--bloque" href={RUTA}>
              {t('Ver mi pausa')}
            </Link>
          ) : (
            <button type="button" className="cl-btn cl-btn--bloque" disabled={ocupado} onClick={() => void hacer(() => repo.tomarPausa(SEMANA, 'asistente')).then((c) => c && setQuedo(c))}>
              {t('Empezar la pausa')}
            </button>
          )}
          <SiFalla>{fallo}</SiFalla>
        </div>
      )}
      <TarjetaLinea numero={linea} detalle={linea === '106' ? 'Hay alguien ahora mismo. Es gratis.' : 'Es gratis y en reserva.'} />
      {!excluida && (
        <Link className="cl-enlace" href={`${RUTA}/autoexclusion`}>
          {t('Prefiero la autoexclusión')}
        </Link>
      )}
    </div>
  );
}
