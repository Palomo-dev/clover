'use client';

/** R22 · Mensajes: bandeja completa, ninguna conversación abierta. */
import Link from 'next/link';
import { MarcoEscritorio } from '@/locales/marcos';
import { Icono } from '@/locales/icono';
import { useVariante } from '@/locales/variante';
import { Bandeja, useDatosBandeja } from './bandeja';
import { CentroVacio, ContextoVacio } from './comun';
import { DialogoNavegador, TarjetaNotificaciones, useNotificaciones } from './notificaciones';

export function AccionRespuestasAutomaticas() {
  return (
    <Link className="cl-btn cl-btn--secundario" href="/respuestas-automaticas">
      <Icono nombre="ajustes" tamano={20} />
      Respuestas automáticas
    </Link>
  );
}

export function PantallaMensajes() {
  const variante = useVariante();
  const forzar = variante === 'notificaciones' ? 'previa' : variante === 'notificaciones-negado' ? 'negado' : undefined;
  const n = useNotificaciones(forzar);
  const datos = useDatosBandeja();
  const vacia = variante === 'vacio' || (datos.estado === 'listo' && datos.datos.conversaciones.length === 0);

  return (
    <MarcoEscritorio activo="mensajes" migas="Mensajes" titulo="Mensajes" acciones={<AccionRespuestasAutomaticas />} sinContenido>
      <div className="w-chat">
        <Bandeja vacia={vacia} notificaciones={vacia ? null : <TarjetaNotificaciones paso={n.paso} pedir={n.pedir} ahoraNo={n.ahoraNo} />} />
        {vacia ? (
          <CentroVacio icono="mensajes" titulo="Aún no tienes mensajes" texto="Cuando un comprador te escriba o pregunte por tu rifa, lo verás aquí.">
            <Link className="cl-btn cl-btn--secundario" href="/rifas">
              Ver mis rifas
            </Link>
          </CentroVacio>
        ) : (
          <CentroVacio icono="mensajes" titulo="Elige una conversación" texto="Abre un chat, un canal o un grupo de la lista." />
        )}
        <ContextoVacio />
      </div>
      {n.dibujo ? <DialogoNavegador alPermitir={n.pedir} alBloquear={n.negar} /> : null}
    </MarcoEscritorio>
  );
}
