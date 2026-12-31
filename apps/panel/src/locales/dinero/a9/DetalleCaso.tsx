/**
 * A9 · detalle de un caso: soporte, alerta de fraude o bloqueo en un chat. Una sola tarjeta:
 * qué pasó, lo que encontramos, la sugerencia, qué hacemos, la persona, el historial y la
 * barra de decisión; y sus diálogos. Lo que la persona no puede hacer no se muestra.
 */
import type { ReactNode } from "react";
import { Avatar, Datos, Detalle, ListaReglas, SeccionDetalle } from "@clover/ui-web";
import type { ClavePersona, Persona, Sesion } from "@/datos/tipos/comun";
import {
  MOTIVOS_DINERO, textoMotivo,
  type CuentaAlerta, type DatoEtiquetado, type DetalleCaso as TDetalle, type DetalleCasoAlerta, type DetalleCasoBloqueo, type DetalleCasoSoporte,
  type ParticipanteCaso,
} from "@/datos/tipos/dinero";
import { escribirEnCaso } from "@/acciones/servidor";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { decidirAlerta, escalarCaso, levantarBloqueoCuenta, reasignarCaso, resolverBloqueoChat, resolverCaso } from "@/acciones/dinero";
import { Historial, Sugerencia } from "@/locales/bloques";
import { Rotulo } from "@/locales/CampoMotivo";
import { ConMono } from "@/locales/ConMono";
import { urlCon, type Parametros } from "@/locales/cola";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { fechaHora } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BarraDecision, BotonEnlace, EnlaceTexto } from "@/locales/marco";
import { conArroba, Conversacion, DatoBloqueado, fotoDe, inicialesDe, MensajeDe, plazo, type MensajeEnBurbuja } from "@/locales/moderacion/conversacion";
import { EnlaceAccion } from "@/locales/moderacion/EnlaceAccion";
import { Etiq, EtiquetaRiesgo } from "@/locales/operacion/piezas";
import { PERMISOS_POR_ROL, tienePermiso } from "@/reglas/permisos";
import { DialogoDinero } from "../DialogoDinero";
import { conNombres, conPunto, dia, nombrePersona } from "../piezas";
import { DatosJugador, documentoCorto, textoCanal, viveEn } from "../a8/coljuegos";
import { DecisionAlerta } from "./DecisionAlerta";
import { DecisionBloqueo } from "./DecisionBloqueo";
import { DialogoReasignar } from "./DialogoReasignar";
import { leerHallazgos } from "./hallazgos";
import { ResolucionSoporte } from "./ResolucionSoporte";
import { nombreDe, ORIGEN, RUTA } from "./util";

type ConHref = (accion: string, extra?: Record<string, string>) => string;

// ───────────────────────────── Cabeza ─────────────────────────────

function Etiquetas({ d, yo }: { d: TDetalle; yo: ClavePersona }) {
  if (d.estado === "cerrado") return <Etiq texto="Cerrado" tono="base" icono="check" />;
  const estado =
    d.estado === "esperando_finanzas" ? (
      <Etiq texto="Esperando a Finanzas" icono="reloj" />
    ) : d.estado === "escalado_cumplimiento" ? (
      <Etiq texto={d.tipo === "alerta" ? "Escalada a Cumplimiento" : "Escalado a Cumplimiento"} icono="reloj" />
    ) : (
      <Etiq texto={d.tipo === "soporte" ? "Abierto" : "Por decidir"} tono="activa" />
    );
  return (
    <>
      {estado}
      {d.tipo === "soporte" && d.responsable === yo && <Etiq texto="Tuyo" />}
      {d.riesgo && <EtiquetaRiesgo riesgo={d.riesgo} largo />}
      {d.tipo === "alerta" && <Etiq texto={ORIGEN[d.origen]} tono="base" />}
    </>
  );
}

