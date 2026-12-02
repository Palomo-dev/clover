/**
 * TA1 · Conducir el sorteo con número aleatorio (amplía A6). Cinco momentos del diseño:
 * armar (persona 1), armado (las dos), esperando el número, resultado y acta, y falla sin
 * respuesta. El número lo pide el sistema a la hora autorizada: aquí no hay ningún botón
 * que pida, repita o elija un número.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { AccionSorteoAleatorio, Bloqueo, SorteoAleatorio } from "@/datos/tipos/operacion";
import { MOTIVOS_DETENER_SORTEO, MOTIVOS_FALLA_SORTEO } from "@/datos/tipos/operacion";
import { aprobarArmado, aprobarFalla, armarSorteo, detenerSorteo, firmarActa, proponerFalla } from "@/acciones/operacion";
import { boleto, fecha, hora, numero } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { DialogoAccion } from "./DialogoAccion";
import { NOMBRE_PERSONA } from "./piezas";
import { FormularioAccion, FormularioFalla } from "./transparencia-formularios";
import "./transparencia.css";

const ROL: Record<string, string> = { operaciones: "Operaciones", cumplimiento: "Cumplimiento", superadministrador: "Superadministrador" };

/** «hh:mm:ss» con segundos. */
const hms = (iso: string) => iso.slice(11, 19);

