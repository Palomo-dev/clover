"use client";

import { useState, type ElementType, type FocusEvent, type HTMLAttributes, type MouseEvent, type ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { Logo } from "../base/Logo";
import { useIdioma } from "../idiomas/Idioma";
import { cx } from "../utilidades/cx";
import { formatearEntero } from "../utilidades/formato";

export interface SeccionSitio {
  clave: string;
  etiqueta: string;
  icono: NombreIcono;
  /** Un dibujo propio en lugar de `icono` (el mundo de «Español · Colombia»): un <svg> de 24. Solo lo usa MenuSitio. */
  dibujo?: ReactNode;
  href: string;
  /** Sin leer: { mensajes: 3 }. Con 0 no se ve; `null` es «sin dato» y se ve como «—». */
  insignia?: number | null;
  /** Abre algo en la misma página (el diálogo Crear): la sección se dibuja como botón y `href` no se usa. */
  alPresionar?: () => void;
  /** Solo en la barra de tableta: la acción de crear, en cuadro Trébol y sin nombre a la vista. */
  accion?: boolean;
}

export interface MenuSitioProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  secciones: readonly SeccionSitio[];
  /** Debajo de la línea, más pequeñas: «Verificar un boleto», «Ayuda». */
  secundarias?: readonly SeccionSitio[];
  /** Clave de la sección actual (aria-current="page"). */
  activa?: string | null;
  /** A dónde lleva la firma y cómo se llama: { href: "/rifas", etiqueta: "Clover, ir a Rifas" }. */
  inicio: { href: string; etiqueta: string };
  /** Entre la firma y las secciones: el botón «Crear» de rifadores. Quien lo pasa lo dibuja según `contraido`. */
  encabezado?: ReactNode;
  /** Fondo negro con la activa en Trébol: solo sobre video (Descubrir). */
  oscuro?: boolean;
  /** 80 px: solo íconos, con el nombre como texto accesible y en una burbuja al pasar. */
  contraido?: boolean;
  /** Con esta prop aparece «Contraer menú» al pie. */
  alContraer?: (contraido: boolean) => void;
  /** Nombre accesible de la navegación. */
  etiqueta?: string;
  /** Componente de enlace (por ejemplo, Link de Next.js). Por defecto <a>. */
  comoEnlace?: ElementType;
}

/** El número y su lectura: «2» a la vista, «2 sin leer» para el lector de pantalla. */
function Insignia({ cuenta, clase }: { cuenta: number | null | undefined; clase: string }) {
  if (cuenta === null) {
    return (
      <>
        <span className={`${clase} is-sin-dato`} aria-hidden="true">
          —
        </span>
        {" "}
        <span className="cl-solo-lector">(sin dato)</span>
      </>
    );
  }
  if (!cuenta || cuenta < 1) return null;
  return (
    <>
      <span className={clase} aria-hidden="true">
        {formatearEntero(cuenta)}
      </span>
      {" "}
      <span className="cl-solo-lector">({formatearEntero(cuenta)} sin leer)</span>
    </>
  );
}

interface DestinoProps extends Omit<HTMLAttributes<HTMLElement>, "onClick"> {
  seccion: SeccionSitio;
  enlace: ElementType;
  alElegir?: () => void;
}

/** Un enlace o, si la sección abre algo en la misma página, un botón. */
function Destino({ seccion, enlace: Enlace, alElegir, children, ...resto }: DestinoProps) {
  if (seccion.alPresionar) {
    return (
      <button
        type="button"
        aria-haspopup="dialog"
        {...resto}
        onClick={() => {
          alElegir?.();
          seccion.alPresionar?.();
        }}
      >
        {children}
      </button>
    );
  }
  return (
    <Enlace href={seccion.href} {...resto} onClick={alElegir}>
      {children}
    </Enlace>
  );
}

/**
 * Menú lateral de las webs públicas (cl-menu-sitio): 240 px, o 80 contraído; va pegado mientras la página baja.
 * El del panel es MenuLateral.
 */
