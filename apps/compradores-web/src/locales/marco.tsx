'use client';

/**
 * Marcos de página: cada pantalla elige el suyo.
 * - `Marco`: menú lateral y barra superior (escritorio), cabecera y barra flotante (tableta), cabecera y pestañas
 *   (celular), y pie opcional. En celular, como en la app: la firma con avisos y perfil va solo en Rifas; Descubrir, la
 *   rifa, Boletos y Mensajes empiezan arriba del todo, y las páginas internas llevan atrás y título.
 * - `useSalirCompra`: diálogo «¿Salir de la compra?» (el marco de la compra, sin menú, vive en locales/f1/compra).
 * El diálogo de reportar (C29) se monta aquí: se abre con `?reportar=<objeto>:<id>` desde cualquier pantalla.
 * `avisarAlLlegar(texto)` deja un Aviso (información) para la próxima página («Tu cuenta fue eliminada.», C16).
 */
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Reserva } from '@clover/datos-compradores';
import { useIdioma } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { DialogoReportar } from './f3/reportar';
import { BarraPestanas, BarraTableta, CabeceraCelular, InvitacionApp, MenuLado, NavSuperior, Pie, useNoLeidos, type Pestana } from './navegacion';
import { Icono } from './basicos';
import { AvisoFlotante } from './kit/flotantes';
import { Dialogo } from './dialogo';

export function Marco({
  activa,
  children,
  pie,
  invitacion,
  celular,
  sinPestanas,
  oscuro = false,
  menuAngosto = false,
  atrasEncima,
}: {
  activa: Pestana;
  children: ReactNode;
  /** Pie web (páginas públicas y de consulta). */
  pie?: boolean;
  /** Invitación a la app en celular (solo C2, C3 y C15). */
  invitacion?: boolean;
  /** Encabezado de celular: título y atrás para pantallas internas; acciones extra. */
  celular?: { titulo?: string; atras?: string | (() => void); acciones?: ReactNode };
  /** Oculta la barra flotante de tableta y celular (conversación abierta, o una página con `BarraAccion`). */
  sinPestanas?: boolean;
  /** Página negra con la navegación en negativo: solo Descubrir. */
  oscuro?: boolean;
  /** La página pide el ancho: el menú arranca contraído si la persona no lo ha dejado abierto (elegir números). */
  menuAngosto?: boolean;
  /** En celular, el botón de volver va sobre la foto. Si llegó por un enlace, vuelve a esta ruta. */
  atrasEncima?: string;
}) {
  const noLeidos = useNoLeidos();
  const router = useRouter();
  const { t } = useIdioma();
  const sinCabeza = !celular && (Boolean(atrasEncima) || activa === 'descubrir' || activa === 'boletos' || activa === 'mensajes');
  return (
    <div className={`cw-raiz cw-sitio${sinPestanas ? '' : ' cw-con-pestanas'}${oscuro ? ' cw-sitio--oscuro' : ''}${sinCabeza ? ' cw-sin-cabeza' : ''}${atrasEncima ? ' cw-con-foto' : ''}`}>
      <MenuLado activa={activa} noLeidos={noLeidos} oscuro={oscuro} angosto={menuAngosto} />
      <div className="cw-sitio__cuerpo">
        <div className="cw-cabeza-fija">
          <NavSuperior oscuro={oscuro} />
          {!sinCabeza && <CabeceraCelular titulo={celular?.titulo} atras={celular?.atras} acciones={celular?.acciones} />}
          {invitacion && <InvitacionApp />}
        </div>
        <main id="contenido">
          {atrasEncima && (
            <button
              type="button"
              className="cl-btn-icono cl-vidrio cl-vidrio--oscuro cw-atras-encima cw-solo-celular"
              aria-label={t('Atrás')}
              onClick={() => (window.history.length > 1 ? router.back() : router.push(atrasEncima))}
            >
              <Icono nombre="atras" />
            </button>
          )}
          {children}
        </main>
        {pie && <Pie />}
      </div>
      {!sinPestanas && (
        <>
          <BarraTableta activa={activa} noLeidos={noLeidos} oscuro={oscuro} />
          <BarraPestanas activa={activa} noLeidos={noLeidos} oscuro={oscuro} />
        </>
      )}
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
  return <AvisoFlotante texto={texto} icono="info" duracion={0} />;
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
          <button type="button" className="cl-btn cl-btn--secundario" onClick={salir}>
            Salir
          </button>
          <button type="button" className="cl-btn" onClick={() => setAbierto(false)}>
            Seguir comprando
          </button>
        </>
      }
    >
      <p>Tus números se liberan y otras personas podrán elegirlos.</p>
    </Dialogo>
  );
  return { abrir: () => setAbierto(true), dialogo };
}
