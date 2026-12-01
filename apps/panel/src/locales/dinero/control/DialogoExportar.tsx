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
  nota,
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
  nota?: ReactNode;
  reportes?: OpcionReporte[];
  reporteInicial?: string;
  /** El primero es el elegido por omisión. */
  formatos: FormatoExportacion[];
  desde: string;
  hasta: string;
  ayudaRango: string;
  casilla: { texto: string; detalle?: string };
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
      setError(/rango|fecha/i.test(r.mensaje) ? { rango: r.mensaje } : { general: r.mensaje });
      return;
    }
    router.replace(hrefCerrar, { scroll: false });
    router.refresh();
  }

  return (
    <Dialogo titulo={titulo} abierto={abierto} hrefCerrar={hrefCerrar} alCerrar={() => setError({})}>
      <form action={accion} method="get" className="px-formulario-dialogo" onSubmit={enviar} noValidate>
        {texto && <p className="cl-cuerpo">{texto}</p>}
        {reportes && (
          <fieldset className="cl-campo">
            <legend className="cl-campo__etiqueta">Reporte</legend>
            <div className="px-g2-opciones px-g2-opciones--2">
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
                    {o.bloqueo && (
                      <small id={`${id}-${o.valor}`} className="px-g2-nota" style={{ display: "block" }}>
                        {o.bloqueo}
                      </small>
                    )}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="cl-campo">
          <span className="cl-campo__etiqueta" id={`${id}-formato`}>
            Formato
          </span>
          <input type="hidden" name="formato" value={formato} />
          <div className="cl-segmentado" role="radiogroup" aria-labelledby={`${id}-formato`}>
            {formatos.map((f) => (
              <button key={f} type="button" role="radio" aria-checked={formato === f} onClick={() => setFormato(f)}>
                {f.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <fieldset className="cl-campo">
          <legend className="cl-campo__etiqueta">Rango de fechas</legend>
          <CamposFechas desde={desde} hasta={hasta} idBase={`${id}-fecha`} {...(error.rango ? { idError: idErrorRango } : {})} />
          {error.rango ? (
            <p className="cl-campo__error" id={idErrorRango} role="alert">
              {error.rango}
            </p>
          ) : (
            <span className="cl-campo__ayuda">{ayudaRango}</span>
          )}
        </fieldset>
        <div>
          <label className="cl-casilla" style={{ paddingBottom: 4 }}>
            <input type="checkbox" name="aplicar" value="si" defaultChecked />
            <span className="cl-casilla__texto">{casilla.texto}</span>
          </label>
          {casilla.detalle && (
            <p className="px-g2-ids" style={{ paddingLeft: 36 }}>
              {casilla.detalle}
            </p>
          )}
        </div>
        {filtros.map(([k, v], i) => (
          <input key={`${k}-${i}`} type="hidden" name={k} value={v} />
        ))}
        {extras.map(([k, v], i) => (
          <input key={`x-${k}-${i}`} type="hidden" name={k} value={v} />
        ))}
        {conteo && <p className="cl-dato">{conteo}</p>}
        {nota && <p className="px-g2-nota">{nota}</p>}
        {error.general && (
          <p className="cl-campo__error" role="alert">
            {error.general}
          </p>
        )}
        <div className="px-dialogo__botones">
          <BotonCancelar hrefCerrar={hrefCerrar} />
          <button type="submit" className="cl-btn" disabled={enviando} aria-busy={enviando}>
            <Icono nombre="descargar" />
            {enviando ? "Preparando…" : "Exportar"}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
