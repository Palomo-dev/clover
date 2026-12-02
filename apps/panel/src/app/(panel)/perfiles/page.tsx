import Link from "next/link";
import { Verificado } from "@clover/ui-web";
import type { CSSProperties } from "react";
import { fuenteDeDatos, obtenerRepositorio } from "@/datos";
import type { ClavePersona, Riesgo } from "@/datos/tipos/comun";
import type { DetallePerfil, PestanaPerfiles, PruebaIdentidad, TipoVerificacion } from "@/datos/tipos/operacion";
import { UMBRALES_IDENTIDAD } from "@/datos/tipos/operacion";
import { aprobarPerfil, rechazarPerfil, verDocumento } from "@/acciones/operacion";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { ColaVacia, Sugerencia } from "@/locales/bloques";
import { fecha, fechaHora } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { exigirPantalla } from "@/locales/sesion";
import { PERMISOS_POR_ROL } from "@/reglas/permisos";
import {
  BotonAccion, ConMono, Etiq, EtiquetaRiesgo, FechaDosLineas, HerramientasCola, HistorialG1, NOMBRE_PERSONA, PestanasCola, PieCola,
  RazonBloqueo, Bloqueado, Vence, venceTexto,
} from "@/locales/operacion/piezas";
import { DialogoAccion } from "@/locales/operacion/DialogoAccion";
import { DialogoPasar } from "@/locales/operacion/DialogoPasar";
import { DialogoRechazarPerfil, VerDocumento, VisorComparar } from "@/locales/operacion/perfiles";

export const metadata = { title: "Perfiles" };

const RUTA = "/perfiles";
const TIPO: Record<TipoVerificacion, string> = { rifador: "Rifador", comprador: "Comprador" };
const PRUEBA: Record<PruebaIdentidad["codigo"], { titulo: string; sub?: string }> = {
  rostro: { titulo: "Coincidencia del rostro con la cédula" },
  vida: { titulo: "Prueba de vida" },
  documento: { titulo: "Autenticidad del documento" },
  datos: { titulo: "Datos leídos vs. digitados", sub: "Nombre, número, nacimiento" },
  edad: { titulo: "Mayoría de edad" },
  listas: { titulo: "Listas restrictivas" },
};
const ESTADO_PRUEBA: Record<PruebaIdentidad["estado"], { texto: string; falla: boolean }> = {
  bajo_umbral: { texto: "Bajo el umbral", falla: true },
  supera_umbral: { texto: "Supera el umbral", falla: false },
  coinciden: { texto: "Coinciden", falla: false },
  no_coinciden: { texto: "No coinciden", falla: true },
  cumple: { texto: "Cumple", falla: false },
  no_cumple: { texto: "No cumple", falla: true },
};

function Medidor({ valor, umbral }: { valor: number; umbral: number }) {
  return (
    <span className="px-medidor" style={{ "--valor": `${valor}%`, "--umbral": `${umbral}%` } as CSSProperties} aria-hidden="true">
      <span></span>
      <i></i>
    </span>
  );
}

