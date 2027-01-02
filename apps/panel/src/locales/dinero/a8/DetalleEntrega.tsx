/**
 * A8 · detalle de una entrega: una tarjeta con lo que decide (atraso, cita o documentos),
 * quién ganó, el premio, el seguimiento, el historial y la barra de decisión; y sus diálogos.
 * Lo que el rol o el estado no permite no se muestra (las acciones llegan como
 * `true | Bloqueo` desde el repositorio).
 */
import type { ReactNode } from "react";
import { Avatar, Cifra, Datos, Detalle, ListaReglas, Pliegue, SeccionDetalle } from "@clover/ui-web";
import type { OpcionMotivo, Persona, Sesion } from "@/datos/tipos/comun";
import { sePuedeComparar } from "@/datos/tipos/operacion";
import {
  ETIQUETA_DESEMBOLSO, ETIQUETA_ENTREGA, MOTIVOS_DINERO, textoMotivo,
  type DetalleEntrega as TDetalle, type DocumentoEntrega,
} from "@/datos/tipos/dinero";
import { abrirCasoIncumplimiento, cerrarEntrega, escribirAlRifador, pedirCorreccion } from "@/acciones/dinero";
import { Historial, Razon, Sugerencia } from "@/locales/bloques";
import { urlCon, type Parametros } from "@/locales/cola";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { boleto, cuando, fecha, fechaHora, NOMBRE_LOTERIA, pesos } from "@/locales/formato";
import { BarraDecision, BotonConCandado, BotonEnlace, EnlaceTexto } from "@/locales/marco";
import { MiniPremio } from "@/locales/MiniPremio";
import { ImagenesIdentidad, VisorComparar } from "@/locales/operacion/identidad";
import { hrefDocumentoRifa, hrefGuardado } from "@/locales/servidor/enlaces";
import { Etiq } from "@/locales/operacion/piezas";
import { tienePermiso } from "@/reglas/permisos";
import { DialogoDinero } from "../DialogoDinero";
import { conNombres, conPunto, dia, nombrePersona, Nota, Pasos, pesosJuntos, type PasoLinea } from "../piezas";
import { CampoMensaje } from "./CampoMensaje";
import { fotoDe, MensajeDe } from "@/locales/moderacion/conversacion";
import { AvisoDeclaracionVencida, DatosJugador, documentoCorto, filasEstadoPremio, NotaCodigo, textoPlazoDeclaracion, viveEn } from "./coljuegos";
import { AvisoPausa, DialogosPorPremio, LoQueLeyo, OtrasAcciones, PasosVivienda, PremiosDelCombo } from "./PorPremio";
import { RevisionEntrega } from "./RevisionEntrega";
import { diasDeAtraso, enumerar, NOMBRE_DOCUMENTO, RUTA, textoCita } from "./util";

const hayDocumentos = (d: TDetalle) => d.documentos.some((x) => !!x.subido);
const faltantes = (d: TDetalle) => d.documentos.filter((x) => !x.subido).map((x) => NOMBRE_DOCUMENTO[x.tipo].que);
const nombreGanador = (d: TDetalle) => {
  const u = d.ganadorDatos?.usuario ?? d.ganador;
  return u ? (u.nombre ?? u.alias) : undefined;
};

// ───────────────────────────── Secciones ─────────────────────────────

