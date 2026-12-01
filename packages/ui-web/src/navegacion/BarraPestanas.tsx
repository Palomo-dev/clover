"use client";
import type { ElementType, HTMLAttributes } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { formatearEntero } from "../utilidades/formato";
import { Icono } from "../base/Icono";

export type ClaveCompradores = "descubrir" | "rifas" | "boletos" | "mensajes" | "perfil";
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

export const pestanasRifadores: readonly PestanaDef[] = [
  { clave: "inicio", etiqueta: "Inicio", icono: "inicio" },
  { clave: "mis-rifas", etiqueta: "Mis rifas", icono: "mis-rifas" },
  { clave: "crear", etiqueta: "Crear", icono: "mas" },
  { clave: "mensajes", etiqueta: "Mensajes", icono: "mensajes" },
  { clave: "perfil", etiqueta: "Perfil", icono: "perfil" },
];

export interface BarraPestanasProps extends Omit<HTMLAttributes<HTMLElement>, "onChange"> {
  conjunto: "compradores" | "rifadores";
  /** Clave de la pestaña activa (aria-current="page"). */
  activa: ClavePestana;
  /** Sin enlaces, cada pestaña es un botón que llama aquí. */
  alCambiar?: (clave: ClavePestana) => void;
  /** Rutas de cada pestaña. Con enlaces, cada pestaña es un <a> (o comoEnlace). */
  enlaces?: Partial<Record<ClavePestana, string>>;
  /** Componente de enlace (por ejemplo, Link de Next.js). Por defecto <a>. */
  comoEnlace?: ElementType;
  /** Cuentas sin leer: { mensajes: 3 }. */
  insignias?: Partial<Record<ClavePestana, number>>;
  /** Sobre video (cl-tabbar--negativo). */
  negativo?: boolean;
}

/** Barra inferior de cinco pestañas (cl-tabbar). La activa va en negro, nunca en verde. */
export function BarraPestanas({
  conjunto,
  activa,
  alCambiar,
  enlaces,
  comoEnlace,
  insignias,
  negativo,
  className,
  "aria-label": etiqueta = "Principal",
  ...resto
}: BarraPestanasProps) {
  const lista = conjunto === "compradores" ? pestanasCompradores : pestanasRifadores;
  const Enlace = comoEnlace ?? "a";
  return (
    <nav className={cx("cl-tabbar", negativo && "cl-tabbar--negativo", className)} aria-label={etiqueta} {...resto}>
      {lista.map((p) => {
        const esCrear = p.clave === "crear";
        const cuenta = insignias?.[p.clave];
        const contenido = (
          <>
            {esCrear ? (
              <span className="cl-icono-caja">
                <Icono nombre={p.icono} tamano={20} />
              </span>
            ) : (
              <Icono nombre={p.icono} />
            )}
            {p.etiqueta}
            {cuenta !== undefined && cuenta > 0 && (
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