function referencia(d: TDetalle): string {
  const rifa = d.rifa ? [d.rifa.nombre, d.rifa.id] : [];
  if (d.tipo === "alerta") {
    // Cerrada, ya no lleva la etiqueta de quién la marcó.
    const origen = ORIGEN[d.origen];
    return [d.id, ...rifa, ...(d.estado === "cerrado" ? [origen.charAt(0).toLowerCase() + origen.slice(1)] : []), fechaHora(d.recibido)].join(" · ");
  }
  return [d.id, ...rifa].join(" · ");
}

// ───────────────────────────── Secciones ─────────────────────────────

function Hallazgos({ d }: { d: DetalleCasoSoporte }) {
  const { reglas, datos, enlace } = leerHallazgos(d);
  if (reglas.length === 0 && datos.length === 0) return null;
  return (
    <SeccionDetalle titulo="Lo que encontramos" {...(enlace ? { accion: <EnlaceTexto href={enlace.ruta}>{enlace.texto}</EnlaceTexto> } : {})}>
      {reglas.length > 0 && <ListaReglas reglas={reglas} />}
      {datos.length > 0 && <Datos columnas={datos.length === 1 ? 1 : 2} filas={datos.map((x) => ({ etiqueta: x.etiqueta, valor: <ConMono texto={x.valor} /> }))} />}
    </SeccionDetalle>
  );
}

function Relacionados({ datos }: { datos: DatoEtiquetado[] }) {
  if (datos.length === 0) return null;
  return (
    <SeccionDetalle titulo="Relacionado">
      <ul className="pn-relacionados">
        {datos.map((x) => (
          <li key={x.etiqueta}>
            <span>
              <b>{x.valor}</b> · {x.etiqueta}
            </span>
            {x.enlace && (
              <BotonEnlace compacto href={x.enlace.ruta} aria-label={`${x.enlace.texto}: ${x.valor}`}>
                {x.enlace.texto}
              </BotonEnlace>
            )}
          </li>
        ))}
      </ul>
    </SeccionDetalle>
  );
}

const contracargos = (c: CuentaAlerta) =>
  c.boletos === 0 && c.contracargos === 0 ? "Ninguno" : `${c.contracargos} de ${c.boletos} ${c.boletos === 1 ? "boleto" : "boletos"}`;

function Cuentas({ d, con, puedeLevantar }: { d: DetalleCasoAlerta; con: ConHref; puedeLevantar: boolean }) {
  const registro = new Set(d.participantes.filter((p) => p.datos).map((p) => p.usuario.id));
  return (
    <SeccionDetalle titulo={d.cuentas.length === 1 ? "Cuenta" : "Cuentas"}>
      <div className="pn-lado-a-lado">
        {d.cuentas.map((c) => (
          <div key={c.usuario.id}>
            <div className="pn-quien">
              <Avatar nombre={c.usuario.alias} decorativo {...fotoDe(c.usuario.id)} {...(inicialesDe(c.usuario.alias) ? { iniciales: inicialesDe(c.usuario.alias) as string } : {})} />
              <div>
                <b>{conArroba(c.usuario.alias)}</b>
              </div>
              {c.bloqueada && <Etiq texto="Bloqueada" tono="activa" />}
            </div>
            <Datos
              columnas={d.cuentas.length === 1 ? 4 : 2}
              filas={[
                { etiqueta: "Documento", valor: c.documento },
                { etiqueta: "Creada", valor: dia(c.creada) },
                { etiqueta: "Identidad", valor: c.identidadVerificada ? "Verificada" : "Sin verificar", ...(c.identidadVerificada ? { nota: `El ${dia(c.identidadVerificada)}` } : {}) },
                { etiqueta: "Contracargos", valor: contracargos(c) },
              ]}
            />
            {((c.bloqueada && puedeLevantar) || registro.has(c.usuario.id)) && (
              <p className="pn-enlaces">
                {registro.has(c.usuario.id) && <EnlaceTexto href={con("datos", { usuario: c.usuario.id })}>Todos los datos</EnlaceTexto>}
                {c.bloqueada && puedeLevantar && <EnlaceTexto href={con("levantar-cuenta", { usuario: c.usuario.id })}>Levantar el bloqueo</EnlaceTexto>}
              </p>
            )}
          </div>
        ))}
      </div>
    </SeccionDetalle>
  );
}

