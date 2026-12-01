import type { ComponentPropsWithRef, ElementType, ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { Icono } from "./Icono";

export type VarianteBoton = "principal" | "compra" | "secundario" | "texto";

interface BotonBase {
  /** «principal» negro; «compra» verde con texto negro, una por pantalla; «secundario» con borde; «texto» subrayado. */
  variante?: VarianteBoton;
  /** Ocupa todo el ancho (cl-btn--bloque). */
  bloque?: boolean;
  /** Ícono antes del texto (20 px). */
  icono?: NombreIcono;
  /** Ícono después del texto (20 px). */
  iconoFinal?: NombreIcono;
  /** Parte en Geist Mono después del texto, ya formateada: «$ 160.000». */
  dato?: string;
  /** Muestra el reloj, anuncia «Cargando» y no responde a clics. */
  cargando?: boolean;
  deshabilitado?: boolean;
  /** Texto del botón: empieza por verbo, sin signos de exclamación. */
  children?: ReactNode;
}

export type BotonComoBotonProps = BotonBase &
  Omit<ComponentPropsWithRef<"button">, "disabled"> & { href?: undefined; comoEnlace?: undefined };
export type BotonComoEnlaceProps = BotonBase &
  Omit<ComponentPropsWithRef<"a">, "href"> & {
    /** Con href el botón es un enlace (<a>). */
    href: string;
    /** Componente de enlace (por ejemplo, Link de Next.js). Por defecto <a>. */
    comoEnlace?: ElementType;
  };
export type BotonProps = BotonComoBotonProps | BotonComoEnlaceProps;

const claseVariante: Record<VarianteBoton, string | false> = {
  principal: false,
  compra: "cl-btn--compra",
  secundario: "cl-btn--secundario",
  texto: "cl-btn--texto",
};

/** Botón píldora de 48 px (cl-btn). */
export function Boton(props: BotonProps) {
  const {
    variante = "principal",
    bloque,
    icono,
    iconoFinal,
    dato,
    cargando = false,
    deshabilitado = false,
    className,
    children,
  } = props;
  const clase = cx("cl-btn", claseVariante[variante], bloque && "cl-btn--bloque", className);
  const contenido = (
    <>
      {cargando ? <Icono nombre="reloj" tamano={20} /> : icono && <Icono nombre={icono} tamano={20} />}
      {children}
      {dato && (
        <>
          {" "}
          <span className="cl-btn__dato">{dato}</span>
        </>
      )}
      {iconoFinal && <Icono nombre={iconoFinal} tamano={20} />}
      {cargando && <span className="cl-solo-lector"> (cargando)</span>}
    </>
  );

  if (props.href !== undefined) {
    const {
      variante: _v, bloque: _b, icono: _i, iconoFinal: _f, dato: _d, cargando: _c, deshabilitado: _x,
      className: _k, children: _h, href, comoEnlace, ...resto
    } = props;
    const Enlace = comoEnlace ?? "a";
    const inactivo = deshabilitado || cargando;
    return (
      <Enlace
        className={clase}
        {...resto}
        href={inactivo ? undefined : href}
        aria-disabled={inactivo || undefined}
        aria-busy={cargando || undefined}
        role={inactivo ? "link" : resto.role}
      >
        {contenido}
      </Enlace>
    );
  }

  const {
    variante: _v, bloque: _b, icono: _i, iconoFinal: _f, dato: _d, cargando: _c, deshabilitado: _x,
    className: _k, children: _h, href: _href, comoEnlace: _e, type = "button", onClick, ...resto
  } = props;
  return (
    <button
      type={type}
      className={clase}
      {...resto}
      disabled={deshabilitado}
      aria-disabled={cargando || undefined}
      aria-busy={cargando || undefined}
      onClick={cargando ? undefined : onClick}
    >
      {contenido}
    </button>
  );
}
