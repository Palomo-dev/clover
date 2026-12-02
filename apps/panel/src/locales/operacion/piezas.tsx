/**
 * Piezas de las pantallas del grupo «Operación» (A2–A6), sin estado: sirven en
 * componentes de servidor y de cliente. El marcado es el de diseno/panel/fuente/A0*.html.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { ClavePersona, EstadoRifa, FechaHora, Pantalla, Riesgo, TonoEtiqueta } from "@/datos/tipos/comun";
import type { Archivo, Bloqueo, EventoDetalle, PasoLineaTiempo } from "@/datos/tipos/operacion";
import { Icono, type NombreIcono } from "@/locales/Icono";
import { fecha, fechaHora, hora } from "@/locales/formato";
import { urlCon, type Parametros } from "@/locales/cola";

// ───────────────────────────── Nombres ─────────────────────────────

export const NOMBRE_PERSONA: Record<ClavePersona, string> = {
  agomez: "Andrea Gómez",
  jtorres: "Julián Torres",
  crios: "Camila Ríos",
  smejia: "Santiago Mejía",
  vortiz: "Valentina Ortiz",
  dcardenas: "Daniel Cárdenas",
  "fiscal.01": "fiscal.01",
};

export const NOMBRE_PANTALLA: Partial<Record<Pantalla, string>> = {
  A2: "Tablero", A3: "Perfiles", A4: "Revisión de rifas", A5: "Autorizaciones", A6: "Sorteos", A7: "Finanzas", A8: "Entregas",
  A9: "Reclamos y fraude", A13: "Videos", A14: "Reportes", A15: "Sanciones", A16: "Calidad del asistente",
};

export const minuscula = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

// ───────────────────────────── Texto con datos en Mono ─────────────────────────────

/** Ids, fechas, horas, montos y porcentajes que van en Geist Mono dentro de un texto. */
import { ConMono } from "../ConMono";
export { ConMono };

// ───────────────────────────── Etiquetas ─────────────────────────────

export const ESTADO_RIFA: Record<EstadoRifa, { texto: string; tono: TonoEtiqueta | "base"; icono?: NombreIcono }> = {
  borrador: { texto: "Borrador", tono: "neutra" },
  en_revision: { texto: "En revisión", tono: "pendiente" },
  devuelta: { texto: "Devuelta", tono: "pendiente" },
  rechazada: { texto: "Rechazada", tono: "alerta", icono: "error-circulo" },
  aprobada: { texto: "Aprobada", tono: "exito", icono: "check" },
  radicada: { texto: "Radicada", tono: "pendiente" },
  autorizada: { texto: "Autorizada", tono: "ganador" },
  en_venta: { texto: "En venta", tono: "activa" },
  ventas_cerradas: { texto: "Ventas cerradas", tono: "neutra" },
  sorteo_por_confirmar: { texto: "Sorteo por confirmar", tono: "pendiente" },
  sorteada: { texto: "Sorteada", tono: "base" },
  premio_entregado: { texto: "Premio entregado", tono: "ganador" },
  liquidada: { texto: "Liquidada", tono: "neutra" },
  suspendida: { texto: "Suspendida", tono: "alerta" },
  cancelada: { texto: "Cancelada", tono: "alerta" },
};

export function Etiq({ texto, tono = "neutra", icono }: { texto: ReactNode; tono?: TonoEtiqueta | "base"; icono?: NombreIcono }) {
  return (
    <span className={tono === "base" ? "cl-etiqueta" : `cl-etiqueta cl-etiqueta--${tono}`}>
      {icono && <Icono nombre={icono} />}
      {texto}
    </span>
  );
}

export function EtiquetaEstado({ estado }: { estado: EstadoRifa }) {
  const e = ESTADO_RIFA[estado];
  return <Etiq texto={e.texto} tono={e.tono} {...(e.icono ? { icono: e.icono } : {})} />;
}

