/**
 * A8 · detalle de una entrega (cl-detalle) y sus diálogos. Marcado de
 * diseno/panel/fuente/A08.html (principal), A08-1-vencida.html y A08-2-cerrar.html.
 * Lo que el rol o el estado no permite no se muestra (las acciones llegan
 * como `true | Bloqueo` desde el repositorio).
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { Persona, Sesion } from "@/datos/tipos/comun";
import { ETIQUETA_DESEMBOLSO, ETIQUETA_ENTREGA, MOTIVOS_DINERO, type DetalleEntrega as TDetalle, type DocumentoEntrega } from "@/datos/tipos/dinero";
import { abrirCasoIncumplimiento, cerrarEntrega, escribirAlRifador, pedirCorreccion } from "@/acciones/dinero";
import { urlCon, type Parametros } from "@/locales/cola";
import { boleto, fechaHora, NOMBRE_LOTERIA, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { tienePermiso } from "@/reglas/permisos";
import { nombrePersona } from "../piezas";
import { DialogoDinero } from "../DialogoDinero";
import { ConMono, conPunto, EtiquetaG2, fechaDia, HistorialG2, Seccion, SugerenciaG2 } from "./piezas";
import { RevisionEntrega } from "./RevisionEntrega";
import { AvisoDeclaracionVencida, CodigoVerificacion, DatosJugador, EstadoPremioDato, PlazoDeclaracionLinea } from "./coljuegos";

const RUTA = "/entregas";

const NOMBRE_DOCUMENTO: Record<DocumentoEntrega["tipo"], { nombre: string; falta: string; que: string }> = {
  acta: { nombre: "Acta de entrega", falta: "Falta el acta", que: "el acta" },
  declaracion: { nombre: "Declaración juramentada", falta: "Falta la declaración", que: "la declaración" },
  foto: { nombre: "Foto de la entrega", falta: "Falta la foto", que: "la foto" },
};

function Documentos({ documentos }: { documentos: DocumentoEntrega[] }) {
  return (
    <div className="cl-documentos">
      {documentos.map((d) => {
        const n = NOMBRE_DOCUMENTO[d.tipo];
        const icono = d.tipo === "foto" ? "imagen" : "documento";
        if (!d.subido) {
          return (
            <figure key={d.tipo}>
              <div className="cl-foto px-g2-falta">
                <Icono nombre={icono} />
              </div>
              <figcaption>{n.falta}</figcaption>
            </figure>
          );
        }
        const paginas = d.paginas ? ` · ${d.paginas} ${d.paginas === 1 ? "página" : "páginas"}` : "";
        return (
          <figure key={d.tipo}>
            <div className="cl-foto">
              <Icono nombre={d.error ? "alerta" : icono} tam={32} />
            </div>
            <figcaption>
              {n.nombre} · {d.formato}
              {paginas}
              <span className="px-g2-ids" style={{ display: "block" }}>
                {fechaHora(d.subido)}
              </span>
              {d.error && (
                <span role="alert" style={{ display: "block" }}>
                  No pudimos abrir {n.que}. Pídele al rifador que la suba de nuevo. <span className="cl-mono">{d.error}</span>
                </span>
              )}
            </figcaption>
          </figure>
        );
      })}
    </div>
  );
}

/** Aviso del cuerpo según el estado: vencida, esperando resultado o pausada. */
function AvisoEstado({ d }: { d: TDetalle }) {
  if (d.estado === "vencida" && d.vence) {
    const faltan = d.documentos.filter((x) => !x.subido).map((x) => NOMBRE_DOCUMENTO[x.tipo].que);
    const nada = faltan.length === d.documentos.length;
    return (
      <div className="cl-aviso cl-aviso--alerta" role="note">
        <Icono nombre="alerta" />
        <p>
          La entrega venció el <span className="cl-dato">{fechaDia(d.vence)}</span>.
          {nada ? " El rifador no ha subido el acta ni la declaración." : faltan.length > 0 ? ` Falta ${faltan.join(", ")}.` : ""}
        </p>
      </div>
    );
  }
  if (d.estado === "esperando_resultado") {
    return (
      <div className="cl-aviso" role="note">
        <Icono nombre="reloj" />
        <p>
          El sorteo del <span className="cl-dato">{fechaDia(d.rifa.sorteo)}</span> está por confirmar en Sorteos. Cuando se confirme, aquí verás al ganador y la
          fecha límite.
        </p>
      </div>
    );
  }
  if (d.pausada) {
    return (
      <div className="cl-aviso cl-aviso--alerta" role="note">
        <Icono nombre="alerta" />
        <p>
          La entrega está pausada por una alerta de fraude{d.alerta ? <> (<span className="cl-dato">{d.alerta}</span>)</> : null}. No se puede cerrar hasta que se
          resuelva.
        </p>
      </div>
    );
  }
  return null;
}