function Pruebas({ d }: { d: DetallePerfil }) {
  return (
    <section className="px-bloque" aria-labelledby="p-proveedor">
      <h3 className="cl-cuerpo-fuerte" id="p-proveedor">
        Resultado del proveedor de identidad
      </h3>
      <table className="px-tabla-detalle">
        <caption className="cl-oculto">Pruebas del proveedor de identidad</caption>
        <thead>
          <tr>
            <th scope="col">Prueba</th>
            <th scope="col" className="cl-tabla__num">
              Resultado
            </th>
            <th scope="col" className="cl-tabla__num">
              Umbral
            </th>
            <th scope="col">Estado</th>
          </tr>
        </thead>
        <tbody>
          {d.pruebas.map((p) => {
            const e = ESTADO_PRUEBA[p.estado];
            const t = PRUEBA[p.codigo];
            return (
              <tr key={p.codigo}>
                <td>
                  {t.titulo}
                  {t.sub && <span className="cl-tabla__sub">{t.sub}</span>}
                </td>
                <td className="cl-tabla__num">
                  {p.valor !== null && p.umbral !== null ? (
                    <span className="px-puntaje">
                      <span className="cl-dato">{p.valor}&nbsp;%</span>
                      <Medidor valor={p.valor} umbral={p.umbral} />
                    </span>
                  ) : (
                    <span className={p.codigo === "listas" ? undefined : "cl-dato"}>{p.resultadoTexto}</span>
                  )}
                </td>
                <td className="cl-tabla__num cl-dato">{p.umbral !== null ? `${p.umbral}\u00a0%` : p.umbralTexto}</td>
                <td>
                  <span className={`px-estado-prueba${e.falla ? " is-falla" : ""}`}>
                    <Icono nombre={e.falla ? "alerta" : "check"} className={e.falla ? undefined : "px-check"} />
                    {e.texto}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="px-meta">
        Consulta {d.consulta.id} · {fechaHora(d.consulta.cuando)} · {d.consulta.proveedor}
      </p>
    </section>
  );
}

/** A3 · Perfiles. Estados: ?id= · ?accion=rechazar (A03-1) · ?accion=comparar (A03-2) · ?accion=aprobar · ?accion=pasar. */
export default async function Perfiles({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A3", "perfiles.ver");
  const repo = obtenerRepositorio();
  const pestana = (param(p, "pestana") ?? "por_revisar") as PestanaPerfiles;
  const cola = await repo.colaPerfiles(token, {
    pestana,
    ...(param(p, "q") ? { busqueda: param(p, "q") } : {}),
    ...(param(p, "tipo") ? { tipo: param(p, "tipo") as TipoVerificacion } : {}),
    ...(param(p, "riesgo") ? { riesgo: param(p, "riesgo") as Riesgo } : {}),
    ...(param(p, "responsable") ? { responsable: param(p, "responsable") as ClavePersona } : {}),
    pagina: Number(param(p, "pagina") ?? 1),
  });
  const id = param(p, "id") ?? cola.elementos[0]?.id;
  const d = id ? await repo.detallePerfil(token, id as `US-${string}`) : null;
  const accion = param(p, "accion");
  const volver = urlCon(RUTA, p, { accion: undefined });
  const ahora = sesion.ahora;
  const r = cola.resumen;
  const equipo = await repo.equipo();
  const decisores = equipo.filter((x) => PERMISOS_POR_ROL[x.rol].includes("perfiles.decidir")).map((x) => x.clave);
  const ofrece = (a: string) => d?.acciones.find((x) => x.accion === a);
  const aprobar = ofrece("aprobar");
  const rechazar = ofrece("rechazar");

  return (
    <div className="cl-panel-area" style={{ "--cl-detalle-ancho": "640px" } as CSSProperties}>
      <section className="cl-panel-cola" aria-label="Cola de perfiles">
        <div className="cl-panel-cabecera">
          <div className="px-titulo-cola">
            <span className="cl-rotulo">Cola</span>
            <h1 className="cl-h2">Perfiles</h1>
            <span className="cl-dato cl-texto-2">
              {r.porRevisar} por revisar · {r.riesgoAlto} con riesgo alto
              <br />
              {r.vencenHoy} vencen hoy · plazo de {r.plazoHoras} horas
            </span>
          </div>
          <details className="px-filtros-g1">
            <summary className="cl-btn cl-btn--texto">Ver umbrales</summary>
            <div className="px-filtros-g1__panel" role="note">
              <p className="cl-pie">
                Umbrales de aprobación automática: coincidencia del rostro <span className="cl-mono">{UMBRALES_IDENTIDAD.rostro}&nbsp;%</span>, prueba de
                vida <span className="cl-mono">{UMBRALES_IDENTIDAD.vida}&nbsp;%</span>, autenticidad del documento{" "}
                <span className="cl-mono">{UMBRALES_IDENTIDAD.documento}&nbsp;%</span>. Por debajo de cualquiera, el perfil llega a esta cola. Se
                cambian en Configuración con doble aprobación.
              </p>
            </div>
          </details>
        </div>
        <PestanasCola
          etiqueta="Estado de los perfiles"
          ruta={RUTA}
          parametros={p}
          actual={pestana}
          pestanas={[
            { codigo: "por_revisar", texto: "Por revisar", conteo: cola.pestanas.por_revisar },
            { codigo: "aprobados", texto: "Aprobados" },
            { codigo: "rechazados", texto: "Rechazados" },
            { codigo: "todos", texto: "Todos" },
          ]}
        />
        <HerramientasCola
          ruta={RUTA}
          parametros={p}
          textoBuscar="Nombre, alias, Id o documento"
          etiquetaBuscar="Buscar por nombre, alias, Id o documento"
          filtros={[
            { nombre: "tipo", etiqueta: "Tipo", opciones: [{ valor: "", texto: "Todos" }, { valor: "rifador", texto: "Rifador" }, { valor: "comprador", texto: "Comprador" }] },
            { nombre: "riesgo", etiqueta: "Riesgo", opciones: [{ valor: "", texto: "Todos" }, { valor: "alto", texto: "Alto" }, { valor: "medio", texto: "Medio" }, { valor: "bajo", texto: "Bajo" }] },
            { nombre: "responsable", etiqueta: "Responsable", opciones: [{ valor: "", texto: "Cualquiera" }, ...decisores.map((c) => ({ valor: c, texto: NOMBRE_PERSONA[c] }))] },
          ]}
        />
        {cola.elementos.length === 0 ? (
          <ColaVacia titulo={pestana === "por_revisar" ? "No hay perfiles por revisar." : "No hay perfiles en esta pestaña."} />
        ) : (
          <div className="cl-tabla-envoltura">
            <table className="cl-tabla px-tabla">
              <caption className="cl-oculto">Perfiles, del más urgente al menos urgente</caption>
              <thead>
                <tr>
                  <th scope="col">Usuario</th>
                  <th scope="col">Riesgo</th>
                  <th scope="col">Recibido</th>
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
                        <span className="px-nombre-insignia">
                          <span className="cl-tabla__principal px-una-linea" style={{ maxWidth: 176 }}>
                            {f.nombre}
                          </span>
                          {f.estado === "aprobado" && f.tipo === "rifador" && <Verificado soloIcono etiqueta="Rifador verificado" />}
                        </span>
                      </Link>
                      <span className="cl-tabla__sub px-una-linea" style={{ maxWidth: 176 }}>
                        <span className="cl-mono">{f.id}</span> · {TIPO[f.tipo]}
                        {f.empresa ? ` · ${f.empresa}` : ""}
                      </span>
                    </td>
                    <td>
                      <EtiquetaRiesgo riesgo={f.riesgo} />
                    </td>
                    <td>
                      <FechaDosLineas cuando={f.recibido} />
                    </td>
                    <td className="cl-tabla__num">
                      <Vence vence={f.vence} ahora={ahora} />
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
        <aside className="cl-detalle" aria-label={`Detalle de ${d.nombre}`}>
          <div className="cl-detalle__cabeza">
            <div className="px-etiquetas">
              <Etiq
                texto={d.estado === "por_revisar" ? "En revisión" : d.estado === "aprobado" ? "Aprobado" : "Rechazado"}
                tono={d.estado === "por_revisar" ? "pendiente" : d.estado === "aprobado" ? "exito" : "neutra"}
              />
              <EtiquetaRiesgo riesgo={d.riesgo} largo />
              <Etiq texto={TIPO[d.tipo]} tono="base" />
            </div>
            <h2 className="cl-h3 px-nombre-insignia">
              {d.nombre}
              {d.estado === "aprobado" && d.tipo === "rifador" && <Verificado soloIcono etiqueta="Rifador verificado" />}
            </h2>
            <p className="px-meta">
              {d.id}{d.alias && d.alias !== d.id ? ` · ${d.alias}` : ""} · Recibido {fechaHora(d.recibido)} · {venceTexto(d.vence, ahora)}
            </p>
          </div>
          <div className="cl-detalle__cuerpo">
            {d.revisandoAhora && (
              <div className="cl-aviso" role="note">
                <p className="cl-cuerpo">
                  {NOMBRE_PERSONA[d.revisandoAhora.quien]} está revisando este perfil desde las{" "}
                  <span className="cl-mono">{fechaHora(d.revisandoAhora.desde).slice(11)}</span>.
                </p>
              </div>
            )}
            {accion === "comparar" ? (
              <>
                <div className="px-bloque__titulo">
                  <h3 className="cl-cuerpo-fuerte">Comparar lado a lado</h3>
                  <Link className="px-enlace-pie cl-fila" href={volver} scroll={false}>
                    <Icono nombre="atras" tam={16} />
                    Volver al detalle
                  </Link>
                </div>
                <VisorComparar
                  tomada={fechaHora(d.imagenes.find((i) => i.codigo === "selfie")?.tomada ?? d.recibido)}
                  puntajes={d.pruebas
                    .filter((x) => x.codigo === "rostro" || x.codigo === "vida")
                    .map((x) => ({ rotulo: x.codigo === "rostro" ? "Coincidencia del rostro" : "Prueba de vida", valor: x.valor ?? 0, umbral: x.umbral ?? 0 }))}
                />
              </>
            ) : (
              <>
                {d.sugerencia && <Sugerencia sugerencia={d.sugerencia} pie="Decide una persona. Esta sugerencia no cambia el estado." />}
                <section className="px-bloque" aria-labelledby="p-docs">
                  <h3 className="cl-cuerpo-fuerte" id="p-docs">
                    Documento y selfie
                  </h3>
                  <div className="cl-documentos">
                    {d.imagenes.map((im) => (
                      <figure key={im.codigo}>
                        <div className="cl-foto cl-foto--4x3">
                          {im.disponible ? (
                            <Icono nombre={im.codigo === "selfie" ? "camara" : "cedula"} tam={32} />
                          ) : (
                            <span className="cl-pie">{im.codigo === "selfie" ? "El proveedor no devolvió la selfie." : "El proveedor no devolvió la imagen."}</span>
                          )}
                          {im.pruebaDeVida !== undefined && (
                            <span className={`cl-etiqueta ${im.pruebaDeVida < UMBRALES_IDENTIDAD.vida ? "cl-etiqueta--alerta" : "cl-etiqueta--neutra"} px-foto-nota`}>
                              Prueba de vida <span className="cl-mono">{im.pruebaDeVida}&nbsp;%</span>
                            </span>
                          )}
                        </div>
                        <figcaption>
                          {im.codigo === "cedula_frente" ? "Cédula · frente" : im.codigo === "cedula_reverso" ? "Cédula · reverso" : im.tomada ? "Selfie en vivo · " : "Selfie en vivo"}
                          {im.codigo === "selfie" && im.tomada && <span className="cl-mono">{fechaHora(im.tomada)}</span>}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                  <div className="px-enlaces-texto">
                    <Link className="px-enlace-pie" href={urlCon(RUTA, p, { accion: "comparar" })} scroll={false}>
                      Ampliar
                    </Link>
                    <Link className="px-enlace-pie" href={urlCon(RUTA, p, { accion: "comparar" })} scroll={false}>
                      Comparar lado a lado
                    </Link>
                    <a className="px-enlace-pie" href="#p-proveedor">
                      Ver la respuesta completa del proveedor
                    </a>
                  </div>
                </section>
                <Pruebas d={d} />
                <section className="px-bloque" aria-labelledby="p-datos">
                  <h3 className="cl-cuerpo-fuerte" id="p-datos">
                    Datos del perfil
                  </h3>
                  <dl className="cl-datos">
                    <div>
                      <dt>Nombre completo</dt>
                      <dd>{d.datos.nombreCompleto}</dd>
                    </div>
                    <div>
                      <dt>Alias</dt>
                      <dd className="cl-dato">{d.datos.alias}</dd>
                    </div>
                    <div>
                      <dt>Documento</dt>
                      {fuenteDeDatos() === "api" ? (
                        // La API no entrega el documento completo (BRECHAS-api.md): solo la terminación.
                        <dd className="cl-mono">{d.datos.documentoTipo} terminada en {d.datos.documentoFinal}</dd>
                      ) : (
                        <VerDocumento accion={verDocumento} id={d.id} final={d.datos.documentoFinal} />
                      )}
                    </div>
                    <div>
                      <dt>Fecha de nacimiento</dt>
                      <dd className="cl-dato">{fecha(`${d.datos.nacimiento}T12:00:00-05:00`)}</dd>
                    </div>
                    <div>
                      <dt>Ciudad</dt>
                      <dd>{d.datos.ciudad}</dd>
                    </div>
                    <div>
                      <dt>Pide ser</dt>
                      <dd>{d.datos.pideSer}</dd>
                    </div>
                    <div>
                      <dt>Celular</dt>
                      <dd>
                        {d.datos.celularVerificado ? (
                          <>
                            Verificado el <span className="cl-mono">{fecha(`${d.datos.celularVerificado}T12:00:00-05:00`)}</span>
                          </>
                        ) : (
                          "Sin verificar"
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>Correo</dt>
                      <dd>
                        {d.datos.correoVerificado ? (
                          <>
                            Verificado el <span className="cl-mono">{fecha(`${d.datos.correoVerificado}T12:00:00-05:00`)}</span>
                          </>
                        ) : (
                          "Sin verificar"
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>Cuenta creada</dt>
                      <dd className="cl-dato">{fecha(`${d.datos.cuentaCreada}T12:00:00-05:00`)}</dd>
                    </div>
                    <div>
                      <dt>Compras</dt>
                      <dd>
                        <span className="cl-mono">{d.datos.compras.boletos}</span> boletos en <span className="cl-mono">{d.datos.compras.rifas}</span> rifas
                      </dd>
                    </div>
                    <div>
                      <dt>Reportes en su contra</dt>
                      <dd className="cl-dato">{d.datos.reportes}</dd>
                    </div>
                  </dl>
                </section>
                <section className="px-bloque" aria-labelledby="p-senales">
                  <h3 className="cl-cuerpo-fuerte" id="p-senales">
                    Señales del caso
                  </h3>
                  <ul className="px-lista-simple">
                    <li>
                      <span>Intento</span>
                      <span className="cl-dato">
                        {d.intento.numero} de {d.intento.maximo}
                      </span>
                    </li>
                    {d.senales.map((s) => (
                      <li key={s.rotulo}>
                        <span>{s.rotulo}</span>
                        <span>
                          <ConMono texto={s.valor} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
                <HistorialG1 eventos={d.historial} hrefBitacora={`/bitacora?usuario=${d.id}`} />
              </>
            )}
          </div>
          {(aprobar || rechazar) && (
            <div className="cl-acciones">
              <div className="px-responsable">
                <span>
                  Responsable: {d.responsable ? NOMBRE_PERSONA[d.responsable] : "sin asignar"} · <ConMono texto={venceTexto(d.vence, ahora)} />
                </span>
                {/* Con la API todavía no hay asignación de responsable (BRECHAS-api.md): no se ofrece. */}
                {fuenteDeDatos() !== "api" && (
                  <Link className="cl-btn cl-btn--texto" href={urlCon(RUTA, p, { accion: "pasar" })} scroll={false}>
                    Pasar a otra persona
                  </Link>
                )}
              </div>
              <div className="cl-acciones__botones">
                {rechazar?.bloqueo ? <Bloqueado texto="Rechazar" id="p-rechazar" /> : <BotonAccion href={urlCon(RUTA, p, { accion: "rechazar" })} texto="Rechazar" variante="secundario" />}
                {aprobar?.bloqueo ? <Bloqueado texto="Aprobar" id="p-aprobar" /> : <BotonAccion href={urlCon(RUTA, p, { accion: "aprobar" })} texto="Aprobar" />}
              </div>
              {aprobar?.bloqueo && <RazonBloqueo bloqueo={aprobar.bloqueo} id="p-aprobar" />}
              {rechazar?.bloqueo && <span hidden id="p-rechazar-razon">{rechazar.bloqueo.texto}</span>}
            </div>
          )}
        </aside>
      ) : (
        <aside className="cl-detalle" aria-label="Detalle">
          <div className="cl-detalle__cuerpo">
            <p className="cl-cuerpo cl-texto-2">Elige un perfil de la cola para ver su detalle.</p>
          </div>
        </aside>
      )}

      {d && (
        <>
          <DialogoRechazarPerfil
            abierto={accion === "rechazar" && !!rechazar && !rechazar.bloqueo}
            hrefCerrar={volver}
            accion={rechazarPerfil}
            id={d.id}
            nombre={d.nombre}
            intento={d.intento.numero}
            maximo={d.intento.maximo}
          />
          <DialogoAccion
            titulo="¿Aprobar este perfil?"
            abierto={accion === "aprobar" && !!aprobar && !aprobar.bloqueo}
            hrefCerrar={volver}
            accion={aprobarPerfil}
            ocultos={{ id: d.id }}
            textoBoton="Aprobar"
          >
            <p className="cl-cuerpo cl-texto-2">
              {d.tipo === "rifador"
                ? `${d.nombre} queda verificado como rifador y puede crear su primera rifa. La insignia de verificado aparece en su perfil.`
                : `${d.nombre} queda verificado como comprador y puede comprar boletos a su nombre.`}
            </p>
            {d.bajoUmbral && (
              <>
                <label className="cl-casilla" style={{ paddingBlock: 4, minHeight: 0 }}>
                  <input type="checkbox" name="revision" required />
                  <span className="cl-casilla__texto">Revisé la cédula y la selfie, y confirmo que son de la misma persona, tomada en vivo.</span>
                </label>
                <div className="cl-campo">
                  <label className="cl-campo__etiqueta" htmlFor="a3-nota-aprobar">
                    Por qué apruebas aunque haya puntajes bajo el umbral (obligatorio, mínimo 20 caracteres)
                  </label>
                  <span className="cl-entrada">
                    <textarea id="a3-nota-aprobar" name="nota" rows={3} required minLength={20} />
                  </span>
                </div>
              </>
            )}
          </DialogoAccion>
          <DialogoPasar
            abierto={accion === "pasar"}
            hrefCerrar={volver}
            pantalla="A3"
            id={d.id}
            que="este perfil"
            personas={decisores}
            {...(d.responsable ? { actual: d.responsable } : {})}
          />
        </>
      )}
    </div>
  );
}
