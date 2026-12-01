/**
 * Piezas compartidas por las pantallas del grupo «Dinero y control» (A7–A12).
 * Componentes de servidor sin estado; el marcado sigue diseno/panel/fuente/A07…A12.
 */
import type { ReactNode } from "react";
import type { ClavePersona, Persona } from "@/datos/tipos/comun";
import type { DatoEtiquetado } from "@/datos/tipos/dinero";
import { pesos } from "@/locales/formato";

/** Nombre de una persona del equipo («Camila Ríos»); fiscal.01 es «Usuario de la autoridad». */
export function nombrePersona(clave: ClavePersona | undefined, equipo: Persona[]): string {
  if (!clave) return "";
  if (clave === "fiscal.01") return "Usuario de la autoridad";
  return equipo.find((p) => p.clave === clave)?.nombre ?? clave;
}

/** Monto con signo explícito: «+ $ 150.000», «− $ 320.000», «$ 0». */
export function pesosConSigno(valor: number): string {
  if (valor === 0) return pesos(0);
  return `${valor > 0 ? "+" : "−"} ${pesos(Math.abs(valor))}`;
}

export interface LineaDesglose {
  concepto: ReactNode;
  /** Texto gris al lado del concepto: «1.000 × $ 25.000», «8 % de lo vendido». */
  nota?: ReactNode;
  monto: number;
  /** «resta» pinta «− $ …»; «total» va en 600 con regla negra arriba. */
  tipo?: "suma" | "resta" | "total";
  /** Etiqueta junto al concepto («Conciliado»). */
  etiqueta?: ReactNode;
}

/**
 * Desglose contable (marcado de fuente/A07.html): `cl-resumen px-g2-desglose`, la nota
 * en `<small>` Mono debajo del concepto, montos a la derecha en Mono, restas con «−»
 * y el total en 600 con regla negra arriba. El pie va en gris 12/17 (`px-g2-nota`).
 */
export function Desglose({ lineas, titulo = "Desglose", pie }: { lineas: LineaDesglose[]; titulo?: string; pie?: ReactNode }) {
  return (
    <section className="px-g2-seccion" aria-label={titulo}>
      <h3 className="cl-cuerpo-fuerte">{titulo}</h3>
      <dl className="cl-resumen px-g2-desglose">
        {lineas.map((l, i) => (
          <div key={i} className={`cl-resumen__fila${l.tipo === "total" ? " cl-resumen__total" : ""}`}>
            <dt>
              {l.concepto}
              {l.etiqueta}
              {l.nota && <small>{l.nota}</small>}
            </dt>
            <dd>{l.tipo === "resta" && l.monto !== 0 ? `− ${pesos(Math.abs(l.monto))}` : pesos(l.monto)}</dd>
          </div>
        ))}
      </dl>
      {pie && <p className="px-g2-nota">{pie}</p>}
    </section>
  );
}

/** Datos en dos columnas (`cl-datos`) con enlaces opcionales. */
export function Datos({ datos, columnas = 2, etiqueta }: { datos: DatoEtiquetado[]; columnas?: 1 | 2; etiqueta?: string }) {
  return (
    <dl className={`cl-datos${columnas === 1 ? " cl-datos--una" : ""}`} aria-label={etiqueta}>
      {datos.map((d) => (
        <div key={d.etiqueta} className="cl-datos__fila">
          <dt className="cl-datos__etiqueta">{d.etiqueta}</dt>
          <dd className="cl-datos__valor">
            {d.valor}
            {d.enlace && (
              <>
                {" "}
                <a className="px-g2-enlace" href={d.enlace.ruta}>
                  {d.enlace.texto}
                </a>
              </>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
