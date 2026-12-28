'use client';

/** Preguntas frecuentes (`/perfil/cuenta/preguntas`). Las escribe el servidor con los plazos y porcentajes vigentes. */
import Link from 'next/link';
import { Fragment } from 'react';
import { Preguntas } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { Cargando, Esqueleto } from '@/locales';
import { Encabezado, EstadoErrorCarga, Tarjeta } from '@/locales/kit';
import { MarcoCuenta } from './cuenta-marco';

export function PaginaPreguntas() {
  const c = useConsulta((repo) => repo.preguntasFrecuentes(), []);
  return (
    <MarcoCuenta activa="cuenta" titulo="Preguntas frecuentes">
      <Encabezado titulo="Preguntas frecuentes" />
      {c.estado === 'error' ? (
        <EstadoErrorCarga titulo="No pudimos cargar las preguntas" alReintentar={c.recargar} />
      ) : c.estado === 'cargando' ? (
        <Cargando etiqueta="Cargando las preguntas">
          <Esqueleto alto={260} />
        </Cargando>
      ) : (
        <div className="cw-legal">
          {c.datos.map((s) => (
            <Fragment key={s.titulo}>
              <h2>{s.titulo}</h2>
              <Tarjeta className="cw-legal__temas">
                <Preguntas preguntas={s.preguntas} />
              </Tarjeta>
            </Fragment>
          ))}
          <Link className="cl-btn cl-btn--secundario" href="/mensajes/asistente">
            Preguntarle al Asistente
          </Link>
        </div>
      )}
    </MarcoCuenta>
  );
}
