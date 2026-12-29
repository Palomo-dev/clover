"use client";
/**
 * A9 · caso de soporte: «Qué hacemos» (la resolución y la respuesta para la persona), la barra
 * de decisión y sus diálogos. Lo elegido vive aquí; los diálogos se abren por la URL
 * (`?accion=resolver|cerrar-sin-accion`). Devuelve las secciones del detalle, en orden.
 * Campos que envía: `id`, `resolucion`, `respuesta`, `boleto` y el motivo (ver `resolverCaso`).
 */
import { useState, type ReactNode } from "react";
import { SeccionDetalle } from "@clover/ui-web";
import type { EstadoAccion } from "@/acciones/comun";
import { MOTIVOS_DINERO, type ResolucionSoporte as TResolucion } from "@/datos/tipos/dinero";
import { boleto as formatoBoleto } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BarraDecision, BotonEnlace } from "@/locales/marco";
import { DialogoDinero } from "../DialogoDinero";
import { conPunto, Nota, pesosJuntos } from "../piezas";

type Accion = (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;

export interface DatosResolucion {
  id: string;
  /** Nombre de la persona, o su alias. */
  persona: string;
  rifa?: { id: string; nombre: string };
  /** `total`: tamaño de la rifa, para mostrar el número con todas sus cifras. */
  boleto?: { numero: number; libre: boolean; alternativas: number[]; total?: number };
  pago?: { valor: number; movimiento?: string };
  /** Resoluciones disponibles, en el orden del repositorio. */
  disponibles: TResolucion[];
  sugerida?: TResolucion;
  respuesta: string;
}

/** Opciones que se muestran: emitir (aunque el boleto ya no esté libre, para ofrecer otro), devolver, responder y cerrar sin acción. */
export function opcionesResolucion(d: DatosResolucion): { codigo: TResolucion; deshabilitada: boolean }[] {
  const hay = (c: TResolucion) => d.disponibles.includes(c);
  const lista: { codigo: TResolucion; deshabilitada: boolean }[] = [];
  if (d.boleto && (hay("emitir_boleto") || !d.boleto.libre)) {
    lista.push({ codigo: "emitir_boleto", deshabilitada: !hay("emitir_boleto") || (!d.boleto.libre && d.boleto.alternativas.length === 0) });
  }
  if (hay("devolver")) lista.push({ codigo: "devolver", deshabilitada: false });
  // «Responder y cerrar» es para casos de información; aparece si no hay boleto ni devolución, o si es lo sugerido.
  if (hay("responder") && (d.sugerida === "responder" || lista.length === 0)) lista.push({ codigo: "responder", deshabilitada: false });
  if (hay("cerrar_sin_accion")) lista.push({ codigo: "cerrar_sin_accion", deshabilitada: false });
  return lista;
}

export function ResolucionSoporte({
  datos,
  antes,
  despues,
  accion,
  hrefCerrar,
  hrefs,
  escalar,
  responsable,
  resolverCaso,
}: {
  datos: DatosResolucion;
  antes: ReactNode;
  despues: ReactNode;
  /** `accion` de la URL. */
  accion?: string;
  hrefCerrar: string;
  hrefs: { resolver: string; cerrarSinAccion: string };
  /** URL de «Escalar a Finanzas» (solo si la persona puede). */
  escalar?: string;
  /** A la izquierda de la barra: quién lo tiene y «Reasignar». */
  responsable?: ReactNode;
  resolverCaso: Accion;
}) {
  const opciones = opcionesResolucion(datos);
  const inicial = opciones.find((o) => o.codigo === datos.sugerida && !o.deshabilitada)?.codigo ?? opciones.find((o) => !o.deshabilitada)?.codigo;
  const [resolucion, setResolucion] = useState<TResolucion | undefined>(inicial);
  const [respuesta, setRespuesta] = useState(datos.respuesta);
  const b = datos.boleto;
  const [numero, setNumero] = useState<number | undefined>(b ? (b.libre ? b.numero : b.alternativas[0]) : undefined);
  const nBoleto = numero !== undefined ? formatoBoleto(numero, b?.total) : "";
  const reservado = b ? formatoBoleto(b.numero, b.total) : "";
  const plata = datos.pago ? pesosJuntos(datos.pago.valor) : "el dinero";

  const etiqueta: Record<TResolucion, { texto: string; ayuda?: string }> = {
    emitir_boleto: { texto: b?.libre ? `Emitir el boleto ${reservado} a su nombre` : "Emitir otro boleto libre a su nombre" },
    devolver: { texto: `Devolver ${plata} a su medio de pago`, ayuda: "Pide doble aprobación en Finanzas" },
    responder: { texto: "Responder y cerrar", ayuda: "Le llega tu respuesta y el caso queda cerrado" },
    cerrar_sin_accion: { texto: "Cerrar sin acción", ayuda: "Pide motivo" },
  };

  // El diálogo: por la URL; «cerrar-sin-accion» manda sobre lo elegido.
  const efectiva: TResolucion | undefined = accion === "cerrar-sin-accion" ? "cerrar_sin_accion" : resolucion;
  const abierto = (accion === "resolver" || accion === "cerrar-sin-accion") && !!efectiva;
  const ocultos: Record<string, string> = { id: datos.id, resolucion: efectiva ?? "", respuesta };
  if (efectiva === "emitir_boleto" && numero !== undefined) ocultos.boleto = String(numero);
  const comun = { abierto, hrefCerrar, accion: resolverCaso, ocultos };

  return (
    <>
      {antes}
      {opciones.length > 0 && (
        <SeccionDetalle titulo="Qué hacemos">
          <fieldset className="pn-revision">
            <legend className="cl-oculto">Elige cómo se resuelve el caso</legend>
            {opciones.map((o) => (
              <label key={o.codigo} className={`cl-casilla${o.deshabilitada ? " is-deshabilitado" : ""}`}>
                <input
                  type="radio"
                  name={`resolucion-${datos.id}`}
                  value={o.codigo}
                  checked={resolucion === o.codigo}
                  disabled={o.deshabilitada}
                  onChange={() => setResolucion(o.codigo)}
                />
                <span className="cl-casilla__texto">
                  {etiqueta[o.codigo].texto}
                  {etiqueta[o.codigo].ayuda && <small>{etiqueta[o.codigo].ayuda}</small>}
                </span>
              </label>
            ))}
          </fieldset>
          {b && !b.libre && (
            <>
              <Nota>El boleto {reservado} ya no está libre. Elige otro número o devuelve el dinero.</Nota>
              {b.alternativas.length > 0 && (
                <div className="cl-campo">
                  <label className="cl-campo__etiqueta" htmlFor={`a9-boleto-${datos.id}`}>
                    Boleto libre
                  </label>
                  <span className="cl-entrada">
                    <select
                      id={`a9-boleto-${datos.id}`}
                      value={numero}
                      onChange={(e) => {
                        setNumero(Number(e.target.value));
                        if (opciones.some((o) => o.codigo === "emitir_boleto" && !o.deshabilitada)) setResolucion("emitir_boleto");
                      }}
                    >
                      {b.alternativas.map((n) => (
                        <option key={n} value={n}>
                          {formatoBoleto(n, b.total)}
                        </option>
                      ))}
                    </select>
                    <Icono nombre="abajo" tam={16} />
                  </span>
                </div>
              )}
            </>
          )}
          <div className="cl-campo">
            <label className="cl-campo__etiqueta" htmlFor={`a9-respuesta-${datos.id}`}>
              Respuesta para la persona
            </label>
            <span className="cl-entrada">
              <textarea id={`a9-respuesta-${datos.id}`} rows={4} value={respuesta} maxLength={2000} onChange={(e) => setRespuesta(e.target.value)} />
            </span>
          </div>
        </SeccionDetalle>
      )}
      {despues}

      {(resolucion || escalar || responsable) && (
        <BarraDecision responsable={responsable}>
          {escalar && <BotonEnlace href={escalar}>Escalar a Finanzas</BotonEnlace>}
          {resolucion && (
            <BotonEnlace tono="aprobar" href={resolucion === "cerrar_sin_accion" ? hrefs.cerrarSinAccion : hrefs.resolver}>
              Resolver el caso
            </BotonEnlace>
          )}
        </BarraDecision>
      )}

      {efectiva === "cerrar_sin_accion" ? (
        <DialogoDinero
          {...comun}
          titulo="¿Cerrar el caso sin acción?"
          textoBoton="Cerrar el caso"
          texto={`${datos.persona} recibe tu respuesta.${datos.pago ? " El pago sigue abierto en Conciliación." : ""}`}
          motivo={{ opciones: MOTIVOS_DINERO.cerrar_sin_accion }}
        />
      ) : efectiva === "devolver" ? (
        <DialogoDinero
          {...comun}
          titulo={`¿Resolver el caso ${datos.id}?`}
          textoBoton="Pedir la devolución"
          texto={`Le pedimos a Finanzas devolver ${plata} a ${conPunto(datos.persona)} La aprueban dos personas y el caso queda «Esperando a Finanzas».`}
          motivo={{ opciones: MOTIVOS_DINERO.devolucion }}
        />
      ) : efectiva === "emitir_boleto" ? (
        <DialogoDinero
          {...comun}
          titulo={b?.libre ? `¿Resolver el caso ${datos.id}?` : `El boleto ${reservado} ya no está libre`}
          textoBoton="Resolver"
          tono="aprobar"
          texto={`${b?.libre ? "Emitimos" : "Alguien lo compró hace un momento. Emitimos"} el boleto ${nBoleto} a nombre de ${datos.persona}, le enviamos tu respuesta y el caso queda cerrado.`}
        >
          <div className="pn-emitir">
            <span className="pn-boleto pn-boleto--gana">{nBoleto}</span>
            <div>
              {datos.rifa && (
                <b>
                  {datos.rifa.nombre} · {datos.rifa.id}
                </b>
              )}
              {datos.pago && (
                <p>
                  Pago {datos.pago.movimiento ? `${datos.pago.movimiento} · ` : ""}
                  {plata}. Se cierra su partida en Conciliación.
                </p>
              )}
            </div>
          </div>
        </DialogoDinero>
      ) : (
        <DialogoDinero
          {...comun}
          titulo={`¿Resolver el caso ${datos.id}?`}
          textoBoton="Resolver"
          tono="aprobar"
          texto={`Le enviamos tu respuesta a ${datos.persona} y el caso queda cerrado.`}
        />
      )}
    </>
  );
}
