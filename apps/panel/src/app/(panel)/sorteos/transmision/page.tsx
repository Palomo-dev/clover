/**
 * TA2 · Transmisión del sorteo (amplía A6): en vivo con señales, redes y audiencia; cayó la
 * señal principal; prueba en el canal alterno. Desde aquí no se puede escribir un número:
 * el resultado aparece en pantalla solo.
 *
 * /sorteos/transmision?id=RF-00233 (en vivo) · ?id=RF-00232 (alterna) · ?id=RF-00231 (prueba)
 * · `&accion=aviso` abre «Mostrar aviso en pantalla».
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { obtenerRepositorio } from "@/datos";
import type { IdRifa } from "@/datos/tipos/comun";
import type { AccionTransmision, SenalTransmision, Transmision } from "@/datos/tipos/operacion";
import { guardarPruebaTransmision, mostrarAvisoEnPantalla, pasarSenalAlterna } from "@/acciones/operacion";
import { param, type Parametros } from "@/locales/cola";
import { fecha, hora, numero } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { exigirPantalla } from "@/locales/sesion";
import { DialogoAccion } from "@/locales/operacion/DialogoAccion";
import { FormularioAccion, FormularioPrueba } from "@/locales/operacion/transparencia-formularios";
import "@/locales/operacion/transparencia.css";

export const metadata = { title: "Transmisión del sorteo" };

const hms = (iso: string) => iso.slice(11, 19);

function duracion(desde: string, hasta: string): string {
  const s = Math.max(0, Math.round((new Date(hasta).getTime() - new Date(desde).getTime()) / 1000));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

function IconoSenal() {
  return (
    <svg className="cl-icono px-ta-icono-senal" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 19V16M9 19V12M14 19V8M19 19V4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const ESTADO_SENAL: Record<SenalTransmision["estado"], { texto: string; clase: string }> = {
  al_aire: { texto: "✓ Al aire", clase: "s-estado--ok" },
  en_espera: { texto: "En espera", clase: "s-estado--espera" },
  lista: { texto: "Lista", clase: "s-estado--espera" },
  caida: { texto: "✕ Caída", clase: "s-estado--fallo" },
};

function Senales({ t, con }: { t: Transmision; con?: boolean }) {
  return (
    <>
      {t.senales.map((s) => (
        <div key={s.tipo} className="s-monitor">
          <span className={`cl-icono-caja${s.estado === "al_aire" ? " cl-icono-caja--tinta" : ""}`}>
            <IconoSenal />
          </span>
          <div>
            <p className="cl-cuerpo-fuerte">{s.nombre}</p>
            <p className="cl-dato cl-texto-2">{s.detalle}</p>
          </div>
          <span className={`s-estado ${ESTADO_SENAL[s.estado].clase}`}>{ESTADO_SENAL[s.estado].texto}</span>
        </div>
      ))}
      {con && (
        <dl className="c2-datos">
          <div>
            <dt>Audio y video</dt>
            <dd className="cl-dato">{t.datos.audioVideo}</dd>
          </div>
          <div>
            <dt>Retraso al público</dt>
            <dd className="cl-dato">{t.datos.retraso}</dd>
          </div>
          <div>
            <dt>Portada</dt>
            <dd>{t.datos.portada}</dd>
          </div>
          <div>
            <dt>Grabación</dt>
            <dd>{t.datos.grabacion}</dd>
          </div>
        </dl>
      )}
    </>
  );
}

function Barras({ titulo, filas }: { titulo: string; filas: { nombre: string; porcentaje: number }[] }) {
  return (
    <>
      <h3 className="cl-cuerpo-fuerte">{titulo}</h3>
      <div className="s-barras" role="list" aria-label={titulo}>
        {filas.map((f) => (
          <div key={f.nombre} className="s-barra" role="listitem">
            <span>{f.nombre}</span>
            <span className="s-barra__pista" aria-hidden="true">
              <span style={{ width: `${f.porcentaje}%` }} />
            </span>
            <b>{f.porcentaje} %</b>
          </div>
        ))}
      </div>
    </>
  );
}

function Video({ etiqueta, rotulo, children }: { etiqueta: string; rotulo: string; children: ReactNode }) {
  return (
    <div className="s-video" style={{ borderRadius: "16px 0 16px 16px" }} role="img" aria-label={`${etiqueta}: ${rotulo}`}>
      <div className="s-video__arriba">
        <span className="s-vivo">{etiqueta}</span>
      </div>
      <div className="s-video__centro">
        <span className="s-video__rotulo">{rotulo}</span>
        {children}
      </div>
    </div>
  );
}

export default async function TransmisionSorteo({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A6", "transmision.ver");
  let id = param(p, "id") ?? "";
  if (!/^RF-\d{5}$/.test(id)) {
    // Desde el menú, sin id: la transmisión del sorteo con número aleatorio más próximo a ahora.
    const lista = await obtenerRepositorio().sorteosAleatorios(token);
    const ahoraMs = new Date(sesion.ahora).getTime();
    const proximo = [...lista].sort(
      (a, b) => Math.abs(new Date(a.sorteo).getTime() - ahoraMs) - Math.abs(new Date(b.sorteo).getTime() - ahoraMs),
    )[0];
    if (!proximo) redirect("/sorteos");
    id = proximo.id;
  }
  const t = await obtenerRepositorio().transmision(token, id as IdRifa);
  if (!t) redirect("/sorteos");
  const ahora = sesion.ahora;
  const ruta = `/sorteos/transmision?id=${t.id}`;
  const ocultos = { id: t.id, volver: ruta };
  const ofrece = (a: AccionTransmision) => t.acciones.find((x) => x.accion === a);
  const volverA6 = (
    <Link className="cl-enlace" href={`/sorteos?id=${t.id}`}>
      Volver al sorteo
    </Link>
  );

  if (t.momento === "prueba" && t.prueba) {
    const pr = t.prueba;
    return (
      <div className="px-ta">
        <div className="s-panel-cabecera">
          <div className="cl-pila" style={{ gap: 4 }}>
            <span className="cl-rotulo">
              Transmisión · {t.id} · {fecha(pr.cuando) === fecha(ahora) ? "hoy" : fecha(pr.cuando)} {hora(pr.cuando)}
            </span>
            <h1 className="cl-h2">Prueba en el canal alterno</h1>
            <span className="cl-dato cl-texto-2">Nadie la ve · se graba como evidencia</span>
          </div>
          <span className="s-vivo s-vivo--tinta">Prueba</span>
        </div>
        <div className="s-panel-rejilla" style={{ gridTemplateColumns: "minmax(0,1fr) 460px" }}>
          <div className="cl-pila cl-pila--4">
            <div className="s-video" style={{ borderRadius: "16px 0 16px 16px" }} role="img" aria-label="Canal de prueba: portada">
              <div className="s-video__arriba">
                <span className="s-vivo">Canal de prueba</span>
              </div>
              <div className="s-video__centro">
                <span className="s-video__rotulo">Portada</span>
                <span className="cl-h3" style={{ color: "#fff" }}>
                  Sorteo de la {t.nombre}
                </span>
                <span className="c2-meta" style={{ color: "rgba(255,255,255,.78)" }}>
                  {fecha(t.sorteo)} · {hora(t.sorteo)} · número aleatorio en vivo
                </span>
              </div>
              <div className="s-video__franja">
                <span>
                  {t.nombre} · {t.autorizacion}
                </span>
                <span>+18 · Juega con responsabilidad</span>
              </div>
            </div>
            <div className="s-variante" role="note">
              <b>Pregunta abierta</b>
              <span>
                §2.2 pide internet dedicado desde «el lugar de realización del sorteo», con fibra y «como mínimo 40 Mbps dedicados». No dice si aplica a Clover, al
                operador o al rifador (DUDAS D-23).
              </span>
            </div>
            {volverA6}
          </div>
          <section className="s-caja s-caja--fuerte" aria-labelledby="tx-lista">
            <h2 className="cl-h3" id="tx-lista">
              Lista de la prueba
            </h2>
            {ofrece("guardar_prueba") ? (
              <FormularioPrueba accion={guardarPruebaTransmision} ocultos={ocultos} lista={pr.lista} {...(pr.notas ? { notas: pr.notas } : {})} />
            ) : (
              <>
                <ul className="s-lista-puntos" aria-label="Resultado de la prueba">
                  {pr.lista.map((i) => (
                    <li key={i.codigo}>
                      <Icono nombre={i.ok ? "check" : "error-circulo"} tam={16} />
                      <span>{i.texto}</span>
                    </li>
                  ))}
                </ul>
                {pr.notas && <p className="cl-pie cl-texto-2">Notas: {pr.notas}</p>}
                {pr.guardada && (
                  <p className="cl-pie cl-texto-2">
                    Guardada el {fecha(pr.guardada.cuando)} a las {hora(pr.guardada.cuando)}.
                  </p>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    );
  }

  const cabecera = (
    <div className="s-panel-cabecera">
      <div className="cl-pila" style={{ gap: 4 }}>
        <span className="cl-rotulo">Transmisión · {t.id}</span>
        <h1 className="cl-h2">Sorteo {t.nombre}</h1>
        {t.alAireDesde && (
          <span className="cl-dato cl-texto-2">
            Al aire desde {hms(t.alAireDesde)} · {duracion(t.alAireDesde, ahora)}
          </span>
        )}
      </div>
      {t.momento === "alterna" ? <span className="cl-etiqueta cl-etiqueta--alerta">Señal alterna al aire</span> : <span className="s-vivo s-vivo--tinta">En vivo</span>}
    </div>
  );

  if (t.momento === "alterna") {
    const caida = t.fallas[0];
    const cambio = t.fallas.find((f) => f.que.startsWith("Cambio"));
    const segundos = caida && cambio ? Math.round((new Date(cambio.hora).getTime() - new Date(caida.hora).getTime()) / 1000) : 5;
    return (
      <div className="px-ta">
        {cabecera}
        <div className="s-panel-rejilla" style={{ gridTemplateColumns: "minmax(0,1fr) 420px" }}>
          <div className="cl-pila cl-pila--4">
            {caida && (
              <div className="cl-aviso cl-aviso--tinta" role="alert">
                <Icono nombre="alerta" />
                <div>
                  <p className="cl-cuerpo-fuerte">
                    La señal principal se cayó a las {hms(caida.hora)} y pasamos a la alterna en {segundos} s
                  </p>
                  <p className="cl-pie">
                    El sorteo no se detiene: la solicitud del número salió a las {hms(t.sorteo)} y no depende del video. Los compradores vieron «Reconectando» {segundos}{" "}
                    segundos.
                  </p>
                </div>
              </div>
            )}
            <section className="s-caja" aria-labelledby="tx-senales">
              <h2 className="cl-h3" id="tx-senales">
                Señales
              </h2>
              <Senales t={t} />
            </section>
            <section className="s-caja" aria-labelledby="tx-falla">
              <h2 className="cl-h3" id="tx-falla">
                Registro de la falla
              </h2>
              <table className="s-tabla-mini">
                <tbody>
                  {t.fallas.map((f, i) => (
                    <tr key={`${f.hora}-${i}`}>
                      <td className="s-num" style={{ textAlign: "left", width: 120 }}>
                        {hms(f.hora)}
                      </td>
                      <td>{f.que}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
          <div className="cl-pila cl-pila--4">
            <Video etiqueta="Alterna" rotulo={t.monitor.rotulo}>
              {t.monitor.numero ? (
                <span className="s-numero-medio" style={{ color: "#fff" }}>
                  {t.monitor.numero}
                </span>
              ) : (
                <span className="cl-cuerpo" style={{ color: "#fff" }}>
                  {t.monitor.texto}
                </span>
              )}
            </Video>
            <section className="s-caja s-caja--gris" aria-labelledby="tx-controles">
              <h2 className="cl-h3" id="tx-controles">
                Controles
              </h2>
              <button type="button" className="cl-btn cl-btn--bloque" disabled>
                Volver a la principal (sin señal)
              </button>
              <p className="cl-pie cl-texto-2">La falla queda en la bitácora y en el reporte de la transmisión para la autoridad.</p>
            </section>
            {volverA6}
          </div>
        </div>
      </div>
    );
  }

  const a = t.audiencia;
  const aviso = ofrece("mostrar_aviso");
  return (
    <div className="px-ta">
      {cabecera}
      <div className="s-panel-rejilla" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr) 340px" }}>
        <div className="cl-pila cl-pila--4">
          <section className="s-caja" aria-labelledby="tx-senales">
            <div className="s-caja__titulo">
              <h2 className="cl-h3" id="tx-senales">
                Señales
              </h2>
              <span className="cl-pie cl-texto-2">Desde el estudio de Clover</span>
            </div>
            <Senales t={t} con />
          </section>
          <section className="s-caja" aria-labelledby="tx-destinos">
            <h2 className="cl-h3" id="tx-destinos">
              Dónde sale
            </h2>
            <table className="s-tabla-mini">
              <thead>
                <tr>
                  <th scope="col">Destino</th>
                  <th scope="col">Estado</th>
                  <th scope="col" style={{ textAlign: "right" }}>
                    Ahora
                  </th>
                </tr>
              </thead>
              <tbody>
                {t.destinos.map((d) => (
                  <tr key={d.destino}>
                    <td>{d.destino}</td>
                    <td>{d.estado === "al_aire" ? "✓ Al aire" : d.estado === "caido" ? "✕ Caído" : "Privado"}</td>
                    <td className="s-num">{numero(d.ahora)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="cl-pie cl-texto-2">La norma pide al menos dos redes a la vez. Las cifras de redes las da cada red.</p>
          </section>
        </div>
        <section className="s-caja" aria-labelledby="tx-audiencia">
          <div className="s-caja__titulo">
            <h2 className="cl-h3" id="tx-audiencia">
              Audiencia
            </h2>
            <span className="cl-pie cl-texto-2">De nuestro reproductor (página y app)</span>
          </div>
          <div className="s-cifras" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
            <div className="cl-cifra">
              <span className="cl-cifra__valor">{numero(a.conectados)}</span>
              <span className="cl-cifra__nombre">conectados ahora</span>
            </div>
            <div className="cl-cifra">
              <span className="cl-cifra__valor">{numero(a.unicos)}</span>
              <span className="cl-cifra__nombre">únicos</span>
            </div>
            <div className="cl-cifra">
              <span className="cl-cifra__valor">{numero(a.pico)}</span>
              <span className="cl-cifra__nombre">pico</span>
            </div>
          </div>
          <Barras titulo="Por dispositivo" filas={a.dispositivos} />
          <Barras titulo="Por ubicación" filas={a.ubicaciones} />
        </section>
        <div className="cl-pila cl-pila--4">
          <Video etiqueta="Al aire" rotulo={t.monitor.rotulo}>
            {t.monitor.numero ? (
              <span className="s-numero-medio" style={{ color: "#fff" }}>
                {t.monitor.numero}
              </span>
            ) : (
              <span className="cl-cuerpo" style={{ color: "#fff" }}>
                {t.monitor.texto}
              </span>
            )}
          </Video>
          <section className="s-caja s-caja--gris" aria-labelledby="tx-controles">
            <h2 className="cl-h3" id="tx-controles">
              Controles
            </h2>
            {ofrece("pasar_alterna") ? (
              <FormularioAccion accion={pasarSenalAlterna} ocultos={ocultos} textoBoton="Pasar a la señal alterna" secundario etiqueta="Pasar a la señal alterna" />
            ) : (
              <button type="button" className="cl-btn cl-btn--secundario cl-btn--bloque" disabled>
                Pasar a la señal alterna
              </button>
            )}
            {aviso ? (
              <Link className="cl-btn cl-btn--secundario cl-btn--bloque" href={`${ruta}&accion=aviso`} scroll={false}>
                Mostrar aviso en pantalla
              </Link>
            ) : (
              <button type="button" className="cl-btn cl-btn--secundario cl-btn--bloque" disabled>
                Mostrar aviso en pantalla
              </button>
            )}
            <p className="cl-pie cl-texto-2">El resultado aparece en pantalla solo; desde aquí no se puede escribir un número.</p>
          </section>
          {volverA6}
        </div>
      </div>
      <DialogoAccion
        titulo="Mostrar un aviso en pantalla"
        abierto={param(p, "accion") === "aviso" && !!aviso}
        hrefCerrar={ruta}
        accion={mostrarAvisoEnPantalla}
        ocultos={{ id: t.id }}
        textoBoton="Mostrar el aviso"
      >
        <div className="cl-campo">
          <label className="cl-campo__etiqueta" htmlFor="tx-aviso">
            Texto del aviso (sin números)
          </label>
          <span className="cl-entrada">
            <input id="tx-aviso" name="aviso" placeholder="Estamos esperando el número del servicio de azar" />
          </span>
        </div>
      </DialogoAccion>
    </div>
  );
}
