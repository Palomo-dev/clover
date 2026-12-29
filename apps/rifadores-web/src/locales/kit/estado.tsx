'use client';

/**
 * Estado centrado: vacío, error, sin conexión o éxito, para toda una página o una zona.
 *
 *   <EstadoCentrado icono="rifas" titulo="Aún no tienes rifas" texto="Crea la primera. Te acompañamos paso a paso."
 *     acciones={<Boton variante="compra" href="/crear/premio" comoEnlace={Link}>Crear rifa</Boton>} />
 *   <EstadoCentrado tono="error" titulo="No pudimos cargar esto" … />
 */
import { useSyncExternalStore, type ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Icono, TextoApp } from '@clover/ui-web';

/** menta: vacío o éxito · blanco: error (el error no es rojo) · amarillo: sin conexión o algo por resolver. */
export type TonoEstado = 'vacio' | 'exito' | 'error' | 'aviso';

export function EstadoCentrado({
  tono = 'vacio',
  icono,
  titulo,
  texto,
  acciones,
  nivel = 1,
  children,
}: {
  tono?: TonoEstado;
  icono?: NombreIcono;
  titulo: ReactNode;
  texto?: ReactNode;
  /** La principal primero. */
  acciones?: ReactNode;
  /** 1 si es lo único de la página; 2 si la página ya tiene su h1. */
  nivel?: 1 | 2;
  children?: ReactNode;
}) {
  const Titulo = nivel === 1 ? 'h1' : 'h2';
  const deTono: NombreIcono = tono === 'exito' ? 'check' : tono === 'error' ? 'alerta' : tono === 'aviso' ? 'sin-red' : 'buscar';
  return (
    <div className={`rw-estado rw-estado--${tono}`} role={tono === 'error' || tono === 'aviso' ? 'alert' : undefined}>
      <span className="rw-estado__icono">
        <Icono nombre={icono ?? deTono} tamano={32} />
      </span>
      <Titulo className="rw-estado__titulo"><TextoApp>{titulo}</TextoApp></Titulo>
      {texto && <p className="rw-estado__texto"><TextoApp>{texto}</TextoApp></p>}
      {children}
      {acciones && <div className="rw-estado__acciones">{acciones}</div>}
    </div>
  );
}

/** Error al cargar, con el texto de siempre. `alReintentar` vuelve a pedir los datos. */
export function EstadoErrorCarga({ alReintentar, nivel = 1, titulo = 'No pudimos cargar esto' }: { alReintentar: () => void; nivel?: 1 | 2; titulo?: string }) {
  return (
    <EstadoCentrado
      tono="error"
      nivel={nivel}
      titulo={titulo}
      texto="El problema es nuestro. Prueba otra vez en un momento."
      acciones={
        <button type="button" className="cl-btn" onClick={alReintentar}>
          Reintentar
        </button>
      }
    />
  );
}

const suscribirRed = (avisar: () => void) => {
  window.addEventListener('online', avisar);
  window.addEventListener('offline', avisar);
  return () => {
    window.removeEventListener('online', avisar);
    window.removeEventListener('offline', avisar);
  };
};

/** Verdadero cuando el navegador se quedó sin internet. */
export function useSinRed(): boolean {
  return useSyncExternalStore(suscribirRed, () => !window.navigator.onLine, () => false);
}