function Etiquetas({ d }: { d: TDetalle }) {
  const e = ETIQUETA_ENTREGA[d.estado];
  const pago = d.desembolso.estado;
  return (
    <>
      {d.pausada && <Etiq texto="En pausa" tono="activa" icono="pausa" />}
      {d.estado === "vencida" ? (
        <Etiq texto="Vencida" tono="activa" icono="reloj" />
      ) : d.estado === "agendada" ? (
        <Etiq texto="Agendada" tono="exito" icono="fecha" />
      ) : d.estado === "acta_por_revisar" ? (
        <Etiq texto={e.texto} tono="activa" />
      ) : d.estado === "cerrada" ? (
        <Etiq texto={e.texto} tono="exito" icono="check" />
      ) : d.estado === "prescrito" ? (
        <Etiq texto={e.texto} tono="alerta" />
      ) : (
        !d.pausada && <Etiq texto={d.estado === "esperando_resultado" ? "Esperando el resultado" : e.texto} />
      )}
      {d.estado === "vencida" && (
        <Etiq texto={`Pago ${ETIQUETA_DESEMBOLSO[pago].texto.toLowerCase()}`} {...(pago === "retenido" ? { icono: "candado" } : {})} />
      )}
      {d.alerta && (d.pausada || d.estado === "por_agendar") && <Etiq texto={`Alerta ${d.alerta}`} tono="alerta" />}
    </>
  );
}

function vence(d: TDetalle, hoy: string): { etiqueta: string; valor: string } {
  if (d.cerrada) return { etiqueta: "Cerrada", valor: fecha(d.cerrada) === dia(hoy) ? cuando(d.cerrada, `${hoy}T23:00:00-05:00`) : fecha(d.cerrada) };
  if (!d.vence) return { etiqueta: "Se fija", valor: "Al confirmar" };
  return { etiqueta: d.estado === "vencida" ? "Venció" : "Vence", valor: dia(d.vence) };
}

/** La cifra que decide: los días de atraso o la cita. */
function CifraEntrega({ d, hoy }: { d: TDetalle; hoy: string }) {
  if (d.estado === "vencida" && d.vence) {
    const n = diasDeAtraso(d.vence, hoy);
    const faltan = faltantes(d);
    return (
      <SeccionDetalle>
        <Cifra
          etiqueta="Días de atraso"
          valor={`${n} ${n === 1 ? "día" : "días"}`}
          detalle={
            faltan.length === d.documentos.length
              ? "El rifador no ha subido el acta ni la declaración"
              : faltan.length > 0
                ? `El rifador no ha subido ${enumerar(faltan)}`
                : "Los documentos están completos"
          }
          {...(faltan.length > 0 ? { className: "pn-cifra-falla" } : {})}
        />
      </SeccionDetalle>
    );
  }
  if (d.estado === "agendada" && d.agendada) {
    return (
      <SeccionDetalle>
        <Cifra etiqueta="Se entrega" valor={textoCita(d.agendada, hoy)} detalle={`${d.premio.lugar ? `${d.premio.lugar} · s` : "S"}in costo para quien ganó`} />
      </SeccionDetalle>
    );
  }
  return null;
}

/** Entrega en pausa o tocada por un caso abierto en Reclamos y fraude. */
function AvisoCaso({ d }: { d: TDetalle }) {
  if (!d.alerta && (!d.pausada || d.pausa)) return null;
  return (
    <SeccionDetalle>
      <Nota {...(d.alerta ? { accion: <EnlaceTexto href={hrefCaso(d)}>{d.pausada ? "Ver la alerta" : "Ver el caso"}</EnlaceTexto> } : {})}>
        {d.pausada ? (
          <>
            <b>La entrega está en pausa por una alerta de fraude.</b> {d.alerta ? "No avanza hasta que se decida." : "La pausó una decisión de Reclamos y fraude."}
          </>
        ) : (
          `Hay un caso abierto sobre esta entrega: ${d.alerta}.`
        )}
      </Nota>
    </SeccionDetalle>
  );
}

const hrefCaso = (d: TDetalle) => (d.pausada ? `/reclamos?pestana=alertas&id=${d.alerta}` : `/reclamos?id=${d.alerta}`);