export function MenuSitio({
  secciones,
  secundarias = [],
  activa,
  inicio,
  encabezado,
  oscuro = false,
  contraido = false,
  alContraer,
  etiqueta = "Principal",
  comoEnlace,
  className,
  ...resto
}: MenuSitioProps) {
  const Enlace = comoEnlace ?? "a";
  const { t } = useIdioma();
  const [burbuja, setBurbuja] = useState<{ texto: string; top: number; left: number } | null>(null);
  const asomar = (e: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>) => {
    const en = (e.target as HTMLElement).closest<HTMLElement>("[data-nombre]");
    if (!en) return setBurbuja(null);
    const r = en.getBoundingClientRect();
    setBurbuja({ texto: en.dataset.nombre ?? "", top: r.top + r.height / 2, left: r.right + 8 });
  };
  const ocultar = () => setBurbuja(null);

  const fila = (s: SeccionSitio, secundaria: boolean) => (
    <Destino
      key={s.clave}
      seccion={s}
      enlace={Enlace}
      className={cx("cl-menu-sitio__fila", secundaria && "cl-menu-sitio__fila--menor")}
      aria-current={s.clave === activa ? "page" : undefined}
      data-seccion={s.clave}
      data-nombre={s.etiqueta}
      alElegir={ocultar}
    >
      {s.dibujo ?? <Icono nombre={s.icono} tamano={secundaria ? 20 : 24} />}
      <span className={contraido ? "cl-solo-lector" : "cl-menu-sitio__nombre"}>{s.etiqueta}</span>
      <Insignia cuenta={s.insignia} clase="cl-menu-sitio__insignia" />
    </Destino>
  );
  const marca = oscuro ? "negativo_sinfondo" : "positivo_sinfondo";

  return (
    <nav
      aria-label={etiqueta}
      className={cx("cl-menu-sitio", oscuro && "cl-menu-sitio--oscuro cl-negativo", contraido && "is-contraido", className)}
      {...(contraido ? { onMouseOver: asomar, onMouseLeave: ocultar, onFocus: asomar, onBlur: ocultar } : {})}
      {...resto}
    >
      <div className="cl-menu-sitio__columna">
        <Enlace className="cl-menu-sitio__firma" href={inicio.href} aria-label={inicio.etiqueta}>
          <Logo variante={contraido ? `simbolo_${marca}` : `horizontal_${marca}`} alto={contraido ? 40 : 48} alt="" />
        </Enlace>
        {encabezado}
        {secciones.map((s) => fila(s, false))}
        {secundarias.length > 0 && <div className="cl-menu-sitio__linea" />}
        {secundarias.map((s) => fila(s, true))}
        {alContraer && (
          <button
            type="button"
            className="cl-menu-sitio__fila cl-menu-sitio__fila--menor cl-menu-sitio__contraer"
            aria-expanded={!contraido}
            data-nombre={t("Abrir menú")}
            onClick={() => {
              ocultar();
              alContraer(!contraido);
            }}
          >
            <Icono nombre="menu" tamano={20} />
            <span className={contraido ? "cl-solo-lector" : "cl-menu-sitio__nombre"}>{t(contraido ? "Abrir menú" : "Contraer menú")}</span>
          </button>
        )}
      </div>
      {contraido && burbuja && (
        <div className="cl-menu-sitio__burbuja" aria-hidden="true" style={{ top: burbuja.top, left: burbuja.left }}>
          {burbuja.texto}
        </div>
      )}
    </nav>
  );
}

export interface BarraSitioProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  secciones: readonly SeccionSitio[];
  activa?: string | null;
  /** Vidrio oscuro con la activa en Trébol: solo sobre video. */
  oscuro?: boolean;
  /** Ícono sobre el nombre: cuando son más de cinco secciones. */
  apilada?: boolean;
  etiqueta?: string;
  comoEnlace?: ElementType;
}

/** Las mismas secciones en tableta (cl-barra-sitio): barra de vidrio que flota abajo, con el nombre junto al ícono. */
export function BarraSitio({ secciones, activa, oscuro = false, apilada = false, etiqueta = "Principal", comoEnlace, className, ...resto }: BarraSitioProps) {
  const Enlace = comoEnlace ?? "a";
  return (
    <nav
      aria-label={etiqueta}
      className={cx(
        "cl-barra-sitio cl-vidrio cl-vidrio--pildora",
        oscuro ? "cl-vidrio--oscuro cl-barra-sitio--oscura" : "cl-vidrio--claro",
        apilada && "cl-barra-sitio--apilada",
        className,
      )}
      {...resto}
    >
      {secciones.map((s) => (
        <Destino
          key={s.clave}
          seccion={s}
          enlace={Enlace}
          className={s.accion ? "cl-barra-sitio__accion" : undefined}
          aria-current={s.clave === activa ? "page" : undefined}
          data-seccion={s.clave}
        >
          <Icono nombre={s.icono} />
          <span className={s.accion ? "cl-solo-lector" : undefined}>{s.etiqueta}</span>
          <Insignia cuenta={s.insignia} clase="cl-barra-sitio__insignia" />
        </Destino>
      ))}
    </nav>
  );
}
