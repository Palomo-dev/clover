import { Fragment, type HTMLAttributes, type MouseEvent, type ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { Logo } from "../base/Logo";
import { cx } from "../utilidades/cx";
import { iniciales } from "../utilidades/formato";

export interface SeccionMenu {
  clave: string;
  etiqueta: string;
  icono: NombreIcono;
  /** Pendientes de la cola, ya formateados o como número. */
  cuenta?: number | string;
  /** Grupo al que pertenece («Operación», «Dinero»…). El rótulo sale cuando el grupo cambia. */
  grupo?: string;
  /** Ruta real. Sin `href`, el enlace apunta a `#clave` y llama a `alCambiar`. */
  href?: string;
}

export interface UsuarioMenu {
  nombre: string;
  /** Rol o detalle: «Revisora de rifas», «Fiscalización · solo lectura». */
  rol?: string;
  /** Iniciales del avatar; por defecto salen del nombre. */
  iniciales?: string;
}

export interface MenuLateralProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  secciones: SeccionMenu[];
  /** Clave de la sección actual (aria-current="page"). */
  activa: string;
  alCambiar?: (clave: string) => void;
  /** Persona que usa el panel, al pie del menú. */
  usuario?: UsuarioMenu;
  /** Contenido entre el logo y las secciones, por ejemplo `<SoloLectura />` para la autoridad. */
  encabezado?: ReactNode;
  /** Nombre accesible de la navegación. */
  etiqueta?: string;
  /** Filas de 36 px y grupos más juntos (menú completo de operaciones, como en A2–A11). Por defecto, con más de 12 secciones. */
  denso?: boolean;
}

/** Menú lateral del panel (cl-menu-lateral): logo, secciones agrupadas con su cuenta y usuario. */
export function MenuLateral({
  secciones,
  activa,
  alCambiar,
  usuario,
  encabezado,
  etiqueta = "Panel",
  denso,
  className,
  ...resto
}: MenuLateralProps) {
  const elegir = (s: SeccionMenu) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (!alCambiar) return;
    if (!s.href) e.preventDefault();
    alCambiar(s.clave);
  };

  return (
    <nav aria-label={etiqueta} className={cx("cl-menu-lateral", (denso ?? secciones.length > 12) && "cl-menu-lateral--denso", className)} {...resto}>
      <Logo className="cl-menu-lateral__logo" alto={30} />
      {encabezado}
      {secciones.map((s, i) => {
        const nuevoGrupo = s.grupo && s.grupo !== secciones[i - 1]?.grupo;
        const actual = s.clave === activa;
        return (
          <Fragment key={s.clave}>
            {nuevoGrupo && <span className="cl-menu-lateral__grupo cl-rotulo">{s.grupo}</span>}
            <a href={s.href ?? `#${s.clave}`} aria-current={actual ? "page" : undefined} onClick={elegir(s)}>
              <Icono nombre={s.icono} tamano={20} />
              {s.etiqueta}
              {s.cuenta !== undefined && " "}
              {s.cuenta !== undefined && (
                <span className="cl-menu-lateral__cuenta">
                  <span aria-hidden="true">{s.cuenta}</span>
                  <span className="cl-solo-lector">{`${s.cuenta} pendientes`}</span>
                </span>
              )}
            </a>
          </Fragment>
        );
      })}
      {usuario && (
        <div className="cl-menu-lateral__usuario">
          <span className="cl-avatar cl-avatar--s" aria-hidden="true">
            {usuario.iniciales ?? iniciales(usuario.nombre)}
          </span>
          <div className="cl-menu-lateral__persona">
            <p className="cl-cuerpo-fuerte">{usuario.nombre}</p>
            {usuario.rol && <p className="cl-pie cl-texto-2">{usuario.rol}</p>}
          </div>
        </div>
      )}
    </nav>
  );
}
