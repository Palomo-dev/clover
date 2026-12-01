'use client';

/** Centro de Mensajes sin conversación abierta (C24 y fondo de C27). */
import Link from 'next/link';
import { useDemo } from '@/datos/consulta';
import { Icono } from '@/locales';

export function CentroVacio() {
  const demo = useDemo();
  return (
    <div className="cw-vacio-centro">
      <div className="cw-f3-vacio">
        <span className="cl-icono-caja cl-icono-caja--l">
          <Icono nombre="mensajes" />
        </span>
        {demo === 'vacio' ? (
          <>
            <h2 className="cl-h3">Todavía no tienes conversaciones</h2>
            <p className="cl-cuerpo cl-texto-2">
              Aquí verás tus chats con rifadores y compradores, tus grupos y los canales de las rifas en las que compres.
            </p>
            <Link className="cl-btn cl-btn--secundario" href="/mensajes/nuevo-grupo" style={{ marginTop: 12 }}>
              Crear un grupo
            </Link>
          </>
        ) : (
          <>
            <h2 className="cl-h3">Elige una conversación</h2>
            <p className="cl-cuerpo cl-texto-2">Tus chats con rifadores, compradores, grupos y canales aparecen aquí.</p>
          </>
        )}
      </div>
    </div>
  );
}