/** A-07: el ingreso que se bloqueó y, si es una sola cuenta, de quién es. */
export function IngresoBloqueado({ d, cuenta }: { d: Pick<DetalleCasoAlerta, "ingreso">; cuenta?: CuentaAlerta }) {
  if (!d.ingreso) return null;
  const i = d.ingreso;
  return (
    <SeccionDetalle titulo="Qué pasó">
      <Datos
        filas={[
          { etiqueta: "Dónde", valor: textoCanal(i.canal) },
          { etiqueta: "Motivo", valor: i.motivo },
          ...(i.intentos !== undefined ? [{ etiqueta: "Intentos", valor: String(i.intentos) }] : []),
          { etiqueta: "Cuándo", valor: fechaHora(i.cuando) },
          ...(cuenta
            ? [
                { etiqueta: "Cuenta", valor: conArroba(cuenta.usuario.alias) },
                { etiqueta: "Documento", valor: cuenta.documento },
                { etiqueta: "Creada", valor: dia(cuenta.creada) },
                { etiqueta: "Identidad", valor: cuenta.identidadVerificada ? `Verificada el ${dia(cuenta.identidadVerificada)}` : "Sin verificar" },
                { etiqueta: "Contracargos", valor: contracargos(cuenta) },
              ]
            : []),
        ]}
      />
    </SeccionDetalle>
  );
}

function mensajesDe(d: DetalleCasoBloqueo): MensajeEnBurbuja[] {
  return d.conversacion.map((m, i) => ({
    clave: String(i),
    lado: m.autor.tipo === "sistema" ? "aviso" : m.autor.papel === "rifador" ? "propia" : "ajena",
    autor: m.autor.tipo === "sistema" ? "" : `${nombreDe(m.autor.usuario)} · ${m.autor.papel}`,
    cuando: m.cuando,
    contenido: m.partes.map((x, j) =>
      x.tipo === "texto" ? (
        <span key={j}>{x.texto}</span>
      ) : (
        <DatoBloqueado key={j} rojo={d.estado !== "cerrado"}>
          {x.dato === "telefono" ? "teléfono bloqueado" : "enlace bloqueado"}
        </DatoBloqueado>
      ),
    ),
  }));
}

const PAPEL: Record<NonNullable<ParticipanteCaso["papel"]>, string> = { rifador: "Rifador", ganador: "Ganador", comprador: "Persona" };

/** Quién es: la cuenta y, si se registró para comprar (A-05), su documento y dónde vive. El resto va en «Todos los datos». */
function Personas({ personas, con }: { personas: ParticipanteCaso[]; con: ConHref }) {
  return personas.map((p) => (
    <SeccionDetalle
      key={p.usuario.id}
      titulo={p.papel ? PAPEL[p.papel] : "Persona"}
      {...(p.datos ? { accion: <EnlaceTexto href={con("datos", { usuario: p.usuario.id })}>Todos los datos</EnlaceTexto> } : {})}
    >
      <Datos
        filas={[
          { etiqueta: "Cuenta", valor: `${conArroba(p.usuario.alias)} · ${p.usuario.id}` },
          ...(p.datos ? [{ etiqueta: "Documento", valor: documentoCorto(p.datos) }] : []),
          ...(p.datos && viveEn(p.datos) ? [{ etiqueta: "Vive en", valor: viveEn(p.datos) }] : []),
        ]}
      />
    </SeccionDetalle>
  ));
}