function detalleDocumento(x: DocumentoEntrega): ReactNode {
  if (!x.subido) return "El rifador no lo ha subido";
  const paginas = x.paginas ? ` · ${x.paginas} ${x.paginas === 1 ? "página" : "páginas"}` : "";
  return (
    <>
      {`${fechaHora(x.subido)} · ${x.formato}${paginas}`}
      {x.error && (
        <span className="pn-renglon" role="alert">
          No pudimos abrir {NOMBRE_DOCUMENTO[x.tipo].que}. Pídele al rifador que la suba de nuevo. {x.error}
        </span>
      )}
    </>
  );
}

/** «Subida» y, si se puede abrir, «Ver»: quien cierra tiene que poder comprobar las firmas y la foto. */
function estadoDocumento(d: TDetalle, x: DocumentoEntrega): ReactNode {
  if (x.error) return "No abre";
  if (!x.subido) return "Falta";
  const href = x.tipo === "acta" ? x.archivo && hrefDocumentoRifa(d.rifa.id, x.archivo) + (d.cual ? `&premio=${encodeURIComponent(d.cual.id)}` : "") : hrefGuardado(x.archivo);
  if (!href) return "Subida";
  return (
    <span className="pn-doc-estado">
      Subida
      <a className="cl-btn cl-btn--secundario cl-btn--compacto" href={href} target="_blank" rel="noopener noreferrer" aria-label={`Ver ${NOMBRE_DOCUMENTO[x.tipo].que}`}>
        Ver
      </a>
    </span>
  );
}

function Documentos({ d }: { d: TDetalle }) {
  const plazo = d.plazoDeclaracion;
  const lista = (
    <ListaReglas
      reglas={d.documentos.map((x) => ({
        clave: x.tipo,
        texto: NOMBRE_DOCUMENTO[x.tipo].nombre,
        detalle: detalleDocumento(x),
        estado: x.subido && !x.error ? "cumple" : "no-cumple",
        dice: estadoDocumento(d, x),
      }))}
    />
  );
  // Nadie espera documentos todavía: van plegados.
  if (!hayDocumentos(d) && d.estado !== "vencida") {
    return (
      <SeccionDetalle>
        <Pliegue icono={null} titulo="Documentos de la entrega" detalle="El rifador no ha subido ninguno">
          {lista}
        </Pliegue>
      </SeccionDetalle>
    );
  }
  return (
    <SeccionDetalle titulo="Documentos de la entrega">
      {plazo && <AvisoDeclaracionVencida plazo={plazo} />}
      {lista}
      {plazo && <p className="pn-pequeno pn-tenue">{textoPlazoDeclaracion(plazo)}</p>}
    </SeccionDetalle>
  );
}

