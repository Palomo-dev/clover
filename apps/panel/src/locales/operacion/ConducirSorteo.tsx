/**
 * TA1 · Cabina del sorteo con número aleatorio (amplía A6), en escenario negro: armar (dos
 * personas), armado, esperando el número, resultado y acta, y falla sin respuesta. El número lo
 * pide el sistema a la hora autorizada: aquí no hay ningún botón que pida, repita o elija uno.
 */
import type { ReactNode } from "react";
import type { ClavePersona } from "@/datos/tipos/comun";
import type { AccionSorteoAleatorio, SorteoAleatorio } from "@/datos/tipos/operacion";
import { MOTIVOS_DETENER_SORTEO, MOTIVOS_FALLA_SORTEO } from "@/datos/tipos/operacion";
import { aprobarArmado, aprobarFalla, armarSorteo, detenerSorteo, firmarActa, proponerFalla } from "@/acciones/operacion";
import { Razon } from "@/locales/bloques";
import { Dialogo } from "@/locales/Dialogo";
import { boleto, fecha, hora, numero } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BotonConCandado, BotonEnlace, EnlaceQuieto } from "@/locales/marco";
import { Cronometro } from "./Cronometro";
import { DialogoAccion } from "./DialogoAccion";
import type { PasoLinea } from "./documentos";
import { AvisoEscena, CifraEscena, Escena, FilasEscena, Firmas, LEYENDA, Monitor, PasosEscena, Pieza, type FirmaEscena } from "./escena";
import { Etiq, NOMBRE_PERSONA } from "./piezas";
import { FormularioAccion, FormularioFalla } from "./transparencia-formularios";

const ROL: Record<string, string> = { operaciones: "Operaciones", cumplimiento: "Cumplimiento", superadministrador: "Superadministrador" };

/** «hh:mm:ss». */
const hms = (iso: string) => iso.slice(11, 19);
const segundos = (desde: string, hasta: string) => Math.max(0, (new Date(hasta).getTime() - new Date(desde).getTime()) / 1000);
/** Los datos traen el numeral de la norma entre paréntesis: en la cabina no hace falta. */
const sinNumeral = (s: string) => s.replace(/\s*\([^)]*§[^)]*\)/, "");
const PASO: Record<string, PasoLinea["estado"]> = { hecho: "hecho", actual: "ahora", pendiente: "falta" };

