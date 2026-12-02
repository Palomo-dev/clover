/**
 * A9 · detalle de un caso (cl-detalle): soporte, alerta de fraude o bloqueo en
 * un chat. Marcado de diseno/panel/fuente/A09.html, A09-1-alerta.html y
 * A09-2-bloqueo.html. Lo que la persona no puede hacer no se muestra.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { ClavePersona, Persona, Sesion } from "@/datos/tipos/comun";
import {
  ETIQUETA_CASO, MOTIVOS_DINERO, textoMotivo,
  type DatoEtiquetado, type DetalleCaso as TDetalle, type DetalleCasoAlerta, type DetalleCasoBloqueo, type DetalleCasoSoporte, type MensajeChat,
} from "@/datos/tipos/dinero";
import { decidirAlerta, escalarCaso, levantarBloqueoCuenta, reasignarCaso, resolverBloqueoChat, resolverCaso } from "@/acciones/dinero";
import { urlCon, type Parametros } from "@/locales/cola";
import { fecha, fechaHora, hora } from "@/locales/formato";
import { Icono, type NombreIcono } from "@/locales/Icono";
import { PERMISOS_POR_ROL, tienePermiso } from "@/reglas/permisos";
import { DialogoDinero } from "../DialogoDinero";
import { nombrePersona } from "../piezas";
import { ConMono, ETIQUETA_RIESGO, EtiquetaG2, fechaDia, HistorialG2, Seccion, SugerenciaG2 } from "../a8/piezas";
import { DatosJugador, IngresoBloqueado } from "../a8/coljuegos";
import { DecisionAlerta } from "./DecisionAlerta";
import { DecisionBloqueo } from "./DecisionBloqueo";
import { ResolucionSoporte } from "./ResolucionSoporte";

const RUTA = "/reclamos";

const ORIGEN: Record<TDetalle["origen"], string> = {
  usuario: "usuario",
  asistente: "asistente",
  regla: "regla automática",
  persona: "persona del equipo",
  sistema: "sistema",
};

/** «Partida abierta…» → «partida abierta…» detrás de «Conciliación:»; los ids y nombres propios no se tocan. */
function enMinuscula(texto: string): string {
  return /^[A-ZÁÉÍÓÚÑ][a-záéíóúñ ]/.test(texto) && !/^[A-Z]{2}-/.test(texto) ? texto.charAt(0).toLowerCase() + texto.slice(1) : texto;
}

