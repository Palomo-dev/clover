import Link from "next/link";
import { FilaPlazoMinimo, FilasVenta } from "@/locales/operacion/coljuegos";
import type { CSSProperties } from "react";
import { obtenerRepositorio } from "@/datos";
import type { ClavePersona, Loteria, ModoOperador } from "@/datos/tipos/comun";
import type { DetalleTramite, DocumentoTramite, FilaTramite, PasoTramite, PestanaAutorizaciones } from "@/datos/tipos/operacion";
import { MOTIVOS_DESISTIR } from "@/datos/tipos/operacion";
import { desistirTramite, radicar, registrarRespuesta, simularRespuesta } from "@/acciones/operacion";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { ColaVacia, Sugerencia } from "@/locales/bloques";
import { fecha, fechaHora, hora, NOMBRE_LOTERIA, NOMBRE_MODO, numero, pesos, porcentaje } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { exigirPantalla } from "@/locales/sesion";
import { PERMISOS_POR_ROL } from "@/reglas/permisos";
import {
  Bloqueado, ConMono, Etiq, EtiquetaEstado, HerramientasCola, HistorialG1, NOMBRE_PERSONA, Pasos, PestanasCola, PieCola, RazonBloqueo,
  Vence, esHoy,
} from "@/locales/operacion/piezas";
import { DialogoAccion } from "@/locales/operacion/DialogoAccion";
import { DialogoPasar } from "@/locales/operacion/DialogoPasar";
import { Radicar, RegistrarRespuesta, SimularRespuesta } from "@/locales/operacion/autorizaciones";

export const metadata = { title: "Autorizaciones" };

const RUTA = "/autorizaciones";

const LINEA_MODO: Record<ModoOperador, string> = {
  aliado: "Modo Aliado: un operador autorizado con convenio radica y responde por nosotros. El radicado vuelve solo.",
  propio: "Modo Propio: Clover radica directamente ante la autoridad. El radicado lo escribe quien radicó.",
  simulado: "Modo Simulado: no se envía nada a ningún operador. Tú eliges la respuesta para ensayar el flujo.",
};

const LEYENDA: [ModoOperador, string][] = [
  ["aliado", "Un operador autorizado con convenio radica y responde por nosotros."],
  ["propio", "Clover radica directamente ante la autoridad."],
  ["simulado", "Solo en ensayo; no se envía nada."],
];

function textoPaso(f: FilaTramite): string {
  const t: Record<PasoTramite, string> = {
    por_radicar: "Por radicar",
    esperando: "Esperando",
    respuesta_por_simular: "Respuesta por simular",
    respuesta_por_registrar: "Respuesta por registrar",
    observaciones_por_registrar: "Observaciones por registrar",
    negacion_por_registrar: "Negación por registrar",
    autorizada: "Autorizada",
    devuelta: "Devuelta con observaciones",
    negada: "Negada",
    desistida: "Desistida",
  };
  return f.paso === "esperando" && f.diasHabiles ? `Esperando · ${f.diasHabiles.transcurridos} de ${f.diasHabiles.total} días hábiles` : t[f.paso];
}

function nombreDoc(d: DocumentoTramite, derechos = "14 %"): string {
  switch (d.codigo) {
    case "solicitud":
      return "Solicitud de autorización (la genera Clover)";
    case "reglamento":
      return "Reglamento y plan de premios";
    case "factura":
      return `Factura del premio ${d.referencia ?? ""}`;
    case "poliza":
      return `Póliza N.º ${d.referencia ?? ""}`;
    case "derechos":
      return `Comprobante de derechos ${derechos} · ${d.referencia ?? ""}${d.valor ? ` · ${pesos(d.valor)}` : ""}`;
    case "certificado":
      return `Certificado de existencia y representación de ${d.referencia ?? ""}`;
  }
}