function Ganador({ d, equipo }: { d: TDetalle; equipo: Persona[] }) {
  const g = d.ganadorDatos;
  const u = g?.usuario ?? d.ganador;
  if (!u) return null;
  const r = d.resultado;
  return (
    <section className="px-g2-seccion" aria-label="Ganador">
      <h3 className="cl-oculto">Ganador</h3>
      <div className="px-g2-ganador">
        <span className="cl-etiqueta cl-etiqueta--ganador">
          <Icono nombre="ganador" tam={16} />
          Ganador
        </span>
        <span className="cl-cuerpo-fuerte">{u.nombre ?? u.alias}</span>
        <span className="px-g2-ids">
          {u.alias} · {u.id}
        </span>
      </div>
      <dl className="cl-datos">
        {d.boleto !== undefined && (
          <div>
            <dt>Boleto</dt>
            <dd className="cl-dato">N.º {boleto(d.boleto, d.rifa.boletos)}</dd>
          </div>
        )}
        {r && (
          <div>
            <dt>Resultado</dt>
            <dd>
              Premio mayor <span className="cl-dato">{r.premioMayor}</span> · {r.cifras} últimas cifras: <span className="cl-dato">{r.numero}</span>
            </dd>
          </div>
        )}
        {r && (
          <div>
            <dt>Sorteo confirmado</dt>
            <dd>
              <span className="cl-dato">{fechaHora(r.confirmado)}</span> · {r.fuentes === 2 ? "dos fuentes" : "una fuente"}
            </dd>
          </div>
        )}
        {g && (
          <>
            <div>
              <dt>Identidad verificada</dt>
              <dd>
                <span className="cl-dato">{fechaHora(g.verificado.cuando)}</span> · {nombrePersona(g.verificado.quien, equipo)}
              </dd>
            </div>
            <div>
              <dt>Documento</dt>
              <dd>{g.documentoCoincide ? "Coincide con el boleto nominativo" : "No coincide con el boleto nominativo"}</dd>
            </div>
            <div>
              <dt>Mayor de 18</dt>
              <dd>{g.mayorDeEdad ? "Sí" : "No"}</dd>
            </div>
          </>
        )}
        {d.codigo && (
          <div>
            <dt>Código de verificación</dt>
            <dd>
              <CodigoVerificacion codigo={d.codigo} />
            </dd>
          </div>
        )}
      </dl>
      {g?.datos && (
        <>
          <h4 className="cl-cuerpo-fuerte">Datos del jugador</h4>
          <DatosJugador datos={g.datos} />
        </>
      )}
      {d.reclamo && (
        <p className="px-g2-cita">
          <span className="cl-mono">
            {d.reclamo.id} · {d.reclamo.usuario.alias}
          </span>{" "}
          · {d.reclamo.asunto}.{" "}
          <a className="px-g2-enlace" href={`/reclamos?id=${d.reclamo.id}`}>
            Ver caso
          </a>
        </p>
      )}
    </section>
  );
}

function Premio({ d }: { d: TDetalle }) {
  const p = d.premio;
  return (
    <Seccion titulo="Premio">
      <dl className="cl-datos">
        <div>
          <dt>Valor</dt>
          <dd className="cl-dato">{pesos(p.valor)}</dd>
        </div>
        <div>
          <dt>Lugar de entrega</dt>
          <dd>{p.lugar}</dd>
        </div>
        <div>
          <dt>Factura</dt>
          <dd>
            <ConMono texto={p.factura} />
          </dd>
        </div>
        {p.serial && (
          <div>
            <dt>{p.serial.etiqueta}</dt>
            <dd className="cl-dato">{p.serial.valor}</dd>
          </div>
        )}
        {d.estadoPremio && (
          <div>
            <dt>Estado del premio</dt>
            <dd>
              <EstadoPremioDato estado={d.estadoPremio} {...(d.prescribe ? { prescribe: d.prescribe } : {})} />
            </dd>
          </div>
        )}
        <div>
          <dt>Póliza</dt>
          <dd>
            Vigente hasta <span className="cl-dato">{fechaDia(p.polizaHasta)}</span>
          </dd>
        </div>
      </dl>
    </Seccion>
  );
}