function Hallazgos({ datos }: { datos: DatoEtiquetado[] }) {
  const tabla = datos.filter((d) => !d.enlace);
  const citas = datos.filter((d) => d.enlace);
  return (
    <Seccion titulo="Lo que encontramos">
      {tabla.length > 0 && (
        <dl className="cl-datos">
          {tabla.map((d) => (
            <div key={d.etiqueta}>
              <dt>{d.etiqueta}</dt>
              <dd>
                <ConMono texto={d.valor} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {citas.map((d) => (
        <p key={d.etiqueta} className="px-g2-cita">
          {d.etiqueta}: <ConMono texto={enMinuscula(d.valor)} />.{" "}
          {d.enlace && (
            <a className="px-g2-enlace" href={d.enlace.ruta}>
              {d.enlace.texto}
            </a>
          )}
        </p>
      ))}
    </Seccion>
  );
}

function iconoRelacionado(etiqueta: string): NombreIcono {
  if (etiqueta.startsWith("CS-")) return "alerta";
  if (etiqueta.startsWith("RF-")) return "entregas";
  if (etiqueta.startsWith("MV-")) return "finanzas";
  return "info";
}

function Relacionados({ datos }: { datos: DatoEtiquetado[] }) {
  if (datos.length === 0) return null;
  return (
    <Seccion titulo="Relacionado">
      <ul className="px-g2-comprobantes">
        {datos.map((d) => (
          <li key={d.etiqueta}>
            <Icono nombre={iconoRelacionado(d.etiqueta)} />
            <span>
              <ConMono texto={d.valor} />
              <small>{d.etiqueta}</small>
            </span>
            {d.enlace ? (
              <a className="px-g2-enlace" href={d.enlace.ruta} aria-label={`${d.enlace.texto}: ${d.valor}`}>
                {d.enlace.texto}
              </a>
            ) : (
              <span />
            )}
          </li>
        ))}
      </ul>
    </Seccion>
  );
}

function Cuentas({ d, hrefLevantar }: { d: DetalleCasoAlerta; hrefLevantar?: (usuario: string) => string }) {
  return (
    <Seccion titulo="Cuentas">
      <div className="px-comparar">
        {d.cuentas.map((c) => (
          <div key={c.usuario.id} className="px-g2-lado px-g2-lado--pila">
            <span className="cl-cuerpo-fuerte">
              {c.usuario.alias}
              {c.bloqueada && (
                <>
                  {" "}
                  <span className="cl-etiqueta cl-etiqueta--neutra">Bloqueada</span>
                </>
              )}
            </span>
            <dl>
              <div>
                <dt>Documento</dt>
                <dd>{c.documento}</dd>
              </div>
              <div>
                <dt>Creada</dt>
                <dd>{fechaDia(c.creada)}</dd>
              </div>
              <div>
                <dt>Identidad verificada</dt>
                <dd>{c.identidadVerificada ? fechaDia(c.identidadVerificada) : "Sin verificar"}</dd>
              </div>
              <div>
                <dt>Boletos · contracargos</dt>
                <dd>
                  {c.boletos} · {c.contracargos}
                </dd>
              </div>
            </dl>
            {c.bloqueada && hrefLevantar && (
              <Link className="px-g2-enlace" href={hrefLevantar(c.usuario.id)} scroll={false}>
                Levantar bloqueo
              </Link>
            )}
          </div>
        ))}
      </div>
    </Seccion>
  );
}

/** Un trozo del mensaje: texto o el dato bloqueado (que nunca viaja: solo su marcador). */
function Partes({ m }: { m: MensajeChat }) {
  return (
    <>
      {m.partes.map((p, i) =>
        p.tipo === "texto" ? (
          <span key={i}>{p.texto}</span>
        ) : (
          <span key={i} className="cl-dato-oculto">
            <Icono nombre="candado" />
            {p.dato === "telefono" ? "teléfono bloqueado" : "enlace de pago bloqueado"}
          </span>
        ),
      )}
    </>
  );
}

const PAPEL: Record<"rifador" | "ganador" | "comprador", string> = { rifador: "rifador", ganador: "ganador", comprador: "comprador" };

function Conversacion({ d }: { d: DetalleCasoBloqueo }) {
  const cuandos = d.conversacion.map((m, i) => {
    const anterior = d.conversacion[i - 1];
    return anterior && fecha(anterior.cuando) === fecha(m.cuando) ? hora(m.cuando) : fechaHora(m.cuando);
  });
  return (
    <Seccion titulo="Conversación">
      <div className="px-g2-chat">
        {d.conversacion.map((m, i) => {
          const cuando = cuandos[i];
          if (m.autor.tipo === "sistema") {
            return (
              <div key={i} className="cl-chat__bloqueo">
                <Icono nombre="candado" />
                <span>
                  {m.partes.map((p) => (p.tipo === "texto" ? p.texto : "")).join("")}{" "}
                  <time className="cl-mono" dateTime={m.cuando}>
                    {cuando}
                  </time>
                </span>
              </div>
            );
          }
          const bloqueado = m.partes.some((p) => p.tipo === "bloqueado");
          return (
            <div key={i} className={`cl-burbuja cl-burbuja--ajena${bloqueado ? " px-g2-resaltada" : ""}`}>
              <span className="cl-burbuja__autor">
                {m.autor.usuario.alias} · {PAPEL[m.autor.papel]}
              </span>
              <Partes m={m} />
              <time className="cl-burbuja__hora" dateTime={m.cuando}>
                {cuando}
              </time>
            </div>
          );
        })}
      </div>
    </Seccion>
  );
}

/** A-05: «Datos del jugador» por cada participante que traiga su registro. */
function Jugadores({ d }: { d: TDetalle }) {
  const con = d.participantes.filter((p) => p.datos);
  if (con.length === 0) return null;
  return (
    <>
      {con.map((p) =>
        p.datos ? (
          <Seccion key={p.usuario.id} titulo={con.length > 1 || d.tipo !== "soporte" ? `Datos del jugador · ${p.usuario.alias}` : "Datos del jugador"}>
            <DatosJugador datos={p.datos} />
          </Seccion>
        ) : null,
      )}
    </>
  );
}

function Cierre({ d, equipo }: { d: TDetalle; equipo: Persona[] }) {
  if (!d.cierre) return null;
  const c = d.cierre;
  return (
    <Seccion titulo="Cierre">
      <dl className="cl-datos">
        <div>
          <dt>Cerrado</dt>
          <dd className="cl-dato">{fechaHora(c.cuando)}</dd>
        </div>
        <div>
          <dt>Quién</dt>
          <dd>{nombrePersona(c.quien, equipo)}</dd>
        </div>
        <div>
          <dt>Resultado</dt>
          <dd>{c.resultado}</dd>
        </div>
        {c.motivo && (
          <div>
            <dt>Motivo</dt>
            <dd>
              {textoMotivo(c.motivo.codigo)}
              {c.motivo.detalle ? ` · ${c.motivo.detalle}` : ""}
            </dd>
          </div>
        )}
      </dl>
      {c.respuesta && <p className="px-g2-cita">{c.respuesta}</p>}
    </Seccion>
  );
}

function Cabeza({ d }: { d: TDetalle }) {
  const usuario = d.participantes[0]?.usuario;
  let ids: ReactNode;
  if (d.tipo === "soporte") {
    ids = (
      <>
        {d.id}
        {usuario ? ` · ${usuario.alias} · ${usuario.id}` : ""}
        {d.rifa && (
          <>
            <br />
            {d.rifa.id} · {d.rifa.nombre}
          </>
        )}
      </>
    );
  } else if (d.tipo === "alerta") {
    ids = `${d.id} · Origen: ${ORIGEN[d.origen]} · ${fechaHora(d.recibido)}`;
  } else {
    ids = (
      <>
        {d.id}
        {d.rifa ? ` · Chat de ${d.rifa.id}` : ""}
        <br />
        {d.participantes.map((p) => p.usuario.alias).join(" y ")}
      </>
    );
  }
  const cerrado = d.estado === "cerrado";
  return (
    <div className="cl-detalle__cabeza">
      <span className="px-g2-ids">{ids}</span>
      <h2 className="cl-h3">{d.asunto}</h2>
      <div className="px-g2-etiquetas">
        {d.tipo !== "soporte" && d.riesgo && !cerrado ? <EtiquetaG2 etiqueta={ETIQUETA_RIESGO[d.riesgo]} /> : <EtiquetaG2 etiqueta={ETIQUETA_CASO[d.estado]} />}
        {cerrado && d.cierre ? (
          <span className="cl-etiqueta cl-etiqueta--neutra">
            Cerrado <span className="cl-mono">{fechaHora(d.cierre.cuando)}</span>
          </span>
        ) : (
          <span className="cl-etiqueta cl-etiqueta--pendiente">
            Vence <span className="cl-mono">{fechaHora(d.vence)}</span>
          </span>
        )}
      </div>
    </div>
  );
}

export function DetalleCaso({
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
  const volver = urlCon(RUTA, parametros, { accion: undefined, usuario: undefined });
  const con = (a: string, extra: Record<string, string> = {}) => urlCon(RUTA, parametros, { accion: a, usuario: undefined, ...extra });
  const abierto = d.estado !== "cerrado";
  const resolver = abierto && d.acciones.resolver === true;
  const escalar = abierto && d.acciones.escalar === true;
  const reasignar = abierto && d.acciones.reasignar === true;
  const aFinanzas = d.tipo === "soporte";

  const nombres: Record<string, string> = {};
  for (const p of d.participantes) nombres[p.usuario.id] = p.usuario.alias;
  if (d.rifa) nombres[d.rifa.rifadorId] = d.rifa.rifador;
  const historial = <HistorialG2 eventos={d.historial} equipo={equipo} nombres={nombres} hrefBitacora={`/bitacora?q=${d.id}`} />;
  const sugerencia = d.sugerencia ? <SugerenciaG2 sugerencia={d.sugerencia} /> : null;
  const cierre = (
    <>
      <Jugadores d={d} />
      <Cierre d={d} equipo={equipo} />
    </>
  );

  let antes: ReactNode;
  let despues: ReactNode;
  let cuerpo: ReactNode;

  if (d.tipo === "soporte") {
    const s: DetalleCasoSoporte = d;
    antes = (
      <>
        <Seccion titulo="Mensaje del usuario">
          <div className="px-g2-burbuja">
            {s.mensaje.texto}
            <time dateTime={s.mensaje.cuando}>
              {fechaHora(s.mensaje.cuando)}
              {s.canal ? ` · ${s.canal}` : ""}
            </time>
          </div>
        </Seccion>
        {sugerencia}
        {s.hallazgos.length > 0 && <Hallazgos datos={s.hallazgos} />}
      </>
    );
    despues = (
      <>
        {cierre}
        <Seccion titulo="Caso">
          <dl className="cl-datos">
            <div>
              <dt>Recibido</dt>
              <dd className="cl-dato">{fechaHora(s.recibido)}</dd>
            </div>
            <div>
              <dt>Responsable</dt>
              <dd>{s.responsable ? nombrePersona(s.responsable, equipo) : "Sin asignar"}</dd>
            </div>
            {s.canal && (
              <div>
                <dt>Canal</dt>
                <dd>{s.canal}</dd>
              </div>
            )}
          </dl>
        </Seccion>
        {historial}
      </>
    );
    cuerpo = (
      <ResolucionSoporte
        key={s.id}
        datos={{
          id: s.id,
          alias: s.participantes[0]?.usuario.alias ?? "el usuario",
          ...(s.rifa ? { rifa: { id: s.rifa.id, nombre: s.rifa.nombre } } : {}),
          ...(s.boleto ? { boleto: { numero: s.boleto.numero, libre: s.boleto.libre, alternativas: s.boleto.alternativas, ...(s.rifa ? { total: s.rifa.boletos } : {}) } } : {}),
          ...(s.pago ? { pago: { valor: s.pago.valor } } : {}),
          disponibles: resolver ? s.resoluciones.filter((r) => r.disponible).map((r) => r.codigo) : [],
          ...(s.resolucionSugerida ? { sugerida: s.resolucionSugerida } : {}),
          respuesta: s.respuestaSugerida,
        }}
        antes={antes}
        despues={despues}
        accion={accion}
        hrefCerrar={volver}
        hrefs={{ resolver: con("resolver"), cerrarSinAccion: con("cerrar-sin-accion") }}
        {...(escalar ? { escalar: { href: con("escalar"), texto: "Escalar a Finanzas" } } : {})}
        {...(reasignar ? { reasignar: con("reasignar") } : {})}
        resolverCaso={resolverCaso}
      />
    );
  } else if (d.tipo === "alerta") {
    const a: DetalleCasoAlerta = d;
    const puedeLevantar = tienePermiso(sesion, "reclamos.bloquear");
    antes = (
      <>
        {a.ingreso && <IngresoBloqueado ingreso={a.ingreso} />}
        {a.clase !== "ingreso_bloqueado" && sugerencia}
        {a.cuentas.length > 0 && <Cuentas d={a} {...(puedeLevantar ? { hrefLevantar: (u: string) => con("levantar-cuenta", { usuario: u }) } : {})} />}
        <Relacionados datos={a.relacionados} />
      </>
    );
    despues = (
      <>
        {cierre}
        {historial}
      </>
    );
    const libres = a.cuentas.filter((c) => !c.bloqueada).map((c) => ({ id: c.usuario.id, alias: c.usuario.alias }));
    cuerpo = resolver ? (
      <DecisionAlerta
        key={a.id}
        id={a.id}
        cuentas={libres}
        {...(a.decisionSugerida ? { sugerida: a.decisionSugerida } : {})}
        {...(a.entregaPausable ? { entregaPausable: a.entregaPausable } : {})}
        pausarSugerido={!!a.decisionSugerida?.pausarEntrega}
        antes={antes}
        despues={despues}
        accion={accion}
        hrefCerrar={volver}
        hrefs={{ bloquear: con("bloquear"), descartar: con("descartar") }}
        {...(escalar ? { escalar: con("escalar") } : {})}
        {...(reasignar ? { reasignar: con("reasignar") } : {})}
        decidirAlerta={decidirAlerta}
      />
    ) : null;
  } else {
    const b: DetalleCasoBloqueo = d;
    antes = (
      <>
        {sugerencia}
        <Conversacion d={b} />
      </>
    );
    despues = (
      <>
        {cierre}
        {historial}
      </>
    );
    const otro = b.participantes.find((p) => p.papel !== "rifador")?.usuario.alias;
    cuerpo = resolver ? (
      <DecisionBloqueo
        key={b.id}
        id={b.id}
        dato={b.dato}
        {...(otro ? { destinatario: otro } : {})}
        {...(b.rifa ? { rifa: b.rifa.id } : {})}
        mensajeSugerido={b.mensajeSugerido}
        bloqueoVigente={b.bloqueoVigente}
        antes={antes}
        despues={despues}
        accion={accion}
        hrefCerrar={volver}
        hrefs={{ resolver: con("resolver"), levantar: con("levantar") }}
        {...(escalar ? { escalar: con("escalar") } : {})}
        resolverBloqueoChat={resolverBloqueoChat}
      />
    ) : null;
  }

  // Sin decisión posible (caso cerrado o sin permiso): el cuerpo solo se lee.
  if (!cuerpo) {
    cuerpo = (
      <>
        <div className="cl-detalle__cuerpo">
          {antes}
          {despues}
        </div>
        {(escalar || reasignar) && (
          <div className="cl-acciones">
            <div className="px-g2-acciones-fila">
              {escalar && (
                <Link className="cl-btn cl-btn--secundario" href={con("escalar")} scroll={false}>
                  {aFinanzas ? "Escalar a Finanzas" : "Escalar a Cumplimiento"}
                </Link>
              )}
            </div>
            {reasignar && (
              <Link className="px-g2-enlace" href={con("reasignar")} scroll={false}>
                Reasignar
              </Link>
            )}
          </div>
        )}
      </>
    );
  }

  const usuarioLevantar = typeof parametros.usuario === "string" ? parametros.usuario : undefined;
  const cuentaLevantar = d.tipo === "alerta" ? d.cuentas.find((c) => c.usuario.id === usuarioLevantar && c.bloqueada) : undefined;
  const personas = equipo.filter((p) => p.clave !== d.responsable && PERMISOS_POR_ROL[p.rol].includes("reclamos.resolver"));

  return (
    <aside className="cl-detalle" aria-label={`Detalle del caso ${d.id}`}>
      <Cabeza d={d} />
      {cuerpo}

      {escalar && (
        <DialogoDinero
          titulo={aFinanzas ? "¿Escalar el caso a Finanzas?" : "¿Escalar el caso a Cumplimiento?"}
          abierto={accion === "escalar"}
          hrefCerrar={volver}
          accion={escalarCaso}
          ocultos={{ id: d.id, a: aFinanzas ? "finanzas" : "cumplimiento" }}
          textoBoton="Escalar"
          texto={
            aFinanzas
              ? `El caso ${d.id} queda «Esperando a Finanzas» hasta que Finanzas responda.`
              : `El caso ${d.id} queda «Escalado a Cumplimiento» hasta que Cumplimiento decida.`
          }
        >
          <div className="cl-campo">
            <label className="cl-campo__etiqueta" htmlFor="a9-nota-escalar">
              {aFinanzas ? "Nota para Finanzas (opcional)" : "Nota para Cumplimiento (opcional)"}
            </label>
            <span className="cl-entrada">
              <textarea id="a9-nota-escalar" name="nota" rows={3} maxLength={1000} />
            </span>
          </div>
        </DialogoDinero>
      )}
      {reasignar && personas.length > 0 && (
        <DialogoDinero
          titulo={`Reasignar el caso ${d.id}`}
          abierto={accion === "reasignar"}
          hrefCerrar={volver}
          accion={reasignarCaso}
          ocultos={{ id: d.id }}
          textoBoton="Reasignar"
          texto={`Hoy lo tiene ${d.responsable ? nombrePersona(d.responsable, equipo) : "nadie"}. La persona que elijas lo ve en «Asignados a mí».`}
        >
          <div className="cl-campo">
            <label className="cl-campo__etiqueta" htmlFor="a9-reasignar">
              Responsable
            </label>
            <span className="cl-entrada">
              <select id="a9-reasignar" name="a" defaultValue={personas[0]?.clave as ClavePersona}>
                {personas.map((p) => (
                  <option key={p.clave} value={p.clave}>
                    {p.nombre} · {p.rolTexto}
                  </option>
                ))}
              </select>
              <Icono nombre="abajo" />
            </span>
          </div>
        </DialogoDinero>
      )}
      {cuentaLevantar && (
        <DialogoDinero
          titulo={`¿Levantar el bloqueo de ${cuentaLevantar.usuario.alias}?`}
          abierto={accion === "levantar-cuenta"}
          hrefCerrar={volver}
          accion={levantarBloqueoCuenta}
          ocultos={{ usuario: cuentaLevantar.usuario.id }}
          textoBoton="Levantar bloqueo"
          texto="La cuenta vuelve a poder comprar, chatear y reclamar premios."
          motivo={{ opciones: MOTIVOS_DINERO.levantar_bloqueo_cuenta }}
        />
      )}
    </aside>
  );
}
