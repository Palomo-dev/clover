/**
 * TA2 · Transmisión del sorteo (amplía A6), en escenario negro: en vivo con señales, audiencia
 * y destinos; con la señal alterna; y la prueba en el canal alterno. Desde aquí no se puede
 * escribir un número: el resultado aparece en pantalla solo.
 *
 * /sorteos/transmision?id=RF-00233 (en vivo) · ?id=RF-00232 (alterna) · ?id=RF-00231 (prueba)
 * · `&accion=aviso` y `&accion=cambiar` abren sus diálogos.
 */
import { redirect } from "next/navigation";
import { obtenerRepositorio } from "@/datos";
import type { IdRifa } from "@/datos/tipos/comun";
import type { AccionTransmision, SenalTransmision } from "@/datos/tipos/operacion";
import { guardarPruebaTransmision, mostrarAvisoEnPantalla, pasarSenalAlterna } from "@/acciones/operacion";
import { crearSenales, empezarTransmision, terminarTransmision, verClavesSenales } from "@/acciones/servidor";
import { param, type Parametros } from "@/locales/cola";
import { fecha, fechaHora, hora, numero } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BotonEnlace } from "@/locales/marco";
import { exigirPantalla } from "@/locales/sesion";
import { Cronometro } from "@/locales/operacion/Cronometro";
import { ClavesSenales } from "@/locales/operacion/ClavesSenales";
import { DialogoAccion } from "@/locales/operacion/DialogoAccion";
import { AvisoEscena, CifraEscena, Escena, FilasEscena, LEYENDA, Monitor, Pieza } from "@/locales/operacion/escena";
import { NOMBRE_PERSONA } from "@/locales/operacion/piezas";
import { Refrescar } from "@/locales/operacion/Refrescar";
import { CampoAviso, FormularioAccion, FormularioPrueba } from "@/locales/operacion/transparencia-formularios";

export const metadata = { title: "Transmisión del sorteo" };

const hms = (iso: string) => iso.slice(11, 19);
const segundos = (desde: string, hasta: string) => Math.max(0, Math.round((new Date(hasta).getTime() - new Date(desde).getTime()) / 1000));
const frase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const ESTADO_SENAL: Record<SenalTransmision["estado"], string> = { al_aire: "Al aire", en_espera: "En espera", lista: "Lista", caida: "Caída", sin_crear: "Sin crear", sin_video: "Sin video" };

function Senales({ senales }: { senales: SenalTransmision[] }) {
  return (
    <ul className="pn-canales">
      {senales.map((s) => (
        <li key={s.tipo} className={`is-${s.estado}`}>
          <span>
            <Icono nombre="video" />
          </span>
          <div>
            <b>{s.nombre}</b>
            {s.detalle !== ESTADO_SENAL[s.estado] && <small>{frase(s.detalle)}</small>}
          </div>
          <span>{ESTADO_SENAL[s.estado]}</span>
        </li>
      ))}
    </ul>
  );
}

const DISPOSITIVO: Record<string, string> = { android: "Android", iphone: "iPhone", computador: "Computador", otros: "Otros" };

function Barras({ etiqueta, filas }: { etiqueta: string; filas: { nombre: string; porcentaje: number }[] }) {
  return (
    <ul className="pn-barras" aria-label={etiqueta}>
      {filas.map((f) => (
        <li key={f.nombre}>
          <span>{DISPOSITIVO[f.nombre] ?? f.nombre}</span>
          <span aria-hidden="true">
            <i style={{ width: `${f.porcentaje}%` }} />
          </span>
          <b>{f.porcentaje} %</b>
        </li>
      ))}
    </ul>
  );
}

