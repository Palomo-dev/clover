import type { ComponentPropsWithRef, ElementType, ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { TextoApp } from "../idiomas/Idioma";
import { cx } from "../utilidades/cx";
import { Icono } from "./Icono";

export type VarianteBoton = "principal" | "compra" | "secundario" | "suave" | "texto" | "destructivo";

interface BotonBase {
  /**
   * «principal» negro; «compra» Verde Trébol con texto negro, uno por pantalla; «secundario» blanco con borde;
   * «suave» Menta; «texto» subrayado; «destructivo» rojo, siempre con confirmación.
   */
  variante?: VarianteBoton;
  /** Ocupa todo el ancho (cl-btn--bloque). */
  bloque?: boolean;
  /** 56 px de alto: el botón del dock de acción. */
  grande?: boolean;
  /** 40 px de alto y sin sombra: dentro de filas, tablas y tarjetas. */
  compacto?: boolean;
  /** Ícono antes del texto (20 px). */
  icono?: NombreIcono;
  /** Ícono después del texto (20 px). */
  iconoFinal?: NombreIcono;
  /** Cifra después del texto, ya formateada: «$ 160.000». */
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
  suave: "cl-btn--suave",
  texto: "cl-btn--texto",
  destructivo: "cl-btn--destructivo",
};

/** Botón en píldora de 48 px, 56 con `grande` o 40 con `compacto` (cl-btn). */
export function Boton(props: BotonProps) {
  const {
    variante = "principal",
    bloque,
    grande,
    compacto,
    icono,
    iconoFinal,
    dato,
    cargando = false,
    deshabilitado = false,
    className,
    children,
  } = props;
  const clase = cx("cl-btn", claseVariante[variante], bloque && "cl-btn--bloque", grande && "cl-btn--grande", compacto && "cl-btn--compacto", className);
  const contenido = (
    <>
      {cargando ? <Icono nombre="reloj" tamano={20} /> : icono && <Icono nombre={icono} tamano={20} />}
      <TextoApp>{children}</TextoApp>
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
      variante: _v, bloque: _b, grande: _g, compacto: _p, icono: _i, iconoFinal: _f, dato: _d, cargando: _c, deshabilitado: _x,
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
    variante: _v, bloque: _b, grande: _g, compacto: _p, icono: _i, iconoFinal: _f, dato: _d, cargando: _c, deshabilitado: _x,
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
