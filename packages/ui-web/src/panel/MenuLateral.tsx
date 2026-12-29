"use client";

import { Fragment, useState, type ElementType, type FocusEvent, type HTMLAttributes, type MouseEvent, type ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { Logo } from "../base/Logo";
import { cx } from "../utilidades/cx";
import { iniciales } from "../utilidades/formato";

export interface SeccionMenu {
  clave: string;
  etiqueta: string;
  icono: NombreIcono;
  /** Pendientes de la sección, ya formateados o como número. */
  cuenta?: number | string;
  /** Grupo al que pertenece («Operación», «Dinero»…). El rótulo sale cuando el grupo cambia. */
  grupo?: string;
  /** Ruta real. Sin `href`, el enlace apunta a `#clave` y llama a `alCambiar`. */
  href?: string;
}

export interface UsuarioMenu {
  nombre: string;
  /** Rol o detalle: «Operaciones», «Solo lectura». */
  rol?: string;
  /** Iniciales del avatar; por defecto salen del nombre. */
  iniciales?: string;
}

/** «app» blanco con la activa negra (webs); «panel» Pino con la activa Menta; «autoridad» blanco con la activa Menta. */
export type AparienciaMenu = "app" | "panel" | "autoridad";

export interface MenuLateralProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  secciones: SeccionMenu[];
  /** Clave de la sección actual (aria-current="page"). */
  activa: string;
  alCambiar?: (clave: string) => void;
  /** Por defecto «panel». */
  apariencia?: AparienciaMenu;
  /** Contraído: solo íconos, con el nombre como texto accesible y ayuda al pasar. */
  contraido?: boolean;
  /** Con esta prop aparece el botón de contraer y abrir. */
  alContraer?: (contraido: boolean) => void;
  /** Persona que usa la app, al pie del menú. */
  usuario?: UsuarioMenu;
  /** Con esta prop, al pie aparece el botón de salir. */
  alSalir?: () => void;
  /** Contenido entre el logo y las secciones. Contraído no se muestra. */
  encabezado?: ReactNode;
  /** Nombre accesible de la navegación. */
  etiqueta?: string;
  /** Componente de enlace (por ejemplo, Link de Next.js) para las secciones con `href`. */
  comoEnlace?: ElementType;
}

const MARCA: Record<AparienciaMenu, string | null> = { app: null, panel: "Panel", autoridad: "Autoridad" };

/** Menú lateral (cl-menu-lateral): firma, secciones agrupadas con su cuenta y la persona al pie. Se contrae a 72 px. */
export function MenuLateral({
  secciones,
  activa,
  alCambiar,
  apariencia = "panel",
  contraido = false,
  alContraer,
  usuario,
  alSalir,
  encabezado,
  etiqueta = "Menú",
  comoEnlace,
  className,
  ...resto
}: MenuLateralProps) {
  const elegir = (s: SeccionMenu) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (!alCambiar) return;
    if (!s.href) e.preventDefault();
    alCambiar(s.clave);
  };
  const oscuro = apariencia === "panel";
  // Contraído, el nombre sale en una burbuja al pasar o al llegar con el teclado.
  const [burbuja, setBurbuja] = useState<{ texto: string; top: number; left: number } | null>(null);
  const asomar = (e: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>) => {
    const en = (e.target as HTMLElement).closest<HTMLElement>("[data-nombre]");
    if (!en) return setBurbuja(null);
    const r = en.getBoundingClientRect();
    setBurbuja({ texto: en.dataset.nombre ?? "", top: r.top + r.height / 2, left: r.right + 8 });
  };
  const ocultar = () => setBurbuja(null);
  const botonContraer = alContraer && (
    <button
      type="button"
      className="cl-menu-lateral__boton"
      aria-label={contraido ? "Abrir menú" : "Contraer menú"}
      data-nombre="Abrir menú"
      aria-expanded={!contraido}
      onClick={() => alContraer(!contraido)}
    >
      <Icono nombre="menu" tamano={20} />
    </button>
  );

  return (
    <nav
      aria-label={etiqueta}
      className={cx("cl-menu-lateral", `cl-menu-lateral--${apariencia}`, contraido && "is-contraido", className)}
      {...(contraido ? { onMouseOver: asomar, onMouseLeave: ocultar, onFocus: asomar, onBlur: ocultar } : {})}
      {...resto}
    >
      <div className="cl-menu-lateral__firma">
        <Logo
          className="cl-menu-lateral__logo"
          variante={
            contraido
              ? oscuro
                ? "simbolo_negativo_sinfondo"
                : "simbolo_positivo_sinfondo"
              : oscuro
                ? "horizontal_negativo_sinfondo"
                : "horizontal_positivo_sinfondo"
          }
          alto={contraido ? 40 : 44}
        />
        {!contraido && MARCA[apariencia] && <span className="cl-etiqueta cl-etiqueta--exito">{MARCA[apariencia]}</span>}
        {botonContraer}
      </div>
      {!contraido && encabezado}
      <div className="cl-menu-lateral__secciones">
        {secciones.map((s, i) => {
          const nuevoGrupo = s.grupo && s.grupo !== secciones[i - 1]?.grupo;
          const actual = s.clave === activa;
          const Enlace = s.href && comoEnlace ? comoEnlace : "a";
          const cuenta = s.cuenta !== undefined && s.cuenta !== 0 && s.cuenta !== "";
          return (
            <Fragment key={s.clave}>
              {nuevoGrupo && <span className="cl-menu-lateral__grupo">{contraido ? <span className="cl-solo-lector">{s.grupo}</span> : s.grupo}</span>}
              <Enlace
                href={s.href ?? `#${s.clave}`}
                aria-current={actual ? "page" : undefined}
                data-nombre={cuenta ? `${s.etiqueta} · ${s.cuenta} pendientes` : s.etiqueta}
                onClick={elegir(s)}
              >
                <Icono nombre={s.icono} tamano={20} />
                <span className={contraido ? "cl-solo-lector" : "cl-menu-lateral__nombre"}>{s.etiqueta}</span>
                {cuenta && (
                  <>
                    {" "}
                    <span className="cl-menu-lateral__cuenta">
                      <span aria-hidden="true">{contraido ? "" : s.cuenta}</span>
                      <span className="cl-solo-lector">{`${s.cuenta} pendientes`}</span>
                    </span>
                  </>
                )}
              </Enlace>
            </Fragment>
          );
        })}
      </div>
      {(usuario || alSalir) && (
        <div className="cl-menu-lateral__usuario">
          {usuario && (
            <>
              <span className="cl-avatar cl-avatar--s" aria-hidden="true">
                {usuario.iniciales ?? iniciales(usuario.nombre)}
              </span>
              <div className={contraido ? "cl-solo-lector" : "cl-menu-lateral__persona"}>
                <p className="cl-menu-lateral__quien">{usuario.nombre}</p>
                {usuario.rol && <p className="cl-menu-lateral__rol">{usuario.rol}</p>}
              </div>
            </>
          )}
          {alSalir && (
            <button type="button" className="cl-menu-lateral__boton" aria-label="Salir" data-nombre="Salir" onClick={alSalir}>
              <Icono nombre="salir" tamano={20} />
            </button>
          )}
        </div>
      )}
      {contraido && burbuja && (
        <div className="cl-menu-lateral__burbuja" aria-hidden="true" style={{ top: burbuja.top, left: burbuja.left }}>
          {burbuja.texto}
        </div>
      )}
    </nav>
  );
}