function Ganador({ d, equipo, hrefDatos, hrefComparar }: { d: TDetalle; equipo: Persona[]; hrefDatos: string; hrefComparar: string }) {
  const g = d.ganadorDatos;
  const u = g?.usuario ?? d.ganador;
  if (!u) return null;
  const r = d.resultado;
  const nombre = u.nombre ?? u.alias;
  const caso = d.reclamo;
  const suyo = caso?.usuario.id === u.id;
  const enlaceCaso = caso && <EnlaceTexto href={`/reclamos?id=${caso.id}`}>{suyo ? caso.id : "Ver el caso"}</EnlaceTexto>;
  return (
    <SeccionDetalle titulo="Ganador" {...(g?.datos ? { accion: <EnlaceTexto href={hrefDatos}>Todos los datos</EnlaceTexto> } : {})}>
      <div className="pn-ganador">
        <Avatar nombre={nombre} decorativo {...fotoDe(u.id)} />
        <div className="pn-ganador__quien">
          <b>{nombre}</b>
          <p>
            @{u.alias} · {u.id}
            {suyo && <> · abrió el caso {enlaceCaso}</>}
          </p>
        </div>
        {d.boleto !== undefined && (
          <div className="pn-ganador__boleto">
            <span className="cl-cifra__nombre">Boleto</span>
            <b className="pn-boleto pn-boleto--gana">{boleto(d.boleto, d.rifa.boletos)}</b>
          </div>
        )}
      </div>
      <Datos
        filas={[
          ...(r
            ? [{ etiqueta: "Resultado", valor: `${r.premioMayor} · ${r.cifras} últimas cifras`, nota: `Confirmado el ${fechaHora(r.confirmado)} con ${r.fuentes === 2 ? "dos fuentes" : "una fuente"}` }]
            : []),
          g
            ? g.sinVerificar
              ? { etiqueta: "Identidad", valor: g.sinVerificar }
              : { etiqueta: "Identidad", valor: "Verificada", nota: [g.verificado.cuando && fechaHora(g.verificado.cuando), g.verificado.quien && nombrePersona(g.verificado.quien, equipo)].filter(Boolean).join(" · ") }
            : { etiqueta: "Identidad", valor: "Por verificar" },
          ...(g?.mayorDeEdad !== undefined ? [{ etiqueta: "Mayor de 18", valor: g.mayorDeEdad ? "Sí" : "No" }] : []),
          ...(g?.documentoCoincide !== undefined
            ? [
                {
                  etiqueta: "Documento",
                  valor: g.datos ? documentoCorto(g.datos) : g.documentoCoincide ? "Coincide" : "No coincide",
                  nota: g.documentoCoincide ? "Coincide con el boleto nominativo" : <span className="pn-falla">No coincide con el boleto nominativo</span>,
                },
              ]
            : []),
          ...(g?.datos && viveEn(g.datos) ? [{ etiqueta: "Vive en", valor: viveEn(g.datos) }] : []),
          ...(d.codigo ? [{ etiqueta: "Código de entrega", valor: d.codigo.visible, nota: <NotaCodigo codigo={d.codigo} /> }] : []),
        ]}
      />
      {g?.imagenes && (
        <div className="pn-ganador__fotos">
          <ImagenesIdentidad imagenes={g.imagenes} />
          {sePuedeComparar(g.imagenes) && (
            <BotonEnlace compacto icono="ojo" href={hrefComparar}>
              Comparar lado a lado
            </BotonEnlace>
          )}
        </div>
      )}
      {caso && (
        <p className="pn-pequeno pn-tenue pn-aviso-paso">
          Caso {caso.id}
          {suyo ? "" : `, de ${caso.usuario.alias}`}: {conPunto(caso.asunto)} {!suyo && enlaceCaso}
        </p>
      )}
    </SeccionDetalle>
  );
}

function DatosPremio({ d }: { d: TDetalle }) {
  const p = d.premio;
  const entregado = d.documentos.some((x) => x.tipo === "acta" && !!x.subido);
  return (
    <Datos
      filas={[
        { etiqueta: "Valor", valor: pesos(p.valor, d.rifa.moneda) },
        ...(p.lugar ? [{ etiqueta: entregado ? "Entregado en" : "Se entrega en", valor: p.lugar }] : []),
        ...(p.factura ? [{ etiqueta: "Factura", valor: p.factura }] : []),
        ...(p.serial ? [{ etiqueta: p.serial.etiqueta, valor: p.serial.valor }] : []),
        ...(d.estadoPremio ? filasEstadoPremio(d.estadoPremio, d.prescribe) : []),
        ...(p.polizaHasta ? [{ etiqueta: "Póliza", valor: `Hasta ${dia(p.polizaHasta)}` }] : []),
        { etiqueta: "Pago al rifador", valor: pesos(d.desembolso.valor, d.rifa.moneda), nota: ETIQUETA_DESEMBOLSO[d.desembolso.estado].texto },
      ]}
    />
  );
}

