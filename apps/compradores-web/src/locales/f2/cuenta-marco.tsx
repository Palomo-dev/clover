'use client';

/**
 * C16 · lo que comparten las páginas de cuenta (`/perfil/cuenta/*`): el marco con el submenú de ajustes, las filas de
 * las listas y los datos de la cuenta. Estilos en `src/estilos/cuenta.css`.
 */
import { EnlaceDocumento } from '@/datos/documentos';
import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import type { BoletoConRifa, Cuenta, Reclamo, ReclamoCuenta } from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Etiqueta } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { Cargando, Esqueleto, Icono, Marco, Pagina } from '@/locales';
import { EstadoErrorCarga } from '@/locales/kit';
import { IconoEntrada, useEntradasAjustes } from '../cuenta2026/entradas';
import { Cuadro } from './comunes';
import { useRequiereSesion } from './piezas';

/* ------------------------------------------------------------------------- */
/* Marco                                                                     */
/* ------------------------------------------------------------------------- */

type EntradaCuenta = 'cuenta' | 'reclamos';

export function MarcoCuenta({
  activa,
  titulo,
  atras = '/perfil/cuenta',
  sinSubmenu,
  children,
}: {
  activa: EntradaCuenta;
  /** Título de la cabecera en celular. */
  titulo: string;
  atras?: string;
  /** El detalle de un reclamo y los estados de página completa van sin submenú. */
  sinSubmenu?: boolean;
  children: ReactNode;
}) {
  const entradas = useEntradasAjustes();
  const menu = useRef<HTMLElement>(null);
  // En celular el submenú se desplaza de lado: la entrada activa queda a la vista.
  useEffect(() => {
    const nav = menu.current;
    const enlace = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && enlace) nav.scrollLeft = enlace.offsetLeft - (nav.clientWidth - enlace.offsetWidth) / 2;
  }, [activa]);
  return (
    <Marco activa="perfil" pie celular={{ titulo, atras }}>
      {sinSubmenu ? (
        children
      ) : (
        <Pagina>
          <div className="cw-ajustes">
            <nav ref={menu} className="cw-ajustes__menu" aria-label="Ajustes de perfil">
              {entradas.map((e) => (
                <Link key={e.id} href={e.href} aria-current={e.id === activa ? 'page' : undefined}>
                  <IconoEntrada nombre={e.icono} />
                  {e.texto}
                </Link>
              ))}
            </nav>
            <div className="cw-ajustes__contenido">{children}</div>
          </div>
        </Pagina>
      )}
    </Marco>
  );
}

/* ------------------------------------------------------------------------- */
/* Datos                                                                     */
/* ------------------------------------------------------------------------- */

export interface DatosDeCuenta {
  cuenta: Cuenta;
  boletos: BoletoConRifa[];
  /** Reclamos de premio de los boletos ganadores. */
  premios: Reclamo[];
}

export function useDatosCuenta() {
  const conSesion = useRequiereSesion();
  return useConsulta<DatosDeCuenta>(
    async (repo) => {
      const [cuenta, boletos] = await Promise.all([repo.cuenta(), repo.boletos()]);
      const premios = await Promise.all(
        boletos.filter((b) => b.boleto.estado === 'ganador').map((b) => repo.reclamo(b.boleto.id).catch(() => null)),
      );
      return { cuenta, boletos, premios: premios.filter((r): r is Reclamo => r !== null) };
    },
    [],
    { activa: conSesion },
  );
}

type ConsultaCuenta = ReturnType<typeof useDatosCuenta>;

/** Espera o error de la cuenta; con los datos, pinta `children`. */
export function ConCuenta({ consulta, children }: { consulta: ConsultaCuenta; children: (d: DatosDeCuenta) => ReactNode }) {
  if (consulta.estado === 'listo') return <>{children(consulta.datos)}</>;
  if (consulta.estado === 'error') return <EstadoErrorCarga nivel={2} titulo="No pudimos cargar tu cuenta" alReintentar={consulta.recargar} />;
  return (
    <Cargando etiqueta="Cargando tu cuenta">
      <div className="cw-cuenta__columnas">
        <Esqueleto alto={420} className="cw-cuenta__espera" />
        <Esqueleto alto={420} className="cw-cuenta__espera" />
      </div>
    </Cargando>
  );
}

/* ------------------------------------------------------------------------- */
/* Listas                                                                    */
/* ------------------------------------------------------------------------- */

export function SeccionCuenta({ titulo, id, nota, children }: { titulo: string; id?: string; nota?: ReactNode; children: ReactNode }) {
  return (
    <section className="cw-cuenta__seccion" aria-label={titulo} {...(id ? { id } : {})}>
      <h2>{titulo}</h2>
      {children}
      {nota && <p className="cw-apoyo">{nota}</p>}
    </section>
  );
}

/** Fila con ícono, dos líneas y algo a la derecha. Con `href` o `alPulsar`, toda la fila responde. */
export function FilaAjuste({
  icono,
  titulo,
  detalle,
  final,
  href,
  externo,
  documento,
  alPulsar,
  nombre,
  id,
}: {
  icono: NombreIcono;
  titulo: ReactNode;
  detalle?: ReactNode;
  /** Lo de la derecha. Por defecto, una flecha en las filas que llevan a otra parte. */
  final?: ReactNode;
  href?: string;
  /** Abre en otra pestaña (documentos). */
  externo?: boolean;
  /** Ruta del documento en la API; `href` es el de ejemplo. */
  documento?: string;
  alPulsar?: () => void;
  /** Nombre accesible, si el texto no basta. */
  nombre?: string;
  id?: string;
}) {
  const dentro = (
    <>
      <Cuadro icono={icono} />
      <span className="cw-ajuste__texto">
        <b>{titulo}</b>
        {detalle && <small>{detalle}</small>}
      </span>
      {final ?? (href || alPulsar ? <Icono nombre="adelante" tam={20} /> : null)}
    </>
  );
  const comunes = { className: 'cw-ajuste', ...(id ? { id } : {}), ...(nombre ? { 'aria-label': nombre } : {}) };
  if (href && documento)
    return (
      <EnlaceDocumento {...comunes} ejemplo={href} api={documento}>
        {dentro}
      </EnlaceDocumento>
    );
  if (href && externo)
    return (
      <a {...comunes} href={href} target="_blank" rel="noopener noreferrer">
        {dentro}
      </a>
    );
  if (href)
    return (
      <Link {...comunes} href={href}>
        {dentro}
      </Link>
    );
  if (alPulsar)
    return (
      <button type="button" {...comunes} onClick={alPulsar}>
        {dentro}
      </button>
    );
  return <div {...comunes}>{dentro}</div>;
}

export function EtiquetaReclamo({ estado }: { estado: ReclamoCuenta['estado'] }) {
  if (estado === 'cerrado') return <Etiqueta tono="exito">Resuelto</Etiqueta>;
  return <Etiqueta tono="activa">{estado === 'respondido' ? 'Respondido' : 'En revisión'}</Etiqueta>;
}
