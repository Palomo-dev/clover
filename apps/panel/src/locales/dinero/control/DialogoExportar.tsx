"use client";
/**
 * Diálogo de exportar de A10 (bitácora) y A12 (reportes de fiscalización): formulario
 * GET hacia el route handler que devuelve el archivo. Con JavaScript, el archivo se
 * baja con `fetch` para poder mostrar el error del rango dentro del diálogo y, al
 * terminar, cerrar el diálogo y refrescar (el handler deja el aviso de éxito).
 * Sin JavaScript, el formulario descarga igual.
 */
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { MAXIMO_MESES_EXPORTACION, type FormatoExportacion } from "@/datos/tipos/dinero";
import { BotonCancelar, Dialogo } from "@/locales/Dialogo";
import { Icono } from "@/locales/Icono";
import { CamposFechas } from "./CamposFechas";
import { descargar } from "./descargar";
import { aIso } from "./filtros";

const TEXTO_FORMATO: Record<FormatoExportacion, string> = { pdf: "PDF", xlsx: "Excel", csv: "CSV" };

export interface OpcionReporte {
  valor: string;
  texto: string;
  /** Razón por la que no se puede elegir («Elige una rifa en la tabla»). */
  bloqueo?: string;
}

/** Valida el rango como el repositorio: fechas DD/MM/AAAA, «Desde» antes de «Hasta», máximo 12 meses. */
export function errorRango(desde: string, hasta: string): string | null {
  const d = aIso(desde);
  const h = aIso(hasta);
  if (!d || !h) return "Escribe las fechas como DD/MM/AAAA.";
  if (d > h) return "Revisa el rango de fechas: «Desde» va antes de «Hasta».";
  const [ad = 0, md = 0, dd = 0] = d.split("-").map(Number);
  const [ah = 0, mh = 0, dh = 0] = h.split("-").map(Number);
  const meses = (ah - ad) * 12 + (mh - md) + (dh > dd ? 1 : 0);
  if (meses > MAXIMO_MESES_EXPORTACION) return "El rango supera 12 meses. Elige un rango más corto.";
  return null;
}

export function DialogoExportar({
  titulo,
  abierto,
  hrefCerrar,
  accion,
  texto,
  reportes,
  reporteInicial,
  formatos,
  desde,
  hasta,
  ayudaRango,
  casilla,
  filtros,
  extras = [],
  conteo,
}: {
  titulo: string;
  abierto: boolean;
  hrefCerrar: string;
  /** Ruta del route handler («/bitacora/exportar»). */
  accion: string;
  texto?: ReactNode;
  reportes?: OpcionReporte[];
  reporteInicial?: string;
  /** El primero es el elegido por omisión. */
  formatos: FormatoExportacion[];
  desde: string;
  hasta: string;
  ayudaRango: string;
  /** Aplicar los filtros de la tabla; `detalle`: cuáles hay puestos. Sin ella, no hay filtros que aplicar. */
  casilla?: { texto: string; detalle?: string };
  /** Filtros de la tabla; se aplican si la casilla queda marcada. */
  filtros: [string, string][];
  extras?: [string, string][];
  /** «1.284 registros». */
  conteo?: string;
}) {
  const router = useRouter();
  const id = useId();
  const [formato, setFormato] = useState<FormatoExportacion>(formatos[0] ?? "csv");
  const [reporte, setReporte] = useState(reporteInicial ?? reportes?.[0]?.valor);
  const [error, setError] = useState<{ rango?: string; general?: string }>({});
  const [enviando, setEnviando] = useState(false);
  const idErrorRango = `${id}-rango`;

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const rango = errorRango(String(fd.get("desde") ?? ""), String(fd.get("hasta") ?? ""));
    if (rango) {
      setError({ rango });
      return;
    }
    const sp = new URLSearchParams();
    for (const [k, v] of fd.entries()) if (typeof v === "string" && v !== "") sp.append(k, v);
    setError({});
    setEnviando(true);
    const r = await descargar(`${accion}?${sp.toString()}`);
    setEnviando(false);
    if (!r.ok) {
      // Un PDF muy largo se arregla cambiando a Excel o las fechas: no es un error del rango.
      setError(/rango|fecha/i.test(r.mensaje) && !/excel/i.test(r.mensaje) ? { rango: r.mensaje } : { general: r.mensaje });
      return;
    }
    router.replace(hrefCerrar, { scroll: false });
    router.refresh();
  }

  return (
    <Dialogo titulo={titulo} abierto={abierto} hrefCerrar={hrefCerrar} alCerrar={() => setError({})} ancho={reportes ? 600 : 540} {...(texto ? { detalle: texto } : {})}>
      <form action={accion} method="get" className="pn-dialogo__forma" onSubmit={enviar} noValidate>
        {reportes && (
          <fieldset className="pn-ct-casillas">
            <legend className="cl-oculto">Reporte</legend>
            <div className="pn-ct-casillas__dos">
              {reportes.map((o) => (
                <label key={o.valor} className={`cl-casilla${o.bloqueo ? " is-deshabilitado" : ""}`}>
                  <input
                    type="radio"
                    name="reporte"
                    value={o.valor}
                    checked={reporte === o.valor}
                    disabled={!!o.bloqueo}
                    onChange={() => setReporte(o.valor)}
                    aria-describedby={o.bloqueo ? `${id}-${o.valor}` : undefined}
                  />
                  <span className="cl-casilla__texto">
                    {o.texto}
                    {o.bloqueo && <small id={`${id}-${o.valor}`}>{o.bloqueo}</small>}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <input type="hidden" name="formato" value={formato} />
        <div className="cl-segmentado pn-segmentado" role="radiogroup" aria-label="Formato">
          {formatos.map((f) => (
            <button key={f} type="button" role="radio" aria-checked={formato === f} onClick={() => setFormato(f)}>
              {TEXTO_FORMATO[f]}
            </button>
          ))}
        </div>
        <div>
          <CamposFechas desde={desde} hasta={hasta} idBase={`${id}-fecha`} {...(error.rango ? { idError: idErrorRango } : {})} />
          {error.rango && (
            <p className="cl-campo__error" id={idErrorRango} role="alert">
              {error.rango}
            </p>
          )}
        </div>
        {casilla && (
          <label className="cl-casilla">
            <input type="checkbox" name="aplicar" value="si" defaultChecked />
            <span className="cl-casilla__texto">
              {casilla.texto}
              {casilla.detalle && <small>{casilla.detalle}</small>}
            </span>
          </label>
        )}
        {filtros.map(([k, v], i) => (
          <input key={`${k}-${i}`} type="hidden" name={k} value={v} />
        ))}
        {extras.map(([k, v], i) => (
          <input key={`x-${k}-${i}`} type="hidden" name={k} value={v} />
        ))}
        <p className="pn-razon">
          <Icono nombre="info" />
          <span>
            {conteo && `${conteo}. `}
            {ayudaRango}
          </span>
        </p>
        {error.general && (
          <p className="cl-campo__error" role="alert">
            {error.general}
          </p>
        )}
        <div className="pn-dialogo__pie">
          <BotonCancelar hrefCerrar={hrefCerrar} />
          <button type="submit" className="cl-btn" disabled={enviando} aria-busy={enviando}>
            {enviando ? "Preparando…" : "Exportar"}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