/** Los pasos hechos, el que sigue y, si se venció el plazo, el que falló. */
export function pasosEntrega(d: Pick<TDetalle, "seguimiento" | "estado" | "vence">): PasoLinea[] {
  const sigue = d.seguimiento.findIndex((s) => !s.hecho);
  const ultimo = d.seguimiento.length - 1;
  return d.seguimiento.map((s, i) => {
    const detalle = [s.cuando ? fechaHora(s.cuando) : "", s.detalle ?? ""].filter(Boolean).join(" · ");
    if (s.hecho) return { estado: "hecho", titulo: s.texto, ...(detalle ? { detalle } : {}) };
    if (i !== sigue) return { estado: "falta", titulo: s.texto, ...(detalle ? { detalle } : {}) };
    if (i === ultimo) return { estado: "ahora", titulo: "Cerrar la entrega", ...(d.vence ? { detalle: `${d.estado === "vencida" ? "El plazo venció el" : "Antes del"} ${dia(d.vence)}` } : {}) };
    return { estado: d.estado === "vencida" ? "falla" : "ahora", titulo: s.texto, ...(detalle ? { detalle } : {}) };
  });
}

// ───────────────────────────── Barra de decisión ─────────────────────────────

function Barra({ d, sesion, con }: { d: TDetalle; sesion: Sesion; con: (a: string) => string }) {
  const ac = d.acciones;
  const pago = pesosJuntos(d.desembolso.valor, d.rifa.moneda);
  const escribir = (texto = "Escribir al rifador") => ac.escribirAlRifador === true && <BotonEnlace href={con("escribir")}>{texto}</BotonEnlace>;

  if (d.estado === "esperando_resultado") {
    return (
      <BarraDecision>
        <BotonEnlace tono="negro" href={`/sorteos?id=${d.rifa.id}`}>
          Ir a Sorteos
        </BotonEnlace>
      </BarraDecision>
    );
  }

  if (d.estado === "cerrada") {
    const porPedir = d.desembolso.estado === "por_pedir";
    return (
      <BarraDecision
        responsable={
          porPedir ? `Finanzas ya puede pagar ${pago} a ${conPunto(d.rifa.rifador)}` : `Pago de ${pago} a ${d.rifa.rifador}: ${ETIQUETA_DESEMBOLSO[d.desembolso.estado].texto.toLowerCase()}.`
        }
      >
        {porPedir && tienePermiso(sesion, "finanzas.pedir") ? (
          <BotonEnlace tono="negro" href={`/finanzas?id=${d.rifa.id}&accion=pedir`}>
            Pedir el desembolso
          </BotonEnlace>
        ) : (
          tienePermiso(sesion, "finanzas.ver") && <BotonEnlace href={`/finanzas?id=${d.rifa.id}`}>Ver el desembolso</BotonEnlace>
        )}
      </BarraDecision>
    );
  }

  if (ac.decidirGanador === true) {
    return (
      <BarraDecision responsable="El sistema no pudo confirmar que es la misma persona.">
        <BotonEnlace tono="rechazar" href={con("ganador-no")}>
          Rechazar
        </BotonEnlace>
        <BotonEnlace tono="aprobar" href={con("ganador-si")}>
          Verificar a quien ganó
        </BotonEnlace>
      </BarraDecision>
    );
  }

  if (ac.cerrar === true) {
    return (
      <BarraDecision responsable={`Al cerrar, Finanzas puede pagar ${pago}.`}>
        {escribir("Escribir")}
        {ac.pedirCorreccion === true && <BotonEnlace href={con("corregir")}>Pedir corrección</BotonEnlace>}
        <BotonEnlace tono="aprobar" href={con("cerrar")}>
          Cerrar la entrega
        </BotonEnlace>
      </BarraDecision>
    );
  }

  if (d.estado === "vencida" && ac.abrirCasoIncumplimiento === true) {
    return (
      <BarraDecision>
        {tienePermiso(sesion, "sanciones.ver") && (
          <BotonEnlace tono="rechazar" href={`/sanciones?q=${encodeURIComponent(d.rifa.rifador)}`}>
            Proponer sanción
          </BotonEnlace>
        )}
        {escribir()}
        {d.incumplimiento ? (
          <BotonEnlace tono="negro" href={`/reclamos?id=${d.incumplimiento.caso}`}>
            Ver el caso {d.incumplimiento.caso}
          </BotonEnlace>
        ) : (
          <BotonEnlace tono="negro" href={con("incumplimiento")}>
            Abrir caso de incumplimiento
          </BotonEnlace>
        )}
      </BarraDecision>
    );
  }

  // Entregas abiertas que todavía no se pueden cerrar (sin agendar, agendadas, sin declaración, en corrección o en pausa).
  if (ac.pedirCorreccion !== true && ac.escribirAlRifador !== true) return null;
  const corregir = ac.pedirCorreccion === true && hayDocumentos(d);
  if (d.pausada) {
    return (
      <BarraDecision responsable="No se puede cerrar mientras esté en pausa.">
        {escribir()}
        {corregir && <BotonEnlace href={con("corregir")}>Pedir corrección</BotonEnlace>}
        {d.alerta && tienePermiso(sesion, "reclamos.ver") && (
          <BotonEnlace tono="negro" href={hrefCaso(d)}>
            Ir a la alerta
          </BotonEnlace>
        )}
      </BarraDecision>
    );
  }
  if (!hayDocumentos(d)) return <BarraDecision responsable="Nada que decidir hasta que suban el acta.">{escribir()}</BarraDecision>;
  return (
    <BarraDecision notas={<Razon id="a8-cerrar-razon">Se cierra cuando estén el acta, la declaración y la foto.</Razon>}>
      {escribir()}
      {corregir && (
        <BotonEnlace tono="negro" href={con("corregir")}>
          Pedir corrección
        </BotonEnlace>
      )}
      <BotonConCandado id="a8-cerrar">Cerrar</BotonConCandado>
    </BarraDecision>
  );
}

