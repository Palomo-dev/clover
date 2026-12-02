import Link from "next/link";
import { obtenerRepositorio } from "@/datos";
import type { Persona, Rol } from "@/datos/tipos/comun";
import type {
  Ajuste, Bloqueo, CambioConfiguracion, Configuracion, DiaSemana, ObjetoCambio, ValorCambio, ValorMatriz,
} from "@/datos/tipos/dinero";
import { MOTIVOS_DINERO } from "@/datos/tipos/dinero";
import { aprobarCambioConfiguracion, guardarConfiguracion, rechazarCambioConfiguracion, suspenderVentas } from "@/acciones/dinero";
import { tienePermiso } from "@/reglas/permisos";
import type { Parametros } from "@/locales/cola";
import { Razon } from "@/locales/bloques";
import { Icono } from "@/locales/Icono";
import { fechaHora, NOMBRE_LOTERIA, numero, pesos, porcentaje } from "@/locales/formato";
import { exigirPantalla } from "@/locales/sesion";
import { DialogoDinero } from "@/locales/dinero/DialogoDinero";
import { nombrePersona } from "@/locales/dinero/piezas";
import { CambiarRol, CampoAjuste, IndiceAncla, InterruptorUrl } from "@/locales/dinero/control/ConfiguracionCliente";
import { DialogoProponer } from "@/locales/dinero/control/DialogoProponer";
import { ConDatos } from "@/locales/dinero/control/piezas";

import { SeccionVentas, textoMotivoConfiguracion } from "@/locales/dinero/control/ventas";
import {
  aDia, aIso, cambiosSinGuardar, codificarObjeto, leerObjeto, parametrosSinGuardar, primeroDelMesSiguiente, resumenCambio, textoCambio,
  uno, urlLista, type CambioSinGuardar,
} from "@/locales/dinero/control/filtros";

export const metadata = { title: "Configuración" };

const RUTA = "/configuracion";
const DIA: Record<DiaSemana, string> = {
  lunes: "Lunes", martes: "Martes", miercoles: "Miércoles", jueves: "Jueves", viernes: "Viernes", sabado: "Sábado", domingo: "Domingo",
};
const SECCIONES = [
  { id: "loterias", texto: "Loterías" },
  { id: "porcentajes", texto: "Porcentajes y límites" },
  { id: "tamanos", texto: "Tamaños de rifa" },
  { id: "categorias", texto: "Categorías de premio" },
  { id: "roles", texto: "Roles y permisos" },
];
const ROTULO_DOBLE = "Cambiar pide doble aprobación y motivo";

// ───────────────────────────── Textos de valores ─────────────────────────────

function textoAjuste(a: Pick<Ajuste, "unidad">, v: number): string {
  if (a.unidad === "porcentaje") return porcentaje(v);
  if (a.unidad === "pesos") return pesos(v);
  if (a.unidad === "dias") return `${numero(v)} días`;
  return numero(v);
}

function textoValor(cfg: Configuracion, o: ObjetoCambio, v: ValorCambio): string {
  if (o.tipo === "ajuste") {
    const a = cfg.ajustes.find((x) => x.clave === o.clave);
    return a && typeof v === "number" ? textoAjuste(a, v) : String(v);
  }
  if (o.tipo === "loteria") {
    if (typeof v === "boolean") return v ? "Habilitada" : "Deshabilitada";
    return o.campo === "dia" ? (DIA[v as DiaSemana] ?? String(v)) : String(v);
  }
  if (o.tipo === "ventas") return v === true ? "Suspendidas" : v === false ? "Activas" : String(v);
  return v === "habilitado" ? "Habilitado" : v === "por_validar" ? "Por validar" : String(v);
}

/** Artículo de cada ajuste: «el costo de pasarela», «la comisión de Clover», «los derechos de explotación». */
const ARTICULO: Record<string, "el" | "la" | "los"> = {
  derechos: "los", premio_minimo: "el", comision: "la", pasarela: "el", rifas_mes: "el", dias_sorteo: "los", plazo_entrega: "el", umbral_desembolso: "el",
};
const enMinuscula = (t: string) => `${t.charAt(0).toLowerCase()}${t.slice(1)}`;

/** «del costo de pasarela», «de la comisión de Clover»; lo demás, «de …». */
function delNombre(c: CambioConfiguracion): string {
  if (c.objeto.tipo === "ventas") return "de las ventas";
  if (c.objeto.tipo !== "ajuste") return `de ${c.nombre}`;
  const a = ARTICULO[c.objeto.clave] ?? "el";
  return `${a === "el" ? "del" : `de ${a}`} ${enMinuscula(c.nombre)}`;
}

/** «El costo de pasarela» para ajustes; el nombre tal cual para lo demás. */
function sujeto(c: CambioConfiguracion): string {
  if (c.objeto.tipo === "ventas") return "Las ventas";
  if (c.objeto.tipo !== "ajuste") return c.nombre;
  const a = ARTICULO[c.objeto.clave] ?? "el";
  return `${a.charAt(0).toUpperCase()}${a.slice(1)} ${enMinuscula(c.nombre)}`;
}