export function ConducirSorteo({
  d,
  ahora,
  persona,
  ruta,
  accion,
  roles,
  hrefReprogramar, textoReprogramar = "Poner otra fecha",
}: {
  d: SorteoAleatorio;
  ahora: string;
  persona: { clave: string; rol: string };
  /** Rol de cada persona del equipo («agomez» → «operaciones»), de `repo.equipo()`. */
  roles: Record<string, string>;
  /** «/sorteos?id=RF-00231» (sin `accion`). */
  ruta: string;
  accion?: string;
  /** Si el sorteo quedó sin ganador, detenido o suspendido: a dónde se le pone otra fecha. */
  hrefReprogramar?: string;
  /** Con la fecha ya cambiada solo se consulta. */
  textoReprogramar?: string;
}) {
  const ofrece = (a: AccionSorteoAleatorio) => d.acciones.find((x) => x.accion === a);
  const yo = persona.clave as ClavePersona;
  const ocultos = { id: d.id, volver: ruta };
  const persona2 = d.aprobo?.quien ?? (d.puedenAprobar.find((c) => c !== yo && c !== d.armo?.quien) ?? d.puedenAprobar[0]);
  const hoy = d.sorteo.slice(0, 10) === ahora.slice(0, 10);
  const porArmar = d.momento === "por_armar" || d.momento === "armado_1";
  const minutosMaximos = Math.round((d.solicitud?.tiempoMaximoSegundos ?? 600) / 60);

  const firma = (quien: ClavePersona, estado: string, lista = false): FirmaEscena => ({ nombre: NOMBRE_PERSONA[quien], rol: ROL[roles[quien] ?? ""] ?? "", estado, lista });
  /** Quien falta: «Tú» si le toca a quien mira, si no la persona que puede. */
  const falta = (meToca: boolean, otra?: ClavePersona, texto = "Falta"): FirmaEscena =>
    meToca ? firma(yo, "Tú") : otra ? firma(otra, texto) : { nombre: "Otra persona del equipo", rol: "", estado: texto, lista: false };

  const marco = {
    volver: `/sorteos?pestana=hoy`,
    textoVolver: "Volver a los sorteos de hoy",
    ...(hrefReprogramar ? { accion: <BotonEnlace href={hrefReprogramar}>{textoReprogramar}</BotonEnlace> } : {}),
    antes: `Sorteo con número aleatorio · ${d.id}`,
    titulo: d.nombre,
    detalle: `${hoy ? "Hoy " : ""}${fecha(d.sorteo)} · ${hora(d.sorteo)} · ${d.autorizacion}${porArmar || d.momento === "armado" ? ` · ${d.rifador}` : ""}`,
  };
  const pasos = (
    <Pieza titulo="Pasos">
      <PasosEscena pasos={d.pasos.map((p) => ({ titulo: p.titulo, estado: PASO[p.estado] ?? "falta", ...(p.detalle ? { detalle: p.detalle } : {}) }))} />
    </Pieza>
  );
  const monitor = (titulo: string, detalle: string) => (
    <Pieza titulo="Lo que ven los compradores">
      <Monitor
        nombre={d.nombre}
        vivo={d.transmision.alAire}
        titulo={titulo}
        detalle={detalle}
        {...(d.transmision.conectados !== undefined ? { conectados: d.transmision.conectados } : {})}
      />
      <div className="pn-pieza__pie">
        <BotonEnlace tono="negro" href={`/sorteos/transmision?id=${d.id}`}>
          Abrir la transmisión
        </BotonEnlace>
        {d.transmision.alAire && <span className="pn-tenue">{d.transmision.senalesTexto}</span>}
      </div>
    </Pieza>
  );

  // ── 1 · Armar, con dos personas ───────────────────────────────────────
  if (porArmar) {
    const enOrden = d.revision.filter((r) => r.enOrden).length;
    const completa = enOrden === d.revision.length;
    const armar = ofrece("armar");
    const aprobar = ofrece("aprobar_armado");
    const mia = armar ?? aprobar;
    const casilla = { nombre: "revise", texto: `Revisé los ${d.revision.length} puntos y están en orden.`, falta: "Marca la casilla: revisaste la lista y todo está en orden." };
    return (
      <Escena
        {...marco}
        derecha={<CifraEscena rotulo={`Sale sola a las ${hms(d.sorteo)}`} valor={<Cronometro segundos={segundos(ahora, d.sorteo)} sentido="baja" />} detalle="falta" />}
        lado={
          <>
            <Pieza titulo="Doble control">
              <p className="pn-tenue pn-pieza__intro">Dos personas distintas. Ninguna aprobó esta rifa.</p>
              <Firmas
                firmas={[
                  d.armo ? firma(d.armo.quien, `Armó ${hora(d.armo.cuando)}`, true) : falta(!!armar && !armar.bloqueo),
                  d.armo ? falta(!!aprobar && !aprobar.bloqueo, persona2) : falta(false),
                ]}
              />
              {mia &&
                (!mia.bloqueo && !completa ? (
                  <div className="pn-pieza__pie">
                    <BotonConCandado id="ta-armar">{armar ? "Armar el sorteo" : "Confirmar y armar"}</BotonConCandado>
                    <Razon id="ta-armar-razon">Primero hay que poner en orden lo que está en rojo.</Razon>
                  </div>
                ) : !mia.bloqueo ? (
                  <FormularioAccion
                    accion={armar ? armarSorteo : aprobarArmado}
                    ocultos={ocultos}
                    casilla={casilla}
                    textoBoton={armar ? "Armar el sorteo" : "Confirmar y armar"}
                    etiqueta={armar ? "Armar el sorteo" : "Confirmar el armado"}
                  />
                ) : (
                  <div className="pn-pieza__pie">
                    {mia.bloqueo.razon === "misma_persona" ? (
                      <button type="button" className="cl-btn" disabled>
                        <Icono nombre="candado" tam={16} />
                        Esperando a la persona 2
                      </button>
                    ) : (
                      <>
                        <BotonConCandado id="ta-armar">{armar ? "Armar el sorteo" : "Confirmar y armar"}</BotonConCandado>
                        <Razon id="ta-armar-razon">{mia.bloqueo.texto}</Razon>
                      </>
                    )}
                  </div>
                ))}
              <p className="pn-tenue pn-pieza__nota">Si a las {hora(d.limiteArmado)} no está armado, se avisa a la autoridad y se pide reprogramar.</p>
            </Pieza>
            {pasos}
          </>
        }
      >
        <Pieza
          titulo="Revisión antes de armar"
          marca={<Etiq texto={`${enOrden} de ${d.revision.length} en orden`} tono={completa ? "exito" : "alerta"} icono={completa ? "check" : "cerrar"} />}
        >
          <ul className="pn-comprobado">
            {d.revision.map((r) => (
              <li key={r.codigo} className={r.enOrden ? undefined : "is-falla"}>
                <span>
                  <Icono nombre={r.enOrden ? "check" : "cerrar"} tam={16} />
                </span>
                <b>
                  {r.que}
                  <span className="cl-oculto">{r.enOrden ? " (en orden)" : " (no está en orden)"}</span>
                </b>
                <span className="pn-tenue">{r.detalle}</span>
              </li>
            ))}
          </ul>
        </Pieza>
        <AvisoEscena icono="bloquear" titulo="Nadie pide el número a mano">
          Armar solo deja listo el sorteo. A las {hms(d.sorteo)} el sistema envía la solicitud al contrato. Si algo de la lista falla, no se arma y se avisa a la autoridad.
        </AvisoEscena>
      </Escena>
    );
  }

  // ── 2 · Armado ────────────────────────────────────────────────────────
  if (d.momento === "armado") {
    const detener = ofrece("detener");
    const t = d.detencion;
    const quienPropuso = t ? NOMBRE_PERSONA[t.primera.quien] : "";
    return (
      <Escena
        {...marco}
        derecha={
          <CifraEscena lista rotulo="Armado · sale sola en" valor={<Cronometro segundos={segundos(ahora, d.sorteo)} sentido="baja" />} detalle={`a las ${hms(d.sorteo)}`} />
        }
        lado={
          <>
            {monitor(
              d.transmision.alAire ? "El sorteo está por empezar" : `Empieza a las ${hora(d.transmision.empieza)}`,
              `${numero(d.listaSellada.boletos)} boletos sellados · huella ${d.listaSellada.huella.replace(/^(\w{4})\w{20,}(\w{4})$/, "$1…$2")} · ${LEYENDA}`,
            )}
            <Pieza titulo="Doble control">
              <Firmas
                firmas={[
                  ...(d.armo ? [firma(d.armo.quien, `Armó ${hora(d.armo.cuando)}`, true)] : []),
                  ...(d.aprobo ? [firma(d.aprobo.quien, `Confirmó ${hora(d.aprobo.cuando)}`, true)] : []),
                ]}
              />
            </Pieza>
          </>
        }
        dialogos={
          <DialogoAccion
            titulo="¿Detener el sorteo?"
            abierto={accion === "detener" && !!detener && !detener.bloqueo}
            hrefCerrar={ruta}
            accion={detenerSorteo}
            ocultos={{ id: d.id }}
            tono="rechazar"
            textoBoton={t ? "Confirmar y detener" : "Detener el sorteo"}
            detalle={
              t
                ? `${quienPropuso} propuso detenerlo a las ${hora(t.primera.cuando)}. Si confirmas, no se envía la solicitud de las ${hms(d.sorteo)}, avisamos a la autoridad y a los compradores, y se pide una nueva fecha.`
                : `No se envía la solicitud de las ${hms(d.sorteo)}. Avisamos a la autoridad y a los compradores, y se pide una nueva fecha. Lo aprueban las dos personas.`
            }
            {...(t ? {} : { motivo: { opciones: MOTIVOS_DETENER_SORTEO } })}
          >
            {t && <p className="pn-nota">«{t.motivo.detalle}»</p>}
          </DialogoAccion>
        }
      >
        <Pieza titulo="Lo que va a pasar">
          <FilasEscena
            filas={[
              { que: hms(d.sorteo), valor: "Solicitud al contrato" },
              { que: "Unos segundos después", valor: "Confirmaciones en la red" },
              { que: "Respuesta", valor: "Número y prueba, verificada en la cadena" },
              { que: "Ganador", valor: `Últimas ${d.cifras} cifras · ¿se vendió?` },
              { que: "Publicación", valor: "Página, app y transmisión, sin que nadie la toque" },
            ]}
          />
        </Pieza>
        <section className="pn-pieza pn-pieza--detener" aria-label="Detener el sorteo">
          <p className="pn-tenue">
            {t
              ? `${t.primera.quien === yo ? "Propusiste" : `${quienPropuso} propuso`} detener el sorteo a las ${hora(t.primera.cuando)}: «${t.motivo.detalle}». Falta la segunda persona.`
              : "Desde ahora nadie puede cambiar la lista, el contrato ni la hora. Solo se puede detener, con las dos personas y un motivo."}
          </p>
          {detener &&
            (detener.bloqueo ? (
              <button type="button" className="cl-btn" disabled aria-label={`Detener el sorteo. ${detener.bloqueo.texto}`}>
                <Icono nombre="candado" tam={16} />
                Detener el sorteo
              </button>
            ) : (
              <BotonEnlace tono="negro" href={`${ruta}&accion=detener`}>
                {t ? "Confirmar y detener" : "Detener el sorteo"}
              </BotonEnlace>
            ))}
        </section>
      </Escena>
    );
  }

  // ── 3 · Esperando el número ───────────────────────────────────────────
  if (d.momento === "esperando" && d.solicitud) {
    const s = d.solicitud;
    const van = segundos(s.enviada, ahora);
    const avance = Math.min(100, Math.max(2, Math.round((van / s.tiempoMaximoSegundos) * 100)));
    return (
      <Escena
        {...marco}
        derecha={<CifraEscena rotulo="Esperando respuesta" valor={<Cronometro segundos={van} sentido="sube" refrescar={15} />} detalle={`máximo ${minutosMaximos}:00`} />}
        lado={
          <>
            {monitor("Esperando el número", LEYENDA)}
            {pasos}
          </>
        }
      >
        <Pieza>
          <div className="pn-espera">
            <div aria-hidden="true">
              {Array.from({ length: d.cifras }, (_, i) => (
                <span key={i} />
              ))}
            </div>
            <h2>{s.contrato ? "Confirmando en la red" : "Esperando el faro público"}</h2>
            <p className="pn-tenue">No hay botón para pedir otro número. Si a los {minutosMaximos} minutos no llega, se abre el procedimiento de falla.</p>
          </div>
          <div className="cl-progreso__barra" role="progressbar" aria-valuenow={avance} aria-valuemin={0} aria-valuemax={100} aria-label="Tiempo de espera">
            <span style={{ width: `${avance}%` }} />
          </div>
        </Pieza>
        <Pieza
          titulo={s.contrato ? "Solicitud en la cadena de bloques" : "Solicitud del número"}
          {...(s.explorador
            ? {
                marca: (
                  <a className="pn-escena__enlace" href={s.explorador} target="_blank" rel="noreferrer">
                    {s.contrato ? "Abrir el explorador" : "Abrir el faro público"}
                    <Icono nombre="adelante" tam={16} />
                  </a>
                ),
              }
            : {})}
        >
          <FilasEscena
            filas={[
              { que: s.contrato ? "Transacción" : "Solicitud", valor: s.transaccion, codigo: true },
              { que: "Enviada", valor: `${fecha(s.enviada)} ${hms(s.enviada)}` },
              ...(s.contrato ? [{ que: "Confirmaciones", valor: `${s.confirmaciones}${s.confirmacionesRequeridas ? ` de ${s.confirmacionesRequeridas}` : ""}` }] : []),
              ...(s.bloque && !s.bloque.startsWith("[") ? [{ que: "Bloque", valor: s.bloque }] : []),
              ...(s.contrato ? [{ que: "Contrato", valor: s.contrato, codigo: true }] : []),
              { que: "Servicio de azar", valor: s.servicio },
            ]}
          />
        </Pieza>
      </Escena>
    );
  }

  // ── 4 · Resultado y acta ──────────────────────────────────────────────
  if (d.momento === "resultado" && d.respuesta && d.ganador) {
    const g = d.ganador;
    const r = d.respuesta;
    const firmar = ofrece("firmar_acta");
    const meToca = !!firmar && !firmar.bloqueo;
    const [f1, f2] = d.acta.firmas;
    const firmada = d.acta.firmas.length >= d.acta.requeridas;
    const otra = [d.armo?.quien, d.aprobo?.quien, ...d.puedenAprobar].find((c): c is ClavePersona => !!c && c !== f1?.quien);
    return (
      <Escena
        {...marco}
        derecha={
          <Etiq
            texto={r.pruebaVerificada ? "Prueba verificada por el contrato" : "Prueba sin verificar"}
            tono={r.pruebaVerificada ? "exito" : "alerta"}
            icono={r.pruebaVerificada ? "check" : "cerrar"}
          />
        }
        lado={
          <>
            <Pieza titulo={firmada ? "Acta firmada" : "Acta del sorteo"}>
              {!firmada && <p className="pn-tenue pn-pieza__intro">Resume la lista sellada, la solicitud, la respuesta, el ganador y la grabación.</p>}
              <Firmas
                firmas={[
                  f1 ? firma(f1.quien, `Firmó ${hora(f1.cuando)}`, true) : falta(meToca, d.armo?.quien),
                  f2 ? firma(f2.quien, `Firmó ${hora(f2.cuando)}`, true) : f1 ? falta(meToca, otra) : falta(false, d.aprobo?.quien !== yo ? d.aprobo?.quien : d.armo?.quien),
                ]}
              />
              {meToca && (
                <FormularioAccion
                  accion={firmarActa}
                  ocultos={ocultos}
                  casilla={{
                    nombre: "vio",
                    texto: "Vi el sorteo y los datos coinciden con la cadena de bloques.",
                    falta: "Marca la casilla: viste el sorteo y los datos coinciden con la cadena de bloques.",
                  }}
                  textoBoton="Firmar el acta"
                  etiqueta="Firmar el acta"
                />
              )}
              {firmar?.bloqueo && (
                <div className="pn-pieza__pie">
                  <BotonConCandado id="ta-acta">Firmar el acta</BotonConCandado>
                  <Razon id="ta-acta-razon">{firmar.bloqueo.texto}</Razon>
                </div>
              )}
              {firmada && g.vendido && (
                <div className="pn-pieza__pie">
                  <BotonEnlace tono="negro" href="/entregas">
                    Ver la entrega
                  </BotonEnlace>
                </div>
              )}
            </Pieza>
            <Pieza titulo="Prueba">
              <FilasEscena
                filas={[
                  { que: "Transacción", valor: r.transaccion, codigo: true },
                  { que: "Recibido", valor: hms(r.llego) },
                  ...(d.solicitud?.contrato ? [{ que: "Contrato", valor: d.solicitud.contrato, codigo: true }] : []),
                ]}
              />
              <p className="pn-tenue pn-pieza__nota">La transacción queda en el registro del sorteo y en el de quien ganó, como pide la norma.</p>
              <EnlaceQuieto className="pn-escena__enlace pn-tras-lista" href={`/sorteos/transmision?id=${d.id}`}>
                Abrir la transmisión
                <Icono nombre="adelante" tam={16} />
              </EnlaceQuieto>
            </Pieza>
          </>
        }
      >
        <Pieza>
          <div className="pn-gana">
            <div>
              <p className="pn-escena__antes">{g.vendido ? "Gana el boleto" : "Salió el boleto"}</p>
              <p className={`pn-gana__boleto${g.vendido ? "" : " is-sin"}`}>{boleto(g.numero, d.boletos)}</p>
            </div>
            <div>
              <h2>{g.vendido ? (g.comprador ?? "Boleto vendido") : "No hay ganador"}</h2>
              <p className="pn-tenue">
                {g.vendido ? `Boleto vendido · marcado como ganador a las ${hms(g.marcado)}` : `Ese número no se vendió · marcado a las ${hms(g.marcado)}. La rifa queda por reprogramar.`}
              </p>
            </div>
          </div>
          <p className="pn-escena__antes pn-gana__rotulo">Número recibido</p>
          <p className="pn-gana__numero" aria-label={`Número completo ${r.numero}`}>
            {r.numero.slice(0, -g.cifras)}
            <b>{r.numero.slice(-g.cifras)}</b>
          </p>
        </Pieza>
        <Pieza titulo="Publicado sin que nadie lo tocara" marca={<Etiq texto={`${d.publicaciones.length} de ${d.publicaciones.length}`} tono="exito" icono="check" />}>
          <FilasEscena
            filas={[...d.publicaciones].sort((a, b) => a.hora.localeCompare(b.hora)).map((p) => ({ que: sinNumeral(p.donde), valor: hms(p.hora) }))}
          />
        </Pieza>
      </Escena>
    );
  }

  // ── 5 · Falla: el servicio no respondió ───────────────────────────────
  if (d.momento === "falla" && d.falla && d.solicitud) {
    const f = d.falla;
    const dec = f.decision;
    const proponer = ofrece("proponer_falla");
    const segunda = ofrece("aprobar_falla");
    const meToca = !!segunda && !segunda.bloqueo;
    const hasta = hora(dec?.hasta ?? new Date(new Date(d.solicitud.enviada).getTime() + 30 * 60_000).toISOString());
    const camino = dec?.opcion === "suspender_reprogramar" ? "suspender y pedir la reprogramación" : `seguir esperando hasta las ${hasta}`;
    const otra = d.puedenAprobar.find((c) => c !== dec?.primera.quien);
    return (
      <Escena
        {...marco}
        derecha={<CifraEscena rotulo="Sin respuesta desde" valor={<span className="pn-escena__cifra">{hms(d.solicitud.enviada)}</span>} detalle={`pasaron más de ${minutosMaximos} minutos`} />}
        lado={
          <>
            <Pieza titulo="Ya pasó solo">
              <FilasEscena
                filas={f.yaPaso
                  .flatMap((y) => (y.hora ? [{ que: sinNumeral(y.que), hora: y.hora }] : []))
                  .sort((a, b) => a.hora.localeCompare(b.hora))
                  .map((y) => ({ que: y.que, valor: hms(y.hora) }))}
              />
            </Pieza>
            <Pieza titulo="Red y servicio de azar">
              <FilasEscena
                filas={[
                  ...f.yaPaso.flatMap((y) => (y.texto ? [{ que: "Estado", valor: y.texto }] : [])),
                  { que: "Solicitud", valor: d.solicitud.transaccion, codigo: true },
                ]}
              />
              <div className="pn-pieza__pie">
                <BotonEnlace tono="negro" href={`/sorteos/transmision?id=${d.id}`}>
                  Abrir la transmisión
                </BotonEnlace>
              </div>
            </Pieza>
          </>
        }
        dialogos={
          dec && (
            <Dialogo
              titulo="Falta la segunda firma"
              abierto={accion === "falta-firma" && !dec.segunda}
              hrefCerrar={ruta}
              ancho={460}
              detalle={`${NOMBRE_PERSONA[dec.primera.quien]} propone ${camino}.${otra ? ` ${NOMBRE_PERSONA[otra]} puede dar la segunda firma desde su sesión.` : ""}`}
            >
              {dec.opcion === "seguir_esperando" && (
                <p className="pn-nota pn-tras-lista">
                  <Icono nombre="reloj" />
                  <span>Si nadie firma, a las {hasta} se vuelve a preguntar qué hacer.</span>
                </p>
              )}
              <div className="pn-dialogo__pie">
                <BotonEnlace tono="negro" href={ruta}>
                  Entendido
                </BotonEnlace>
              </div>
            </Dialogo>
          )
        }
      >
        <AvisoEscena icono="alerta" mal titulo="La solicitud sigue abierta en la cadena">
          La transmisión continúa y muestra «Estamos esperando el número». Nunca se descarta un número que ya llegó.
        </AvisoEscena>
        <Pieza titulo="Qué hacer, con doble control">
          {!dec && proponer && !proponer.bloqueo && (
            <FormularioFalla accion={proponerFalla} ocultos={{ id: d.id, volver: `${ruta}&accion=falta-firma` }} hasta={hasta} opciones={MOTIVOS_FALLA_SORTEO} />
          )}
          {!dec && proponer?.bloqueo && (
            <div className="pn-pieza__pie">
              <BotonConCandado id="ta-falla">Proponer y pedir la segunda firma</BotonConCandado>
              <Razon id="ta-falla-razon">{proponer.bloqueo.texto}</Razon>
            </div>
          )}
          {!dec && !proponer && <p className="pn-tenue">Lo deciden dos personas que puedan armar sorteos.</p>}
          {dec && (
            <>
              <div className="pn-caminos">
                <div className="is-elegido">
                  <span>
                    <b>{camino.charAt(0).toUpperCase() + camino.slice(1)}</b>
                    <small>{dec.motivo.detalle}</small>
                  </span>
                </div>
              </div>
              <Firmas
                firmas={[
                  firma(dec.primera.quien, `Propuso ${hora(dec.primera.cuando)}`, true),
                  dec.segunda ? firma(dec.segunda.quien, `Confirmó ${hora(dec.segunda.cuando)}`, true) : falta(meToca, otra),
                ]}
              />
              {meToca && <FormularioAccion accion={aprobarFalla} ocultos={ocultos} textoBoton="Dar la segunda firma" etiqueta="Segunda firma de la falla" />}
              {segunda?.bloqueo && (
                <div className="pn-pieza__pie">
                  <BotonConCandado id="ta-segunda">Dar la segunda firma</BotonConCandado>
                  <Razon id="ta-segunda-razon">{segunda.bloqueo.texto}</Razon>
                </div>
              )}
            </>
          )}
        </Pieza>
      </Escena>
    );
  }

  // ── Suspendido o detenido ─────────────────────────────────────────────
  const detenido = d.momento === "detenido";
  const decision = detenido ? d.detencion : d.falla?.decision;
  let porQue: ReactNode = `No se armó antes de las ${hora(d.limiteArmado)}.`;
  if (decision) porQue = `«${decision.motivo.detalle}»`;
  return (
    <Escena {...marco} derecha={<Etiq texto={detenido ? "Detenido" : "Suspendido"} tono="alerta" icono="bloquear" />} lado={pasos}>
      <AvisoEscena icono="alerta" mal titulo={detenido ? "Sorteo detenido" : "Sorteo suspendido"}>
        {porQue} Se avisó a la autoridad y se pide una nueva fecha.
      </AvisoEscena>
      {decision && (
        <Pieza titulo="Doble control">
          <Firmas
            firmas={[
              firma(decision.primera.quien, `Propuso ${hora(decision.primera.cuando)}`, true),
              ...(decision.segunda ? [firma(decision.segunda.quien, `Confirmó ${hora(decision.segunda.cuando)}`, true)] : []),
            ]}
          />
        </Pieza>
      )}
    </Escena>
  );
}