function Documentos({ docs, derechos }: { docs: DocumentoTramite[]; derechos?: string }) {
  return (
    <ul className="px-lista-docs">
      {docs.map((d) => (
        <li key={d.codigo}>
          <Icono nombre={d.listo ? "check" : "alerta"} className={d.listo ? "px-check" : undefined} />
          <span>
            <ConMono texto={nombreDoc(d, derechos)} />
            {!d.listo && <span className="cl-oculto"> (falta)</span>}
          </span>
          {d.listo && (
            <a className="px-enlace-pie" href="#" aria-label={`Ver ${nombreDoc(d, derechos)}`}>
              Ver
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

function Plazo({ f, ahora }: { f: FilaTramite; ahora: string }) {
  const hoy = esHoy(f.vence, ahora);
  const cuando = hoy ? `hoy ${hora(f.vence)}` : `el ${fecha(f.vence)} a las ${hora(f.vence)}`;
  if (f.paso === "por_radicar") return <>Radicar antes de {cuando}</>;
  if (f.paso.endsWith("_por_registrar")) return <>Registrar antes de {cuando}</>;
  if (f.paso === "esperando") return <>Respuesta del operador antes del {fecha(f.vence)}</>;
  return null;
}

/**
 * A5 · Autorizaciones. Estados: ?id=RF-00167 · ?id=RF-00165 (radicar, A05-1) · ensayo (A05-2, tras radicar la RF-00165) ·
 * ?id=RF-00161 (observaciones) · ?accion=desistir · ?accion=pasar.
 */
export default async function Autorizaciones({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A5", "autorizaciones.ver");
  const repo = obtenerRepositorio();
  const parametros = await repo.parametros();
  const pestana = (param(p, "pestana") ?? "pendientes") as PestanaAutorizaciones;
  const cola = await repo.colaAutorizaciones(token, {
    pestana,
    ...(param(p, "q") ? { busqueda: param(p, "q") } : {}),
    ...(param(p, "modo") ? { modo: param(p, "modo") as ModoOperador } : {}),
    ...(param(p, "loteria") ? { loteria: param(p, "loteria") as Loteria } : {}),
    ...(param(p, "responsable") ? { responsable: param(p, "responsable") as ClavePersona } : {}),
    pagina: Number(param(p, "pagina") ?? 1),
  });
  const id = param(p, "id") ?? cola.elementos[0]?.id;
  const d: DetalleTramite | null = id ? await repo.detalleTramite(token, id as `RF-${string}`) : null;
  const accion = param(p, "accion");
  const volver = urlCon(RUTA, p, { accion: undefined });
  const ahora = sesion.ahora;
  const r = cola.resumen;
  const equipo = await repo.equipo();
  const tramitan = equipo.filter((x) => PERMISOS_POR_ROL[x.rol].includes("autorizaciones.tramitar")).map((x) => x.clave);
  const ofrece = (a: string) => d?.acciones.find((x) => x.accion === a);
  const ensayo = sesion.entorno === "ensayo";
  const subPestanas: { codigo: PestanaAutorizaciones; texto: string; conteo: number }[] = [
    { codigo: "por_registrar", texto: "Por registrar", conteo: cola.pestanas.por_registrar },
    { codigo: "por_radicar", texto: "Por radicar", conteo: cola.pestanas.por_radicar },
    { codigo: "esperando", texto: "Esperando", conteo: cola.pestanas.esperando },
  ];
  const tabActual = ["autorizadas", "negadas"].includes(pestana) ? pestana : "pendientes";
  const formId = "a5-formulario";
  const bloqueoRadicar = d?.acciones.find((x) => x.accion === "radicar")?.bloqueo;
  const derechos = d?.documentos.find((x) => x.codigo === "derechos")?.valor;

  return (
    <div className="cl-panel-area" style={{ "--cl-detalle-ancho": "432px" } as CSSProperties}>
      <section className="cl-panel-cola" aria-label="Cola de autorizaciones">
        <div className="cl-panel-cabecera">
          <div className="px-titulo-cola">
            <span className="cl-rotulo">Cola</span>
            <h1 className="cl-h2">Autorizaciones</h1>
            <span className="cl-dato cl-texto-2 px-resumen">
              {ensayo
                ? `Ensayo · ${r.pendientes} trámites simulados · nada se envía al operador`
                : `${r.pendientes} pendientes · ${r.porRegistrar} respuestas por registrar · ${r.porRadicar} por radicar · ${r.esperando} esperando`}
            </span>
          </div>
        </div>
        <div className="px-leyenda-modos" aria-label="Modos del operador">
          {LEYENDA.map(([m, t]) => (
            <div key={m}>
              <Etiq texto={NOMBRE_MODO[m]} />
              <p className="px-texto-12 cl-texto-2">{t}</p>
            </div>
          ))}
        </div>
        <PestanasCola
          etiqueta="Estado de los trámites"
          ruta={RUTA}
          parametros={p}
          actual={tabActual}
          pestanas={[
            { codigo: "pendientes", texto: "Pendientes", conteo: cola.pestanas.pendientes },
            { codigo: "autorizadas", texto: "Autorizadas" },
            { codigo: "negadas", texto: "Negadas" },
          ]}
        />
        <HerramientasCola
          ruta={RUTA}
          parametros={p}
          textoBuscar="Rifa, Id o radicado"
          etiquetaBuscar="Buscar por rifa, Id o radicado"
          chips={
            <nav className="px-subpasos-g1" aria-label="Paso del trámite">
                {subPestanas.map((s) => (
                  <Link
                    key={s.codigo}
                    className="cl-chip"
                    href={urlCon(RUTA, p, { pestana: pestana === s.codigo ? undefined : s.codigo, id: undefined, pagina: undefined, accion: undefined })}
                    aria-pressed={pestana === s.codigo}
                    aria-current={pestana === s.codigo ? "page" : undefined}
                    scroll={false}
                  >
                    {s.texto}
                    <span className="cl-chip__cuenta">{s.conteo}</span>
                  </Link>
                ))}
              </nav>
          }
          filtros={[
            { nombre: "modo", etiqueta: "Modo", opciones: [{ valor: "", texto: "Todos" }, { valor: "aliado", texto: "Aliado" }, { valor: "propio", texto: "Propio" }, ...(ensayo ? [{ valor: "simulado", texto: "Simulado" }] : [])] },
            {
              nombre: "loteria",
              etiqueta: "Lotería",
              opciones: [{ valor: "", texto: "Todas" }, ...(["medellin", "manizales", "bogota", "boyaca"] as const).map((l) => ({ valor: l, texto: NOMBRE_LOTERIA[l].replace("Lotería de ", "") }))],
            },
            { nombre: "responsable", etiqueta: "Responsable", opciones: [{ valor: "", texto: "Cualquiera" }, ...tramitan.map((c) => ({ valor: c, texto: NOMBRE_PERSONA[c] }))] },
          ]}
        />
        {cola.elementos.length === 0 ? (
          <ColaVacia titulo="No hay trámites pendientes." />
        ) : (
          <div className="cl-tabla-envoltura">
            <table className="cl-tabla px-tabla">
              <caption className="cl-oculto">Trámites ante el operador, del más urgente al menos urgente</caption>
              <thead>
                <tr>
                  <th scope="col">Rifa</th>
                  <th scope="col">Estado y modo</th>
                  <th scope="col" className="cl-tabla__num">
                    Vence
                  </th>
                </tr>
              </thead>
              <tbody>
                {cola.elementos.map((f) => (
                  <tr key={f.id} className="px-fila-tabla" aria-selected={f.id === id}>
                    <td>
                      <Link className="px-fila-enlace" href={urlCon(RUTA, p, { id: f.id, accion: undefined })} scroll={false}>
                        <span className="cl-tabla__principal px-una-linea" style={{ maxWidth: 320 }}>
                          {f.nombre}
                        </span>
                      </Link>
                      <span className="cl-tabla__sub px-una-linea" style={{ maxWidth: 320 }}>
                        <span className="cl-mono">{f.id}</span> · {f.rifador}
                      </span>
                    </td>
                    <td>
                      <span className="px-etiquetas">
                        <EtiquetaEstado estado={f.estado} />
                        <Etiq texto={NOMBRE_MODO[f.modo]} />
                      </span>
                      <span className="cl-tabla__sub">
                        <ConMono texto={textoPaso(f)} />
                      </span>
                    </td>
                    <td className="cl-tabla__num">
                      {f.paso === "esperando" ? <span className="cl-dato">{fecha(f.vence)}</span> : <Vence vence={f.vence} ahora={ahora} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PieCola mostrados={cola.elementos.length} total={cola.total} pagina={cola.pagina} porPagina={cola.porPagina} ruta={RUTA} parametros={p} />
      </section>

      {d ? (
        <aside className="cl-detalle" aria-label={`Detalle de la ${d.id}`}>
          <div className="cl-detalle__cabeza">
            <div className="px-etiquetas">
              <EtiquetaEstado estado={d.estado} />
              <Etiq texto={`Modo ${NOMBRE_MODO[d.modo]}`} />
            </div>
            <h2 className="cl-h3">{d.nombre}</h2>
            <p className="px-meta">
              {d.id} · {d.rifador}
              {d.radicado && !d.radicadoDatos?.simulado ? ` · ${d.radicado}` : ""}
              <br />
              {d.radicadoDatos?.simulado && d.paso === "respuesta_por_simular" ? `${d.radicadoDatos.numero} · simulado` : <Plazo f={d} ahora={ahora} />}
            </p>
            <p className="px-linea-modo">
              <Icono nombre="info" />
              <span>{LINEA_MODO[d.modo]}</span>
            </p>
          </div>
          <div className="cl-detalle__cuerpo">
            {d.respuesta && d.paso.endsWith("_por_registrar") && (
              <div className="cl-aviso cl-aviso--alerta" role="note">
                <Icono nombre="autorizacion" />
                <p>
                  El operador respondió el <span className="cl-mono">{fecha(d.respuesta.cuando)}</span> a las{" "}
                  <span className="cl-mono">{hora(d.respuesta.cuando)}</span>:{" "}
                  <b>{d.respuesta.tipo === "autorizada" ? "Autorizada" : d.respuesta.tipo === "negada" ? "Negada" : "Con observaciones"}</b>.{" "}
                  {d.respuesta.tipo === "autorizada"
                    ? "Registra el número para que el rifador pueda publicar la rifa."
                    : d.respuesta.tipo === "negada"
                      ? "Registra la negación con su motivo."
                      : "Registra la observación para devolverle la rifa al rifador."}
                  {d.respuesta.simulada ? " (respuesta simulada)" : ""}
                </p>
              </div>
            )}
            {d.paso === "por_radicar" && (
              <div className="cl-aviso cl-aviso--alerta" role="note">
                <Icono nombre="reloj" />
                <p>
                  Aprobada el <span className="cl-mono">{fecha(d.aprobacion.cuando)}</span> a las <span className="cl-mono">{hora(d.aprobacion.cuando)}</span> por{" "}
                  {NOMBRE_PERSONA[d.aprobacion.quien]}. Radícala antes de {esHoy(d.vence, ahora) ? "hoy" : `el ${fecha(d.vence)}`} a las{" "}
                  <span className="cl-mono">{hora(d.vence)}</span>.
                </p>
              </div>
            )}
            {d.paso === "esperando" && d.diasHabiles && d.diasHabiles.total - d.diasHabiles.transcurridos <= 3 && (
              <div className="cl-aviso cl-aviso--alerta" role="note">
                <Icono nombre="reloj" />
                <p>
                  Faltan <span className="cl-mono">{d.diasHabiles.total - d.diasHabiles.transcurridos}</span> días hábiles. Escríbele a la autoridad desde la ventanilla
                  para pedir el estado.
                </p>
              </div>
            )}
            {d.sugerencia && <Sugerencia sugerencia={d.sugerencia} pie="Decide una persona. Esta sugerencia no cambia el estado." />}

            {ofrece("simular_respuesta") && (
              <section className="px-bloque" aria-labelledby="a5-simular">
                <h3 className="cl-cuerpo-fuerte" id="a5-simular">
                  Simular la respuesta del operador
                </h3>
                <SimularRespuesta formId={`${formId}-simular`} accion={simularRespuesta} id={d.id} volver={volver} />
              </section>
            )}
            {ofrece("registrar_respuesta") && d.paso !== "esperando" && d.paso !== "respuesta_por_simular" && (
              <section className="px-bloque" aria-labelledby="a5-registrar">
                <h3 className="cl-cuerpo-fuerte" id="a5-registrar">
                  Registrar la respuesta
                </h3>
                <RegistrarRespuesta
                  formId={formId}
                  accion={registrarRespuesta}
                  id={d.id}
                  volver={volver}
                  rifador={d.rifador}
                  {...(d.respuesta ? { respuesta: d.respuesta } : {})}
                  {...(derechos ? { derechos: pesos(derechos) } : {})}
                />
              </section>
            )}

            {d.paso === "por_radicar" ? (
              <>
                <section className="px-bloque" aria-labelledby="a5-paquete">
                  <div className="px-bloque__titulo">
                    <h3 className="cl-cuerpo-fuerte" id="a5-paquete">
                      Paquete para radicar
                    </h3>
                    <span className="cl-dato">
                      {d.documentos.filter((x) => x.listo).length} de {d.documentos.length} listos
                    </span>
                  </div>
                  <Documentos docs={d.documentos} derechos={parametros.derechos_explotacion_pb?.texto ?? "14 %"} />
                </section>
                <section className="px-bloque" aria-labelledby="a5-datos">
                  <h3 className="cl-cuerpo-fuerte" id="a5-datos">
                    Datos del trámite
                  </h3>
                  <dl className="cl-datos">
                    <div style={{ gridColumn: "1 / -1" }}>
                      <dt>Radicar ante</dt>
                      <dd>
                        {d.radicarAnte === "operador_aliado" ? (
                          <>
                            Operador aliado · convenio <span className="cl-mono">{d.convenio}</span>
                          </>
                        ) : d.radicarAnte === "autoridad" ? (
                          "La autoridad (radicado propio)"
                        ) : (
                          "Nadie: entorno de ensayo (simulado)"
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>Boletos y precio</dt>
                      <dd className="cl-dato">
                        {numero(d.rifa.boletos)} × {pesos(d.rifa.precio)} = {pesos(d.rifa.total)}
                      </dd>
                    </div>
                    <div>
                      <dt>Premio</dt>
                      <dd className="cl-dato">
                        {pesos(d.rifa.premio)} ({porcentaje(d.rifa.porcentaje, 1)})
                      </dd>
                    </div>
                    <div style={{ gridColumn: "1 / -1" }}>
                      <dt>Lotería y sorteo</dt>
                      <dd>
                        {NOMBRE_LOTERIA[d.rifa.loteria]} · <span className="cl-mono">{fechaHora(d.rifa.sorteo)}</span>
                      </dd>
                    </div>
                    <div style={{ gridColumn: "1 / -1" }}>
                      <dt>Plazo de respuesta</dt>
                      <dd>
                        <span className="cl-mono">15</span> días hábiles desde el radicado
                      </dd>
                    </div>
                    {d.plazoMinimo && <FilaPlazoMinimo plazo={d.plazoMinimo} />}
                    {d.venta && <FilasVenta venta={d.venta} parametros={parametros} />}
                  </dl>
                </section>
                {ofrece("radicar") && !ofrece("radicar")?.bloqueo && (
                  <Radicar
                    formId={formId}
                    accion={radicar}
                    id={d.id}
                    volver={volver}
                    propio={d.modo === "propio"}
                    confirmar={{
                      titulo: `¿Radicar el trámite de la ${d.id}?`,
                      texto:
                        d.modo === "simulado"
                          ? `Es un ensayo: no se envía nada. Te damos un radicado simulado y eliges la respuesta.`
                          : `Enviamos los ${d.documentos.length} documentos al operador aliado por la conexión del convenio. El radicado llega en unos minutos y desde ahí cuentan 15 días hábiles para la respuesta.`,
                    }}
                  />
                )}
              </>
            ) : (
              <>
                {d.radicadoDatos && (
                  <section className="px-bloque" aria-labelledby="a5-radicado">
                    <h3 className="cl-cuerpo-fuerte" id="a5-radicado">
                      Radicado
                    </h3>
                    <dl className="cl-datos">
                      <div style={d.radicadoDatos.simulado ? { gridColumn: "1 / -1" } : undefined}>
                        <dt>Radicado</dt>
                        <dd className={d.radicadoDatos.simulado ? "cl-fila" : "cl-dato"}>
                          {d.radicadoDatos.simulado ? (
                            <>
                              <span className="cl-dato">{d.radicadoDatos.numero}</span>
                              <Etiq texto="Simulado" />
                            </>
                          ) : (
                            d.radicadoDatos.numero
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt>Fecha</dt>
                        <dd className="cl-dato">{fechaHora(d.radicadoDatos.fecha)}</dd>
                      </div>
                      <div>
                        <dt>Radicó</dt>
                        <dd>{NOMBRE_PERSONA[d.radicadoDatos.quien]}</dd>
                      </div>
                      <div>
                        <dt>Ante</dt>
                        <dd>
                          {d.radicadoDatos.ante === "operador_aliado" ? (
                            <>
                              Operador aliado · convenio <span className="cl-mono">{d.radicadoDatos.convenio}</span>
                            </>
                          ) : d.radicadoDatos.ante === "autoridad" ? (
                            "La autoridad"
                          ) : (
                            "Nadie (ensayo)"
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt>Plazo de respuesta</dt>
                        <dd>
                          <span className="cl-mono">15</span> días hábiles · vence <span className="cl-mono">{fecha(d.radicadoDatos.venceRespuesta)}</span>
                        </dd>
                      </div>
                      <div>
                        <dt>Lotería y sorteo</dt>
                        <dd>
                          {NOMBRE_LOTERIA[d.rifa.loteria]} · <span className="cl-mono">{fechaHora(d.rifa.sorteo)}</span>
                        </dd>
                      </div>
                      {d.radicadoDatos.simulado && (
                        <div style={{ gridColumn: "1 / -1" }}>
                          <dt>Número de autorización simulado</dt>
                          <dd className="cl-dato">Res. 0000 de 2026 · simulada</dd>
                        </div>
                      )}
                      <div>
                        <dt>Boletos y precio</dt>
                        <dd className="cl-dato">
                          {numero(d.rifa.boletos)} × {pesos(d.rifa.precio)} = {pesos(d.rifa.total)}
                        </dd>
                      </div>
                      <div>
                        <dt>Premio</dt>
                        <dd className="cl-dato">
                          {pesos(d.rifa.premio)} ({porcentaje(d.rifa.porcentaje, 1)})
                        </dd>
                      </div>
                    </dl>
                  </section>
                )}
                {(d.venta || d.plazoMinimo) && (
                  <section className="px-bloque" aria-labelledby="a5-venta">
                    <h3 className="cl-cuerpo-fuerte" id="a5-venta">
                      Venta y plazos
                    </h3>
                    <dl className="cl-datos">
                      {d.plazoMinimo && <FilaPlazoMinimo plazo={d.plazoMinimo} />}
                      {d.venta && <FilasVenta venta={d.venta} parametros={parametros} />}
                    </dl>
                  </section>
                )}
                <section className="px-bloque" aria-labelledby="a5-tramite">
                  <h3 className="cl-cuerpo-fuerte" id="a5-tramite">
                    Trámite
                  </h3>
                  <Pasos pasos={d.pasos} etiqueta="Pasos del trámite" />
                </section>
                <section className="px-bloque" aria-labelledby="a5-docs">
                  <h3 className="cl-cuerpo-fuerte" id="a5-docs">
                    Documentos enviados
                  </h3>
                  <Documentos docs={d.documentos} derechos={parametros.derechos_explotacion_pb?.texto ?? "14 %"} />
                </section>
              </>
            )}
            <HistorialG1 eventos={d.historial} hrefBitacora={`/bitacora?rifa=${d.id}`} />
          </div>
          {d.acciones.length > 0 && (
            <div className="cl-acciones">
              <div className="px-responsable">
                <span>
                  {d.paso === "respuesta_por_simular" ? (
                    "Entorno de ensayo · nada sale de aquí"
                  ) : (
                    <>
                      Responsable: {d.responsable ? NOMBRE_PERSONA[d.responsable] : "sin asignar"}
                      {d.paso !== "esperando" && (
                        <>
                          {" "}
                          · <Plazo f={d} ahora={ahora} />
                        </>
                      )}
                    </>
                  )}
                </span>
                {ofrece("asignar") && (
                  <Link className="cl-btn cl-btn--texto" href={urlCon(RUTA, p, { accion: "pasar" })} scroll={false}>
                    Pasar a otra persona
                  </Link>
                )}
              </div>
              <div className="px-acciones-fila">
                {ofrece("desistir") && !d.paso.endsWith("_por_registrar") && (
                  <Link className="cl-btn cl-btn--texto" href={urlCon(RUTA, p, { accion: "desistir" })} scroll={false}>
                    {d.paso === "por_radicar" ? "Más opciones" : "Desistir"}
                  </Link>
                )}
                {ofrece("ver_radicado") && d.paso !== "respuesta_por_simular" && (
                  <a className="cl-btn cl-btn--texto" href="#a5-radicado">
                    Ver el radicado
                  </a>
                )}
                {d.paso === "por_radicar" &&
                  (ofrece("radicar")?.bloqueo ? (
                    <Bloqueado texto="Radicar" id="a5-radicar" />
                  ) : (
                    <button type="submit" form={formId} className="cl-btn">
                      {d.modo === "propio" ? "Registrar el radicado" : "Radicar"}
                    </button>
                  ))}
                {ofrece("simular_respuesta") && (
                  <button type="submit" form={`${formId}-simular`} className="cl-btn">
                    Simular respuesta
                  </button>
                )}
                {ofrece("registrar_respuesta") && d.paso !== "esperando" && d.paso !== "respuesta_por_simular" && (
                  <button type="submit" form={formId} className="cl-btn">
                    Registrar la respuesta
                  </button>
                )}
                {d.paso === "esperando" && ofrece("registrar_respuesta") && (
                  <Link className="cl-btn" href={urlCon(RUTA, p, { accion: "registrar" })} scroll={false}>
                    Registrar respuesta
                  </Link>
                )}
              </div>
              {bloqueoRadicar && <RazonBloqueo bloqueo={bloqueoRadicar} id="a5-radicar" />}
              {d.paso === "por_radicar" && !ofrece("radicar")?.bloqueo && d.modo === "aliado" && (
                <p className="px-razon">
                  <Icono nombre="enviar" tam={16} />
                  <span>Enviamos los {d.documentos.length} documentos al operador aliado por la conexión del convenio. El radicado llega en unos minutos.</span>
                </p>
              )}
            </div>
          )}
        </aside>
      ) : (
        <aside className="cl-detalle" aria-label="Detalle">
          <div className="cl-detalle__cuerpo">
            <p className="cl-cuerpo cl-texto-2">Elige un trámite de la cola para ver su detalle.</p>
          </div>
        </aside>
      )}

      {d && (
        <>
          <DialogoAccion
            titulo="¿Desistir de este trámite?"
            abierto={accion === "desistir" && !!ofrece("desistir")}
            hrefCerrar={volver}
            accion={desistirTramite}
            ocultos={{ id: d.id }}
            textoBoton="Desistir"
            motivo={{ opciones: MOTIVOS_DESISTIR, etiquetaLista: "Motivo (obligatorio)", etiquetaDetalle: "Explícalo (obligatorio)" }}
          >
            <p className="cl-cuerpo cl-texto-2">El trámite se cierra y la rifa vuelve al rifador. No se puede vender mientras no se radique de nuevo.</p>
          </DialogoAccion>
          {d.paso === "esperando" && (
            <DialogoRegistrarEsperando abierto={accion === "registrar"} volver={volver} d={d} derechos={derechos} />
          )}
          <DialogoPasar
            abierto={accion === "pasar"}
            hrefCerrar={volver}
            pantalla="A5"
            id={d.id}
            que="este trámite"
            personas={tramitan}
            {...(d.responsable ? { actual: d.responsable } : {})}
          />
        </>
      )}
    </div>
  );
}

/** «Registrar respuesta» mientras espera (por si la respuesta llegó por otro medio). */
function DialogoRegistrarEsperando({ abierto, volver, d, derechos }: { abierto: boolean; volver: string; d: DetalleTramite; derechos: number | undefined }) {
  return (
    <DialogoAccion titulo="Registrar la respuesta del operador" abierto={abierto} hrefCerrar={volver} accion={registrarRespuesta} ocultos={{ id: d.id }} textoBoton="Registrar" ancho>
      <p className="cl-cuerpo cl-texto-2">Úsalo si la respuesta llegó por otro medio (ventanilla o correo de la autoridad).</p>
      <RespuestaCampos derechos={derechos} />
    </DialogoAccion>
  );
}

function RespuestaCampos({ derechos }: { derechos: number | undefined }) {
  return (
    <>
      <div className="cl-campo">
        <label className="cl-campo__etiqueta" htmlFor="a5-tipo">
          Respuesta del operador
        </label>
        <span className="cl-entrada">
          <select id="a5-tipo" name="tipo" defaultValue="autorizada">
            <option value="autorizada">Autorizada</option>
          </select>
        </span>
      </div>
      <div className="cl-campo">
        <label className="cl-campo__etiqueta" htmlFor="a5-numero-e">
          Número de autorización
        </label>
        <span className="cl-entrada cl-entrada--mono">
          <input id="a5-numero-e" name="numero" required />
        </span>
      </div>
      <div className="px-campos-2">
        <div className="cl-campo">
          <label className="cl-campo__etiqueta" htmlFor="a5-fecha-e">
            Fecha de la resolución
          </label>
          <span className="cl-entrada cl-entrada--mono">
            <input id="a5-fecha-e" name="fecha_resolucion" type="date" required />
          </span>
        </div>
        <div className="cl-campo">
          <label className="cl-campo__etiqueta" htmlFor="a5-vigente-e">
            Vigente hasta
          </label>
          <span className="cl-entrada cl-entrada--mono">
            <input id="a5-vigente-e" name="vigente_hasta" type="date" required />
          </span>
        </div>
      </div>
      {derechos ? <p className="cl-pie cl-texto-2">Si la respuesta es una negación, regístrala desde el detalle cuando llegue el documento: se devuelven {pesos(derechos)} de derechos.</p> : null}
    </>
  );
}