// ───────────────────────────── Diálogos ─────────────────────────────

function Dialogos({ d, volver, accion, motivoInicial }: { d: TDetalle; volver: string; accion?: string; motivoInicial?: string }) {
  const ac = d.acciones;
  const datos = d.ganadorDatos?.datos;
  const comun = { hrefCerrar: volver, ocultos: { rifa: d.rifa.id, ...(d.cual ? { premio: d.cual.id } : {}) } };
  const motivoCaso = motivoInicial ?? (d.estado === "vencida" ? "entrega_vencida" : undefined);
  return (
    <>
      {ac.pedirCorreccion === true && (
        <DialogoDinero
          {...comun}
          titulo="¿Pedir una corrección al rifador?"
          abierto={accion === "corregir"}
          accion={pedirCorreccion}
          textoBoton="Pedir la corrección"
          texto={`Le escribimos a ${d.rifa.rifador} con lo que falta.${d.vence ? ` La fecha límite no cambia: ${dia(d.vence)}.` : ""}`}
          motivo={{ opciones: MOTIVOS_DINERO.pedir_correccion }}
        />
      )}
      {ac.abrirCasoIncumplimiento === true && !d.incumplimiento && (
        <DialogoDinero
          {...comun}
          titulo="¿Abrir un caso de incumplimiento?"
          abierto={accion === "incumplimiento"}
          accion={abrirCasoIncumplimiento}
          textoBoton="Abrir el caso"
          texto={`Queda en Reclamos y fraude, contra ${conPunto(d.rifa.rifador)}${d.desembolso.estado === "retenido" ? ` El pago de ${pesosJuntos(d.desembolso.valor, d.rifa.moneda)} sigue retenido.` : ""}`}
          motivo={{ opciones: MOTIVOS_DINERO.caso_incumplimiento, ...(motivoCaso ? { valorCodigo: motivoCaso } : {}) }}
        />
      )}
      {ac.escribirAlRifador === true && (
        <DialogoDinero
          {...comun}
          titulo={`Escríbele a ${d.rifa.rifador}`}
          abierto={accion === "escribir"}
          accion={escribirAlRifador}
          textoBoton="Enviar"
          texto={`Le llega por la rifa ${d.rifa.id}. Queda en la bitácora.`}
        >
          <CampoMensaje />
        </DialogoDinero>
      )}
      {datos && (
        <Dialogo
          titulo={`Datos de ${nombreGanador(d)}`}
          abierto={accion === "datos"}
          hrefCerrar={volver}
          ancho={560}
          detalle="Los pide la norma para reportar premios. Del documento solo se ven las últimas cuatro cifras."
        >
          <div className="pn-dialogo__forma">
            <DatosJugador datos={datos} />
            <PieDialogo hrefCerrar={volver} cancelar="Cerrar" />
          </div>
        </Dialogo>
      )}
    </>
  );
}

