import Link from "next/link";
import type { Parametros as ParametrosOperacion } from "@/datos/tipos/comun";
import { FilasVenta, NumerosRifa } from "@/locales/operacion/coljuegos";
import { Verificado } from "@clover/ui-web";
import type { CSSProperties } from "react";
import { fuenteDeDatos, obtenerRepositorio } from "@/datos";
import type { ClavePersona, Loteria, Persona, Riesgo } from "@/datos/tipos/comun";
import type { CodigoRegla, DetalleRevision, FilaRevision, PestanaRifas } from "@/datos/tipos/operacion";
import {
  MODO_POR_LOTERIA, MOTIVOS_REABRIR_RIFA, MOTIVOS_RECHAZO_REAPERTURA, MOTIVOS_RECHAZO_RIFA,
} from "@/datos/tipos/operacion";
import {
  aprobarReapertura, aprobarRifa, devolverRifa, pedirReapertura, rechazarReapertura, rechazarRifa,
} from "@/acciones/operacion";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { BloqueDobleAprobacion, ColaVacia, Sugerencia } from "@/locales/bloques";
import { boleto, fecha, fechaHora, NOMBRE_LOTERIA, NOMBRE_MODO, numero, pesos, porcentaje } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { exigirPantalla } from "@/locales/sesion";
import { PERMISOS_POR_ROL } from "@/reglas/permisos";
import {
  ArchivoFila, Bloqueado, BotonAccion, ConMono, Etiq, EtiquetaEstado, EtiquetaRiesgo, HerramientasCola, HistorialG1, NOMBRE_PERSONA,
  PestanasCola, PieCola, RazonBloqueo, Vence, venceTexto,
} from "@/locales/operacion/piezas";
import { DialogoAccion } from "@/locales/operacion/DialogoAccion";
import { DialogoPasar } from "@/locales/operacion/DialogoPasar";
import { DialogoDevolver } from "@/locales/operacion/revision";

export const metadata = { title: "Revisión de rifas" };

const RUTA = "/rifas";

/** Nombres de las reglas; los plazos y porcentajes salen de `repo.parametros()`. */
function nombresRegla(par: ParametrosOperacion): Record<CodigoRegla, string> {
  const t = (clave: string, def: string) => par[clave]?.texto ?? def;
  return {
    tamano: "Tamaño de rifa habilitado por la autoridad",
    premio_minimo: `Premio de al menos el ${t("premio_minimo_pb", "40 %")} del total emitido`,
    maximo_rifas_mes: "Máximo 2 rifas al mes por rifador",
    sorteo_30_dias: `Sorteo a ${t("dias_minimos_sorteo", "30 días desde la solicitud")}`,
    poliza: "Póliza por el valor del premio",
    factura_rifador: "Premio nuevo con factura a nombre del rifador",
    derechos: `Derechos del ${t("derechos_explotacion_pb", "14 %")} pagados por adelantado`,
  };
}

const textoMotivo = (lista: { codigo: string; texto: string }[], codigo: string) => lista.find((m) => m.codigo === codigo)?.texto ?? codigo;
const pct = (v: number) => porcentaje(v, 1);

function FilaCola({ f, elegida, href, rechazadas, ahora }: { f: FilaRevision; elegida: boolean; href: string; rechazadas: boolean; ahora: string }) {
  return (
    <tr className="px-fila-tabla" aria-selected={elegida}>
      <td>
        <Link className="px-fila-enlace" href={href} scroll={false}>
          <span className="cl-tabla__principal px-una-linea" style={{ maxWidth: rechazadas ? 216 : 300 }} title={f.nombre}>
            {f.nombre}
          </span>
        </Link>
        <span className="cl-tabla__sub">
          <span className="cl-mono">{f.id}</span> · {f.rifador}
        </span>
      </td>
      {rechazadas ? (
        <>
          <td>
            <span className="px-una-linea" style={{ maxWidth: 276 }}>
              {f.rechazo ? textoMotivo(MOTIVOS_RECHAZO_RIFA, f.rechazo.motivo.codigo) : "—"}
            </span>
            {f.rechazo && (
              <span className="cl-tabla__sub">
                {NOMBRE_PERSONA[f.rechazo.quien]} · <span className="cl-mono">{fechaHora(f.rechazo.cuando)}</span>
              </span>
            )}
          </td>
          <td>
            {f.reapertura && !f.reapertura.segunda && !f.reapertura.rechazo ? (
              <Etiq texto="Reapertura 1 de 2" tono="pendiente" />
            ) : (
              <EtiquetaEstado estado="rechazada" />
            )}
          </td>
        </>
      ) : (
        <>
          <td>
            <EtiquetaRiesgo riesgo={f.riesgo} largo />
          </td>
          <td className="cl-tabla__num">
            <span className="cl-tabla__dato">{pesos(f.premio)}</span>
            <span className="cl-tabla__sub cl-mono">{pct(f.porcentajePremio)} del total</span>
          </td>
          <td className="cl-tabla__num">
            <Vence vence={f.vence} ahora={ahora} />
          </td>
        </>
      )}
    </tr>
  );
}

