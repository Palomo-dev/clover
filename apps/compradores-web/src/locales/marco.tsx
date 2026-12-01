'use client';

/**
 * Marcos de página: cada pantalla elige el suyo.
 * - `Marco`: navegación completa (escritorio) + encabezado web y pestañas (celular) + pie opcional.
 * - `useSalirCompra`: diálogo «¿Salir de la compra?» (la navegación de compra vive en locales/f1).
 * El diálogo de reportar (C29) se monta aquí: se abre con `?reportar=<objeto>:<id>` desde cualquier pantalla.
 * `avisarAlLlegar(texto)` deja un Aviso (información) para la próxima página («Tu cuenta fue eliminada.», C16).
 */
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Reserva } from '@clover/datos-compradores';
import { ensayo, useRepositorio } from '@/datos/proveedor';
import { DialogoReportar } from './f3/reportar';
import { BandaEnsayo, Icono } from './basicos';
import { BarraPestanas, CabeceraCelular, NavSuperior, Pie, InvitacionApp, type Pestana } from './navegacion';
import { Dialogo } from './dialogo';

export function Marco({
  activa,
  children,
  pie,
  invitacion,
  celular,
  sinPestanas,
}: {
  activa: Pestana;
  children: ReactNode;
  /** Pie web (páginas públicas y de consulta). */
  pie?: boolean;
  /** Invitación a la app en celular (solo C2, C3 y C15). */
  invitacion?: boolean;
  /** Encabezado de celular: título y atrás para pantallas internas; acciones extra. */
  celular?: { titulo?: string; atras?: string | (() => void); acciones?: ReactNode };
  /** Oculta la barra de pestañas del celular (conversación abierta, compra). */
  sinPestanas?: boolean;
}) {
  return (
    <div className={`cw-raiz${sinPestanas ? '' : ' cw-con-pestanas'}`}>
      <div className="cw-cabeza-fija">
        {ensayo && <BandaEnsayo />}
        <NavSuperior activa={activa} />
        <CabeceraCelular titulo={celular?.titulo} atras={celular?.atras} acciones={celular?.acciones} />
        {invitacion && <InvitacionApp />}
      </div>
      <main id="contenido">{children}</main>
      {pie && <Pie />}
      {!sinPestanas && <BarraPestanas activa={activa} />}
      <DialogoReportar />
      <AvisoAlLlegar />
    </div>
  );
}

const CLAVE_AVISO = 'clover-aviso-al-llegar';

/** Deja un aviso para la página a la que se va a llegar (se muestra una vez y se va solo). */
export function avisarAlLlegar(texto: string): void {
  try {
    window.sessionStorage.setItem(CLAVE_AVISO, texto);
  } catch {
    /* sin almacenamiento: no hay aviso */
  }
}

function AvisoAlLlegar() {
  const [texto, setTexto] = useState<string | null>(null);
  useEffect(() => {
    let fin: number | undefined;
    // Se lee después de hidratar, para que el HTML del servidor coincida.
    const leer = window.setTimeout(() => {
      let v: string | null = null;
      try {
        v = window.sessionStorage.getItem(CLAVE_AVISO);
        window.sessionStorage.removeItem(CLAVE_AVISO);
      } catch {
        /* sin almacenamiento */
      }
      if (!v) return;
      setTexto(v);
      fin = window.setTimeout(() => setTexto(null), 6000);
    }, 0);
    return () => {
      window.clearTimeout(leer);
      if (fin) window.clearTimeout(fin);
    };
  }, []);
  if (!texto) return null;
  return (
    <div className="cw-f1-flotante">
      <div className="cl-aviso" role="status">
        <Icono nombre="info" />
        <span>{texto}</span>
      </div>
    </div>
  );
}

/** Diálogo «¿Salir de la compra?» (texto solo web, base.md §9). */
export function useSalirCompra(reserva: Reserva | undefined) {
  const repo = useRepositorio();
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const salir = useCallback(async () => {
    if (reserva) {
      try {
        await repo.liberarReserva(reserva.id);
      } catch {
        /* la reserva ya no existe: se sale igual */
      }
      router.push(`/rifas/${reserva.rifaId}`);
    } else router.push('/rifas');
  }, [repo, reserva, router]);
  const dialogo = (
    <Dialogo
      abierto={abierto}
      alCerrar={() => setAbierto(false)}
      titulo="¿Salir de la compra?"
      pie={
        <>
          <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setAbierto(false)}>
            Seguir comprando
          </button>
          <button type="button" className="cl-btn cl-btn--principal" onClick={salir}>
            Salir
          </button>
        </>
      }
    >
      <p>Tus números se liberan y otras personas podrán elegirlos.</p>
    </Dialogo>
  );
  return { abrir: () => setAbierto(true), dialogo };
}