const RIESGO: Record<Riesgo, { corto: string; tono: TonoEtiqueta }> = {
  alto: { corto: "Alto", tono: "alerta" },
  medio: { corto: "Medio", tono: "pendiente" },
  bajo: { corto: "Bajo", tono: "neutra" },
};

/** «Alto» en la cola, «Riesgo alto» en el detalle. El riesgo alto lleva ícono (no depende del color). */
export function EtiquetaRiesgo({ riesgo, largo = false }: { riesgo: Riesgo; largo?: boolean }) {
  const r = RIESGO[riesgo];
  const texto = largo ? `Riesgo ${riesgo}` : r.corto;
  return <Etiq texto={texto} tono={r.tono} {...(riesgo === "alto" ? { icono: "alerta" as const } : {})} />;
}

// ───────────────────────────── Fechas de la cola ─────────────────────────────

export const esHoy = (x: FechaHora, ahora: FechaHora) => fecha(x) === fecha(ahora);

/** Columna «Vence»: «hoy» + hora en negrita, o fecha arriba y hora abajo. */
export function Vence({ vence, ahora, soloFecha = false }: { vence: FechaHora; ahora: FechaHora; soloFecha?: boolean }) {
  if (esHoy(vence, ahora)) {
    return (
      <span className="px-vence">
        <span className="cl-pie">hoy</span>
        <b className="cl-dato">{hora(vence)}</b>
      </span>
    );
  }
  return (
    <span className="px-vence">
      <span className="cl-dato">{fecha(vence)}</span>
      {!soloFecha && <span className="cl-pie cl-mono cl-texto-2">{hora(vence)}</span>}
    </span>
  );
}

/** «Vence hoy a las 14:12» o «Vence el 05/12/2026 a las 07:15». */
export function venceTexto(vence: FechaHora, ahora: FechaHora, verbo = "Vence"): string {
  return esHoy(vence, ahora) ? `${verbo} hoy a las ${hora(vence)}` : `${verbo} el ${fecha(vence)} a las ${hora(vence)}`;
}

/** Fecha arriba y hora abajo («Recibido»). */
export function FechaDosLineas({ cuando }: { cuando: FechaHora }) {
  return (
    <>
      <span className="cl-dato">{fecha(cuando)}</span>
      <span className="cl-tabla__sub cl-mono">{hora(cuando)}</span>
    </>
  );
}

// ───────────────────────────── Bloques del detalle ─────────────────────────────

export function HistorialG1({ eventos, hrefBitacora = "/bitacora" }: { eventos: EventoDetalle[]; hrefBitacora?: string }) {
  return (
    <section className="px-bloque" aria-labelledby="historial-titulo">
      <h3 className="cl-cuerpo-fuerte" id="historial-titulo">
        Historial
      </h3>
      <ul className="px-historial">
        {eventos.map((e, i) => (
          <li key={`${e.cuando}-${i}`}>
            <time dateTime={e.cuando}>{fechaHora(e.cuando)}</time>
            <span>
              <b>{e.quien}</b> · <ConMono texto={e.accion} />
            </span>
          </li>
        ))}
      </ul>
      <Link className="px-enlace-pie" href={hrefBitacora}>
        Ver todo en la bitácora
      </Link>
    </section>
  );
}

