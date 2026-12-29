'use client';

/**
 * Aviso de sesión única (Coljuegos 2025, A-06, RQ-107): la persona abrió Clover en otro equipo y la API
 * cerró esta sesión. No se puede seguir sin ingresar de nuevo: el diálogo no se cierra con Escape ni con el velo.
 */
import { useState } from 'react';
import { Boton } from '@clover/ui-web';
import { useSesionReemplazada, useSesionVencida } from '@/datos/sesion';
import { Dialogo } from './kit/dialogo';

const nada = () => {};

/** La sesión venció: se dice y se lleva a ingresar. La entrada es una carga completa, así queda todo en limpio. */
export function AvisoSesionVencida() {
  if (!useSesionVencida()) return null;
  return (
    <Dialogo
      abierto
      sinCerrar
      alCerrar={nada}
      titulo="Ingresa de nuevo"
      pie={
        <Boton variante="compra" onClick={() => window.location.assign('/registro?paso=ingresar')}>
          Ingresar
        </Boton>
      }
    >
      <p role="alert">Tu sesión se cerró. Lo que ya guardaste sigue ahí.</p>
    </Dialogo>
  );
}

export function AvisoSesionReemplazada() {
  const mensaje = useSesionReemplazada();
  const [noFui, setNoFui] = useState(false);
  if (!mensaje) return null;
  return (
    <Dialogo
      abierto
      sinCerrar
      alCerrar={nada}
      titulo={noFui ? 'Recupera tu cuenta' : 'Abriste Clover en otro equipo'}
      pie={
        <>
          {noFui ? null : (
            <Boton variante="secundario" onClick={() => setNoFui(true)}>
              No fui yo
            </Boton>
          )}
          <Boton variante="compra" href="/bienvenida">
            Ingresar de nuevo
          </Boton>
        </>
      }
    >
      {noFui ? (
        <p role="alert">Ingresa de nuevo: eso cierra la otra sesión. Después escríbenos desde Ayuda para revisar qué pasó.</p>
      ) : (
        <>
          {/* El título ya dice lo mismo que el mensaje de siempre; si la API manda otro, se muestra. */}
          {mensaje.startsWith('Abriste Clover en otro') ? null : <p>{mensaje}</p>}
          <p role="alert">Por seguridad, tu cuenta solo puede estar abierta en un equipo a la vez.</p>
        </>
      )}
    </Dialogo>
  );
}
