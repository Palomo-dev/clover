/**
 * Piezas de A10–A12 (Bitácora, Configuración y Fiscalización). Componentes de
 * servidor sin estado; el marcado sigue diseno/panel/fuente/A10…A12.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { EstadoRifa } from "@/datos/tipos/comun";
import { Icono } from "@/locales/Icono";
import { numero } from "@/locales/formato";
import { urlLista } from "./filtros";
import type { Parametros } from "@/locales/cola";

/** Ids, montos, porcentajes, fechas y cifras de un texto van en Mono (`cl-dato`). */
const DATO = /(\b(?:RF|MV|CS|BT|US|CF|RAD|VD|RP)-[\d-]+|\$ ?[\d.]+|\d+(?:,\d+)? ?%|\d{2}\/\d{2}\/\d{4}(?: \d{2}:\d{2})?|\b\d[\d.]*\b)/g;

export function ConDatos({ texto }: { texto: string }) {
  const partes = texto.split(DATO);
  return (
    <>
      {partes.map((p, i) =>
        i % 2 === 1 ? (
          <span key={i} className="cl-dato">
            {p}
          </span>
        ) : (
          p
        ),
      )}
    </>
  );
}

/** Pie de tabla del diseño: «Mostrando 8 de 13 rifas · Página 1 de 2» y flechas. */
export function PaginacionG2({
  mostrados,
  total,
  pagina,
  porPagina,
  sustantivo,
  ruta,
  parametros,
}: {
  mostrados: number;
  total: number;
  pagina: number;
  porPagina: number;
  /** «registros», «rifas», «resultados». */
  sustantivo: string;
  ruta: string;
  parametros: Parametros;
}) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const ir = (n: number) => urlLista(ruta, parametros, { pagina: n === 1 ? undefined : n, id: undefined, accion: undefined, comprobante: undefined });
  return (
    <div className="cl-paginacion">
      <span>
        Mostrando {numero(mostrados)} de {numero(total)} {sustantivo} · Página {numero(pagina)} de {numero(paginas)}
      </span>
      <nav className="cl-fila" aria-label="Páginas">
        {pagina > 1 ? (
          <Link className="cl-btn-icono" href={ir(pagina - 1)} aria-label="Página anterior" scroll={false}>
            <Icono nombre="atras" />
          </Link>
        ) : (
          <button type="button" className="cl-btn-icono" aria-label="Página anterior" disabled>
            <Icono nombre="atras" />
          </button>
        )}
        {pagina < paginas ? (
          <Link className="cl-btn-icono" href={ir(pagina + 1)} aria-label="Página siguiente" scroll={false}>
            <Icono nombre="adelante" />
          </Link>
        ) : (
          <button type="button" className="cl-btn-icono" aria-label="Página siguiente" disabled>
            <Icono nombre="adelante" />
          </button>
        )}
      </nav>
    </div>
  );
}

/** «No hay registros con estos filtros.» con «Limpiar filtros». */
export function SinResultados({ titulo, hrefLimpiar }: { titulo: string; hrefLimpiar: string }) {
  return (
    <div className="cl-estado" role="status">
      <span className="cl-icono-caja cl-icono-caja--l">
        <Icono nombre="filtro" tam={32} />
      </span>
      <h2 className="cl-estado__titulo">{titulo}</h2>
      <p className="cl-estado__texto">Cambia las fechas o quita algún filtro.</p>
      <div className="cl-grupo-botones">
        <Link className="cl-btn cl-btn--secundario" href={hrefLimpiar}>
          Limpiar filtros
        </Link>
      </div>
    </div>
  );
}

/** Etiquetas de estado de rifa como las pinta A12 (verde solo en «Premio entregado»). */
const ESTADO: Partial<Record<EstadoRifa, { texto: string; clase: string; check?: boolean }>> = {
  en_venta: { texto: "En venta", clase: "cl-etiqueta--activa" },
  ventas_cerradas: { texto: "Ventas cerradas", clase: "cl-etiqueta--neutra" },
  sorteo_por_confirmar: { texto: "Sorteo por confirmar", clase: "cl-etiqueta--pendiente" },
  sorteada: { texto: "Sorteada", clase: "cl-etiqueta--neutra" },
  premio_entregado: { texto: "Premio entregado", clase: "cl-etiqueta--exito", check: true },
  liquidada: { texto: "Liquidada", clase: "cl-etiqueta--neutra" },
  suspendida: { texto: "Suspendida", clase: "cl-etiqueta--alerta" },
  cancelada: { texto: "Cancelada", clase: "cl-etiqueta--alerta" },
  autorizada: { texto: "Autorizada", clase: "cl-etiqueta--neutra" },
  radicada: { texto: "Radicada", clase: "cl-etiqueta--pendiente" },
};

export const ESTADOS_FILTRO_FISCAL: EstadoRifa[] = ["en_venta", "sorteo_por_confirmar", "sorteada", "premio_entregado", "liquidada", "suspendida", "cancelada"];

export function textoEstadoRifa(e: EstadoRifa): string {
  return ESTADO[e]?.texto ?? e;
}

export function EtiquetaEstadoRifa({ estado }: { estado: EstadoRifa }) {
  const e = ESTADO[estado] ?? { texto: estado, clase: "cl-etiqueta--neutra" };
  return (
    <span className={`cl-etiqueta ${e.clase}`}>
      {e.check && <Icono nombre="check" />}
      {e.texto}
    </span>
  );
}

/** Fila de datos del panel lateral (`px-g2-datos-fila`). */
export function FilaDato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="px-g2-datos-fila">
      <dt>{etiqueta}</dt>
      <dd>{children}</dd>
    </div>
  );
}
