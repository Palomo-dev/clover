"use client";
import type { ElementType, HTMLAttributes } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { TextoApp } from "../idiomas/Idioma";
import { cx } from "../utilidades/cx";
import { formatearEntero } from "../utilidades/formato";
import { Icono } from "../base/Icono";

export type ClaveCompradores = "descubrir" | "rifas" | "boletos" | "mensajes" | "control" | "perfil";
export type ClaveRifadores = "inicio" | "mis-rifas" | "crear" | "mensajes" | "perfil";
export type ClavePestana = ClaveCompradores | ClaveRifadores;

interface PestanaDef {
  clave: ClavePestana;
  etiqueta: string;
  icono: NombreIcono;
}

export const pestanasCompradores: readonly PestanaDef[] = [
  { clave: "descubrir", etiqueta: "Descubrir", icono: "descubrir" },
  { clave: "rifas", etiqueta: "Rifas", icono: "rifas" },
  { clave: "boletos", etiqueta: "Boletos", icono: "boleto" },
  { clave: "mensajes", etiqueta: "Mensajes", icono: "mensajes" },
  { clave: "perfil", etiqueta: "Perfil", icono: "perfil" },
];

/** Con la autoexclusión activa no hay rifas que mostrar. */
export const pestanasExcluidas: readonly PestanaDef[] = [
  { clave: "boletos", etiqueta: "Boletos", icono: "boleto" },
  { clave: "mensajes", etiqueta: "Mensajes", icono: "mensajes" },
  { clave: "control", etiqueta: "Tu control", icono: "reloj" },
  { clave: "perfil", etiqueta: "Perfil", icono: "perfil" },
];

export const pestanasRifadores: readonly PestanaDef[] = [
  { clave: "inicio", etiqueta: "Inicio", icono: "inicio" },
  { clave: "mis-rifas", etiqueta: "Mis rifas", icono: "tablero" },
  { clave: "crear", etiqueta: "Crear", icono: "mas" },
  { clave: "mensajes", etiqueta: "Mensajes", icono: "mensajes" },
  { clave: "perfil", etiqueta: "Perfil", icono: "perfil" },
];

export interface BarraPestanasProps extends Omit<HTMLAttributes<HTMLElement>, "onChange"> {
  conjunto: "compradores" | "compradores-excluidos" | "rifadores";
  /** Clave de la pestaña activa (aria-current="page"). */
  activa: ClavePestana;
  /** Sin enlaces, cada pestaña es un botón que llama aquí. */
  alCambiar?: (clave: ClavePestana) => void;
  /** Rutas de cada pestaña. Con enlaces, cada pestaña es un <a> (o comoEnlace). */
  enlaces?: Partial<Record<ClavePestana, string>>;
  /** Componente de enlace (por ejemplo, Link de Next.js). Por defecto <a>. */
  comoEnlace?: ElementType;
  /** Cuentas sin leer: { mensajes: 3 }. `null` es «sin dato» y se ve como «—». */
  insignias?: Partial<Record<ClavePestana, number | null>>;
  /** Sobre video: vidrio oscuro y la activa en cápsula blanca (cl-tabbar--negativo). */
  negativo?: boolean;
  /** Pegada abajo de la ventana, para que el contenido pase por detrás del vidrio. Deja aire al final de la página. */
  fija?: boolean;
}

/**
 * Barra de pestañas (cl-tabbar): píldora de vidrio que flota separada 12 de los bordes.
 * La activa va en una cápsula Menta con ícono y texto Pino; «Crear» es un círculo negro.
 */
export function BarraPestanas({
  conjunto,
  activa,
  alCambiar,
  enlaces,
  comoEnlace,
  insignias,
  negativo,
  fija,
  className,
  "aria-label": etiqueta = "Principal",
  ...resto
}: BarraPestanasProps) {
  const lista = conjunto === "compradores" ? pestanasCompradores : conjunto === "compradores-excluidos" ? pestanasExcluidas : pestanasRifadores;
  const Enlace = comoEnlace ?? "a";
  return (
    <nav
      className={cx(
        "cl-tabbar cl-vidrio cl-vidrio--pildora",
        negativo ? "cl-vidrio--oscuro cl-tabbar--negativo" : "cl-vidrio--claro",
        fija && "cl-tabbar--fija",
        className,
      )}
      aria-label={etiqueta}
      {...resto}
    >
      {lista.map((p) => {
        const esCrear = p.clave === "crear";
        const cuenta = insignias?.[p.clave];
        const contenido = (
          <>
            {esCrear ? (
              <span className="cl-icono-caja">
                <Icono nombre={p.icono} />
              </span>
            ) : (
              <Icono nombre={p.icono} />
            )}
            {esCrear ? <span className="cl-solo-lector"><TextoApp>{p.etiqueta}</TextoApp></span> : <TextoApp>{p.etiqueta}</TextoApp>}
            {cuenta === null && (
              <>
                <span className="cl-tabbar__aviso is-sin-dato" aria-hidden="true">
                  —
                </span>
                <span className="cl-solo-lector"> (sin dato)</span>
              </>
            )}
            {!!cuenta && cuenta > 0 && (
              <>
                <span className="cl-tabbar__aviso" aria-hidden="true">
                  {formatearEntero(cuenta)}
                </span>
                <span className="cl-solo-lector"> ({formatearEntero(cuenta)} sin leer)</span>
              </>
            )}
          </>
        );
        const comunes = {
          className: esCrear ? "cl-tabbar__crear" : undefined,
          "data-seccion": p.clave,
          "aria-current": p.clave === activa ? ("page" as const) : undefined,
        };
        const href = enlaces?.[p.clave];
        if (href !== undefined) {
          return (
            <Enlace key={p.clave} href={href} {...comunes} onClick={alCambiar ? () => alCambiar(p.clave) : undefined}>
              {contenido}
            </Enlace>
          );
        }
        return (
          <button key={p.clave} type="button" {...comunes} onClick={() => alCambiar?.(p.clave)}>
            {contenido}
          </button>
        );
      })}
    </nav>
  );
}