export default async function TransmisionSorteo({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A6", "transmision.ver");
  const ahora = sesion.ahora;
  let id = param(p, "id") ?? "";
  if (!/^RF-\d{5}$/.test(id)) {
    // Desde el menú, sin id: la transmisión del sorteo con número aleatorio más próximo a ahora.
    const lista = await obtenerRepositorio().sorteosAleatorios(token);
    const ahoraMs = new Date(ahora).getTime();
    const proximo = [...lista].sort(
      (a, b) => Math.abs(new Date(a.sorteo).getTime() - ahoraMs) - Math.abs(new Date(b.sorteo).getTime() - ahoraMs),
    )[0];
    if (!proximo) redirect("/sorteos");
    id = proximo.id;
  }
  const t = await obtenerRepositorio().transmision(token, id as IdRifa);
  if (!t) redirect("/sorteos");
  const ruta = `/sorteos/transmision?id=${t.id}`;
  const ocultos = { id: t.id, volver: ruta };
  const ofrece = (a: AccionTransmision) => t.acciones.find((x) => x.accion === a);
  const vuelta = { volver: `/sorteos?id=${t.id}`, textoVolver: "Volver al sorteo" };

  const conexion = t.conexion;
  const crear = ofrece("crear_senales");
  const claves = ofrece("ver_claves");
  const verClaves = claves && !claves.bloqueo && (
    <Pieza titulo="Programa que transmite">
      <p>Pega el servidor y la clave en tu programa (OBS, vMix). Cada señal sale de un equipo y una conexión distintos.</p>
      <ClavesSenales accion={verClavesSenales} id={t.id} />
    </Pieza>
  );

  // ── Prueba en el canal alterno ────────────────────────────────────────
  if (t.momento === "prueba" && t.prueba) {
    const pr = t.prueba;
    const esHoy = fecha(pr.cuando) === fecha(ahora);
    const empezar = ofrece("empezar");
    const puedeEmpezar = !!empezar && !empezar.bloqueo;
    return (
      <Escena
        {...vuelta}
        antes={`Transmisión · ${t.id} · ${esHoy ? "hoy" : fecha(pr.cuando)} ${hora(pr.cuando)}`}
        {...(t.terminada
          ? { titulo: "La transmisión terminó", detalle: `Salió del aire el ${fechaHora(t.terminada)}. Abajo queda la prueba que se hizo antes.` }
          : { titulo: "Prueba en el canal alterno", detalle: "Nadie la ve. Se graba como evidencia.", derecha: <span className="cl-etiqueta cl-etiqueta--activa">Prueba</span> })}
        dialogos={
          <DialogoAccion
            titulo="¿Empezar la transmisión?"
            abierto={param(p, "accion") === "empezar" && puedeEmpezar}
            hrefCerrar={ruta}
            accion={empezarTransmision}
            ocultos={{ id: t.id }}
            textoBoton="Empezar"
            ancho={460}
            detalle="Sale al aire en Clover y en las redes conectadas. Queda la hora en la bitácora."
          />
        }
        lado={
          <>
            <Pieza titulo="Monitor">
              <Monitor
                nombre={t.nombre}
                rifa={t.id}
                vivo={false}
                terminada={!!t.terminada}
                titulo={t.nombre}
                detalle={`${fecha(t.sorteo) === fecha(ahora) ? "Hoy" : fecha(t.sorteo)} ${hora(t.sorteo)} · número aleatorio en vivo · ${t.autorizacion} · ${LEYENDA}`}
              />
            </Pieza>
            {t.sinHora && (
              <Pieza titulo="Este sorteo no se va a hacer">
                <p>Se suspendió o ya se hizo, así que no se puede transmitir. Cuando tenga otra fecha se abre una transmisión nueva.</p>
              </Pieza>
            )}
            {puedeEmpezar && (
              <Pieza titulo="Controles">
                <div className="pn-controles">
                  <BotonEnlace tono={ofrece("guardar_prueba") ? "negro" : "aprobar"} icono="video" href={`${ruta}&accion=empezar`}>
                    Empezar la transmisión
                  </BotonEnlace>
                </div>
              </Pieza>
            )}
            {conexion && !t.terminada && (
              <Pieza titulo="Señales">
                <Refrescar cada={15} />
                <Senales senales={t.senales} />
                {crear && !crear.bloqueo && <FormularioAccion accion={crearSenales} ocultos={ocultos} textoBoton="Crear las dos señales" etiqueta="Crear las señales" />}
                {conexion.minutosMaximo && <p className="pn-tenue pn-pieza__nota">Estas señales se cortan solas a los {conexion.minutosMaximo} minutos de recibir video.</p>}
                <FilasEscena filas={t.destinos.map((d) => ({ que: d.destino, valor: d.estado === "sin_conectar" ? "Sin conectar" : "En privado" }))} />
              </Pieza>
            )}
            {verClaves}
            <Pieza titulo="Conexión">
              <p className="pn-tenue">
                La norma pide fibra con al menos 40 Mbps dedicados desde el lugar del sorteo. Falta que el abogado aclare si le aplica a Clover, al operador o al rifador.
              </p>
            </Pieza>
          </>
        }
      >
        {ofrece("guardar_prueba") ? (
          <FormularioPrueba accion={guardarPruebaTransmision} ocultos={ocultos} lista={pr.lista} {...(pr.notas ? { notas: pr.notas } : {})} />
        ) : (
          <>
            <Pieza titulo="Lista de la prueba" marca={<span className="pn-tenue">{`${pr.lista.filter((i) => i.ok).length} de ${pr.lista.length}`}</span>}>
              <ul className="pn-comprobado" aria-label="Resultado de la prueba">
                {pr.lista.map((i) => (
                  <li key={i.codigo} className={i.ok ? undefined : "is-falla"}>
                    <span>
                      <Icono nombre={i.ok ? "check" : "cerrar"} tam={16} />
                    </span>
                    <b>
                      {i.texto}
                      <span className="cl-oculto">{i.ok ? " (en orden)" : " (pendiente)"}</span>
                    </b>
                  </li>
                ))}
              </ul>
            </Pieza>
            {(pr.notas || pr.guardada) && (
              <Pieza titulo="Notas">
                {pr.notas && <p>{pr.notas}</p>}
                {pr.guardada && (
                  <p className="pn-tenue">
                    La guardó {NOMBRE_PERSONA[pr.guardada.quien]} el {fechaHora(pr.guardada.cuando)}.
                  </p>
                )}
              </Pieza>
            )}
          </>
        )}
      </Escena>
    );
  }

  // ── Al aire: por la principal o por la alterna ────────────────────────
  const a = t.audiencia;
  const alterna = t.momento === "alterna";
  const pasar = ofrece("pasar_alterna");
  const terminar = ofrece("terminar");
  const puedeTerminar = !!terminar && !terminar.bloqueo;
  // Con la alterna al aire el servidor también recibe avisos en pantalla: basta el permiso de operar.
  const avisa = !!ofrece("mostrar_aviso") || (alterna && sesion.permisos.includes("transmision.operar"));
  const accion = param(p, "accion");
  const principalCaida = t.senales.some((s) => s.tipo === "principal" && s.estado === "caida");
  const caida = principalCaida ? t.fallas.find((f) => /principal/.test(f.que) && !/^Volvió/.test(f.que)) ?? t.fallas[0] : undefined;
  const cambio = t.fallas.find((f) => /^(Cambio|Pasó a)/.test(f.que));
  // Se puede volver apenas la principal tenga señal otra vez.
  const vuelve = ofrece("volver_principal");
  const volver = !!vuelve && !vuelve.bloqueo && !principalCaida;
  const corte = caida && cambio ? segundos(caida.hora, cambio.hora) : undefined;
  const calidad = t.senales.find((s) => s.estado === "al_aire")?.detalle.split(" · ").at(-1) ?? "";
  const reloj = t.alAireDesde ? <Cronometro segundos={segundos(t.alAireDesde, ahora)} sentido="sube" refrescar={30} /> : <span className="pn-escena__cifra">00:00:00</span>;

  return (
    <Escena
      {...vuelta}
      antes={`Transmisión · ${t.id}`}
      titulo={`Sorteo ${t.nombre}`}
      detalle={t.alAireDesde ? `Al aire desde las ${hora(t.alAireDesde)}` : "Todavía no sale al aire"}
      derecha={<CifraEscena rotulo={alterna ? "Señal alterna al aire" : "Al aire"} valor={reloj} detalle={alterna ? calidad : `${t.datos.retraso === "Sin medir" ? "" : `retraso de unos ${t.datos.retraso.replace("≈ ", "")}`}`} />}
      lado={
        <>
          <Pieza titulo="Monitor">
            <Monitor nombre={t.nombre} rifa={t.id} vivo {...(a ? { conectados: a.total } : {})} titulo={t.monitor.numero ? `Gana el ${t.monitor.numero}` : t.monitor.texto} detalle={LEYENDA} />
          </Pieza>
          <Pieza titulo="Controles">
            <div className="pn-controles">
              {pasar && !pasar.bloqueo && (
                <BotonEnlace tono="aprobar" icono="video" href={`${ruta}&accion=cambiar`}>
                  Pasar a la señal alterna
                </BotonEnlace>
              )}
              {alterna && volver && (
                <BotonEnlace tono="aprobar" icono="video" href={`${ruta}&accion=cambiar`}>
                  Volver a la principal
                </BotonEnlace>
              )}
              {alterna && !volver && (
                <button type="button" className="cl-btn" disabled aria-describedby="tx-controles">
                  <Icono nombre="candado" tam={16} />
                  Volver a la principal
                </button>
              )}
              {avisa && (
                <BotonEnlace tono="negro" href={`${ruta}&accion=aviso`}>
                  Mostrar un aviso en pantalla
                </BotonEnlace>
              )}
              {puedeTerminar && <BotonEnlace href={`${ruta}&accion=terminar`}>Terminar la transmisión</BotonEnlace>}
            </div>
            <p className="pn-tenue pn-pieza__nota" id="tx-controles">
              {principalCaida ? "La principal sigue sin señal. " : ""}El resultado aparece solo en pantalla. Desde aquí no se puede escribir un número.
            </p>
          </Pieza>
          <Pieza titulo="Dónde sale">
            <FilasEscena
              filas={t.destinos.map((d) => ({
                que: d.destino,
                valor: d.estado === "al_aire" ? (d.ahora === undefined ? "Al aire" : `${numero(d.ahora)} viendo`) : d.estado === "caido" ? <span className="pn-escena__mal">Caído</span> : d.estado === "sin_conectar" ? "Sin conectar" : "En privado",
              }))}
            />
            {!t.destinos.some((d) => d.estado === "sin_conectar") && <p className="pn-tenue pn-pieza__nota">Siempre sale en al menos dos redes a la vez.</p>}
          </Pieza>
          {verClaves}
        </>
      }
      dialogos={
        <>
          <DialogoAccion
            titulo="Mostrar un aviso en pantalla"
            abierto={accion === "aviso" && avisa}
            hrefCerrar={ruta}
            accion={mostrarAvisoEnPantalla}
            ocultos={{ id: t.id }}
            textoBoton="Mostrar el aviso"
            detalle="Lo ven todos los que miran la transmisión."
          >
            <CampoAviso avisos={t.avisos} {...(t.avisoPuesto ? { puesto: t.avisoPuesto } : {})} />
          </DialogoAccion>
          <DialogoAccion
            titulo={alterna ? "¿Volver a la señal principal?" : "¿Pasar a la señal alterna?"}
            abierto={accion === "cambiar" && (alterna ? volver : !!pasar && !pasar.bloqueo)}
            hrefCerrar={ruta}
            accion={pasarSenalAlterna}
            ocultos={{ id: t.id }}
            textoBoton={alterna ? "Volver a la principal" : "Pasar a la alterna"}
            ancho={460}
            detalle={`El público puede ver un corte ${conexion ? "de unos segundos" : "de menos de un segundo"}. La ${alterna ? "alterna" : "principal"} queda en espera.`}
          />
          <DialogoAccion
            titulo="¿Terminar la transmisión?"
            abierto={accion === "terminar" && puedeTerminar}
            hrefCerrar={ruta}
            accion={terminarTransmision}
            ocultos={{ id: t.id }}
            textoBoton="Terminar"
            ancho={460}
            detalle="Deja de verse en todas partes y no se puede volver a empezar. La grabación queda guardada."
          />
        </>
      }
    >
      {caida ? (
        <AvisoEscena icono="alerta" mal titulo={`La principal se cayó a las ${hms(caida.hora)}${corte === undefined ? "" : ` y pasamos a la alterna en ${corte} s`}`}>
          El sorteo no se detiene: la solicitud del número no depende del video. {corte !== undefined && `Los compradores vieron «Reconectando» ${corte} segundos.`}
        </AvisoEscena>
      ) : (
        alterna &&
        cambio && (
          <AvisoEscena icono="info" titulo={`Pasamos a la señal alterna a las ${hms(cambio.hora)}`}>
            El sorteo no se detiene: la solicitud del número no depende del video. La principal queda en espera.
          </AvisoEscena>
        )
      )}
      <Pieza titulo="Señales">
        <Senales senales={t.senales} />
        {!alterna && (
          <FilasEscena
            filas={[
              { que: "Audio y video", valor: t.datos.audioVideo },
              { que: "Portada", valor: t.datos.portada },
              { que: "Grabación", valor: t.datos.grabacion },
            ]}
          />
        )}
      </Pieza>
      {t.fallas.length > 0 && (
        <Pieza titulo={principalCaida ? "Registro de la falla" : "Registro de la transmisión"}>
          <FilasEscena filas={t.fallas.map((f) => ({ que: hms(f.hora), valor: f.que }))} />
          <p className="pn-tenue pn-pieza__nota">Queda en la bitácora y en el reporte de la transmisión para la autoridad.</p>
        </Pieza>
      )}
      {!principalCaida && (
        <Pieza titulo="Audiencia en nuestro reproductor">
          <div className="pn-audiencia">
            {[
              { valor: a?.conectados, texto: "ahora" },
              { valor: a?.unicos, texto: "únicos" },
              { valor: a?.pico, texto: "pico" },
            ].map((x) => (
              <p key={x.texto}>
                <b>{x.valor === undefined ? "—" : numero(x.valor)}</b>
                <span className="pn-tenue">{x.texto}</span>
              </p>
            ))}
          </div>
          {a && a.dispositivos.length + a.ubicaciones.length > 0 && (
            <div className="pn-audiencia__barras">
              {a.dispositivos.length > 0 && <Barras etiqueta="Por dispositivo" filas={a.dispositivos} />}
              {a.ubicaciones.length > 0 && <Barras etiqueta="Por ubicación" filas={a.ubicaciones} />}
            </div>
          )}
        </Pieza>
      )}
    </Escena>
  );
}