function cuenta(desde: string, hasta: string): string {
  const s = Math.max(0, Math.round((new Date(hasta).getTime() - new Date(desde).getTime()) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function Pasos({ d }: { d: SorteoAleatorio }) {
  return (
    <div className="s-caja s-caja--gris">
      <h2 className="cl-h3">Pasos</h2>
      <ol className="cl-pila" style={{ gap: 12, listStyle: "none", margin: 0, padding: 0 }} aria-label="Pasos del sorteo">
        {d.pasos.map((p, i) => (
          <li key={p.titulo} className={`s-paso-panel${p.estado === "hecho" ? " is-hecho" : p.estado === "actual" ? " is-actual" : ""}`} aria-current={p.estado === "actual" ? "step" : undefined}>
            <span className="s-paso-panel__marca" aria-hidden="true">
              {p.estado === "hecho" ? "✓" : i + 1}
            </span>
            <div>
              <p className={p.estado === "actual" ? "cl-cuerpo-fuerte" : "cl-cuerpo"}>{p.titulo}</p>
              {p.detalle && <p className={p.estado === "hecho" ? "cl-dato cl-texto-2" : "cl-pie cl-texto-2"}>{p.detalle}</p>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Firma({ rotulo, nombre, detalle, pendiente = false }: { rotulo: string; nombre: string; detalle?: ReactNode; pendiente?: boolean }) {
  return (
    <div className={`s-firma${pendiente ? " is-pendiente" : ""}`}>
      <span className="cl-rotulo">{rotulo}</span>
      <p className="cl-cuerpo-fuerte">{nombre}</p>
      {detalle}
    </div>
  );
}

function BotonBloqueado({ texto, bloqueo }: { texto: string; bloqueo: Bloqueo }) {
  return (
    <div className="cl-pila" style={{ gap: 8 }}>
      <button type="button" className="cl-btn cl-btn--secundario cl-btn--bloque" disabled aria-describedby="ta-bloqueo">
        {texto}
      </button>
      <p id="ta-bloqueo" className="cl-pie cl-texto-2">
        {bloqueo.texto}
      </p>
    </div>
  );
}

function Monitor({ d, ahora, alto }: { d: SorteoAleatorio; ahora: string; alto?: number }) {
  const t = d.transmision;
  const esperando = d.momento === "esperando" || d.momento === "falla";
  return (
    <div className="s-video" style={{ borderRadius: "16px 0 16px 16px", ...(alto ? { maxHeight: alto } : {}) }} role="img" aria-label="Monitor de la transmisión">
      <div className="s-video__arriba">
        <span className={`s-vivo${t.alAire ? "" : " s-vivo--apagado"}`}>{t.alAire ? "En vivo" : "Programada"}</span>
        {t.conectados !== undefined && (
          <span className="s-conectados">
            <Icono nombre="usuarios" tam={16} />
            {numero(t.conectados)}
            {esperando ? "" : " conectados"}
          </span>
        )}
      </div>
      <div className="s-video__centro">
        {esperando ? (
          <>
            <span className="s-video__rotulo">{d.momento === "falla" ? "Estamos esperando el número" : "Esperando el número"}</span>
            <span className="s-numero-medio" style={{ color: "#fff" }}>
              · · · · ·
            </span>
          </>
        ) : (
          <>
            <span className="s-video__rotulo">Lo que ven los compradores</span>
            <span className="cl-h3" style={{ color: "#fff" }}>
              {t.alAire ? `El sorteo empieza en ${Math.max(1, Math.round((new Date(d.sorteo).getTime() - new Date(ahora).getTime()) / 60_000))} minutos` : `La transmisión empieza a las ${hora(t.empieza)}`}
            </span>
            <span className="c2-meta" style={{ color: "rgba(255,255,255,.78)" }}>
              Lista sellada: {numero(d.listaSellada.boletos)} boletos · huella {d.listaSellada.huella}
            </span>
          </>
        )}
      </div>
      {!esperando && (
        <div className="s-video__franja">
          <span>
            {d.nombre} · {d.autorizacion}
          </span>
          <span>+18 · Juega con responsabilidad</span>
        </div>
      )}
    </div>
  );
}

export function ConducirSorteo({
  d,
  ahora,
  persona,
  ruta,
  accion,
  roles,
}: {
  d: SorteoAleatorio;
  ahora: string;
  persona: { clave: string; rol: string };
  /** Rol de cada persona del equipo («agomez» → «operaciones»), de `repo.equipo()`. */
  roles: Record<string, string>;
  /** «/sorteos?id=RF-00231» (sin `accion`). */
  ruta: string;
  accion?: string;
}) {
  const ofrece = (a: AccionSorteoAleatorio) => d.acciones.find((x) => x.accion === a);
  const hoy = d.sorteo.slice(0, 10) === ahora.slice(0, 10);
  const linea = `${hoy ? "Hoy " : ""}${fecha(d.sorteo)} · ${hora(d.sorteo)} · ${d.autorizacion}`;
  const ocultos = { id: d.id, volver: ruta };
  const persona2 = d.aprobo?.quien ?? (d.puedenAprobar.find((c) => c !== persona.clave && c !== d.armo?.quien) ?? d.puedenAprobar[0]);
  const yo = persona.clave;
  const transmision = `/sorteos/transmision?id=${d.id}`;

  let derecha: ReactNode;
  if (d.momento === "por_armar" || d.momento === "armado_1") {
    derecha = (
      <div className="cl-pila" style={{ gap: 4, alignItems: "flex-end" }}>
        <span className="cl-rotulo">La solicitud sale sola a las</span>
        <span className="s-numero-medio">{hms(d.sorteo)}</span>
        <span className="cl-dato cl-texto-2">faltan {cuenta(ahora, d.sorteo)}</span>
      </div>
    );
  } else if (d.momento === "armado") {
    derecha = (
      <div className="cl-pila" style={{ gap: 4, alignItems: "flex-end" }}>
        <span className="cl-etiqueta cl-etiqueta--activa">Armado</span>
        <span className="s-numero-medio">{cuenta(ahora, d.sorteo)}</span>
        <span className="cl-dato cl-texto-2">para la solicitud automática</span>
      </div>
    );
  } else if (d.momento === "esperando" && d.solicitud) {
    derecha = (
      <div className="cl-pila" style={{ gap: 4, alignItems: "flex-end" }}>
        <span className="cl-etiqueta cl-etiqueta--pendiente">Esperando respuesta</span>
        <span className="cl-dato cl-texto-2">solicitud hace {cuenta(d.solicitud.enviada, ahora)}</span>
      </div>
    );
  } else if (d.momento === "resultado" && d.ganador) {
    derecha = <span className={`cl-etiqueta cl-etiqueta--${d.ganador.vendido ? "ganador" : "pendiente"}`}>{d.ganador.vendido ? "Ganador vendido" : "Próximo a reprogramar"}</span>;
  } else if (d.momento === "falla") {
    derecha = <span className="cl-etiqueta cl-etiqueta--alerta">Falla · sin respuesta</span>;
  } else {
    derecha = <span className="cl-etiqueta cl-etiqueta--alerta">{d.momento === "detenido" ? "Detenido" : "Suspendido · por reprogramar"}</span>;
  }

  const cabecera = (
    <div className="s-panel-cabecera">
      <div className="cl-pila" style={{ gap: 4 }}>
        <span className="cl-rotulo">Sorteo con número aleatorio · {d.id}</span>
        <h1 className="cl-h2">{d.nombre}</h1>
        <span className="cl-dato cl-texto-2">
          {linea}
          {d.momento === "por_armar" || d.momento === "armado_1" ? ` · ${d.rifador}` : ""}
        </span>
      </div>
      {derecha}
    </div>
  );

  const detener = ofrece("detener");
  const dialogoDetener = (
    <DialogoAccion
      titulo="¿Detener el sorteo?"
      abierto={accion === "detener" && !!detener && !detener.bloqueo}
      hrefCerrar={ruta}
      accion={detenerSorteo}
      ocultos={{ id: d.id }}
      textoBoton={d.detencion ? "Confirmar y detener" : "Proponer y pedir la segunda firma"}
      motivo={{ opciones: MOTIVOS_DETENER_SORTEO, etiquetaLista: "Motivo (queda en el acta)", ...(d.detencion ? { valorCodigo: d.detencion.motivo.codigo, valorDetalle: d.detencion.motivo.detalle } : {}) }}
    >
      <p className="cl-cuerpo cl-texto-2">
        {d.detencion
          ? `${NOMBRE_PERSONA[d.detencion.primera.quien as keyof typeof NOMBRE_PERSONA]} propuso detenerlo. Si confirmas, el sistema no envía la solicitud, se avisa a la autoridad y se pide reprogramar.`
          : "Detener pide dos personas y un motivo. El sistema no envía la solicitud, se avisa a la autoridad y se pide reprogramar."}
      </p>
    </DialogoAccion>
  );

  // ── 1 · Armar (persona 1) ─────────────────────────────────────────────
  if (d.momento === "por_armar" || d.momento === "armado_1") {
    const enOrden = d.revision.filter((r) => r.enOrden).length;
    const armar = ofrece("armar");
    const aprobar = ofrece("aprobar_armado");
    return (
      <div className="px-ta">
        {cabecera}
        <div className="s-panel-rejilla" style={{ gridTemplateColumns: "300px minmax(0,1fr) 380px" }}>
          <Pasos d={d} />
          <section className="s-caja" aria-labelledby="ta-revision">
            <div className="s-caja__titulo">
              <h2 className="cl-h3" id="ta-revision">
                Revisión antes de armar
              </h2>
              <span className="cl-dato cl-texto-2">
                {enOrden} de {d.revision.length} en orden
              </span>
            </div>
            <table className="s-tabla-mini">
              <thead>
                <tr>
                  <th scope="col">Qué</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {d.revision.map((r) => (
                  <tr key={r.codigo}>
                    <td>{r.que}</td>
                    <td>
                      <span className={`s-estado ${r.enOrden ? "s-estado--ok" : "s-estado--fallo"}`}>{r.enOrden ? "✓ En orden" : "✕ No está en orden"}</span>
                    </td>
                    <td className="cl-dato">{r.detalle}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="cl-aviso" role="note">
              <Icono nombre="info" />
              <div>
                <p className="cl-cuerpo-fuerte">Nadie pide el número a mano</p>
                <p className="cl-pie">
                  Armar solo deja el sorteo listo. A las {hms(d.sorteo)} el sistema envía la solicitud al contrato. Si algo de la lista falla, el sorteo no se arma y se
                  avisa a la autoridad.
                </p>
              </div>
            </div>
          </section>
          <section className="s-caja s-caja--fuerte" aria-labelledby="ta-doble">
            <h2 className="cl-h3" id="ta-doble">
              Doble control
            </h2>
            <p className="cl-pie cl-texto-2">Dos personas distintas, ninguna aprobó esta rifa.</p>
            <div className="s-firmas" style={{ gridTemplateColumns: "1fr" }}>
              {d.armo ? (
                <Firma rotulo="Persona 1" nombre={`${NOMBRE_PERSONA[d.armo.quien]} · ${ROL[roles[d.armo.quien] ?? ""] ?? ""}`} detalle={<p className="cl-dato cl-texto-2">Revisó y armó · {hora(d.armo.cuando)}</p>} />
              ) : (
                <Firma rotulo="Persona 1" nombre="Sin armar" pendiente detalle={<p className="cl-pie cl-texto-2">Revisa la lista y arma desde tu sesión.</p>} />
              )}
              <Firma
                rotulo="Persona 2"
                nombre={persona2 ? `${NOMBRE_PERSONA[persona2]} · ${ROL[roles[persona2] ?? ""] ?? ""}` : "Otra persona del equipo"}
                pendiente
                detalle={<p className="cl-pie cl-texto-2">Debe revisar la lista y confirmar desde su sesión.</p>}
              />
            </div>
            {armar &&
              (armar.bloqueo ? (
                <BotonBloqueado texto="Revisé y armo el sorteo" bloqueo={armar.bloqueo} />
              ) : (
                <FormularioAccion accion={armarSorteo} ocultos={ocultos} textoBoton="Revisé y armo el sorteo" etiqueta="Armar el sorteo" />
              ))}
            {aprobar &&
              (aprobar.bloqueo ? (
                aprobar.bloqueo.razon === "misma_persona" ? (
                  <button type="button" className="cl-btn cl-btn--secundario cl-btn--bloque" disabled>
                    Esperando a la persona 2
                  </button>
                ) : (
                  <BotonBloqueado texto="Revisé y confirmo el armado" bloqueo={aprobar.bloqueo} />
                )
              ) : (
                <FormularioAccion accion={aprobarArmado} ocultos={ocultos} textoBoton="Revisé y confirmo el armado" etiqueta="Confirmar el armado" />
              ))}
            <p className="cl-pie cl-texto-2">Si a las {hora(d.limiteArmado)} el sorteo no está armado, se avisa a la autoridad y se pide reprogramar.</p>
          </section>
        </div>
        {dialogoDetener}
      </div>
    );
  }

  // ── 2 · Armado (las dos) ──────────────────────────────────────────────
  if (d.momento === "armado") {
    return (
      <div className="px-ta">
        {cabecera}
        <div className="s-panel-rejilla" style={{ gridTemplateColumns: "minmax(0,1fr) 420px" }}>
          <div className="cl-pila cl-pila--4">
            <Monitor d={d} ahora={ahora} alto={420} />
            <div className="s-fila-entre">
              <span className={`s-estado ${d.transmision.alAire ? "s-estado--ok" : "s-estado--espera"}`}>
                {d.transmision.alAire ? `✓ ${d.transmision.senalesTexto}` : `Al aire desde las ${hora(d.transmision.empieza)} · principal y alterna listas`}
              </span>
              <Link className="cl-enlace" href={transmision}>
                Abrir la transmisión
              </Link>
            </div>
          </div>
          <div className="cl-pila cl-pila--4">
            <section className="s-caja s-caja--fuerte" aria-labelledby="ta-doble">
              <h2 className="cl-h3" id="ta-doble">
                Doble control
              </h2>
              <div className="s-firmas">
                {d.armo && <Firma rotulo="Persona 1" nombre={NOMBRE_PERSONA[d.armo.quien]} detalle={<p className="cl-dato cl-texto-2">armó · {hora(d.armo.cuando)}</p>} />}
                {d.aprobo && <Firma rotulo="Persona 2" nombre={NOMBRE_PERSONA[d.aprobo.quien]} detalle={<p className="cl-dato cl-texto-2">confirmó · {hora(d.aprobo.cuando)}</p>} />}
              </div>
              <p className="cl-pie cl-texto-2">Desde ahora nadie puede cambiar la lista, el contrato ni la hora. Solo se puede detener, con las dos personas y un motivo.</p>
              {detener &&
                (detener.bloqueo ? (
                  <BotonBloqueado texto="Detener el sorteo…" bloqueo={detener.bloqueo} />
                ) : (
                  <Link className="cl-btn cl-btn--secundario cl-btn--bloque" href={`${ruta}&accion=detener`} scroll={false}>
                    {d.detencion ? "Confirmar la detención…" : "Detener el sorteo…"}
                  </Link>
                ))}
            </section>
            <section className="s-caja" aria-labelledby="ta-pasara">
              <h2 className="cl-h3" id="ta-pasara">
                Lo que va a pasar
              </h2>
              <dl className="c2-datos">
                <div>
                  <dt>{hms(d.sorteo)}</dt>
                  <dd>Solicitud al contrato</dd>
                </div>
                <div>
                  <dt>Confirmaciones</dt>
                  <dd className="cl-dato">[n] bloques</dd>
                </div>
                <div>
                  <dt>Respuesta</dt>
                  <dd>Número + prueba, verificada en la cadena</dd>
                </div>
                <div>
                  <dt>Ganador</dt>
                  <dd>Últimas {d.cifras} cifras · ¿vendido?</dd>
                </div>
                <div>
                  <dt>Publicación</dt>
                  <dd>Automática en la página, la app y la transmisión</dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
        {dialogoDetener}
      </div>
    );
  }

  // ── 3 · Esperando el número ───────────────────────────────────────────
  if (d.momento === "esperando" && d.solicitud) {
    const s = d.solicitud;
    const transcurrido = (new Date(ahora).getTime() - new Date(s.enviada).getTime()) / 1000;
    const avance = Math.min(100, Math.max(5, Math.round((transcurrido / s.tiempoMaximoSegundos) * 100)));
    return (
      <div className="px-ta">
        {cabecera}
        <div className="s-panel-rejilla" style={{ gridTemplateColumns: "300px minmax(0,1fr) 380px" }}>
          <Pasos d={d} />
          <section className="s-caja" aria-labelledby="ta-solicitud">
            <h2 className="cl-h3" id="ta-solicitud">
              Solicitud en la cadena de bloques
            </h2>
            <dl className="c2-datos">
              <div>
                <dt>Transacción de la solicitud</dt>
                <dd className="cl-dato">{s.transaccion}</dd>
              </div>
              <div>
                <dt>Enviada</dt>
                <dd className="cl-dato">
                  {fecha(s.enviada)} · {hms(s.enviada)}
                </dd>
              </div>
              <div>
                <dt>Bloque</dt>
                <dd className="cl-dato">{s.bloque ?? "[n.º de bloque]"}</dd>
              </div>
              <div>
                <dt>Confirmaciones</dt>
                <dd className="cl-dato">
                  {s.confirmaciones} de {s.confirmacionesRequeridas ?? "[n]"}
                </dd>
              </div>
              <div>
                <dt>Contrato</dt>
                <dd className="cl-dato">{s.contrato}</dd>
              </div>
              <div>
                <dt>Servicio de azar</dt>
                <dd>{s.servicio}</dd>
              </div>
            </dl>
            <div className="cl-progreso">
              <div className="cl-progreso__barra" role="progressbar" aria-valuenow={avance} aria-valuemin={0} aria-valuemax={100} aria-label="Tiempo de espera">
                <span style={{ width: `${avance}%` }} />
              </div>
              <div className="cl-progreso__texto">
                <span>Esperando confirmaciones</span>
                <span>tiempo máximo {String(Math.floor(s.tiempoMaximoSegundos / 60)).padStart(2, "0")}:00</span>
              </div>
            </div>
            <a className="cl-enlace" href={`${s.explorador}${s.transaccion}`} target="_blank" rel="noreferrer">
              Ver la solicitud en el explorador de bloques
            </a>
          </section>
          <div className="cl-pila cl-pila--4">
            <Monitor d={d} ahora={ahora} />
            <div className="cl-aviso" role="note">
              <Icono nombre="candado" />
              <div>
                <p className="cl-cuerpo-fuerte">No hay botón para pedir otro número</p>
                <p className="cl-pie">Si a los {Math.round(s.tiempoMaximoSegundos / 60)} minutos no llega, el panel abre el procedimiento de falla.</p>
              </div>
            </div>
            <Link className="cl-enlace" href={transmision}>
              Abrir la transmisión
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ── 4 · Resultado y acta ──────────────────────────────────────────────
  if (d.momento === "resultado" && d.respuesta && d.ganador) {
    const g = d.ganador;
    const r = d.respuesta;
    const inicio = r.numero.slice(0, -g.cifras);
    const firmar = ofrece("firmar_acta");
    const [f1, f2] = d.acta.firmas;
    const otra = f1 ? (d.puedenAprobar.concat(d.armo?.quien ?? []).find((c) => c !== f1.quien) ?? persona2) : undefined;
    return (
      <div className="px-ta">
        {cabecera}
        <div className="s-panel-rejilla" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr) 380px" }}>
          <section className="s-caja" aria-labelledby="ta-numero">
            <h2 className="cl-h3" id="ta-numero">
              Número recibido
            </h2>
            <p className="s-huella" aria-label={`Número completo ${r.numero}`}>
              {inicio}
              <b>{r.numero.slice(-g.cifras)}</b>
            </p>
            <div className="s-formula">
              <div className="s-formula__fila">
                <span>Prueba verificada por el contrato</span>
                <span>{r.pruebaVerificada ? "Sí" : "No"}</span>
              </div>
              <div className="s-formula__fila">
                <span>Últimas {g.cifras} cifras</span>
                <span>{g.numero}</span>
              </div>
              <div className="s-formula__fila">
                <span>Estado del boleto {g.numero}</span>
                <span>{g.vendido ? "Vendido" : "No vendido"}</span>
              </div>
              <div className="s-formula__fila s-formula__resultado">
                <span>{g.vendido ? "Ganador" : "Resultado"}</span>
                <span>{g.vendido ? `N.º ${boleto(g.numero, d.boletos)}${g.comprador ? ` · ${g.comprador}` : ""}` : "Próximo a reprogramar"}</span>
              </div>
            </div>
            <dl className="c2-datos">
              <div>
                <dt>Respuesta</dt>
                <dd className="cl-dato">
                  {r.transaccion} · {hms(r.llego)}
                </dd>
              </div>
              <div>
                <dt>Boleto marcado «{g.vendido ? "ganadora" : "no vendida"}»</dt>
                <dd className="cl-dato">{hms(g.marcado)}</dd>
              </div>
            </dl>
          </section>
          <section className="s-caja" aria-labelledby="ta-publicado">
            <h2 className="cl-h3" id="ta-publicado">
              Publicado, sin intervención
            </h2>
            <table className="s-tabla-mini">
              <thead>
                <tr>
                  <th scope="col">Dónde</th>
                  <th scope="col" style={{ textAlign: "right" }}>
                    Hora
                  </th>
                </tr>
              </thead>
              <tbody>
                {d.publicaciones.map((p) => (
                  <tr key={p.donde}>
                    <td>{p.donde}</td>
                    <td className="s-num">{hms(p.hora)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="cl-pie cl-texto-2">El hash de la transacción queda en el registro del sorteo y en el del ganador, como pide la norma.</p>
            <Link className="cl-enlace" href={transmision}>
              Abrir la transmisión
            </Link>
          </section>
          <section className="s-caja s-caja--fuerte" aria-labelledby="ta-acta">
            <h2 className="cl-h3" id="ta-acta">
              Acta del sorteo
            </h2>
            <p className="cl-pie cl-texto-2">Resume la lista sellada, la solicitud, la respuesta, el ganador y la grabación. Las dos personas firman que lo vieron.</p>
            <div className="s-firmas" style={{ gridTemplateColumns: "1fr" }}>
              {f1 ? (
                <Firma rotulo="Persona 1" nombre={NOMBRE_PERSONA[f1.quien]} detalle={<p className="cl-dato cl-texto-2">firmó · {hora(f1.cuando)}</p>} />
              ) : (
                <Firma rotulo={`Persona 1${firmar && !firmar.bloqueo ? " · tú" : ""}`} nombre={firmar && !firmar.bloqueo ? NOMBRE_PERSONA[yo as keyof typeof NOMBRE_PERSONA] : "Sin firmar"} pendiente />
              )}
              {f2 ? (
                <Firma rotulo="Persona 2" nombre={NOMBRE_PERSONA[f2.quien]} detalle={<p className="cl-dato cl-texto-2">firmó · {hora(f2.cuando)}</p>} />
              ) : f1 ? (
                <Firma
                  rotulo={`Persona 2${firmar && !firmar.bloqueo ? " · tú" : ""}`}
                  nombre={firmar && !firmar.bloqueo ? NOMBRE_PERSONA[yo as keyof typeof NOMBRE_PERSONA] : otra ? NOMBRE_PERSONA[otra] : "Otra persona"}
                  pendiente
                />
              ) : (
                <Firma rotulo="Persona 2" nombre="Otra persona del equipo" pendiente />
              )}
            </div>
            {firmar &&
              (firmar.bloqueo ? (
                <BotonBloqueado texto="Firmar el acta" bloqueo={firmar.bloqueo} />
              ) : (
                <FormularioAccion accion={firmarActa} ocultos={ocultos} textoBoton="Firmar el acta" etiqueta="Firmar el acta">
                  <label className="cl-casilla">
                    <input type="checkbox" name="vio" />
                    <span className="cl-casilla__texto">Vi el sorteo y los datos coinciden con la cadena de bloques.</span>
                  </label>
                </FormularioAccion>
              ))}
            {d.acta.firmas.length === 2 && <p className="cl-cuerpo">Acta firmada por las dos personas.</p>}
          </section>
        </div>
      </div>
    );
  }

  // ── 5 · Falla sin respuesta ───────────────────────────────────────────
  if (d.momento === "falla" && d.falla && d.solicitud) {
    const f = d.falla;
    const dec = f.decision;
    const proponer = ofrece("proponer_falla");
    const aprobarF = ofrece("aprobar_falla");
    const hasta = hora(new Date(new Date(d.solicitud.enviada).getTime() + 30 * 60_000).toISOString());
    return (
      <div className="px-ta">
        {cabecera}
        <div className="s-panel-rejilla" style={{ gridTemplateColumns: "minmax(0,1fr) 460px" }}>
          <div className="cl-pila cl-pila--4">
            <div className="cl-aviso cl-aviso--tinta" role="alert">
              <Icono nombre="alerta" />
              <div>
                <p className="cl-cuerpo-fuerte">
                  La solicitud de las {hms(d.solicitud.enviada)} no tuvo respuesta en {Math.round(d.solicitud.tiempoMaximoSegundos / 60)} minutos
                </p>
                <p className="cl-pie">
                  La solicitud {d.solicitud.transaccion} sigue abierta en la cadena. La transmisión continúa y muestra «Estamos esperando el número».
                </p>
              </div>
            </div>
            <section className="s-caja" aria-labelledby="ta-ya">
              <h2 className="cl-h3" id="ta-ya">
                Qué ya pasó solo
              </h2>
              <table className="s-tabla-mini">
                <tbody>
                  {f.yaPaso.map((y) => (
                    <tr key={y.que}>
                      <td>{y.que}</td>
                      {y.hora ? <td className="s-num">{hms(y.hora)}</td> : <td>{y.texto}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <div className="s-variante" role="note">
              <b>Por definir con Coljuegos</b>
              <span>
                ¿Se permite reenviar la misma solicitud el mismo día? Pedir otro número puede parecer «escoger» el resultado: por eso solo se reenviaría la misma
                solicitud, nunca se descarta un número que ya llegó, y las dos quedan públicas. Mientras no haya respuesta, el panel no lo ofrece.
              </span>
            </div>
          </div>
          <section className="s-caja s-caja--fuerte" aria-labelledby="ta-que-hacer">
            <h2 className="cl-h3" id="ta-que-hacer">
              Qué hacer · con doble control
            </h2>
            {!dec && proponer && !proponer.bloqueo && (
              <FormularioFalla
                accion={proponerFalla}
                ocultos={ocultos}
                hasta={hasta}
                opciones={MOTIVOS_FALLA_SORTEO}
                firmas={
                  <div className="s-firmas">
                    <Firma rotulo="Persona 1" nombre={NOMBRE_PERSONA[yo as keyof typeof NOMBRE_PERSONA]} />
                    <Firma rotulo="Persona 2" nombre={persona2 ? NOMBRE_PERSONA[persona2] : "Otra persona"} pendiente />
                  </div>
                }
              />
            )}
            {!dec && proponer?.bloqueo && <BotonBloqueado texto="Proponer y pedir la segunda firma" bloqueo={proponer.bloqueo} />}
            {dec && (
              <>
                <p className="cl-cuerpo">
                  <b>{dec.opcion === "seguir_esperando" ? `Seguir esperando hasta las ${dec.hasta ? hora(dec.hasta) : hasta}` : "Suspender y pedir reprogramación"}</b>
                </p>
                <p className="cl-pie cl-texto-2">Motivo: {dec.motivo.detalle}</p>
                <div className="s-firmas">
                  <Firma rotulo="Persona 1" nombre={NOMBRE_PERSONA[dec.primera.quien]} detalle={<p className="cl-dato cl-texto-2">propuso · {hora(dec.primera.cuando)}</p>} />
                  {dec.segunda ? (
                    <Firma rotulo="Persona 2" nombre={NOMBRE_PERSONA[dec.segunda.quien]} detalle={<p className="cl-dato cl-texto-2">confirmó · {hora(dec.segunda.cuando)}</p>} />
                  ) : (
                    <Firma rotulo="Persona 2" nombre={aprobarF && !aprobarF.bloqueo ? `${NOMBRE_PERSONA[yo as keyof typeof NOMBRE_PERSONA]} · tú` : "Otra persona"} pendiente />
                  )}
                </div>
                {aprobarF &&
                  (aprobarF.bloqueo ? (
                    <BotonBloqueado texto="Dar la segunda firma" bloqueo={aprobarF.bloqueo} />
                  ) : (
                    <FormularioAccion accion={aprobarFalla} ocultos={ocultos} textoBoton="Dar la segunda firma" etiqueta="Segunda firma de la falla" />
                  ))}
              </>
            )}
          </section>
        </div>
      </div>
    );
  }

  // ── Suspendido o detenido ─────────────────────────────────────────────
  return (
    <div className="px-ta">
      {cabecera}
      <div className="s-panel-rejilla" style={{ gridTemplateColumns: "300px minmax(0,1fr)" }}>
        <Pasos d={d} />
        <section className="s-caja" aria-labelledby="ta-fin">
          <h2 className="cl-h3" id="ta-fin">
            {d.momento === "detenido" ? "Sorteo detenido" : "Sorteo suspendido"}
          </h2>
          <p className="cl-cuerpo">
            {d.momento === "detenido"
              ? `Lo detuvieron dos personas: ${d.detencion?.motivo.detalle ?? ""}`
              : d.falla?.decision
                ? `Se suspendió con doble control: ${d.falla.decision.motivo.detalle}`
                : `No se armó antes de las ${hora(d.limiteArmado)}.`}{" "}
            Se avisó a la autoridad y se pide reprogramar.
          </p>
        </section>
      </div>
    </div>
  );
}