function Chequeo({ d, nombres }: { d: DetalleRevision; nombres: Record<CodigoRegla, string> }) {
  const reglas = d.chequeo.filter((c) => c.tipo === "regla");
  return (
    <section className="px-bloque" aria-labelledby="r-chequeo">
      <div className="px-bloque__titulo">
        <h3 className="cl-cuerpo-fuerte" id="r-chequeo">
          Chequeo de reglas
        </h3>
        <span className="cl-dato">
          {reglas.filter((c) => c.cumple).length} de {reglas.length} cumplen
        </span>
      </div>
      <p className="cl-pie cl-texto-2">Lo calcula el sistema con los datos de la rifa. No es una sugerencia: es la regla.</p>
      <ul className="px-chequeos">
        {d.chequeo.map((c) => (
          <li key={c.codigo} className={`px-chequeo${c.cumple ? "" : " is-falla"}`}>
            <Icono nombre={c.cumple ? "check" : c.tipo === "riesgo" ? "alerta" : "error-circulo"} className={c.cumple ? "is-cumple" : undefined} />
            <div className="px-chequeo__texto">
              <span>{nombres[c.codigo]}</span>
              <small className={/\d/.test(c.dato) && !c.dato.startsWith("Factura") ? "cl-mono" : undefined}>{c.dato}</small>
            </div>
            <span className="cl-pie" style={c.cumple ? undefined : { fontWeight: 600 }}>
              {c.cumple ? "Cumple" : c.tipo === "riesgo" ? "Punto de riesgo" : "No cumple"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DetallePorRevisar({ d, parametros }: { d: DetalleRevision; parametros: ParametrosOperacion }) {
  const r = d.rifa;
  const factura = d.propiedad;
  return (
    <>
      {d.sugerencia && <Sugerencia sugerencia={d.sugerencia} pie="Decide una persona. Esta sugerencia no cambia el estado." />}
      <Chequeo d={d} nombres={nombresRegla(parametros)} />
      <section className="px-bloque" aria-labelledby="r-rifa">
        <h3 className="cl-cuerpo-fuerte" id="r-rifa">
          Rifa
        </h3>
        <dl className="cl-datos">
          <div>
            <dt>Boletos</dt>
            <dd className="cl-dato">
              {numero(r.boletos)} (del {boleto(0, r.boletos)} al {boleto(r.boletos - 1, r.boletos)})
            </dd>
          </div>
          <div>
            <dt>Valor del boleto</dt>
            <dd className="cl-dato">{pesos(r.precio)}</dd>
          </div>
          <div>
            <dt>Total emitido</dt>
            <dd className="cl-dato">{pesos(r.total)}</dd>
          </div>
          <div>
            <dt>Premio declarado</dt>
            <dd className="cl-dato">
              {pesos(r.premio)} ({pct(r.porcentaje)})
            </dd>
          </div>
          <div>
            <dt>Lotería</dt>
            <dd>{NOMBRE_LOTERIA[r.loteria]}</dd>
          </div>
          <div>
            <dt>Fecha del sorteo</dt>
            <dd className="cl-dato">{fechaHora(r.sorteo)}</dd>
          </div>
          <div>
            <dt>Gana</dt>
            <dd>
              {r.tamano.regla}
              {r.tamano.porValidar && <span className="cl-tabla__sub">Tamaño por validar con la autoridad</span>}
            </dd>
          </div>
          <div>
            <dt>Creada</dt>
            <dd className="cl-dato">{fechaHora(r.creada)}</dd>
          </div>
          {r.venta && <FilasVenta venta={r.venta} parametros={parametros} />}
        </dl>
      </section>
      <NumerosRifa total={r.boletos} />
      <section className="px-bloque" aria-labelledby="r-premio">
        <h3 className="cl-cuerpo-fuerte" id="r-premio">
          Premio
        </h3>
        <div className="cl-documentos">
          {d.premioDetalle.fotos.map((f) => (
            <figure key={f}>
              <div className="cl-foto cl-foto--4x3">
                <Icono nombre="premio" />
              </div>
              <figcaption>{f}</figcaption>
            </figure>
          ))}
        </div>
        <p className="cl-cuerpo">{d.premioDetalle.descripcion}</p>
        <dl className="cl-datos">
          <div>
            <dt>Categoría</dt>
            <dd>{d.premioDetalle.categoria}</dd>
          </div>
          <div>
            <dt>Estado declarado</dt>
            <dd>{d.premioDetalle.estadoDeclarado}</dd>
          </div>
          {d.premioDetalle.precioReferencia && (
            <div>
              <dt>Precio de referencia</dt>
              <dd className="cl-dato">{pesos(d.premioDetalle.precioReferencia.valor)}</dd>
            </div>
          )}
        </dl>
        {d.premioDetalle.precioReferencia && (
          <p className="cl-pie cl-texto-2">
            <ConMono texto={d.premioDetalle.precioReferencia.nota} />
          </p>
        )}
      </section>
      <section className="px-bloque" aria-labelledby="r-propiedad">
        <h3 className="cl-cuerpo-fuerte" id="r-propiedad">
          Propiedad
        </h3>
        <div className="px-archivos">
          <ArchivoFila archivo={factura.archivo} icono="factura" />
        </div>
        <dl className="cl-datos">
          <div>
            <dt>Número</dt>
            <dd className="cl-dato">{factura.numero}</dd>
          </div>
          <div>
            <dt>Fecha</dt>
            <dd className="cl-dato">{fecha(`${factura.fecha}T12:00:00-05:00`)}</dd>
          </div>
          <div style={{ gridColumn: "1 / -1" }}>
            <dt>Emisor</dt>
            <dd>{factura.emisor}</dd>
          </div>
          <div style={{ gridColumn: "1 / -1" }}>
            <dt>A nombre de</dt>
            {factura.aNombreDelRifador ? (
              <dd>{factura.aNombreDe}</dd>
            ) : (
              <dd className="cl-fila" style={{ fontWeight: 600, alignItems: "flex-start" }}>
                <Icono nombre="alerta" />
                <span>
                  {factura.aNombreDe}
                  {factura.nit && (
                    <>
                      {" "}
                      · NIT <span className="cl-mono">{factura.nit}</span>
                    </>
                  )}
                  <span className="cl-oculto"> (no es el rifador)</span>
                </span>
              </dd>
            )}
          </div>
          <div>
            <dt>Valor</dt>
            <dd className="cl-dato">{pesos(factura.valor)}</dd>
          </div>
          <div>
            <dt>Serial</dt>
            <dd className="cl-dato">{factura.serial}</dd>
          </div>
          <div style={{ gridColumn: "1 / -1" }}>
            <dt>Serial en la foto 2</dt>
            <dd>{factura.serialEnFoto ? "Coincide" : "No coincide"}</dd>
          </div>
        </dl>
      </section>
      <section className="px-bloque" aria-labelledby="r-poliza">
        <h3 className="cl-cuerpo-fuerte" id="r-poliza">
          Póliza
        </h3>
        <div className="px-archivos">
          <ArchivoFila archivo={d.poliza.archivo} icono="poliza" />
        </div>
        <dl className="cl-datos">
          <div>
            <dt>Número</dt>
            <dd className="cl-dato">{d.poliza.numero}</dd>
          </div>
          <div>
            <dt>Tomador</dt>
            <dd>{d.poliza.tomador}</dd>
          </div>
          <div>
            <dt>Valor asegurado</dt>
            <dd className="cl-dato">{pesos(d.poliza.valorAsegurado)}</dd>
          </div>
          <div>
            <dt>Vigencia</dt>
            <dd className="cl-dato">
              {fecha(`${d.poliza.vigenciaDesde}T12:00:00-05:00`)} a {fecha(`${d.poliza.vigenciaHasta}T12:00:00-05:00`)}
            </dd>
          </div>
          <div style={{ gridColumn: "1 / -1" }}>
            <dt>Beneficiarios</dt>
            <dd>
              Compradores de la <span className="cl-mono">{d.id}</span>
            </dd>
          </div>
        </dl>
      </section>
      <section className="px-bloque" aria-labelledby="r-pagos">
        <h3 className="cl-cuerpo-fuerte" id="r-pagos">
          Pagos previos
        </h3>
        {d.pagos.map((p) => (
          <div className="cl-archivo" key={p.movimiento}>
            <span className="cl-icono-caja">
              <Icono nombre="derechos-pagados" />
            </span>
            <span className="px-archivo__texto">
              <span className="cl-cuerpo-fuerte">{p.concepto}</span>
              <span className="cl-pie cl-mono cl-texto-2">
                {p.movimiento} · {fechaHora(p.cuando)}
              </span>
            </span>
            <span className="px-vence">
              <span className="cl-dato">{pesos(p.valor)}</span>
              {p.estado === "conciliado" ? (
                <span className="cl-etiqueta cl-etiqueta--exito" style={{ marginTop: 4 }}>
                  <Icono nombre="check" />
                  Conciliado
                </span>
              ) : (
                <span className="cl-etiqueta cl-etiqueta--pendiente" style={{ marginTop: 4 }}>
                  {p.estado === "por_verificar" ? "Por verificar" : "Pago incompleto"}
                </span>
              )}
            </span>
          </div>
        ))}
      </section>
      <section className="px-bloque" aria-labelledby="r-rifador">
        <h3 className="cl-cuerpo-fuerte" id="r-rifador">
          Rifador
        </h3>
        <div className="cl-fila" style={{ gap: 12 }}>
          <span className="cl-avatar" aria-hidden="true">
            {d.rifadorDetalle.nombre
              .split(" ")
              .filter((x) => /^[A-ZÁÉÍÓÚÑ]/.test(x) && x !== "S.A.S.")
              .slice(0, 2)
              .map((x) => x[0])
              .join("")}
          </span>
          <div>
            <p className="cl-cuerpo-fuerte px-nombre-insignia">
              {d.rifadorDetalle.nombre}
              {d.rifadorDetalle.verificado && <Verificado soloIcono etiqueta="Rifador verificado" />}
            </p>
            <p className="cl-pie cl-texto-2">
              <span className="cl-mono">{d.rifadorDetalle.id}</span> · {d.rifadorDetalle.tipoPersona} · {d.rifadorDetalle.ciudad}
            </p>
          </div>
        </div>
        <dl className="cl-datos">
          {d.rifadorDetalle.verificado && (
            <div>
              <dt>Verificado</dt>
              <dd className="cl-dato">{fecha(`${d.rifadorDetalle.verificado}T12:00:00-05:00`)}</dd>
            </div>
          )}
          <div>
            <dt>Rifas realizadas</dt>
            <dd className="cl-dato">{d.rifadorDetalle.rifasRealizadas}</dd>
          </div>
          <div>
            <dt>Rifas en {new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "America/Bogota" }).format(new Date(r.creada))}</dt>
            <dd className="cl-dato">{d.rifadorDetalle.rifasEnElMes}</dd>
          </div>
          <div>
            <dt>Sanciones</dt>
            <dd>{d.rifadorDetalle.sanciones}</dd>
          </div>
        </dl>
      </section>
      {d.devolucion && (
        <section className="px-bloque" aria-labelledby="r-devolucion">
          <h3 className="cl-cuerpo-fuerte" id="r-devolucion">
            Devolución
          </h3>
          <p className="px-meta">
            {NOMBRE_PERSONA[d.devolucion.quien]} · {fechaHora(d.devolucion.cuando)}
          </p>
          <p className="cl-cuerpo">{d.devolucion.mensaje}</p>
        </section>
      )}
    </>
  );
}

function DetalleRechazada({ d, equipo }: { d: DetalleRevision; equipo: Persona[] }) {
  const re = d.reapertura;
  const enCurso = re && !re.segunda && !re.rechazo;
  const r = d.rechazo;
  return (
    <>
      {re && (
        <section className="px-bloque" aria-labelledby="r-doble">
          <h3 className="cl-cuerpo-fuerte" id="r-doble">
            Reabrir la rifa · doble aprobación
          </h3>
          <BloqueDobleAprobacion doble={re} equipo={equipo} />
          {enCurso && (
            <p className="cl-pie cl-texto-2">
              La segunda la da alguien de Operaciones, Cumplimiento o Superadministrador que no sea {NOMBRE_PERSONA[re.primera.quien]}
              {r ? ` ni ${NOMBRE_PERSONA[r.quien]} (rechazó la rifa)` : ""}.
            </p>
          )}
        </section>
      )}
      <section className="px-bloque" aria-label="Motivo">
        <dl className="cl-datos cl-datos--una">
          {re && (
            <>
              <div>
                <dt>Motivo de la reapertura</dt>
                <dd className="px-fuerte">{textoMotivo(MOTIVOS_REABRIR_RIFA, re.motivo.codigo)}</dd>
              </div>
              <div>
                <dt>Explicación de {NOMBRE_PERSONA[re.primera.quien]}</dt>
                <dd>
                  <ConMono texto={re.motivo.detalle} />
                </dd>
              </div>
            </>
          )}
          {r && (
            <div>
              <dt>Rechazo original</dt>
              <dd>
                <ConMono
                  texto={`${textoMotivo(MOTIVOS_RECHAZO_RIFA, r.motivo.codigo)}: ${r.motivo.detalle.charAt(0).toLowerCase()}${r.motivo.detalle.slice(1)}`}
                />
              </dd>
            </div>
          )}
        </dl>
        {d.apelacion && (
          <div className="px-archivos">
            <ArchivoFila archivo={{ ...d.apelacion.archivo, nota: fechaHora(d.apelacion.cuando) }} />
          </div>
        )}
      </section>
      {enCurso && (
        <div className="cl-aviso" role="note">
          <Icono nombre="info" />
          <p>
            Si se aprueba, la rifa vuelve a En revisión con un plazo nuevo de 72 horas y la revisa alguien que no la rechazó.
            {d.derechosPagados ? (
              <>
                {" "}
                La devolución de los derechos (<span className="cl-mono">{pesos(d.derechosPagados)}</span>) queda en pausa mientras se decide.
              </>
            ) : null}
          </p>
        </div>
      )}
    </>
  );
}

/**
 * A4 · Revisión de rifas. Estados: ?id=RF-00170 · ?accion=devolver (A04-1) · ?pestana=rechazadas&id=RF-00160 (A04-2) ·
 * ?id=RF-00177&accion=aprobar · ?accion=rechazar · ?accion=reabrir · ?accion=segunda · ?accion=rechazar-reapertura · ?accion=pasar.
 */
export default async function Rifas({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A4", "rifas.ver");
  const repo = obtenerRepositorio();
  const parametros = await repo.parametros();
  const pestana = (param(p, "pestana") ?? "por_revisar") as PestanaRifas;
  const cola = await repo.colaRevision(token, {
    pestana,
    ...(param(p, "q") ? { busqueda: param(p, "q") } : {}),
    ...(param(p, "riesgo") ? { riesgo: param(p, "riesgo") as Riesgo } : {}),
    ...(param(p, "loteria") ? { loteria: param(p, "loteria") as Loteria } : {}),
    ...(param(p, "regla") ? { regla: param(p, "regla") as CodigoRegla } : {}),
    ...(param(p, "responsable") ? { responsable: param(p, "responsable") as ClavePersona } : {}),
    pagina: Number(param(p, "pagina") ?? 1),
  });
  const id = param(p, "id") ?? cola.elementos[0]?.id;
  const d = id ? await repo.detalleRevision(token, id as `RF-${string}`) : null;
  const accion = param(p, "accion");
  const volver = urlCon(RUTA, p, { accion: undefined });
  const ahora = sesion.ahora;
  const r = cola.resumen;
  const equipo = await repo.equipo();
  const decisores = equipo.filter((x) => PERMISOS_POR_ROL[x.rol].includes("rifas.decidir")).map((x) => x.clave);
  const ofrece = (a: string) => d?.acciones.find((x) => x.accion === a);
  const aprobar = ofrece("aprobar");
  const devolver = ofrece("devolver");
  const rechazar = ofrece("rechazar");
  const pedirRe = ofrece("pedir_reapertura");
  const segunda = ofrece("aprobar_reapertura");
  const rechazarRe = ofrece("rechazar_reapertura");
  const rechazadas = pestana === "rechazadas";
  const modo = d ? (sesion.entorno === "ensayo" ? "simulado" : MODO_POR_LOTERIA[d.loteria]) : "simulado";
  const primerNombre = d ? (d.rifador.includes("S.A.S.") ? d.rifador : (d.rifador.split(" ")[0] ?? d.rifador)) : "";

  return (
    <div className="cl-panel-area" style={{ "--cl-detalle-ancho": "432px" } as CSSProperties}>
      <section className="cl-panel-cola" aria-label="Cola de rifas por revisar">
        <div className="cl-panel-cabecera">
          <div className="px-titulo-cola">
            <span className="cl-rotulo">Cola</span>
            <h1 className="cl-h2">Revisión de rifas</h1>
            <span className="cl-dato cl-texto-2">
              {r.porRevisar} por revisar · {r.riesgoAlto} con riesgo alto · {r.vencenHoy} vencen hoy · plazo de {r.plazoHoras} horas
            </span>
          </div>
        </div>
        <PestanasCola
          etiqueta="Estado de las rifas"
          ruta={RUTA}
          parametros={p}
          actual={pestana}
          pestanas={[
            { codigo: "por_revisar", texto: "Por revisar", conteo: cola.pestanas.por_revisar },
            { codigo: "devueltas", texto: "Devueltas", conteo: cola.pestanas.devueltas },
            { codigo: "aprobadas", texto: "Aprobadas" },
            { codigo: "rechazadas", texto: "Rechazadas", ...(rechazadas ? { conteo: cola.pestanas.rechazadas } : {}) },
          ]}
        />
        <HerramientasCola
          ruta={RUTA}
          parametros={p}
          textoBuscar="Buscar por rifa, Id o rifador"
          etiquetaBuscar="Buscar por rifa, Id o rifador"
          filtros={[
            { nombre: "riesgo", etiqueta: "Riesgo", opciones: [{ valor: "", texto: "Todos" }, { valor: "alto", texto: "Alto" }, { valor: "medio", texto: "Medio" }, { valor: "bajo", texto: "Bajo" }] },
            {
              nombre: "loteria",
              etiqueta: "Lotería",
              opciones: [{ valor: "", texto: "Todas" }, ...(["medellin", "manizales", "bogota", "boyaca"] as const).map((l) => ({ valor: l, texto: NOMBRE_LOTERIA[l].replace("Lotería de ", "") }))],
            },
            {
              nombre: "regla",
              etiqueta: "Regla que no cumple",
              opciones: [{ valor: "", texto: "Cualquiera" }, ...Object.entries(nombresRegla(parametros)).filter(([k]) => k !== "tamano").map(([k, v]) => ({ valor: k, texto: v }))],
            },
            { nombre: "responsable", etiqueta: "Responsable", opciones: [{ valor: "", texto: "Cualquiera" }, ...decisores.map((c) => ({ valor: c, texto: NOMBRE_PERSONA[c] }))] },
          ]}
        />
        {cola.elementos.length === 0 ? (
          <ColaVacia titulo={pestana === "por_revisar" ? "No hay rifas por revisar." : "No hay rifas en esta pestaña."} />
        ) : (
          <div className="cl-tabla-envoltura">
            <table className="cl-tabla px-tabla">
              <caption className="cl-oculto">Rifas, de la más riesgosa a la menos</caption>
              <thead>
                {rechazadas ? (
                  <tr>
                    <th scope="col">Rifa</th>
                    <th scope="col">Motivo del rechazo</th>
                    <th scope="col">Estado</th>
                  </tr>
                ) : (
                  <tr>
                    <th scope="col">Rifa</th>
                    <th scope="col">Riesgo</th>
                    <th scope="col" className="cl-tabla__num">
                      Valor
                    </th>
                    <th scope="col" className="cl-tabla__num">
                      Vence
                    </th>
                  </tr>
                )}
              </thead>
              <tbody>
                {cola.elementos.map((f) => (
                  <FilaCola key={f.id} f={f} elegida={f.id === id} href={urlCon(RUTA, p, { id: f.id, accion: undefined })} rechazadas={rechazadas} ahora={ahora} />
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
              {d.estado === "rechazada" ? (
                <>
                  <EtiquetaEstado estado="rechazada" />
                  {d.reapertura && !d.reapertura.segunda && !d.reapertura.rechazo && <Etiq texto="Reapertura 1 de 2" tono="pendiente" />}
                </>
              ) : (
                <>
                  <EtiquetaEstado estado={d.estado === "por_revisar" ? "en_revision" : d.estado === "devuelta" ? "devuelta" : "aprobada"} />
                  <EtiquetaRiesgo riesgo={d.riesgo} largo />
                </>
              )}
            </div>
            <h2 className="cl-h3">{d.nombre}</h2>
            <p className="px-meta">
              {d.id} · {d.rifador}
              <br />
              {d.estado === "rechazada" && d.rechazo
                ? `Rechazada ${fechaHora(d.rechazo.cuando)} por ${NOMBRE_PERSONA[d.rechazo.quien]}`
                : `Recibido ${fechaHora(d.recibido)} · ${venceTexto(d.vence, ahora)}`}
            </p>
          </div>
          <div className="cl-detalle__cuerpo">
            {d.estado === "rechazada" ? <DetalleRechazada d={d} equipo={equipo} /> : <DetallePorRevisar d={d} parametros={parametros} />}
            <HistorialG1 eventos={d.historial} hrefBitacora={`/bitacora?rifa=${d.id}`} />
          </div>
          {(aprobar || devolver || rechazar) && (
            <div className="cl-acciones">
              <div className="px-responsable">
                <span>Responsable: {d.responsable ? NOMBRE_PERSONA[d.responsable] : "sin asignar"}</span>
                {/* Con la API todavía no hay asignación de responsable (BRECHAS-api.md): no se ofrece. */}
                {fuenteDeDatos() !== "api" && (
                  <Link className="cl-btn cl-btn--texto" href={urlCon(RUTA, p, { accion: "pasar" })} scroll={false}>
                    Pasar a otra persona
                  </Link>
                )}
              </div>
              <div className="cl-acciones__botones">
                {rechazar?.bloqueo ? (
                  <Bloqueado texto="Rechazar" id="r-rechazar" />
                ) : (
                  <BotonAccion href={urlCon(RUTA, p, { accion: "rechazar" })} texto="Rechazar" variante="secundario" />
                )}
                {devolver?.bloqueo ? (
                  <Bloqueado texto="Devolver" id="r-devolver" />
                ) : (
                  <BotonAccion href={urlCon(RUTA, p, { accion: "devolver" })} texto="Devolver" variante="secundario" />
                )}
                {aprobar?.bloqueo ? <Bloqueado texto="Aprobar" id="r-aprobar" /> : <BotonAccion href={urlCon(RUTA, p, { accion: "aprobar" })} texto="Aprobar" />}
              </div>
              {aprobar?.bloqueo && <RazonBloqueo bloqueo={aprobar.bloqueo} id="r-aprobar" />}
              {rechazar?.bloqueo && <span hidden id="r-rechazar-razon">{rechazar.bloqueo.texto}</span>}
              {devolver?.bloqueo && <span hidden id="r-devolver-razon">{devolver.bloqueo.texto}</span>}
            </div>
          )}
          {(segunda || rechazarRe) && (
            <div className="cl-acciones">
              {segunda?.bloqueo ? (
                <RazonBloqueo bloqueo={segunda.bloqueo} id="r-segunda" />
              ) : (
                <p className="px-responsable">Puedes dar la segunda aprobación: no rechazaste esta rifa ni diste la primera.</p>
              )}
              <div className="px-acciones-fila">
                {rechazarRe?.bloqueo ? (
                  <Bloqueado texto="Rechazar" id="r-segunda" />
                ) : (
                  <BotonAccion href={urlCon(RUTA, p, { accion: "rechazar-reapertura" })} texto="Rechazar" variante="secundario" />
                )}
                {segunda?.bloqueo ? (
                  <Bloqueado texto="Dar la segunda aprobación" id="r-segunda" />
                ) : (
                  <BotonAccion href={urlCon(RUTA, p, { accion: "segunda" })} texto="Dar la segunda aprobación" />
                )}
              </div>
              <p className="px-razon">
                <Icono nombre="info" tam={16} />
                <span>Las dos opciones piden motivo y tu nota. Quedan en la bitácora.</span>
              </p>
            </div>
          )}
          {pedirRe && (
            <div className="cl-acciones">
              {pedirRe.bloqueo ? (
                <>
                  <Bloqueado texto="Reabrir la rifa" id="r-reabrir" ancho />
                  <RazonBloqueo bloqueo={pedirRe.bloqueo} id="r-reabrir" />
                </>
              ) : (
                <>
                  <BotonAccion href={urlCon(RUTA, p, { accion: "reabrir" })} texto="Reabrir la rifa" variante="secundario" bloque />
                  <p className="px-razon">
                    <Icono nombre="info" tam={16} />
                    <span>Reabrir pide doble aprobación: tu pedido es la aprobación 1 de 2.</span>
                  </p>
                </>
              )}
            </div>
          )}
        </aside>
      ) : (
        <aside className="cl-detalle" aria-label="Detalle">
          <div className="cl-detalle__cuerpo">
            <p className="cl-cuerpo cl-texto-2">Elige una rifa de la cola para ver su detalle.</p>
          </div>
        </aside>
      )}

      {d && (
        <>
          <DialogoDevolver
            abierto={accion === "devolver" && !!devolver && !devolver.bloqueo}
            hrefCerrar={volver}
            accion={devolverRifa}
            id={d.id}
            rifador={d.rifador}
            texto={`La rifa pasa a Devuelta. ${primerNombre} recibe lo que debe corregir y puede enviarla de nuevo. Mientras tanto no sale a la venta.${
              d.derechosPagados ? ` Los derechos pagados (${pesos(d.derechosPagados)}) siguen guardados para esta rifa.` : ""
            }`}
            delChequeo={d.motivosDelChequeo}
            {...(d.redaccionSugerida ? { redaccion: d.redaccionSugerida } : {})}
          />
          <DialogoAccion
            titulo="¿Rechazar esta rifa?"
            abierto={accion === "rechazar" && !!rechazar && !rechazar.bloqueo}
            hrefCerrar={volver}
            accion={rechazarRifa}
            ocultos={{ id: d.id }}
            textoBoton="Rechazar"
            motivo={{ opciones: MOTIVOS_RECHAZO_RIFA, etiquetaLista: "Motivo (obligatorio)", etiquetaDetalle: "Explícalo (obligatorio; el rifador lo ve)" }}
          >
            <p className="cl-cuerpo cl-texto-2">
              La rifa queda Rechazada y no puede volver a enviarse. Si pagó derechos, se abre una devolución en Finanzas, que pide doble aprobación. Reabrirla
              después también pide doble aprobación.
            </p>
          </DialogoAccion>
          <DialogoAccion
            titulo="¿Aprobar esta rifa?"
            abierto={accion === "aprobar" && !!aprobar && !aprobar.bloqueo}
            hrefCerrar={volver}
            accion={aprobarRifa}
            ocultos={{ id: d.id }}
            textoBoton="Aprobar"
          >
            <p className="cl-cuerpo cl-texto-2">
              La <span className="cl-mono">{d.id}</span> pasa a Aprobada y entra a Autorizaciones para radicarla (modo {NOMBRE_MODO[modo]},{" "}
              {NOMBRE_LOTERIA[d.loteria]}). Desde ahora no podrás capturar ni confirmar su sorteo.
            </p>
            {d.chequeo.some((c) => c.tipo === "riesgo" && !c.cumple) && (
              <p className="px-razon">
                <Icono nombre="alerta" tam={16} />
                <span>El tamaño de esta rifa está por validar con la autoridad: puede volver con observaciones.</span>
              </p>
            )}
          </DialogoAccion>
          <DialogoAccion
            titulo="¿Pedir que se reabra esta rifa?"
            abierto={accion === "reabrir" && !!pedirRe && !pedirRe.bloqueo}
            hrefCerrar={volver}
            accion={pedirReapertura}
            ocultos={{ id: d.id }}
            textoBoton="Pedir la reapertura"
            motivo={{ opciones: MOTIVOS_REABRIR_RIFA, etiquetaLista: "Motivo (obligatorio)", etiquetaDetalle: "Explícalo (obligatorio)" }}
          >
            <p className="cl-cuerpo cl-texto-2">Tu pedido es la aprobación 1 de 2. La segunda la da otra persona que no haya rechazado la rifa.</p>
          </DialogoAccion>
          <DialogoAccion
            titulo="¿Dar la segunda aprobación?"
            abierto={accion === "segunda" && !!segunda && !segunda.bloqueo}
            hrefCerrar={volver}
            accion={aprobarReapertura}
            ocultos={{ id: d.id }}
            textoBoton="Reabrir la rifa"
          >
            <p className="cl-cuerpo cl-texto-2">
              La <span className="cl-mono">{d.id}</span> vuelve a En revisión con un plazo nuevo de 72 horas y la revisa alguien que no la rechazó.
            </p>
            {d.reapertura && (
              <dl className="cl-datos cl-datos--una">
                <div>
                  <dt>Motivo de la reapertura</dt>
                  <dd>{textoMotivo(MOTIVOS_REABRIR_RIFA, d.reapertura.motivo.codigo)}</dd>
                </div>
              </dl>
            )}
            <div className="cl-campo">
              <label className="cl-campo__etiqueta" htmlFor="a4-nota">
                Tu nota (obligatoria)
              </label>
              <span className="cl-entrada">
                <textarea id="a4-nota" name="motivo_detalle" rows={3} required minLength={10} />
              </span>
            </div>
          </DialogoAccion>
          <DialogoAccion
            titulo="¿Rechazar la reapertura?"
            abierto={accion === "rechazar-reapertura" && !!rechazarRe && !rechazarRe.bloqueo}
            hrefCerrar={volver}
            accion={rechazarReapertura}
            ocultos={{ id: d.id }}
            textoBoton="Rechazar la reapertura"
            motivo={{ opciones: MOTIVOS_RECHAZO_REAPERTURA, etiquetaLista: "Motivo (obligatorio)", etiquetaDetalle: "Tu nota (obligatoria)" }}
          >
            <p className="cl-cuerpo cl-texto-2">La rifa sigue Rechazada. Quien pidió la reapertura recibe tu motivo.</p>
          </DialogoAccion>
          <DialogoPasar
            abierto={accion === "pasar"}
            hrefCerrar={volver}
            pantalla="A4"
            id={d.id}
            que="esta rifa"
            personas={decisores}
            {...(d.responsable ? { actual: d.responsable } : {})}
          />
        </>
      )}
    </div>
  );
}