const textoMotivo = textoMotivoConfiguracion;
/** ¿El sujeto va en plural? («Los derechos … pasan», «Las ventas … pasan»). */
const plural = (c: CambioConfiguracion) => c.objeto.tipo === "ventas" || (c.objeto.tipo === "ajuste" && ARTICULO[c.objeto.clave] === "los");

function Dato({ children }: { children: React.ReactNode }) {
  return <span className="cl-dato">{children}</span>;
}

// ───────────────────────────── Cambio pendiente ─────────────────────────────

function CambioPendiente({
  c,
  cfg,
  equipo,
  acciones,
  yo,
  p,
}: {
  c: CambioConfiguracion;
  cfg: Configuracion;
  equipo: Persona[];
  acciones: { aprobar: true | Bloqueo; rechazar: true | Bloqueo } | undefined;
  yo: string;
  p: Parametros;
}) {
  const propuse = c.doble.primera.quien === yo;
  const puedeDecidir = acciones?.aprobar === true;
  const idRazon = `razon-${c.id}`;
  return (
    <section className="px-doble px-g2-pendiente" aria-labelledby={`pendiente-${c.id}`}>
      <div className="px-g2-pendiente__texto">
        <span className="cl-rotulo">Cambio pendiente de segunda aprobación</span>
        <p className="cl-cuerpo-fuerte" id={`pendiente-${c.id}`}>
          {c.nombre}: de <Dato>{textoValor(cfg, c.objeto, c.anterior)}</Dato> a <Dato>{textoValor(cfg, c.objeto, c.nuevo)}</Dato> · Vigente desde{" "}
          <Dato>{aDia(c.vigenteDesde)}</Dato>
        </p>
        <p className="px-g2-nota">
          Motivo: {textoMotivo(c.doble.motivo.codigo)}
          {c.doble.motivo.detalle ? (
            <>
              {" · "}
              <ConDatos texto={c.doble.motivo.detalle} />
            </>
          ) : null}
        </p>
        {c.efecto && (
          <p className="px-g2-ids">
            Un rifador que vende {pesos(c.efecto.vendido)} recibiría {pesos(c.efecto.netoNuevo)} en lugar de {pesos(c.efecto.netoActual)}.
          </p>
        )}
      </div>
      <div className="px-g2-pendiente__pasos">
        <div className="px-doble__paso">
          <Icono nombre="check-circulo" />
          <div>
            Aprobación 1 de 2 · {nombrePersona(c.doble.primera.quien, equipo)}
            <span className="cl-pie cl-mono px-g2-bloque">{fechaHora(c.doble.primera.cuando)}</span>
          </div>
        </div>
        <div className="px-doble__paso is-pendiente">
          <Icono nombre="reloj" />
          <div>Falta la segunda aprobación</div>
        </div>
      </div>
      {puedeDecidir ? (
        <div className="cl-grupo-botones">
          <Link className="cl-btn cl-btn--secundario" href={urlLista(RUTA, p, { accion: "rechazar", id: c.id })} scroll={false}>
            Rechazar cambio
          </Link>
          <Link className="cl-btn" href={urlLista(RUTA, p, { accion: "aprobar", id: c.id })} scroll={false}>
            Aprobar cambio
          </Link>
        </div>
      ) : propuse ? (
        <div className="px-g2-pendiente__bloqueo">
          <div className="cl-grupo-botones">
            <button type="button" className="cl-btn cl-btn--secundario" disabled aria-describedby={idRazon}>
              Rechazar cambio
            </button>
            <button type="button" className="cl-btn" disabled aria-describedby={idRazon}>
              <Icono nombre="candado" />
              Aprobar cambio
            </button>
          </div>
          <Razon id={idRazon}>Lo propusiste tú. Lo aprueba otra persona con permiso.</Razon>
        </div>
      ) : (
        <p className="px-g2-nota">Lo aprueba otra persona con permiso.</p>
      )}
    </section>
  );
}

// ───────────────────────────── Matriz ─────────────────────────────

function CeldaMatriz({ v }: { v: ValorMatriz }) {
  if (v === "si")
    return (
      <span role="img" aria-label="Sí">
        <Icono nombre="check" />
      </span>
    );
  if (v === "proponer") return <span className="cl-etiqueta">Proponer</span>;
  if (v === "ver")
    return (
      <span className="px-g2-ver">
        <Icono nombre="ojo" />
        Ver
      </span>
    );
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="cl-oculto">No</span>
    </>
  );
}

/**
 * A11 · Configuración. Estados: ?accion=aprobar&id=CF-0007 (6.b) · ?accion=rechazar&id=CF-0007 ·
 * ?accion=guardar (6.a, con los cambios sin guardar en la URL: ?cat=deportes:true&rol=jtorres:cumplimiento) ·
 * ?accion=proponer&objeto=ajuste:pasarela&nuevo=3,1&vigente=2027-01-01 (cambio con doble aprobación).
 */
