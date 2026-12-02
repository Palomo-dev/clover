'use client';

/**
 * Aviso de sesión reemplazada (norma de Coljuegos, sesión única: plan A-06). Lo pinta `ProveedorDatos` en
 * todas las pantallas. «Ingresar de nuevo» lleva a `/ingresar?volver=<ruta actual>`; lo que la persona tenía a
 * medias está en `sessionStorage` (reserva, selección de C4, borrador del registro, lo escrito en un chat).
 * Textos nuevos [pendiente de comp/]: el segundo párrafo y «Ahora no».
 */
import { usePathname, useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { olvidarSesionPerdida, useSesionPerdida } from '@/datos/sesion-perdida';
import { Dialogo } from './dialogo';

export const TITULO_SESION_REEMPLAZADA = 'Abriste Clover en otro dispositivo';
const TEXTO_POR_DEFECTO = 'Abriste Clover en otro dispositivo y cerramos esta sesión. Ingresa de nuevo para seguir aquí.';

/** Pantallas que ya son de ingreso: ahí el aviso solo se cierra. */
const ES_INGRESO = /^\/(ingresar|compra\/[^/]+\/ingreso)(\/|$)/;

/** Ruta actual con su consulta, para volver después de ingresar. */
export function rutaParaVolver(pathname: string): string {
  if (typeof window === 'undefined') return pathname;
  return `${window.location.pathname}${window.location.search}` || pathname;
}

export function AvisoSesionPerdida() {
  const perdida = useSesionPerdida();
  const router = useRouter();
  const pathname = usePathname() ?? '/';
  const cerrar = useCallback(() => olvidarSesionPerdida(), []);
  if (!perdida || perdida.motivo !== 'reemplazada') return null;

  const enIngreso = ES_INGRESO.test(pathname);
  const ingresar = () => {
    const volver = rutaParaVolver(pathname);
    olvidarSesionPerdida();
    if (!enIngreso) router.push(`/ingresar?volver=${encodeURIComponent(volver)}`);
  };

  return (
    <Dialogo
      abierto
      alCerrar={cerrar}
      titulo={TITULO_SESION_REEMPLAZADA}
      sinCerrar
      pie={
        <>
          <button type="button" className="cl-btn cl-btn--texto" onClick={cerrar}>
            Ahora no
          </button>
          <button type="button" className="cl-btn cl-btn--principal" onClick={ingresar}>
            Ingresar de nuevo
          </button>
        </>
      }
    >
      <div role="alert" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p className="cl-cuerpo">{perdida.mensaje ?? TEXTO_POR_DEFECTO}</p>
        <p className="cl-cuerpo cl-texto-2">Lo que tenías a medias sigue guardado en esta pestaña: al ingresar, vuelves aquí.</p>
      </div>
    </Dialogo>
  );
}
