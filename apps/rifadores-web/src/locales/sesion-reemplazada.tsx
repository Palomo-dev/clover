'use client';

/**
 * Aviso de sesión única (Coljuegos 2025, A-06, RQ-107): la persona abrió Clover en otro dispositivo y la API
 * cerró esta sesión. No se puede seguir sin ingresar de nuevo; el diálogo no se cierra con Escape.
 */
import { useSesionReemplazada } from '@/datos/sesion';
import { Dialogo } from './dialogo';
import { Icono } from './icono';

export function AvisoSesionReemplazada() {
  const mensaje = useSesionReemplazada();
  if (!mensaje) return null;
  return (
    <Dialogo etiqueta="Abriste Clover en otro dispositivo">
      <span className="cl-icono-caja">
        <Icono nombre="candado" />
      </span>
      <h2 className="cl-h3">Abriste Clover en otro dispositivo</h2>
      <p className="cl-cuerpo" role="alert">
        {mensaje}
      </p>
      <p className="cl-pie cl-texto-2">Por seguridad, solo puedes tener una sesión abierta a la vez.</p>
      <div className="cl-grupo-botones">
        <a className="cl-btn" href="/bienvenida">
          Ingresar de nuevo
        </a>
      </div>
    </Dialogo>
  );
}
