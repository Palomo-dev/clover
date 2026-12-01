"use client";
/**
 * A9 · caso de soporte: cuerpo del detalle con la «Resolución» (radios y
 * respuesta editable), barra de acciones y los diálogos «¿Resolver el caso …?»
 * y «¿Cerrar el caso sin acción?». La resolución elegida vive aquí; los
 * diálogos se abren por la URL (`?accion=resolver|cerrar-sin-accion`).
 * Campos que envía: `id`, `resolucion`, `respuesta`, `boleto` y el motivo (ver `resolverCaso`).
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { EstadoAccion } from "@/acciones/comun";
import { MOTIVOS_DINERO, type ResolucionSoporte as TResolucion } from "@/datos/tipos/dinero";
import { boleto as formatoBoleto, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { DialogoDinero } from "../DialogoDinero";

type Accion = (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;

export interface DatosResolucion {
  id: string;
  alias: string;
  rifa?: { id: string; nombre: string };
  /** `total`: tamaño de la rifa, para mostrar el número con todas sus cifras. */
  boleto?: { numero: number; libre: boolean; alternativas: number[]; total?: number };
  pago?: { valor: number };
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
  reasignar,
  resolverCaso,
}: {
  datos: DatosResolucion;
  antes: ReactNode;
  despues: ReactNode;
  /** `accion` de la URL. */
  accion?: string;
  hrefCerrar: string;
  hrefs: { resolver: string; cerrarSinAccion: string };
  /** Enlace «Escalar a Finanzas» y «Reasignar» (solo si la persona puede). */
  escalar?: { href: string; texto: string };
  reasignar?: string;
  resolverCaso: Accion;
}) {
  const opciones = opcionesResolucion(datos);
  const inicial = opciones.find((o) => o.codigo === datos.sugerida && !o.deshabilitada)?.codigo ?? opciones.find((o) => !o.deshabilitada)?.codigo;
  const [resolucion, setResolucion] = useState<TResolucion | undefined>(inicial);
  const [respuesta, setRespuesta] = useState(datos.respuesta);
  const b = datos.boleto;
  const [numero, setNumero] = useState<number | undefined>(b ? (b.libre ? b.numero : b.alternativas[0]) : undefined);
  const nBoleto = numero !== undefined ? formatoBoleto(numero, b?.total) : "";

  const etiqueta: Record<TResolucion, ReactNode> = {
    emitir_boleto: b?.libre ? (
      <>Emitir el boleto N.º {formatoBoleto(b.numero, b.total)} a su nombre</>
    ) : (
      <>Emitir otro boleto libre a su nombre</>
    ),
    devolver: (
      <>
        Devolver {datos.pago ? <span className="cl-dato">{pesos(datos.pago.valor)}</span> : "el dinero"} a su medio de pago
        <small>Pide doble aprobación en Finanzas.</small>
      </>
    ),
    responder: (
      <>
        Responder y cerrar<small>Le enviamos tu respuesta y el caso queda cerrado.</small>
      </>
    ),
    cerrar_sin_accion: (
      <>
        Cerrar sin acción<small>Pide motivo.</small>
      </>
    ),
  };
  const nota: Record<TResolucion, ReactNode> = {
    emitir_boleto: (
      <>
        emitir el boleto N.º <span className="cl-mono">{nBoleto}</span>.
      </>
    ),
    devolver: (
      <>
        devolver {datos.pago ? <span className="cl-mono">{pesos(datos.pago.valor)}</span> : "el dinero"} a su medio de pago.
      </>
    ),
    responder: <>responder y cerrar el caso.</>,
    cerrar_sin_accion: <>cerrar sin acción.</>,
  };

  // El diálogo: por la URL; «cerrar-sin-accion» manda sobre lo elegido.
  const efectiva: TResolucion | undefined = accion === "cerrar-sin-accion" ? "cerrar_sin_accion" : resolucion;
  const abierto = (accion === "resolver" || accion === "cerrar-sin-accion") && !!efectiva;
  const ocultos: Record<string, string> = { id: datos.id, resolucion: efectiva ?? "", respuesta };
  if (efectiva === "emitir_boleto" && numero !== undefined) ocultos.boleto = String(numero);
  const rifa = datos.rifa;

  return (
    <>
      <div className="cl-detalle__cuerpo">
        {antes}
        {opciones.length > 0 && (
          <section className="px-g2-seccion" aria-label="Resolución">
            <h3 className="cl-cuerpo-fuerte">Resolución</h3>
            <fieldset className="px-g2-opciones px-g2-revision">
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
                  <span className="cl-casilla__texto">{etiqueta[o.codigo]}</span>
                </label>
              ))}
            </fieldset>
            {b && !b.libre && (
              <>
                <div className="cl-aviso cl-aviso--alerta" role="note">
                  <Icono nombre="alerta" />
                  <p>
                    El boleto N.º <span className="cl-dato">{formatoBoleto(b.numero, b.total)}</span> ya no está libre. Elige otro número libre o devuelve el dinero.
                  </p>
                </div>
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
                            N.º {formatoBoleto(n, b.total)}
                          </option>
                        ))}
                      </select>
                      <Icono nombre="abajo" />
                    </span>
                  </div>
                )}
              </>
            )}
            <div className="cl-campo">
              <label className="cl-campo__etiqueta" htmlFor={`a9-respuesta-${datos.id}`}>
                Respuesta para el usuario
              </label>
              <span className="cl-entrada">
                <textarea id={`a9-respuesta-${datos.id}`} rows={5} value={respuesta} maxLength={2000} onChange={(e) => setRespuesta(e.target.value)} />
              </span>
            </div>
          </section>
        )}
        {despues}
      </div>

      {(resolucion || escalar || reasignar) && (
        <div className="cl-acciones">
          {resolucion && <p className="px-g2-nota">Resolución elegida: {nota[resolucion]}</p>}
          <div className="px-g2-acciones-fila">
            {resolucion && (
              <Link className="cl-btn" href={resolucion === "cerrar_sin_accion" ? hrefs.cerrarSinAccion : hrefs.resolver} scroll={false}>
                Resolver caso
              </Link>
            )}
            {escalar && (
              <Link className="cl-btn cl-btn--secundario" href={escalar.href} scroll={false}>
                {escalar.texto}
              </Link>
            )}
          </div>
          {reasignar && (
            <Link className="px-g2-enlace" href={reasignar} scroll={false}>
              Reasignar
            </Link>
          )}
        </div>
      )}

      {efectiva === "cerrar_sin_accion" ? (
        <DialogoDinero
          titulo="¿Cerrar el caso sin acción?"
          abierto={abierto}
          hrefCerrar={hrefCerrar}
          accion={resolverCaso}
          ocultos={ocultos}
          textoBoton="Cerrar caso"
          texto={`El usuario recibe tu respuesta y el caso se cierra.${datos.pago ? " El pago sigue como partida abierta en Finanzas." : ""}`}
          motivo={{ opciones: MOTIVOS_DINERO.cerrar_sin_accion }}
        />
      ) : efectiva === "devolver" ? (
        <DialogoDinero
          titulo={`¿Resolver el caso ${datos.id}?`}
          abierto={abierto}
          hrefCerrar={hrefCerrar}
          accion={resolverCaso}
          ocultos={ocultos}
          textoBoton="Pedir devolución"
          texto={
            <>
              Le pedimos a Finanzas devolver {datos.pago ? <span className="cl-dato">{pesos(datos.pago.valor)}</span> : "el dinero"} a {datos.alias}. La aprueban dos
              personas y el caso queda «Esperando a Finanzas».
            </>
          }
          motivo={{ opciones: MOTIVOS_DINERO.devolucion }}
        />
      ) : (
        <DialogoDinero
          titulo={`¿Resolver el caso ${datos.id}?`}
          abierto={abierto}
          hrefCerrar={hrefCerrar}
          accion={resolverCaso}
          ocultos={ocultos}
          textoBoton="Resolver caso"
          texto={
            efectiva === "emitir_boleto" ? (
              <>
                Se emite el boleto N.º <span className="cl-dato">{nBoleto}</span>
                {rifa ? (
                  <>
                    {" "}
                    de <span className="cl-dato">{rifa.id}</span>
                  </>
                ) : null}{" "}
                a nombre de {datos.alias}
                {datos.pago ? (
                  <>
                    , se cierra la partida de <span className="cl-dato">+ {pesos(datos.pago.valor)}</span> en la conciliación
                  </>
                ) : null}{" "}
                y le enviamos tu respuesta. El caso queda cerrado.
              </>
            ) : (
              <>Le enviamos tu respuesta a {datos.alias} y el caso queda cerrado.</>
            )
          }
        />
      )}
    </>
  );
}