function Cierre({ d, equipo, hrefBitacora }: { d: TDetalle; equipo: Persona[]; hrefBitacora: string }) {
  const c = d.cierre;
  if (!c) return null;
  const quien = nombrePersona(c.quien, equipo);
  const soloRespuesta = !!c.respuesta && !c.motivo && /con información/i.test(c.resultado);
  const motivo = c.motivo ? textoMotivo(c.motivo.codigo) : undefined;
  return (
    <>
      {c.respuesta && (
        <SeccionDetalle titulo={d.tipo === "bloqueo" ? "Lo que escribimos" : "Lo que respondimos"}>
          <MensajeDe nombre={quien} cuando={c.cuando}>
            {c.respuesta}
          </MensajeDe>
        </SeccionDetalle>
      )}
      {!soloRespuesta && (
        <SeccionDetalle titulo="Cierre" {...(d.historial.length === 0 ? { accion: <EnlaceTexto href={hrefBitacora}>Ver todo en la bitácora</EnlaceTexto> } : {})}>
          <p className="pn-cuerpo">
            <b className="pn-fuerte">{conPunto(motivo ? `${c.resultado}: ${motivo.charAt(0).toLowerCase()}${motivo.slice(1)}` : c.resultado)}</b> {c.motivo?.detalle}
          </p>
          <p className="pn-pequeno pn-tenue">
            {quien} · {fechaHora(c.cuando)}
          </p>
        </SeccionDetalle>
      )}
    </>
  );
}

// ───────────────────────────── Detalle ─────────────────────────────