function Seguimiento({ d }: { d: TDetalle }) {
  return (
    <Seccion titulo="Seguimiento">
      {d.plazoDeclaracion && <PlazoDeclaracionLinea plazo={d.plazoDeclaracion} />}
      <ol className="cl-pasos px-g2-pasos-negros">
        {d.seguimiento.map((s, i) => {
          const observacion = !s.hecho && d.estado === "vencida" && i < d.seguimiento.length - 1;
          const clase = s.hecho ? "is-hecho" : observacion ? "is-observacion" : "is-pendiente";
          const linea = [s.cuando ? fechaHora(s.cuando) : "", s.detalle ?? ""].filter(Boolean).join(" · ");
          return (
            <li key={`${s.texto}-${i}`} className={`cl-paso ${clase}`}>
              <span className="cl-paso__marca">
                {s.hecho && <Icono nombre="check" />}
                {observacion && <Icono nombre="alerta" />}
              </span>
              <div>
                <p className="cl-paso__titulo">
                  {s.texto}
                  <span className="cl-oculto">{s.hecho ? " (hecho)" : " (pendiente)"}</span>
                </p>
                {linea && <p className="cl-paso__fecha">{linea}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </Seccion>
  );
}

export function DetalleEntrega({
  d,
  sesion,
  equipo,
  parametros,
  accion,
}: {
  d: TDetalle;
  sesion: Sesion;
  equipo: Persona[];
  parametros: Parametros;
  accion?: string;
}) {
  const volver = urlCon(RUTA, parametros, { accion: undefined, motivo: undefined });
  const con = (a: string) => urlCon(RUTA, parametros, { accion: a, motivo: undefined });
  const ac = d.acciones;
  const puedeCerrar = ac.cerrar === true;
  const vencida = d.estado === "vencida";
  const nombres: Record<string, string> = { [d.rifa.rifadorId]: d.rifa.rifador };
  if (d.ganador) nombres[d.ganador.id] = d.ganador.alias;
  if (d.reclamo) nombres[d.reclamo.usuario.id] = d.reclamo.usuario.alias;
  const ganador = d.ganadorDatos?.usuario ?? d.ganador;
  const hayDocumentos = d.documentos.some((x) => !!x.subido);
  const valorPago = <span className="cl-mono">{pesos(d.desembolso.valor)}</span>;
  const motivoInicial = typeof parametros.motivo === "string" ? parametros.motivo : undefined;

  const declaracion = d.declaracion ? (
    <p className="px-g2-cita">
      <ConMono texto={d.declaracion} />
    </p>
  ) : undefined;

  return (
    <aside className="cl-detalle" aria-label={`Detalle de la entrega ${d.rifa.id}`}>
      <div className="cl-detalle__cabeza">
        <span className="px-g2-ids">
          {d.rifa.id} · {d.rifa.rifador}
          <br />
          {NOMBRE_LOTERIA[d.rifa.loteria]} · {fechaHora(d.rifa.sorteo)}
        </span>
        <h2 className="cl-h3">{d.rifa.nombre}</h2>
        <div className="px-g2-etiquetas">
          <EtiquetaG2 etiqueta={ETIQUETA_ENTREGA[d.estado]} />
          {vencida ? (
            <span className="cl-etiqueta cl-etiqueta--neutra">
              Desembolso {ETIQUETA_DESEMBOLSO[d.desembolso.estado].texto.toLowerCase()} · <span className="cl-mono">{pesos(d.desembolso.valor)}</span>
            </span>
          ) : d.estado === "cerrada" && d.cerrada ? (
            <span className="cl-etiqueta cl-etiqueta--neutra">
              Cerrada <span className="cl-mono">{fechaHora(d.cerrada)}</span>
            </span>
          ) : d.vence ? (
            <span className="cl-etiqueta cl-etiqueta--pendiente">
              Vence <span className="cl-mono">{fechaDia(d.vence)}</span>
            </span>
          ) : null}
          {d.pausada && <EtiquetaG2 etiqueta={{ texto: "Entrega pausada", tono: "alerta" }} />}
        </div>
      </div>

      <div className="cl-detalle__cuerpo">
        <AvisoEstado d={d} />
        {d.plazoDeclaracion && <AvisoDeclaracionVencida plazo={d.plazoDeclaracion} />}
        {vencida && d.sugerencia && <SugerenciaG2 sugerencia={d.sugerencia} />}
        <Ganador d={d} equipo={equipo} />
        {!vencida && d.sugerencia && <SugerenciaG2 sugerencia={d.sugerencia} />}
        {d.estado !== "esperando_resultado" && (
          <RevisionEntrega
            documentos={<Documentos documentos={d.documentos} />}
            declaracion={declaracion}
            revision={hayDocumentos ? d.revision : []}
            cierre={
              puedeCerrar
                ? {
                    abierto: accion === "cerrar",
                    hrefCerrar: volver,
                    rifa: d.rifa.id,
                    accion: cerrarEntrega,
                    texto: (
                      <>
                        La rifa <span className="cl-dato">{d.rifa.id}</span> pasa a Premio entregado y Finanzas podrá aprobar el pago de{" "}
                        <span className="cl-dato">{pesos(d.desembolso.valor)}</span> a {conPunto(d.rifa.rifador)}{ganador ? ` ${ganador.nombre ?? ganador.alias} recibe la constancia en su app.` : ""}
                      </>
                    ),
                  }
                : null
            }
          />
        )}
        <Premio d={d} />
        <Seguimiento d={d} />
        <HistorialG2 eventos={d.historial} equipo={equipo} nombres={nombres} hrefBitacora={`/bitacora?rifa=${d.rifa.id}`} />
      </div>

      <BarraEntrega d={d} sesion={sesion} con={con} valorPago={valorPago} motivoInicial={motivoInicial} parametros={parametros} />

      {ac.pedirCorreccion === true && (
        <DialogoDinero
          titulo="¿Pedir una corrección al rifador?"
          abierto={accion === "corregir"}
          hrefCerrar={volver}
          accion={pedirCorreccion}
          ocultos={{ rifa: d.rifa.id }}
          textoBoton="Pedir corrección"
          texto={
            <>
              Le escribimos a {d.rifa.rifador} con lo que falta.
              {d.vence ? (
                <>
                  {" "}
                  La fecha límite no cambia: <span className="cl-dato">{fechaDia(d.vence)}</span>.
                </>
              ) : null}
            </>
          }
          motivo={{ opciones: MOTIVOS_DINERO.pedir_correccion }}
        />
      )}
      {ac.abrirCasoIncumplimiento === true && (
        <DialogoDinero
          titulo="¿Abrir un caso de incumplimiento?"
          abierto={accion === "incumplimiento"}
          hrefCerrar={volver}
          accion={abrirCasoIncumplimiento}
          ocultos={{ rifa: d.rifa.id }}
          textoBoton="Abrir caso"
          texto={
            <>
              Se abre un caso en Reclamos y fraude contra {d.rifa.rifador} por la entrega de <span className="cl-dato">{d.rifa.id}</span>. Lo resuelve una persona del
              equipo.
            </>
          }
          motivo={{ opciones: MOTIVOS_DINERO.caso_incumplimiento, ...(motivoInicial ? { valorCodigo: motivoInicial } : {}) }}
        />
      )}
      {ac.escribirAlRifador === true && (
        <DialogoDinero
          titulo={`Escribir a ${d.rifa.rifador}`}
          abierto={accion === "escribir"}
          hrefCerrar={volver}
          accion={escribirAlRifador}
          ocultos={{ rifa: d.rifa.id }}
          textoBoton="Enviar mensaje"
          texto={
            <>
              Le llega por la rifa <span className="cl-dato">{d.rifa.id}</span>. Queda en la bitácora.
            </>
          }
        >
          <div className="cl-campo">
            <label className="cl-campo__etiqueta" htmlFor="a8-mensaje-rifador">
              Mensaje
            </label>
            <span className="cl-entrada">
              <textarea id="a8-mensaje-rifador" name="mensaje" rows={4} required maxLength={1000} />
            </span>
          </div>
        </DialogoDinero>
      )}
    </aside>
  );
}

/** Barra de acciones fija según el estado: cerrar, caso de incumplimiento, ir a Sorteos u otras. */
function BarraEntrega({
  d,
  sesion,
  con,
  valorPago,
  motivoInicial,
  parametros,
}: {
  d: TDetalle;
  sesion: Sesion;
  con: (a: string) => string;
  valorPago: ReactNode;
  motivoInicial?: string;
  parametros: Parametros;
}) {
  const ac = d.acciones;
  const escribir =
    ac.escribirAlRifador === true ? (
      <Link className="px-g2-enlace" href={con("escribir")} scroll={false}>
        Escribir al rifador
      </Link>
    ) : null;

  if (d.estado === "esperando_resultado") {
    return (
      <div className="cl-acciones">
        <Link className="px-g2-enlace" href={`/sorteos?id=${d.rifa.id}`}>
          Ir a Sorteos
        </Link>
      </div>
    );
  }

  if (d.estado === "cerrada") {
    return (
      <div className="cl-acciones">
        <p className="px-g2-nota">
          Entrega cerrada{d.cerrada ? <> el <span className="cl-mono">{fechaHora(d.cerrada)}</span></> : null}. Finanzas puede pedir y aprobar el pago de {valorPago} a{" "}
          {conPunto(d.rifa.rifador)}
        </p>
      </div>
    );
  }

  if (ac.cerrar === true) {
    return (
      <div className="cl-acciones">
        <p className="px-g2-nota">
          Al cerrar, Finanzas puede pagar {valorPago} a {conPunto(d.rifa.rifador)}
        </p>
        <div className="px-g2-acciones-fila">
          <Link className="cl-btn" href={con("cerrar")} scroll={false}>
            Cerrar entrega
          </Link>
          {ac.pedirCorreccion === true && (
            <Link className="cl-btn cl-btn--secundario" href={con("corregir")} scroll={false}>
              Pedir corrección
            </Link>
          )}
        </div>
        {escribir}
      </div>
    );
  }

  if (d.estado === "vencida" && ac.abrirCasoIncumplimiento === true) {
    const conservar = Object.entries(parametros).filter(([k, v]) => !["accion", "motivo"].includes(k) && typeof v === "string" && v !== "");
    const sancion = tienePermiso(sesion, "sanciones.ver");
    return (
      <div className="cl-acciones">
        <form action="/entregas" method="get" className="px-g2-formulario-barra">
          {conservar.map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v as string} />
          ))}
          {!parametros.id && <input type="hidden" name="id" value={d.rifa.id} />}
          <div className="cl-campo px-g2-motivo">
            <label className="cl-campo__etiqueta" htmlFor="a8-motivo-caso">
              Motivo del caso (obligatorio)
            </label>
            <span className="cl-entrada">
              <select id="a8-motivo-caso" name="motivo" defaultValue={motivoInicial ?? MOTIVOS_DINERO.caso_incumplimiento[0]?.codigo}>
                {MOTIVOS_DINERO.caso_incumplimiento.map((o) => (
                  <option key={o.codigo} value={o.codigo}>
                    {o.texto}
                  </option>
                ))}
              </select>
              <Icono nombre="abajo" />
            </span>
          </div>
          <div className="px-g2-acciones-fila">
            <button type="submit" className="cl-btn cl-btn--bloque" name="accion" value="incumplimiento">
              Abrir caso de incumplimiento
            </button>
          </div>
        </form>
        <div className="px-g2-acciones-fila">
          {sancion && (
            <Link className="cl-btn cl-btn--secundario" href={`/sanciones?q=${encodeURIComponent(d.rifa.rifador)}`}>
              Proponer sanción
            </Link>
          )}
          {ac.escribirAlRifador === true && (
            <Link className="px-g2-enlace px-g2-enlace--16" href={con("escribir")} scroll={false}>
              Escribir al rifador
            </Link>
          )}
        </div>
      </div>
    );
  }

  // Entregas abiertas que todavía no se pueden cerrar (sin agendar, agendadas, sin declaración, en corrección o pausadas).
  if (ac.pedirCorreccion !== true && !escribir) return null;
  return (
    <div className="cl-acciones">
      <p className="px-g2-nota">
        {d.pausada
          ? "No se puede cerrar mientras la entrega esté pausada."
          : "Se puede cerrar cuando el rifador suba el acta, la declaración juramentada y la foto."}
      </p>
      {ac.pedirCorreccion === true && d.documentos.some((x) => !!x.subido) && (
        <div className="px-g2-acciones-fila">
          <Link className="cl-btn cl-btn--secundario" href={con("corregir")} scroll={false}>
            Pedir corrección
          </Link>
        </div>
      )}
      {escribir}
    </div>
  );
}