// ───────────────────────────── Detalle ─────────────────────────────

const SIN_MOTIVOS = { plazo: [], ganador: [] };

export function DetalleEntrega({
  d,
  sesion,
  equipo,
  parametros,
  accion,
  plazoDias,
  motivos = SIN_MOTIVOS,
  documentos,
}: {
  d: TDetalle;
  sesion: Sesion;
  equipo: Persona[];
  parametros: Parametros;
  accion?: string;
  /** Días que tiene el rifador para entregar desde que se confirma el sorteo. */
  plazoDias: number;
  /** Listas de motivos del servidor. */
  motivos?: { plazo: OpcionMotivo[]; ganador: OpcionMotivo[] };
  /** Lo que arma el servidor para bajar (acta, declaración…), antes del historial. */
  documentos?: ReactNode;
}) {
  const hoy = sesion.ahora.slice(0, 10);
  const volver = urlCon(RUTA, parametros, { accion: undefined, motivo: undefined });
  const con = (a: string) => urlCon(RUTA, parametros, { accion: a, motivo: undefined });
  const nombres: Record<string, string> = { [d.rifa.rifadorId]: d.rifa.rifador };
  for (const u of [d.ganador, d.reclamo?.usuario]) if (u) nombres[u.id] = u.nombre ?? u.alias;
  const esperando = d.estado === "esperando_resultado";
  const quienGano = nombreGanador(d);
  const sugerencia = d.sugerencia && (
    <SeccionDetalle>
      <Sugerencia sugerencia={d.sugerencia} />
    </SeccionDetalle>
  );
  const seguimiento = <Pasos etiqueta="Seguimiento de la entrega" pasos={pasosEntrega(d)} />;
  const fotos = d.ganadorDatos?.imagenes;

  if (accion === "comparar" && fotos && sePuedeComparar(fotos)) {
    return (
      <VisorComparar nombre={quienGano ?? "Quien ganó"} volver={volver} imagenes={fotos}>
        {d.acciones.decidirGanador === true && (
          <>
            <BotonEnlace tono="rechazar" href={con("ganador-no")}>
              Rechazar
            </BotonEnlace>
            <BotonEnlace tono="aprobar" href={con("ganador-si")}>
              Verificar a quien ganó
            </BotonEnlace>
          </>
        )}
      </VisorComparar>
    );
  }

  return (
    <>
      <Detalle
        titulo={d.cual ? d.cual.nombre : d.rifa.nombre}
        referencia={`${d.cual ? `Premio ${d.cual.orden} de ${d.cual.de} · ` : ""}${d.rifa.id} · ${d.rifa.rifador} · ${NOMBRE_LOTERIA[d.rifa.loteria]}${d.rifa.sorteo ? ` ${fecha(d.rifa.sorteo)}` : ""}`}
        inicio={<MiniPremio nombre={d.rifa.nombre} rifa={d.rifa.id} lado={64} />}
        estado={<Etiquetas d={d} />}
        vence={vence(d, hoy)}
        acciones={<Barra d={d} sesion={sesion} con={con} />}
        aria-label={`Detalle de la entrega ${d.rifa.id}`}
      >
        {esperando ? (
          <>
            <SeccionDetalle>
              <p className="pn-cuerpo">
                Todavía no hay ganador: el resultado está por confirmar en Sorteos. Cuando se confirme, empiezan a correr los {plazoDias} días de entrega.
              </p>
            </SeccionDetalle>
            <SeccionDetalle>
              <Pliegue icono={null} titulo="Premio y seguimiento" detalle={pesos(d.premio.valor, d.rifa.moneda)}>
                <DatosPremio d={d} />
                <div className="pn-aviso-paso">{seguimiento}</div>
              </Pliegue>
            </SeccionDetalle>
          </>
        ) : (
          <>
            <CifraEntrega d={d} hoy={hoy} />
            <AvisoCaso d={d} />
            <AvisoPausa d={d} />
            <PremiosDelCombo d={d} href={(premio) => urlCon(RUTA, parametros, { premio, accion: undefined, motivo: undefined })} />
            {d.correccion && d.estado !== "cerrada" && (
              <SeccionDetalle>
                <Nota icono="info">
                  {nombrePersona(d.correccion.quien, equipo)} pidió una corrección el {fechaHora(d.correccion.cuando)}: {conPunto([textoMotivo(d.correccion.motivo.codigo), d.correccion.motivo.detalle].filter(Boolean).join(". "))}
                </Nota>
              </SeccionDetalle>
            )}
            {(hayDocumentos(d) || d.estado === "vencida") && <Documentos d={d} />}
            <RevisionEntrega
              key={`${d.rifa.id}${d.cual?.id ?? ""}`}
              revision={hayDocumentos(d) ? d.revision : []}
              cierre={
                d.acciones.cerrar === true
                  ? {
                      abierto: accion === "cerrar",
                      hrefCerrar: volver,
                      rifa: d.rifa.id,
                      ...(d.cual ? { premio: d.cual.id } : {}),
                      accion: cerrarEntrega,
                      texto: `Finanzas podrá aprobar el pago de ${pesosJuntos(d.desembolso.valor, d.rifa.moneda)} a ${conPunto(d.rifa.rifador)}${quienGano ? ` ${quienGano} recibe la constancia en su app.` : ""}`,
                    }
                  : null
              }
            />
            {d.mensajes && (
              <SeccionDetalle titulo="Lo que le escribimos al rifador">
                {d.mensajes.map((m) => (
                  <MensajeDe key={m.cuando + m.texto} nombre={m.quien} cuando={m.cuando}>
                    {m.texto}
                  </MensajeDe>
                ))}
              </SeccionDetalle>
            )}
            <LoQueLeyo d={d} />
            {d.estado === "acta_por_revisar" && sugerencia}
            <Ganador d={d} equipo={equipo} hrefDatos={con("datos")} hrefComparar={con("comparar")} />
            {d.estado !== "acta_por_revisar" && sugerencia}
            {d.declaracion && (
              <SeccionDetalle titulo="Declaración juramentada">
                <p className="pn-cuerpo">«{d.declaracion}»</p>
              </SeccionDetalle>
            )}
            {!hayDocumentos(d) && d.estado !== "vencida" && <Documentos d={d} />}
            <SeccionDetalle titulo="Premio">
              <DatosPremio d={d} />
            </SeccionDetalle>
            <PasosVivienda d={d} />
            <SeccionDetalle titulo="Seguimiento">{seguimiento}</SeccionDetalle>
            <OtrasAcciones d={d} con={con} />
          </>
        )}
        {documentos}
        <Historial eventos={conNombres(d.historial, nombres)} equipo={equipo} hrefBitacora={`/bitacora?rifa=${d.rifa.id}`} />
      </Detalle>
      <DialogosPorPremio d={d} volver={volver} motivos={motivos} {...(accion ? { accion } : {})} />
      <Dialogos
        d={d}
        volver={volver}
        {...(accion ? { accion } : {})}
        {...(typeof parametros.motivo === "string" ? { motivoInicial: parametros.motivo } : {})}
      />
    </>
  );
}