export function DetalleCaso({
  d,
  sesion,
  equipo,
  parametros,
  accion,
  enCola = {},
}: {
  d: TDetalle;
  sesion: Sesion;
  equipo: Persona[];
  parametros: Parametros;
  accion?: string;
  /** Casos abiertos que ya tiene cada persona, para «Reasignar». */
  enCola?: Partial<Record<ClavePersona, number>>;
}) {
  const yo = sesion.persona.clave;
  const volver = urlCon(RUTA, parametros, { accion: undefined, usuario: undefined });
  const con: ConHref = (a, extra = {}) => urlCon(RUTA, parametros, { accion: a, usuario: undefined, ...extra });
  const abierto = d.estado !== "cerrado";
  const resolver = abierto && d.acciones.resolver === true;
  // Escalado ya está: no se escala dos veces.
  const escalar = abierto && d.acciones.escalar === true && d.estado === "abierto";
  const reasignar = abierto && d.acciones.reasignar === true;
  const aFinanzas = d.tipo === "soporte";
  const destino = aFinanzas ? "Finanzas" : "Cumplimiento";

  const nombres: Record<string, string> = {};
  for (const p of d.participantes) nombres[p.usuario.id] = nombreDe(p.usuario);
  if (d.rifa) nombres[d.rifa.rifadorId] ??= d.rifa.rifador;

  const hrefBitacora = `/bitacora?q=${d.id}`;
  const eventos = conNombres(d.historial, nombres).map((e) => (e.actor.tipo === "regla" ? { ...e, quien: "Regla automática" } : e));
  const sugerencia = d.sugerencia ? (
    <SeccionDetalle>
      <Sugerencia sugerencia={d.sugerencia} />
    </SeccionDetalle>
  ) : null;

  const enlaceReasignar = <EnlaceTexto href={con("reasignar")}>Reasignar</EnlaceTexto>;
  const quienLoTiene = d.responsable === yo ? null : d.responsable ? `${d.tipo === "alerta" ? "La" : "Lo"} tiene ${nombrePersona(d.responsable, equipo)}` : "Sin responsable";
  const responsable: ReactNode = !abierto ? null : !reasignar ? (
    quienLoTiene && `${quienLoTiene}.`
  ) : d.responsable === yo ? (
    enlaceReasignar
  ) : d.responsable ? (
    <>
      {quienLoTiene} · {enlaceReasignar}
    </>
  ) : (
    <>
      Sin responsable · <EnlaceAccion accion={reasignarCaso} ocultos={{ id: d.id, a: yo, volver }} texto="Asignarme" /> · <EnlaceTexto href={con("reasignar")}>Pasar</EnlaceTexto>
    </>
  );

  const cuentas = d.tipo === "alerta" ? d.cuentas : [];
  const enCuentas = new Set(cuentas.map((c) => c.usuario.id));
  const personas = d.participantes.filter((p) => !enCuentas.has(p.usuario.id) && (d.tipo !== "bloqueo" || !!p.datos));
  const despues = (
    <>
      <Cierre d={d} equipo={equipo} hrefBitacora={hrefBitacora} />
      <Personas personas={personas} con={con} />
      {(d.historial.length > 0 || abierto) && <Historial eventos={eventos} equipo={equipo} hrefBitacora={hrefBitacora} />}
    </>
  );
  const comun = {
    despues,
    hrefCerrar: volver,
    ...(accion ? { accion } : {}),
    ...(escalar ? { escalar: con("escalar") } : {}),
    ...(responsable ? { responsable } : {}),
  };

  let antes: ReactNode;
  let cuerpo: ReactNode = null;

  if (d.tipo === "soporte") {
    const s: DetalleCasoSoporte = d;
    const persona = s.participantes[0]?.usuario;
    antes = (
      <>
        <SeccionDetalle>
          <MensajeDe nombre={persona ? nombreDe(persona) : "La persona"} codigo={persona?.id} cuando={s.mensaje.cuando} {...(s.canal ? { nota: s.canal } : {})}>
            {s.mensaje.texto}
          </MensajeDe>
          {abierto && s.respuestaAntes && (
            <p className="pn-nota pn-tras-mensaje" role="note">
              <Icono nombre="reloj" />
              <span>
                {persona ? nombreDe(persona) : "La persona"} espera la respuesta antes del <b className="pn-fuerte">{fechaHora(s.respuestaAntes)}</b>. La fecha de arriba es la meta del equipo.
              </span>
            </p>
          )}
        </SeccionDetalle>
        {(s.puedeEscribir || !!s.conversacion?.length) && (
          <SeccionDetalle titulo="Mensajes" {...(s.puedeEscribir ? { accion: <BotonEnlace compacto href={con("escribir")} scroll={false}>Escribir</BotonEnlace> } : {})}>
            {s.conversacion?.length ? (
              s.conversacion.map((m) => (
                <MensajeDe key={m.id} nombre={m.autor} cuando={m.cuando} {...(m.interna ? { nota: "Nota del equipo" } : m.delEquipo ? { nota: "Clover" } : {})}>
                  {m.texto}
                </MensajeDe>
              ))
            ) : (
              <p className="pn-tenue">Nadie le ha escrito todavía.</p>
            )}
          </SeccionDetalle>
        )}
        <Hallazgos d={s} />
        {sugerencia}
      </>
    );
    if (resolver) {
      cuerpo = (
        <ResolucionSoporte
          key={s.id}
          {...comun}
          datos={{
            id: s.id,
            persona: persona ? nombreDe(persona) : "la persona",
            ...(s.rifa ? { rifa: { id: s.rifa.id, nombre: s.rifa.nombre } } : {}),
            ...(s.boleto ? { boleto: { numero: s.boleto.numero, libre: s.boleto.libre, alternativas: s.boleto.alternativas, ...(s.rifa ? { total: s.rifa.boletos } : {}) } } : {}),
            ...(s.pago ? { pago: { valor: s.pago.valor, movimiento: s.pago.movimiento } } : {}),
            disponibles: s.resoluciones.filter((r) => r.disponible).map((r) => r.codigo),
            ...(s.resolucionSugerida ? { sugerida: s.resolucionSugerida } : {}),
            respuesta: s.respuestaSugerida,
          }}
          antes={antes}
          hrefs={{ resolver: con("resolver"), cerrarSinAccion: con("cerrar-sin-accion") }}
          resolverCaso={resolverCaso}
        />
      );
    }
  } else if (d.tipo === "alerta") {
    const a: DetalleCasoAlerta = d;
    const unica = a.ingreso && a.cuentas.length === 1 && !a.cuentas[0]?.bloqueada ? a.cuentas[0] : undefined;
    antes = (
      <>
        <IngresoBloqueado d={a} {...(unica ? { cuenta: unica } : {})} />
        {a.cuentas.length > 0 && !unica && <Cuentas d={a} con={con} puedeLevantar={tienePermiso(sesion, "reclamos.bloquear")} />}
        {a.clase !== "ingreso_bloqueado" && sugerencia}
        <Relacionados datos={a.relacionados} />
      </>
    );
    if (resolver) {
      cuerpo = (
        <DecisionAlerta
          key={a.id}
          {...comun}
          id={a.id}
          cuentas={a.cuentas.filter((c) => !c.bloqueada).map((c) => ({ id: c.usuario.id, alias: c.usuario.alias }))}
          {...(a.decisionSugerida ? { sugerida: a.decisionSugerida } : {})}
          {...(a.entregaPausable ? { entregaPausable: a.entregaPausable } : {})}
          pausarSugerido={!!a.decisionSugerida?.pausarEntrega}
          antes={antes}
          hrefs={{ bloquear: con("bloquear"), descartar: con("descartar") }}
          decidirAlerta={decidirAlerta}
        />
      );
    }
  } else {
    const b: DetalleCasoBloqueo = d;
    antes = (
      <>
        <SeccionDetalle titulo="Conversación">
          <Conversacion mensajes={mensajesDe(b)} />
        </SeccionDetalle>
        {sugerencia}
      </>
    );
    if (resolver) {
      const otro = b.participantes.find((p) => p.papel !== "rifador");
      cuerpo = (
        <DecisionBloqueo
          key={b.id}
          {...comun}
          id={b.id}
          dato={b.dato}
          {...(otro ? { destinatario: { nombre: nombreDe(otro.usuario), papel: otro.papel === "ganador" ? "ganador" : "comprador" } } : {})}
          mensajeSugerido={b.mensajeSugerido}
          bloqueoVigente={b.bloqueoVigente}
          antes={antes}
          hrefs={{ resolver: con("resolver"), levantar: con("levantar") }}
          resolverBloqueoChat={resolverBloqueoChat}
        />
      );
    }
  }

  // Sin decisión posible (caso cerrado o sin permiso): el cuerpo solo se lee.
  if (!cuerpo) {
    cuerpo = (
      <>
        {antes}
        {despues}
        {!abierto ? (
          <BarraDecision responsable="Un caso cerrado no se cambia." />
        ) : (
          (escalar || responsable) && (
            <BarraDecision {...(responsable ? { responsable } : {})}>{escalar && <BotonEnlace href={con("escalar")}>Escalar a {destino}</BotonEnlace>}</BarraDecision>
          )
        )}
      </>
    );
  }

  const usuario = typeof parametros.usuario === "string" ? parametros.usuario : undefined;
  const cuentaLevantar = cuentas.find((c) => c.usuario.id === usuario && c.bloqueada);
  const jugador = d.participantes.find((p) => p.usuario.id === usuario && p.datos);
  const elegibles = equipo.filter((p) => p.clave !== d.responsable && PERMISOS_POR_ROL[p.rol].includes("reclamos.resolver"));

  return (
    <Detalle
      titulo={d.asunto}
      referencia={referencia(d)}
      estado={<Etiquetas d={d} yo={yo} />}
      vence={abierto ? { etiqueta: d.vence < sesion.ahora ? "Venció" : "Vence", valor: plazo(d.vence, sesion.ahora) } : { etiqueta: "Cerrado", valor: plazo(d.cierre?.cuando ?? d.cerrado ?? d.vence, sesion.ahora) }}
    >
      {cuerpo}

      {escalar && (
        <DialogoDinero
          titulo={`¿Escalar a ${destino}?`}
          abierto={accion === "escalar"}
          hrefCerrar={volver}
          accion={escalarCaso}
          ocultos={{ id: d.id, a: aFinanzas ? "finanzas" : "cumplimiento" }}
          textoBoton="Escalar"
          texto={
            aFinanzas
              ? "El caso queda «Esperando a Finanzas» y pasa a la persona que lo atiende allá."
              : `${d.tipo === "alerta" ? "La alerta queda «Escalada a Cumplimiento»" : "El caso queda «Escalado a Cumplimiento»"} y pasa a la persona que decide allá.`
          }
        >
          <div className="cl-campo">
            <label className="cl-campo__etiqueta" htmlFor="a9-nota-escalar">
              <Rotulo texto="Explícalo (obligatorio)" />
            </label>
            <span className="cl-entrada">
              <textarea id="a9-nota-escalar" name="nota" rows={3} required minLength={10} maxLength={1000} placeholder={aFinanzas ? "Qué necesitas de Finanzas" : "Qué te preocupa"} />
            </span>
          </div>
        </DialogoDinero>
      )}
      {reasignar && elegibles.length > 0 && (
        <DialogoReasignar
          id={d.id}
          que={d.tipo === "alerta" ? "esta alerta" : "este caso"}
          {...(d.responsable && d.responsable !== yo ? { hoy: `Hoy ${d.tipo === "alerta" ? "la" : "lo"} tiene ${nombrePersona(d.responsable, equipo)}.` } : {})}
          personas={elegibles.map((p) => ({ clave: p.clave, nombre: p.nombre, rol: p.rolTexto, enCola: enCola[p.clave] ?? 0 }))}
          abierto={accion === "reasignar"}
          hrefCerrar={volver}
          accion={reasignarCaso}
        />
      )}
      {d.tipo === "soporte" && d.puedeEscribir && (
        <DialogoServidor
          titulo="Escribir en el caso"
          abierto={accion === "escribir"}
          hrefCerrar={volver}
          accion={escribirEnCaso}
          ocultos={{ id: d.id }}
          textoBoton="Enviar"
          campos={[
            {
              nombre: "para",
              tipo: "opciones",
              etiqueta: "Quién lo lee",
              valor: "persona",
              opciones: [
                { valor: "persona", texto: "La persona del caso. Le llega un aviso" },
                { valor: "equipo", texto: "Solo el equipo. Es una nota interna" },
              ],
            },
            { nombre: "texto", tipo: "area", etiqueta: "Mensaje", maximo: 2000, filas: 5 },
            { nombre: "esperar", tipo: "casilla", etiqueta: "Queda esperando su respuesta." },
          ]}
        />
      )}
      {cuentaLevantar && (
        <DialogoDinero
          titulo={`¿Levantar el bloqueo de ${cuentaLevantar.usuario.alias}?`}
          abierto={accion === "levantar-cuenta"}
          hrefCerrar={volver}
          accion={levantarBloqueoCuenta}
          ocultos={{ usuario: cuentaLevantar.usuario.id }}
          textoBoton="Levantar"
          texto="Vuelve a comprar, chatear y reclamar premios desde ahora."
          motivo={{ opciones: MOTIVOS_DINERO.levantar_bloqueo_cuenta }}
        />
      )}
      {jugador?.datos && (
        <Dialogo
          titulo={`Datos de ${nombreDe(jugador.usuario)}`}
          abierto={accion === "datos"}
          hrefCerrar={volver}
          ancho={560}
          detalle="Los pide la norma para comprar boletos. Del documento solo se ven las últimas cuatro cifras."
        >
          <div className="pn-dialogo__forma">
            <DatosJugador datos={jugador.datos} />
            <PieDialogo hrefCerrar={volver} cancelar="Cerrar" />
          </div>
        </Dialogo>
      )}
    </Detalle>
  );
}