export function Pasos({ pasos, etiqueta }: { pasos: PasoLineaTiempo[]; etiqueta: string }) {
  return (
    <ol className="cl-pasos px-pasos-compactos" aria-label={etiqueta}>
      {pasos.map((p, i) => (
        <li key={`${p.titulo}-${i}`} className={`cl-paso is-${p.estado}`} aria-current={p.estado === "actual" ? "step" : undefined}>
          <span className="cl-paso__marca">{p.estado === "hecho" ? <Icono nombre="check" /> : i + 1}</span>
          <div>
            <p className="cl-paso__titulo">
              <ConMono texto={p.titulo} />
              {p.estado === "hecho" && <span className="cl-oculto"> (hecho)</span>}
            </p>
            {p.detalle && (
              <p className="cl-paso__fecha">
                <ConMono texto={p.detalle} />
              </p>
            )}
            {p.archivo && <ArchivoFila archivo={p.archivo} />}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function ArchivoFila({
  archivo,
  icono = "documento",
  enlace = "Ver",
  verificado = false,
}: {
  archivo: Archivo | { nombre: string; peso?: string; nota?: string; legible?: boolean };
  icono?: NombreIcono;
  enlace?: string | null;
  verificado?: boolean;
}) {
  return (
    <div className="cl-archivo">
      <span className="cl-icono-caja">
        <Icono nombre={icono} />
      </span>
      <span className="px-archivo__texto">
        <span className="cl-archivo__nombre cl-mono">{archivo.nombre}</span>
        {(archivo.peso || archivo.nota) && (
          <span className="cl-pie cl-mono cl-texto-2">{[archivo.peso, archivo.nota].filter(Boolean).join(" · ")}</span>
        )}
        {archivo.legible === false && <span className="cl-pie">No pudimos leer este PDF.</span>}
      </span>
      {verificado ? (
        <span className="cl-fila">
          <Icono nombre="check" className="px-check" />
          {enlace && (
            <a className="px-enlace-pie" href="#" aria-label={`${enlace} ${archivo.nombre}`}>
              {enlace}
            </a>
          )}
        </span>
      ) : (
        enlace && (
          <a className="px-enlace-pie" href="#" aria-label={`${enlace} ${archivo.nombre}`}>
            {enlace}
          </a>
        )
      )}
    </div>
  );
}

/** Botón deshabilitado; su razón va en `RazonBloqueo` con el mismo `id` (aria-describedby). */
export function Bloqueado({ texto, id, ancho = false }: { texto: string; id: string; ancho?: boolean }) {
  return (
    <button type="button" className={`cl-btn${ancho ? " cl-btn--bloque" : ""}`} disabled aria-describedby={`${id}-razon`}>
      {texto}
    </button>
  );
}

export function RazonBloqueo({ bloqueo, id }: { bloqueo: Bloqueo; id: string }) {
  return (
    <p className="px-razon" id={`${id}-razon`}>
      <Icono nombre="candado" tam={16} />
      <span>
        <ConMono texto={bloqueo.texto} />
      </span>
    </p>
  );
}

/** Enlace con forma de botón que abre el diálogo de la acción (`?accion=`). */
export function BotonAccion({
  href,
  texto,
  variante = "principal",
  bloque = false,
}: {
  href: string;
  texto: string;
  variante?: "principal" | "secundario" | "texto";
  bloque?: boolean;
}) {
  const clase = `cl-btn${variante === "secundario" ? " cl-btn--secundario" : variante === "texto" ? " cl-btn--texto" : ""}${bloque ? " cl-btn--bloque" : ""}`;
  return (
    <Link className={clase} href={href} scroll={false}>
      {texto}
    </Link>
  );
}

// ───────────────────────────── Cola ─────────────────────────────

/** Pie de la cola: «Mostrando 8 de 23» y flechas de página. */
export function PieCola({
  mostrados,
  total,
  pagina,
  porPagina,
  ruta,
  parametros,
  nota,
}: {
  mostrados: number;
  total: number;
  pagina: number;
  porPagina: number;
  ruta: string;
  parametros: Parametros;
  nota?: string;
}) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const flecha = (destino: number, icono: "atras" | "adelante", etiqueta: string) =>
    destino >= 1 && destino <= paginas && destino !== pagina ? (
      <Link className="cl-btn-icono" href={urlCon(ruta, parametros, { pagina: destino, id: undefined, accion: undefined })} aria-label={etiqueta}>
        <Icono nombre={icono} />
      </Link>
    ) : (
      <span className="cl-btn-icono" aria-disabled="true" style={{ opacity: 0.32 }} role="link" aria-label={etiqueta}>
        <Icono nombre={icono} />
      </span>
    );
  return (
    <div className="cl-paginacion">
      <span>
        Mostrando {pagina > 1 ? `${(pagina - 1) * porPagina + 1}–${(pagina - 1) * porPagina + mostrados}` : mostrados} de {total}
        {nota ? ` · ${nota}` : ""}
      </span>
      <div className="cl-fila">
        {flecha(pagina - 1, "atras", "Anterior")}
        {flecha(pagina + 1, "adelante", "Siguiente")}
      </div>
    </div>
  );
}

/** Pestañas de la cola (enlaces), como en el diseño (`px-pestanas`). */
export function PestanasCola({
  pestanas,
  actual,
  ruta,
  parametros,
  etiqueta,
}: {
  pestanas: { codigo: string; texto: string; conteo?: number }[];
  actual: string;
  ruta: string;
  parametros: Parametros;
  etiqueta: string;
}) {
  return (
    <nav className="cl-pestanas px-pestanas" aria-label={etiqueta}>
      {pestanas.map((p) => (
        <Link
          key={p.codigo}
          href={urlCon(ruta, parametros, { pestana: p.codigo, pagina: undefined, id: undefined, accion: undefined })}
          aria-current={p.codigo === actual ? "page" : undefined}
          aria-selected={p.codigo === actual}
          scroll={false}
        >
          {p.texto}
          {p.conteo !== undefined && p.conteo > 0 && <span className="cl-mono">{p.conteo}</span>}
        </Link>
      ))}
    </nav>
  );
}

export interface OpcionFiltro {
  nombre: string;
  etiqueta: string;
  opciones: { valor: string; texto: string }[];
}

/** Buscador + «Filtros» (un desplegable con un formulario GET: funciona con teclado y sin JavaScript). */
export function HerramientasCola({
  ruta,
  parametros,
  textoBuscar,
  etiquetaBuscar,
  filtros,
  chips,
}: {
  ruta: string;
  parametros: Parametros;
  textoBuscar: string;
  etiquetaBuscar: string;
  filtros: OpcionFiltro[];
  /** Chips de subcola en la misma fila que el buscador (A5); el botón de filtros queda solo con su icono. */
  chips?: ReactNode;
}) {
  const valor = (k: string) => {
    const v = parametros[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const activos = filtros.filter((f) => valor(f.nombre)).length;
  return (
    <form className="cl-panel-herramientas" role="search" action={ruta} method="get">
      {valor("pestana") && <input type="hidden" name="pestana" value={valor("pestana")} />}
      <label className="cl-entrada" style={{ flex: chips ? "0 1 200px" : 1, minWidth: 0 }}>
        <Icono nombre="buscar" />
        <input name="q" type="search" placeholder={textoBuscar} aria-label={etiquetaBuscar} defaultValue={valor("q")} />
      </label>
      {chips}
      <details className={`px-filtros-g1${chips ? " px-filtros-g1--icono" : ""}`}>
        <summary className="cl-chip" aria-label={`Filtros: ${filtros.map((f) => f.etiqueta.toLowerCase()).join(", ")}`}>
          <Icono nombre="filtro" />
          {!chips && "Filtros"}
          {activos > 0 && <span className="cl-mono">{activos}</span>}
        </summary>
        <div className="px-filtros-g1__panel">
          {filtros.map((f) => (
            <div className="cl-campo" key={f.nombre}>
              <label className="cl-campo__etiqueta" htmlFor={`filtro-${f.nombre}`}>
                {f.etiqueta}
              </label>
              <span className="cl-entrada">
                <select id={`filtro-${f.nombre}`} name={f.nombre} defaultValue={valor(f.nombre)}>
                  {f.opciones.map((o) => (
                    <option key={o.valor} value={o.valor}>
                      {o.texto}
                    </option>
                  ))}
                </select>
                <Icono nombre="abajo" />
              </span>
            </div>
          ))}
          <button type="submit" className="cl-btn">
            Aplicar
          </button>
        </div>
      </details>
    </form>
  );
}