export default async function ConfiguracionPagina({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A11", "configuracion.ver");
  const repo = obtenerRepositorio();
  const r = await repo.configuracion(token);
  if (!r.ok) throw new Error(r.mensaje);
  const cfg = r.valor;
  const equipo = await repo.equipo();
  const yo = sesion.persona.clave;
  const hoy = aIso(sesion.ahora.slice(0, 10)) ?? "2026-12-04";
  const textoRol = (rol: Rol) => cfg.roles.find((x) => x.rol === rol)?.texto ?? rol;

  const puedeGuardar = cfg.acciones.guardar === true;
  const editarTodo = tienePermiso(sesion, "configuracion.editar");
  const proponePorcentajes = cfg.acciones.proponer === true;
  const puedeProponer = (o: ObjetoCambio) =>
    o.tipo === "ventas" ? cfg.acciones.reanudar === true && cfg.ventas.suspendidas && !cfg.ventas.pendiente :
    editarTodo || (proponePorcentajes && o.tipo === "ajuste" && ["derechos", "premio_minimo", "comision", "pasarela"].includes(o.clave));

  const sinGuardar: CambioSinGuardar[] = puedeGuardar ? cambiosSinGuardar(p, cfg.categorias.permitidas, cfg.equipo) : [];
  const conCambios = (lista: CambioSinGuardar[]) => {
    const x = parametrosSinGuardar(lista);
    return urlLista(RUTA, p, { cat: x.cat, rol: x.rol, accion: undefined, id: undefined, objeto: undefined, nuevo: undefined, vigente: undefined });
  };
  const base = conCambios(sinGuardar);
  /** Parámetros de `base` (solo los cambios sin guardar), para sumarle una acción. */
  const pBase: Parametros = parametrosSinGuardar(sinGuardar);
  const conAccion = (cambios: Record<string, string | undefined>) => urlLista(RUTA, pBase, cambios);
  const pendientes = cfg.cambios.filter((c) => c.estado === "pendiente");
  const accion = uno(p, "accion");
  const idCambio = uno(p, "id");
  const cambioElegido = pendientes.find((c) => c.id === idCambio);
  const accionesElegido = cambioElegido ? cfg.acciones.cambios[cambioElegido.id] : undefined;
  const vigentePorOmision = primeroDelMesSiguiente(hoy);
  const casillaAprobar = cambioElegido?.objeto.tipo === "ventas"
    ? "Revisé el motivo de la suspensión."
    : cambioElegido?.comunicado ? "Leí el comunicado de la pasarela." : "Revisé el cambio y su motivo.";

  // Diálogo de proponer (objeto en la URL).
  const objeto = accion === "proponer" ? leerObjeto(uno(p, "objeto")) : undefined;
  const hrefProponer = (o: ObjetoCambio, nuevo?: string) =>
    conAccion({ accion: "proponer", objeto: codificarObjeto(o), ...(nuevo !== undefined ? { nuevo } : {}) });

  const resumen = [
    `Vigente desde ${aDia(cfg.vigenteDesde)}`,
    pendientes.length ? `${pendientes.length} ${pendientes.length === 1 ? "cambio pendiente" : "cambios pendientes"} de segunda aprobación` : "",
    sinGuardar.length ? `${sinGuardar.length} ${sinGuardar.length === 1 ? "cambio sin guardar" : "cambios sin guardar"}` : "",
  ].filter(Boolean).join(" · ");

  const descrDoble = "rotulo-doble";

  return (
    <div className="px-g2-pagina">
      <div className="cl-panel-cabecera px-g2-cabecera px-g2-cabecera--fila">
        <h1 className="cl-h2">Configuración</h1>
        <p className="px-g2-resumen">{resumen}</p>
      </div>
      <div className="px-g2-desplaza">
        <SeccionVentas
          ventas={cfg.ventas}
          {...(cfg.acciones.suspender ? { suspender: cfg.acciones.suspender } : {})}
          {...(cfg.acciones.reanudar ? { reanudar: cfg.acciones.reanudar } : {})}
          {...(cfg.ventas.cambio ? { quien: nombrePersona(cfg.ventas.cambio.quien, equipo) } : {})}
          hrefSuspender={conAccion({ accion: "suspender" })}
          hrefReanudar={conAccion({ accion: "proponer", objeto: "ventas", nuevo: "false", vigente: hoy })}
        />
        <p className="px-g2-nota px-g2-nota--ancha">
          Los cambios de porcentajes aplican a las rifas que se creen desde la fecha de vigencia; las rifas abiertas conservan sus condiciones. El costo de pasarela
          aplica a las transacciones desde su fecha de vigencia.
        </p>
        {pendientes.map((c) => (
          <CambioPendiente key={c.id} c={c} cfg={cfg} equipo={equipo} acciones={cfg.acciones.cambios[c.id]} yo={yo} p={p} />
        ))}
        <IndiceAncla secciones={SECCIONES} />

        {/* 6.1 Loterías */}
        <section className="px-g2-tarjeta" id="loterias" tabIndex={-1} aria-labelledby="t-loterias">
          <div className="px-g2-tarjeta__cabeza">
            <div>
              <h2 className="cl-h3" id="t-loterias">
                Loterías habilitadas
              </h2>
              <p className="cl-cuerpo cl-texto-2">
                El sorteo usa las últimas cifras del premio mayor. Si deshabilitas una lotería, las rifas abiertas con ella no cambian; las nuevas no la pueden elegir.
              </p>
            </div>
            <span className="cl-etiqueta cl-etiqueta--pendiente" id={descrDoble}>
              {ROTULO_DOBLE}
            </span>
          </div>
          <table className="cl-tabla">
            <caption className="cl-oculto">Loterías habilitadas</caption>
            <thead>
              <tr>
                <th scope="col">Lotería</th>
                <th scope="col">Día y hora de juego</th>
                <th scope="col">Cifras que usa</th>
                <th scope="col" className="cl-tabla__num">
                  Rifas abiertas
                </th>
                <th scope="col" style={{ width: 200 }}>
                  Habilitada
                </th>
              </tr>
            </thead>
            <tbody>
              {cfg.loterias.map((l) => {
                const editable = puedeProponer({ tipo: "loteria", loteria: l.loteria, campo: "habilitada" }) && !l.pendiente;
                return (
                  <tr key={l.loteria}>
                    <td className="cl-tabla__principal">
                      {NOMBRE_LOTERIA[l.loteria]}
                      {l.pendiente && <span className="cl-tabla__sub">Cambio pendiente de segunda aprobación</span>}
                    </td>
                    <td>
                      {DIA[l.dia]} · <Dato>{l.hora}</Dato>
                    </td>
                    <td>{l.cifras.join(", ").replace(/, (\d)$/, " o $1")} últimas del premio mayor</td>
                    <td className="cl-tabla__num">
                      <span className="cl-tabla__dato">{l.rifasAbiertas.length}</span>
                      {l.rifasAbiertas.length > 0 && (
                        <span className="px-g2-sub-mono">
                          {l.rifasAbiertas.map((a) => `${a.id}${a.estado === "sorteo_por_confirmar" ? " · por confirmar" : ""}`).join(" · ")}
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="px-g2-origen">
                        <InterruptorUrl
                          marcado={l.habilitada}
                          etiqueta={`${NOMBRE_LOTERIA[l.loteria]} habilitada`}
                          href={hrefProponer({ tipo: "loteria", loteria: l.loteria, campo: "habilitada" }, String(!l.habilitada))}
                          reemplazar={false}
                          deshabilitado={!editable}
                          descrito={descrDoble}
                        />
                        {editable && (
                          <Link
                            className="px-g2-enlace px-g2-enlace--16"
                            href={hrefProponer({ tipo: "loteria", loteria: l.loteria, campo: "dia" })}
                            scroll={false}
                            aria-label={`Editar ${NOMBRE_LOTERIA[l.loteria]}`}
                          >
                            Editar
                          </Link>
                        )}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        {/* 6.2 Porcentajes y límites */}
        <section className="px-g2-tarjeta" id="porcentajes" tabIndex={-1} aria-labelledby="t-porcentajes">
          <div className="px-g2-tarjeta__cabeza">
            <div>
              <h2 className="cl-h3" id="t-porcentajes">
                Porcentajes y límites
              </h2>
              <p className="cl-cuerpo cl-texto-2">Cada valor aplica desde su fecha de vigencia. Mientras un cambio espera la segunda aprobación, sigue el valor actual.</p>
            </div>
            <span className="cl-etiqueta cl-etiqueta--pendiente">{ROTULO_DOBLE}</span>
          </div>
          <div className="px-g2-config">
            {cfg.ajustes.map((a) => {
              const o: ObjetoCambio = { tipo: "ajuste", clave: a.clave };
              const pendiente = a.pendiente ? pendientes.find((c) => c.id === a.pendiente) : undefined;
              const idNota = `nota-${a.clave}`;
              const escribir = a.unidad === "porcentaje" ? String(a.valor).replace(".", ",") : a.unidad === "pesos" ? numero(a.valor) : String(a.valor);
              return (
                <div key={a.clave} className="px-g2-config__fila">
                  <div className="px-g2-config__nombre">
                    <b>{a.nombre}</b>
                    <small>{a.ayuda}</small>
                    {pendiente && (
                      <span className="cl-etiqueta cl-etiqueta--pendiente" id={idNota} style={{ alignSelf: "flex-start", marginTop: 6 }}>
                        Cambio pendiente: <span className="cl-mono">{textoValor(cfg, o, pendiente.nuevo)}</span>&nbsp;desde&nbsp;
                        <span className="cl-mono">{aDia(pendiente.vigenteDesde)}</span>
                      </span>
                    )}
                    {a.programado && (
                      <span className="cl-etiqueta" id={pendiente ? undefined : idNota} style={{ alignSelf: "flex-start", marginTop: 6 }}>
                        Programado: <span className="cl-mono">{textoAjuste(a, a.programado.valor)}</span>&nbsp;desde&nbsp;
                        <span className="cl-mono">{aDia(a.programado.desde)}</span>
                      </span>
                    )}
                  </div>
                  <div className="px-g2-config__actual">
                    <small>Actual</small>
                    {a.unidad === "pesos" ? `Más de ${pesos(a.valor)}` : textoAjuste(a, a.valor)}
                  </div>
                  <CampoAjuste
                    key={escribir}
                    id={`ajuste-${a.clave}`}
                    actual={escribir}
                    nombre={a.nombre}
                    {...(a.unidad === "pesos" ? { prefijo: "$" } : { sufijo: a.unidad === "porcentaje" ? "%" : a.unidad === "dias" ? "días" : "rifas" })}
                    hrefBase={hrefProponer(o)}
                    deshabilitado={!puedeProponer(o)}
                    {...(pendiente || a.programado ? { descrito: idNota } : {})}
                  />
                </div>
              );
            })}
          </div>
          <label className="cl-campo" style={{ width: 240 }} htmlFor="vigente-ajustes">
            <span className="cl-campo__etiqueta">Vigente desde</span>
            <span className="cl-entrada cl-entrada--mono">
              <Icono nombre="fecha" />
              <input id="vigente-ajustes" defaultValue={aDia(vigentePorOmision)} placeholder="DD/MM/AAAA" inputMode="numeric" />
            </span>
          </label>
        </section>

        {/* Tamaños de rifa (cambio posterior al diseño) */}
        <section className="px-g2-tarjeta" id="tamanos" tabIndex={-1} aria-labelledby="t-tamanos">
          <div className="px-g2-tarjeta__cabeza">
            <div>
              <h2 className="cl-h3" id="t-tamanos">
                Tamaños de rifa
              </h2>
              <p className="cl-cuerpo cl-texto-2">
                Cada tamaño fija la cantidad de boletos, cuántas cifras tiene el número y cómo sale el ganador del premio mayor. El rifador solo puede elegir un tamaño
                habilitado; uno «Por validar» espera la confirmación de la autoridad.
              </p>
            </div>
            <span className="cl-etiqueta cl-etiqueta--pendiente">Habilitar pide doble aprobación y motivo</span>
          </div>
          <table className="cl-tabla">
            <caption className="cl-oculto">Tamaños de rifa</caption>
            <thead>
              <tr>
                <th scope="col" className="cl-tabla__num" style={{ width: 128 }}>
                  Boletos
                </th>
                <th scope="col" style={{ width: 96 }}>
                  Cifras
                </th>
                <th scope="col">Regla de sorteo</th>
                <th scope="col" style={{ width: 152 }}>
                  Estado
                </th>
                <th scope="col">Fuente</th>
                <th scope="col" className="cl-tabla__num" style={{ width: 120 }}>
                  Rifas abiertas
                </th>
                <th scope="col" style={{ width: 176 }}>
                  <span className="cl-oculto">Acción</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {cfg.tamanos.map((t) => {
                const o: ObjetoCambio = { tipo: "tamano", boletos: t.boletos };
                const habilitado = t.estado === "habilitado";
                return (
                  <tr key={t.boletos}>
                    <td className="cl-tabla__num cl-tabla__dato">{numero(t.boletos)}</td>
                    <td>
                      <Dato>{t.cifras}</Dato> cifras
                    </td>
                    <td>{t.regla}</td>
                    <td>
                      <span className={`cl-etiqueta${habilitado ? "" : " cl-etiqueta--pendiente"}`}>{habilitado ? "Habilitado" : "Por validar"}</span>
                      {t.pendiente && <span className="cl-tabla__sub">Cambio pendiente</span>}
                    </td>
                    <td className="cl-texto-2">{t.fuente}</td>
                    <td className="cl-tabla__num cl-tabla__dato">{t.rifasAbiertas}</td>
                    <td>
                      {puedeProponer(o) && !t.pendiente && (
                        <Link
                          className="px-g2-enlace px-g2-enlace--16"
                          href={hrefProponer(o, habilitado ? "por_validar" : "habilitado")}
                          scroll={false}
                          aria-label={`${habilitado ? "Pasar a «Por validar»" : "Habilitar"} el tamaño de ${numero(t.boletos)} boletos`}
                        >
                          {habilitado ? "Pasar a «Por validar»" : "Habilitar"}
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        {/* 6.3 Categorías de premio */}
        <section className="px-g2-tarjeta" id="categorias" tabIndex={-1} aria-labelledby="t-categorias">
          <div className="px-g2-tarjeta__cabeza">
            <div>
              <h2 className="cl-h3" id="t-categorias">
                Categorías de premio
              </h2>
              <p className="cl-cuerpo cl-texto-2">El premio debe ser nuevo, con factura a nombre del rifador y póliza por su valor.</p>
            </div>
          </div>
          <div className="px-g2-columnas">
            <div>
              <p className="cl-rotulo" style={{ marginBottom: 8 }} id="r-permitidas">
                Permitidas
              </p>
              <ul aria-labelledby="r-permitidas">
                {cfg.categorias.permitidas.map((c) => {
                  const cambio = sinGuardar.find((x) => x.tipo === "categoria" && x.codigo === c.codigo);
                  const valor = cambio ? cambio.despues === true : c.habilitada;
                  const otros = sinGuardar.filter((x) => x !== cambio);
                  const alternar: CambioSinGuardar[] = cambio
                    ? otros
                    : [...otros, { tipo: "categoria", codigo: c.codigo, nombre: c.nombre, antes: c.habilitada, despues: !c.habilitada }];
                  return (
                    <li key={c.codigo} className="px-g2-interruptor">
                      <span>
                        {c.nombre}
                        {cambio && <span className="cl-etiqueta cl-etiqueta--alerta">Sin guardar</span>}
                      </span>
                      <InterruptorUrl marcado={valor} etiqueta={`${c.nombre} permitida`} href={conCambios(alternar)} deshabilitado={!puedeGuardar} />
                    </li>
                  );
                })}
              </ul>
            </div>
            <div>
              <p className="cl-rotulo" style={{ marginBottom: 8 }} id="r-prohibidas">
                Prohibidas
              </p>
              <ul aria-labelledby="r-prohibidas">
                {cfg.categorias.prohibidas.map((x) => (
                  <li key={x} className="px-g2-prohibida">
                    <Icono nombre="candado" />
                    {x}
                  </li>
                ))}
              </ul>
              <p className="px-g2-nota" style={{ marginTop: 12 }}>
                Las prohibiciones vienen de las reglas del producto y no se desactivan desde aquí.
              </p>
            </div>
          </div>
        </section>

        {/* 6.4 Roles y permisos */}
        <section className="px-g2-tarjeta" id="roles" tabIndex={-1} aria-labelledby="t-roles">
          <div className="px-g2-tarjeta__cabeza">
            <div>
              <h2 className="cl-h3" id="t-roles">
                Roles y permisos
              </h2>
              <p className="cl-cuerpo cl-texto-2">Nadie aprueba lo que pidió. Lo que pide doble aprobación lo confirman dos personas distintas con permiso.</p>
            </div>
            <div className="cl-fila">
              <span className="px-g2-ids">
                Sí <Icono nombre="check" tam={16} /> · Proponer · Ver · — no
              </span>
            </div>
          </div>
          <table className="cl-tabla px-g2-matriz">
            <caption className="cl-oculto">Permisos por rol</caption>
            <thead>
              <tr>
                <th scope="col">Permiso</th>
                {cfg.roles.map((x) => (
                  <th key={x.rol} scope="col">
                    {x.rol === "fiscalizacion" ? "Fiscalización" : x.texto}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cfg.matriz.map((m) => (
                <tr key={m.codigo}>
                  <th scope="row" className="px-g2-matriz__permiso">
                    {m.permiso}
                  </th>
                  {cfg.roles.map((x) => (
                    <td key={x.rol}>
                      <CeldaMatriz v={m.valores[x.rol]} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-g2-nota">{cfg.reglasFijas.join(" ")}</p>

          <h3 className="cl-cuerpo-fuerte" style={{ marginTop: 8 }}>
            Personas del equipo
          </h3>
          <table className="cl-tabla">
            <caption className="cl-oculto">Personas del equipo</caption>
            <thead>
              <tr>
                <th scope="col">Persona</th>
                <th scope="col">Usuario</th>
                <th scope="col">Rol</th>
                <th scope="col">Último ingreso</th>
                <th scope="col">Segundo paso</th>
                <th scope="col" style={{ width: 160 }}>
                  <span className="cl-oculto">Acción</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {cfg.equipo.map((x) => {
                const cambio = sinGuardar.find((c) => c.tipo === "rol" && c.clave === x.clave);
                const rolVisible = cambio && cambio.tipo === "rol" ? cambio.despues : x.rol;
                const otros = sinGuardar.filter((c) => c !== cambio);
                const hrefs: Partial<Record<Rol, string>> = {};
                for (const ro of cfg.roles) {
                  hrefs[ro.rol] = conCambios(ro.rol === x.rol ? otros : [...otros, { tipo: "rol", clave: x.clave, nombre: x.nombre, antes: x.rol, despues: ro.rol }]);
                }
                return (
                  <tr key={x.clave}>
                    <td className="cl-tabla__principal">{x.nombre}</td>
                    <td className="cl-tabla__dato">{x.clave}</td>
                    <td>
                      {textoRol(rolVisible)}
                      {cambio && (
                        <span className="cl-etiqueta cl-etiqueta--alerta" style={{ marginLeft: 8 }}>
                          Sin guardar
                        </span>
                      )}
                    </td>
                    <td className="cl-tabla__dato">{x.ultimoIngreso ? fechaHora(x.ultimoIngreso) : "—"}</td>
                    <td>{x.segundoPaso === "activo" ? "Activo" : "Inactivo"}</td>
                    <td>
                      {puedeGuardar && x.clave !== yo && x.clave !== "fiscal.01" && (
                        <CambiarRol nombre={x.nombre} actual={rolVisible} roles={cfg.roles.filter((ro) => ro.rol !== "fiscalizacion")} hrefs={hrefs} />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>

      {sinGuardar.length > 0 && (
        <div className="px-g2-barra-cambios" role="region" aria-label="Cambios sin guardar">
          <span className="cl-dato">
            {sinGuardar.length} {sinGuardar.length === 1 ? "cambio sin guardar" : "cambios sin guardar"}
          </span>
          <span className="cl-cuerpo cl-texto-2">{sinGuardar.map((c) => textoCambio(c, textoRol)).join(" · ")}</span>
          <div className="cl-grupo-botones">
            <Link className="cl-btn cl-btn--secundario" href={conCambios([])} scroll={false}>
              Descartar
            </Link>
            <Link className="cl-btn" href={conAccion({ accion: "guardar" })} scroll={false}>
              Guardar cambios
            </Link>
          </div>
        </div>
      )}

      {/* 6.a · Guardar cambios sin doble aprobación */}
      {puedeGuardar && sinGuardar.length > 0 && (
        <DialogoDinero
          titulo={`¿Guardar ${sinGuardar.length} ${sinGuardar.length === 1 ? "cambio" : "cambios"}?`}
          abierto={accion === "guardar"}
          hrefCerrar={base}
          accion={guardarConfiguracion}
          ocultos={{}}
          textoBoton="Guardar cambios"
          texto={
            sinGuardar.length === 1 && sinGuardar[0]?.tipo === "categoria" ? (
              <>
                Se {sinGuardar[0].despues ? "habilita" : "deshabilita"} la categoría {sinGuardar[0].nombre} para las rifas que se creen desde hoy,{" "}
                <Dato>{aDia(hoy)}</Dato>. No necesita segunda aprobación.
              </>
            ) : (
              <>
                Los cambios aplican desde hoy, <Dato>{aDia(hoy)}</Dato>. No necesitan segunda aprobación.
              </>
            )
          }
          motivo={{ opciones: MOTIVOS_DINERO.configuracion, etiquetaLista: "Motivo (obligatorio)", etiquetaDetalle: "Detalle del motivo", filas: 2 }}
        >
          <div className="px-g2-huella" style={{ gridTemplateColumns: "1fr" }}>
            {sinGuardar.map((c) => (
              <span key={c.tipo === "categoria" ? c.codigo : c.clave} style={{ display: "block" }}>
                {resumenCambio(c, textoRol)}
              </span>
            ))}
          </div>
          {sinGuardar.map((c) =>
            c.tipo === "categoria" ? (
              <input key={c.codigo} type="hidden" name="categoria" value={`${c.codigo}:${c.despues}`} />
            ) : (
              <input key={c.clave} type="hidden" name="rol" value={`${c.clave}:${c.despues}`} />
            ),
          )}
        </DialogoDinero>
      )}

      {/* 6.b · Aprobar cambio pendiente */}
      {cambioElegido && accionesElegido?.aprobar === true && (
        <DialogoDinero
          titulo={`¿Aprobar el cambio ${delNombre(cambioElegido)}?`}
          abierto={accion === "aprobar"}
          hrefCerrar={base}
          accion={aprobarCambioConfiguracion}
          ocultos={{ id: cambioElegido.id, casilla_texto: casillaAprobar }}
          textoBoton="Aprobar cambio"
          texto={
            cambioElegido.objeto.tipo === "ventas" ? (
              <>
                Las ventas pasan de <Dato>Suspendidas</Dato> a <Dato>Activas</Dato> desde el <Dato>{aDia(cambioElegido.vigenteDesde)}</Dato>: reservar y
                pagar vuelven a funcionar en todas las rifas. Con tu aprobación se completan las dos.
              </>
            ) : (
              <>
                {sujeto(cambioElegido)} {plural(cambioElegido) ? "pasan" : "pasa"} de <Dato>{textoValor(cfg, cambioElegido.objeto, cambioElegido.anterior)}</Dato> a{" "}
                <Dato>{textoValor(cfg, cambioElegido.objeto, cambioElegido.nuevo)}</Dato>{" "}
                {cambioElegido.objeto.tipo === "ajuste" && cambioElegido.objeto.clave === "pasarela" ? "para las transacciones" : "para lo que se cree"} desde el{" "}
                <Dato>{aDia(cambioElegido.vigenteDesde)}</Dato>. Con tu aprobación se completan las dos.
                {cambioElegido.objeto.tipo === "ajuste" && cambioElegido.objeto.clave === "pasarela" ? " Lo ya cobrado no cambia." : ""}
              </>
            )
          }
          casilla={{ nombre: "leido", texto: casillaAprobar }}
        >
          <div className="px-doble">
            <div className="px-doble__paso">
              <Icono nombre="check-circulo" />
              <div>
                Aprobación 1 de 2 · {nombrePersona(cambioElegido.doble.primera.quien, equipo)} · <Dato>{fechaHora(cambioElegido.doble.primera.cuando)}</Dato>
                <span className="cl-pie px-g2-bloque">Motivo: {textoMotivo(cambioElegido.doble.motivo.codigo)}</span>
              </div>
            </div>
            <div className="px-doble__paso is-pendiente">
              <Icono nombre="reloj" />
              <div>Falta la segunda aprobación · la tuya</div>
            </div>
          </div>
          <label className="cl-campo" htmlFor="aprobar-comentario">
            <span className="cl-campo__etiqueta">Comentario (opcional)</span>
            <span className="cl-entrada">
              <textarea id="aprobar-comentario" name="comentario" rows={2} placeholder="Agrega un comentario" maxLength={500} />
            </span>
          </label>
        </DialogoDinero>
      )}

      {/* Rechazar cambio pendiente */}
      {cambioElegido && accionesElegido?.rechazar === true && (
        <DialogoDinero
          titulo={`¿Rechazar el cambio ${delNombre(cambioElegido)}?`}
          abierto={accion === "rechazar"}
          hrefCerrar={base}
          accion={rechazarCambioConfiguracion}
          ocultos={{ id: cambioElegido.id }}
          textoBoton="Rechazar cambio"
          texto={
            <>
              {sujeto(cambioElegido)} {plural(cambioElegido) ? "siguen" : "sigue"} {cambioElegido.objeto.tipo === "ventas" ? "" : "en "}<Dato>{textoValor(cfg, cambioElegido.objeto, cambioElegido.anterior)}</Dato>. Le avisamos a{" "}
              {nombrePersona(cambioElegido.doble.primera.quien, equipo)}.
            </>
          }
          motivo={{ opciones: MOTIVOS_DINERO.configuracion, etiquetaLista: "Motivo (obligatorio)", etiquetaDetalle: "Detalle del motivo", filas: 2 }}
        />
      )}

      {/* A-14 · Suspender todas las ventas (inmediato, con motivo) */}
      {cfg.acciones.suspender === true && !cfg.ventas.suspendidas && (
        <DialogoDinero
          titulo="¿Suspender todas las ventas?"
          abierto={accion === "suspender"}
          hrefCerrar={base}
          accion={suspenderVentas}
          ocultos={{}}
          textoBoton="Suspender ventas"
          texto="Se suspenden de inmediato: reservar y pagar quedan bloqueados en todas las rifas hasta que se reanuden. Reanudar lo aprueban dos personas distintas con permiso."
          motivo={{ opciones: MOTIVOS_DINERO.suspender_ventas, etiquetaLista: "Motivo (obligatorio)", etiquetaDetalle: "Detalle del motivo", filas: 2 }}
        />
      )}

      {/* Cambio con doble aprobación */}
      {objeto && puedeProponer(objeto) && (() => {
        const lot = objeto.tipo === "loteria" ? cfg.loterias.find((l) => l.loteria === objeto.loteria) : undefined;
        const aj = objeto.tipo === "ajuste" ? cfg.ajustes.find((a) => a.clave === objeto.clave) : undefined;
        const tam = objeto.tipo === "tamano" ? cfg.tamanos.find((t) => t.boletos === objeto.boletos) : undefined;
        const nombre = objeto.tipo === "ventas" ? "Ventas" : (aj?.nombre ?? (lot ? NOMBRE_LOTERIA[lot.loteria] : tam ? `Tamaño de rifa de ${numero(tam.boletos)} boletos` : ""));
        const actual = objeto.tipo === "ventas" ? "Suspendidas" : aj
          ? textoAjuste(aj, aj.valor)
          : lot
            ? `${DIA[lot.dia]} · ${lot.hora} · ${lot.habilitada ? "Habilitada" : "Deshabilitada"}`
            : tam
              ? (tam.estado === "habilitado" ? "Habilitado" : "Por validar")
              : "";
        if (!nombre) return null;
        const nuevo = uno(p, "nuevo");
        return (
          <DialogoProponer
            key={uno(p, "objeto")}
            abierto
            hrefCerrar={base}
            objeto={objeto}
            nombre={nombre}
            actual={actual}
            {...(nuevo ? { nuevo: aj && aj.unidad === "pesos" ? numero(Number(nuevo)) : nuevo } : {})}
            vigente={aIso(uno(p, "vigente")) ?? (objeto.tipo === "ventas" ? hoy : vigentePorOmision)}
            {...(aj ? (aj.unidad === "pesos" ? { prefijo: "$" } : { sufijo: aj.unidad === "porcentaje" ? "%" : aj.unidad === "dias" ? "días" : "rifas" }) : {})}
            {...(lot ? { loteria: { dia: lot.dia, hora: lot.hora } } : {})}
          />
        );
      })()}
    </div>
  );
}
