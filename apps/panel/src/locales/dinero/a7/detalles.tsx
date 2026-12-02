/**
 * A7 Finanzas · detalle de cada pestaña (componentes de servidor sin estado).
 * Cada acción sale de `detalle.acciones`: botón, botón bloqueado con su razón, o nada
 * (lo que el rol no puede hacer no se muestra). La sugerencia del asistente va siempre
 * en el cuerpo, aparte de la barra de acciones.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { ClavePersona, Permiso } from "@/datos/tipos/comun";
import {
  ETIQUETA_CONCILIACION, ETIQUETA_CONTRACARGO, ETIQUETA_DERECHOS, ETIQUETA_DESEMBOLSO, ETIQUETA_DEVOLUCION, MOTIVOS_DINERO,
  textoMotivo, type AccionPartida, type ChequeoDesembolso, type DetalleConciliacion, type DetalleContracargo,
  type CargosDerechos, type DetalleDerechos, type DetalleDesembolso, type DetalleDevolucion, type Partida,
} from "@/datos/tipos/dinero";
import { param, urlCon } from "@/locales/cola";
import { boleto, fecha, fechaHora, numero, porcentaje, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { Datos, Desglose, nombrePersona, pesosConSigno } from "../piezas";
import { LiquidacionDerechos } from "./cargos";
import { EtiquetaA7 } from "./cola";
import {
  AvisoDetalle, BotonDeshabilitado, BotonEnlace, CabezaDetalle, DobleA7, EtiquetaVence, HistorialA7, RazonA7,
  SugerenciaA7, hrefBitacora, type ContextoA7,
} from "./piezas-detalle";
import { ConDatos, dia, plural, presentar, RUTA, textoRetencion, type Presentacion } from "./util";

const accionHref = (c: ContextoA7, accion: string, extra: Record<string, string | undefined> = {}) =>
  urlCon(RUTA, c.p, { accion, partida: undefined, motivo: undefined, ...extra });

/** Barra de acciones fija: razones arriba, botones en una fila; nada si no hay nada que hacer. */
function BarraAcciones({ razones, antes, botones, despues }: { razones: { id: string; texto: string }[]; antes?: ReactNode; botones: ReactNode[]; despues?: ReactNode }) {
  if (botones.length === 0 && razones.length === 0 && !antes && !despues) return null;
  return (
    <div className="cl-acciones">
      {razones.map((r) => (
        <RazonA7 key={r.id} id={r.id}>
          {r.texto}
        </RazonA7>
      ))}
      {antes}
      {botones.length > 0 && <div className="px-g2-acciones-fila">{botones}</div>}
      {despues}
    </div>
  );
}

const PUEDEN_APROBAR = "Finanzas o superadministrador";

/** Para «Ni él ni Daniel Cárdenas pueden dar la segunda aprobación.» (el repositorio no da el pronombre). */
const PRONOMBRE: Partial<Record<ClavePersona, string>> = {
  agomez: "ella", crios: "ella", vortiz: "ella", jtorres: "él", smejia: "él", dcardenas: "él",
};

// ═════════════════════════════ Desembolsos ═════════════════════════════

const TEXTO_CHEQUEO: Record<ChequeoDesembolso["codigo"], string> = {
  sorteo_confirmado: "Sorteo confirmado con dos fuentes",
  ganador_verificado: "Ganador verificado",
  acta_firmada: "Acta de entrega firmada",
  conciliacion: "Conciliación sin diferencias",
  sin_reclamos: "Sin contracargos ni reclamos abiertos",
  cuenta_verificada: "Cuenta bancaria verificada",
};

function notaChequeo(c: ChequeoDesembolso, totalBoletos: number): string | undefined {
  switch (c.codigo) {
    case "sorteo_confirmado":
      return c.fecha ? fechaHora(c.fecha) : undefined;
    case "ganador_verificado":
      return c.boleto !== undefined ? `Boleto N.º ${boleto(c.boleto, totalBoletos)}` : undefined;
    case "acta_firmada":
      return c.fecha ? fecha(c.fecha) : undefined;
    case "conciliacion":
      return c.fecha ? `Corte ${fechaHora(c.fecha)}` : undefined;
    case "cuenta_verificada":
      return c.fecha ? `Certificado del ${fecha(c.fecha)}` : undefined;
    case "sin_reclamos":
      return undefined;
  }
}

function Chequeos({ d }: { d: DetalleDesembolso }) {
  return (
    <section className="px-g2-seccion" aria-label="Antes de aprobar">
      <div className="px-g2-seccion__titulo">
        <h3 className="cl-cuerpo-fuerte">Antes de aprobar</h3>
        <Link className="px-g2-enlace" href={`/entregas?id=${d.rifa.id}`}>
          Ver acta de entrega
        </Link>
      </div>
      <ul className="px-chequeos">
        {d.chequeos.map((c) => {
          const nota = notaChequeo(c, d.liquidacion.boletos);
          return (
            <li key={c.codigo} className={`px-chequeo${c.cumplido ? "" : " is-falla"}`}>
              {c.cumplido ? <Icono nombre="check-circulo" className="is-cumple" /> : <span className="px-a7-circulo" aria-hidden="true" />}
              <span className="px-chequeo__texto">
                <span>
                  <span className="cl-oculto">{c.cumplido ? "Cumple: " : "Falta: "}</span>
                  {TEXTO_CHEQUEO[c.codigo]}
                </span>
                {nota && <small className="cl-mono">{nota}</small>}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function NotaDerechos({ d }: { d: DetalleDesembolso }) {
  const der = d.liquidacion.derechos;
  return (
    <>
      Derechos de explotación: <span className="cl-mono">{pesos(der.valor)}</span> ({porcentaje(der.porcentaje)} del total emitido).
      {der.pagados ? (
        <>
          {" "}
          Los pagó el rifador por adelantado el <span className="cl-mono">{dia(der.pagados)}</span>
          {der.movimiento && (
            <>
              {" "}
              (<span className="cl-mono">{der.movimiento}</span>)
            </>
          )}
          {der.girados ? (
            <>
              {" "}
              y se giraron al operador el <span className="cl-mono">{dia(der.girados)}</span>.
            </>
          ) : (
            "."
          )}
        </>
      ) : null}{" "}
      No se descuentan aquí.
    </>
  );
}

export function DesgloseDesembolso({ d }: { d: DetalleDesembolso }) {
  const l = d.liquidacion;
  const pct = l.boletos > 0 ? Math.round((l.vendidos / l.boletos) * 100) : 0;
  return (
    <Desglose
      lineas={[
        { concepto: "Boletos emitidos", nota: `${numero(l.boletos)} × ${pesos(l.precio)}`, monto: l.totalEmitido },
        { concepto: "Boletos vendidos", nota: `${numero(l.vendidos)} de ${numero(l.boletos)} · ${pct} %`, monto: l.vendido },
        {
          concepto: "Recaudado en la pasarela",
          monto: l.recaudadoPasarela,
          ...(l.conciliado ? { etiqueta: <EtiquetaA7 etiqueta={{ texto: "Conciliado", tono: "exito" }} /> } : {}),
        },
        { concepto: "Comisión de Clover", nota: `${porcentaje(l.comisionPorcentaje)} de lo vendido`, monto: l.comision, tipo: "resta" },
        { concepto: "Costo de pasarela", nota: `${porcentaje(l.pasarelaPorcentaje)} de lo vendido`, monto: l.pasarela, tipo: "resta" },
        { concepto: "Contracargos y devoluciones", monto: l.contracargosYDevoluciones, tipo: "resta" },
        { concepto: "Total a desembolsar", monto: l.neto, tipo: "total" },
      ]}
      pie={<NotaDerechos d={d} />}
    />
  );
}

export function DetalleDesembolsoVista({ d, c }: { d: DetalleDesembolso; c: ContextoA7 }) {
  const aprobar = presentar(d.acciones.aprobar, c.yo, c.equipo);
  const retener = presentar(d.acciones.retener, c.yo, c.equipo);
  const liberar = presentar(d.acciones.liberar, c.yo, c.equipo);
  const pedir = presentar(d.acciones.pedir, c.yo, c.equipo);
  const bloqueoAprobar = d.acciones.aprobar === true ? undefined : d.acciones.aprobar;
  const separacion = bloqueoAprobar?.razon === "pidio_el_desembolso" && (!bloqueoAprobar.quien || bloqueoAprobar.quien === c.yo);
  const doble = d.aprobacionesRequeridas === 2;
  const porAprobar = d.estado === "por_aprobar" || d.estado === "aprobacion_1";
  const urgente = !!d.vence && d.vence <= c.hoy;
  const ordinal = doble ? (d.doble ? " (2 de 2)" : " (1 de 2)") : "";

  const razones: { id: string; texto: string }[] = [];
  const botones: ReactNode[] = [];
  let antes: ReactNode = null;
  if (pedir.tipo === "boton") botones.push(<BotonEnlace key="pedir" href={accionHref(c, "pedir")}>Pedir desembolso</BotonEnlace>);
  if (pedir.tipo === "bloqueado") {
    razones.push({ id: "a7-razon-pedir", texto: pedir.razon });
    botones.push(<BotonDeshabilitado key="pedir" texto="Pedir desembolso" idRazon="a7-razon-pedir" />);
  }
  if (aprobar.tipo === "bloqueado") {
    razones.push({ id: "a7-razon-aprobar", texto: aprobar.razon });
    botones.push(<BotonDeshabilitado key="aprobar" texto="Aprobar desembolso" idRazon="a7-razon-aprobar" />);
  }
  if (aprobar.tipo === "boton") {
    if (doble) {
      antes = (
        <>
          <label className="cl-campo px-g2-motivo">
            <span className="cl-campo__etiqueta">Motivo de tu aprobación (obligatorio)</span>
            <span className="cl-entrada">
              <select name="motivo" form="a7-aprobar" defaultValue={param(c.p, "motivo") ?? MOTIVOS_DINERO.aprobar_desembolso[0]?.codigo}>
                {MOTIVOS_DINERO.aprobar_desembolso.map((o) => (
                  <option key={o.codigo} value={o.codigo}>
                    {o.texto}
                  </option>
                ))}
              </select>
              <Icono nombre="abajo" />
            </span>
          </label>
          <p className="px-g2-nota">
            {d.doble ? "Con tu aprobación se completan las dos. El dinero sale hoy." : "Es la primera de dos aprobaciones. El dinero sale con la segunda, de otra persona."}
          </p>
        </>
      );
    }
    botones.push(
      <form key="aprobar" id="a7-aprobar" action={RUTA} method="get" className="px-a7-form-boton">
        {Object.entries(c.p).map(([k, v]) => {
          const s = Array.isArray(v) ? v[0] : v;
          return s && !["accion", "motivo", "partida"].includes(k) ? <input key={k} type="hidden" name={k} value={s} /> : null;
        })}
        <input type="hidden" name="accion" value="aprobar" />
        <button type="submit" className="cl-btn">
          Aprobar desembolso{ordinal}
        </button>
      </form>,
    );
  }
  if (retener.tipo === "boton") botones.push(<BotonEnlace key="retener" href={accionHref(c, "retener")} secundario>Retener</BotonEnlace>);
  if (liberar.tipo === "boton") botones.push(<BotonEnlace key="liberar" href={accionHref(c, "liberar")} secundario={botones.length > 0}>Liberar</BotonEnlace>);

  const pidioNombre = nombrePersona(d.pidio?.quien, c.equipo);
  const pieDoble = d.pidio
    ? d.doble && !d.doble.segunda
      ? <>Lo pidió {pidioNombre} el <span className="cl-mono">{fechaHora(d.pidio.cuando)}</span>. Ni {d.pidio.quien === c.yo ? "tú" : (PRONOMBRE[d.pidio.quien] ?? pidioNombre)} ni {nombrePersona(d.doble.primera.quien, c.equipo)} pueden dar la segunda aprobación.</>
      : <>Lo pidió {pidioNombre} el <span className="cl-mono">{fechaHora(d.pidio.cuando)}</span>. Quien lo pidió no da ninguna de las dos.</>
    : undefined;

  const r = d.retencion;
  return (
    <>
      <CabezaDetalle
        ids={`${d.movimiento ?? "Sin solicitud"} · ${d.rifa.id} · ${d.rifa.nombre}`}
        titulo={`Desembolso a ${d.cuenta.titular || d.rifa.rifador}`}
        monto={pesos(d.valor)}
        vence={d.vence && d.estado !== "pagado" ? <EtiquetaVence fecha={dia(d.vence)} urgente={urgente} /> : undefined}
        etiquetas={
          <>
            <EtiquetaA7 etiqueta={ETIQUETA_DESEMBOLSO[d.estado]} />
            {doble ? (
              <span className="cl-etiqueta cl-etiqueta--alerta">
                Más de <span className="cl-mono">{pesos(20_000_000)}</span>
              </span>
            ) : (
              <span className="cl-etiqueta cl-etiqueta--neutra">
                Una aprobación · hasta <span className="cl-mono">{pesos(20_000_000)}</span>
              </span>
            )}
          </>
        }
      />
      <div className="cl-detalle__cuerpo">
        {separacion && bloqueoAprobar?.cuando && (
          <AvisoDetalle>
            Pediste este desembolso el <span className="cl-dato">{fechaHora(bloqueoAprobar.cuando)}</span>. Lo aprueba otra persona de Finanzas o el superadministrador.
          </AvisoDetalle>
        )}
        {d.estado === "retenido" && r && (
          <AvisoDetalle icono={r.causa === "manual" ? "candado" : "reloj"}>
            {r.causa === "manual" ? (
              <>
                Lo retuvo {nombrePersona(r.quien, c.equipo)} el <span className="cl-dato">{fechaHora(r.cuando)}</span>. Motivo: {textoMotivo(r.motivo.codigo)}
                {r.motivo.detalle ? ` · ${r.motivo.detalle}` : ""}
              </>
            ) : r.causa === "entrega" ? (
              <>
                {textoRetencion(r).replace(/ \d{2}\/\d{2}\/\d{4}$/, "")} <span className="cl-dato">{dia(r.venceEntrega)}</span>. El desembolso se puede pedir cuando la entrega esté cerrada.{" "}
                <Link className="px-g2-enlace" href={`/entregas?id=${d.rifa.id}`}>
                  Ver la entrega
                </Link>
              </>
            ) : (
              "El resultado del sorteo está por confirmar. El desembolso se puede pedir cuando la entrega esté cerrada."
            )}
          </AvisoDetalle>
        )}
        {doble && (porAprobar || d.doble) && <DobleA7 doble={d.doble} equipo={c.equipo} quienes={PUEDEN_APROBAR} pie={pieDoble} />}
        <DesgloseDesembolso d={d} />
        {d.liquidacion.derechos.cargos && <LiquidacionDerechos derechos={d.liquidacion.derechos.valor} cargos={d.liquidacion.derechos.cargos} />}
        {d.sugerencia && <SugerenciaA7 sugerencia={d.sugerencia} />}
        {!separacion && <Chequeos d={d} />}
        {!separacion && (
          <section className="px-g2-seccion" aria-label="Cuenta de destino">
            <h3 className="cl-cuerpo-fuerte">Cuenta de destino</h3>
            <dl className="cl-datos">
              <div>
                <dt>Titular</dt>
                <dd>{d.cuenta.titular}</dd>
              </div>
              <div>
                <dt>NIT</dt>
                <dd className="cl-dato">{d.cuenta.nit}</dd>
              </div>
              <div>
                <dt>Cuenta</dt>
                <dd>
                  {d.cuenta.terminacion ? (
                    <>
                      {d.cuenta.tipo === "ahorros" ? "Ahorros" : "Corriente"} terminada en <span className="cl-mono">{d.cuenta.terminacion}</span>
                    </>
                  ) : (
                    "Sin cuenta registrada"
                  )}
                </dd>
              </div>
              <div>
                <dt>Verificada</dt>
                <dd className="cl-dato">{d.cuenta.verificada ? dia(d.cuenta.verificada) : "Sin verificar"}</dd>
              </div>
            </dl>
          </section>
        )}
        {d.estado === "pagado" && d.pagado && (
          <p className="px-g2-nota">
            Pagado el <span className="cl-mono">{fechaHora(d.pagado)}</span>.
          </p>
        )}
        <HistorialA7 eventos={d.historial} equipo={c.equipo} hrefBitacora={hrefBitacora(d.movimiento ?? d.rifa.id)} />
      </div>
      <BarraAcciones razones={razones} antes={antes} botones={botones} />
    </>
  );
}

// ═════════════════════════════ Conciliación ═════════════════════════════

const TEXTO_ACCION_PARTIDA: Record<AccionPartida, { texto: string; accion: string }> = {
  anular_boleto: { texto: "Anular boleto", accion: "anular-boleto" },
  marcar_explicada: { texto: "Marcar como explicada", accion: "explicar" },
  pedir_devolucion: { texto: "Pedir devolución", accion: "pedir-devolucion" },
  abrir_caso: { texto: "Abrir caso", accion: "abrir-caso" },
};

/** Las acciones de una partida que el rol puede hacer (el repositorio las da según el estado). */
export function accionesPartida(p: Partida, c: ContextoA7): AccionPartida[] {
  const puede = (x: Permiso) => c.permisos.includes(x);
  return p.acciones.filter((a) => {
    if (a === "pedir_devolucion") return puede("finanzas.devolver");
    if (a === "abrir_caso") return puede("reclamos.resolver") || puede("finanzas.aprobar");
    return puede("finanzas.aprobar");
  });
}

function PartidaVista({ p, c }: { p: Partida; c: ContextoA7 }) {
  const acciones = accionesPartida(p, c);
  const detalle = /[.:;]$/.test(p.detalle) ? p.detalle : `${p.detalle}.`;
  return (
    <li className="px-g2-partida">
      <span className="px-g2-ids">
        {p.movimientos.join(" y ")} · {p.usuario.alias}
      </span>
      <span className="px-g2-partida__valor">{pesosConSigno(p.valor)}</span>
      <span className="cl-cuerpo">
        <ConDatos texto={detalle} />
        {p.nota && (
          <span className="px-g2-nota" style={{ display: "block" }}>
            <ConDatos texto={p.nota} />
          </span>
        )}
        {p.caso && (
          <span className="px-g2-nota" style={{ display: "block" }}>
            Caso{" "}
            <Link className="px-g2-enlace" href={`/reclamos?id=${p.caso}`}>
              {p.caso}
            </Link>
          </span>
        )}
      </span>
      <span className={`cl-etiqueta cl-etiqueta--${p.estado === "abierta" ? "alerta" : "neutra"} px-a7-etiqueta-partida`}>
        {p.estado === "abierta" ? "Abierta" : p.estado === "explicada" ? "Explicada" : "Resuelta"}
      </span>
      {acciones.length > 0 && (
        <span className="px-g2-partida__acciones">
          {acciones.map((a) => (
            <Link key={a} className="px-g2-enlace" href={accionHref(c, TEXTO_ACCION_PARTIDA[a].accion, { partida: p.id })} scroll={false}>
              {TEXTO_ACCION_PARTIDA[a].texto}
            </Link>
          ))}
        </span>
      )}
    </li>
  );
}

export function DetalleConciliacionVista({ d, c, hrefExportar }: { d: DetalleConciliacion; c: ContextoA7; hrefExportar: string }) {
  const conciliar = presentar(d.acciones.conciliar, c.yo, c.equipo);
  const dif = d.diferencia;
  const razones: { id: string; texto: string }[] = [];
  const botones: ReactNode[] = [];
  if (conciliar.tipo === "bloqueado") {
    razones.push({ id: "a7-razon-conciliar", texto: conciliar.razon });
    botones.push(<BotonDeshabilitado key="c" texto="Conciliar rifa" idRazon="a7-razon-conciliar" />);
  }
  if (conciliar.tipo === "boton") botones.push(<BotonEnlace key="c" href={accionHref(c, "conciliar")}>Conciliar rifa</BotonEnlace>);
  botones.push(
    <a key="e" className="cl-btn cl-btn--secundario" href={hrefExportar} download>
      <Icono nombre="descargar" />
      Exportar partidas
    </a>,
  );
  const hayContracargos = d.pasarela.contracargos.cantidad > 0;
  return (
    <>
      <CabezaDetalle
        ids={`${d.rifa.id} · ${d.rifa.rifador}`}
        titulo={`Conciliación de ${d.rifa.nombre}`}
        etiquetas={
          <>
            <EtiquetaA7 etiqueta={ETIQUETA_CONCILIACION[d.estado]} />
            {d.partidasAbiertas > 0 && <span className="cl-etiqueta cl-etiqueta--pendiente">{plural(d.partidasAbiertas, "partida abierta", "partidas abiertas")}</span>}
          </>
        }
      />
      <div className="cl-detalle__cuerpo">
        <div className="px-g2-seccion">
          <p className="px-g2-nota">
            Corte de la pasarela <span className="cl-mono">{fechaHora(d.corte)}</span>
          </p>
          <div className="px-comparar">
            <div className="px-g2-lado">
              <span className="cl-cuerpo-fuerte">En Clover</span>
              <dl>
                <div>
                  <dt>Boletos emitidos</dt>
                  <dd>{numero(d.clover.boletos)}</dd>
                </div>
                <div>
                  <dt>Valor</dt>
                  <dd>{pesos(d.clover.valor)}</dd>
                </div>
              </dl>
            </div>
            <div className="px-g2-lado">
              <span className="cl-cuerpo-fuerte">En la pasarela</span>
              <dl>
                <div>
                  <dt>Pagos aprobados</dt>
                  <dd>{numero(d.pasarela.pagos)}</dd>
                </div>
                <div>
                  <dt>Valor</dt>
                  <dd>{pesos(d.pasarela.valor)}</dd>
                </div>
                {hayContracargos && (
                  <>
                    <div>
                      <dt>Contracargos · {numero(d.pasarela.contracargos.cantidad)}</dt>
                      <dd>− {pesos(d.pasarela.contracargos.valor)}</dd>
                    </div>
                    <div>
                      <dt>Neto</dt>
                      <dd>{pesos(d.pasarela.neto)}</dd>
                    </div>
                  </>
                )}
              </dl>
            </div>
          </div>
          <div className="px-g2-diferencia">
            <span className="px-g2-fila-monto">
              <span className="cl-cuerpo-fuerte">Diferencia</span>
              <b>{pesosConSigno(dif)}</b>
            </span>
            <span className="px-g2-nota">
              {dif === 0 ? (
                "Lo que cobró la pasarela coincide con los boletos emitidos."
              ) : (
                <>
                  La pasarela tiene <span className="cl-mono">{pesos(Math.abs(dif))}</span> {dif > 0 ? "más" : "menos"} que los boletos emitidos.
                </>
              )}
            </span>
          </div>
        </div>
        {d.sugerencia && <SugerenciaA7 sugerencia={d.sugerencia} />}
        <section className="px-g2-seccion" aria-label="Partidas">
          <h3 className="cl-cuerpo-fuerte">Partidas</h3>
          {d.lista.length === 0 ? (
            <p className="px-g2-nota">Esta rifa no tiene partidas.</p>
          ) : (
            <ul className="px-g2-partidas">
              {d.lista.map((p) => (
                <PartidaVista key={p.id} p={p} c={c} />
              ))}
            </ul>
          )}
        </section>
        <HistorialA7 eventos={d.historial} equipo={c.equipo} hrefBitacora={hrefBitacora(d.rifa.id)} />
      </div>
      <BarraAcciones razones={razones} botones={botones} />
    </>
  );
}

// ═════════════════════════════ Derechos ═════════════════════════════

/** `cargos`: liquidación A-21 sobre los derechos (la calcula la página con `repo.parametros()`). */
export function DetalleDerechosVista({ d, c, cargos }: { d: DetalleDerechos; c: ContextoA7; cargos?: CargosDerechos }) {
  const pedirSaldo = presentar(d.acciones.pedirSaldo, c.yo, c.equipo);
  const verificar = presentar(d.acciones.verificar, c.yo, c.equipo);
  const razones: { id: string; texto: string }[] = [];
  const botones: ReactNode[] = [];
  if (pedirSaldo.tipo === "boton") botones.push(<BotonEnlace key="s" href={accionHref(c, "pedir-saldo")}>Pedir el saldo</BotonEnlace>);
  if (verificar.tipo === "boton") botones.push(<BotonEnlace key="v" href={accionHref(c, "verificar")} secundario={botones.length > 0}>Verificar pago</BotonEnlace>);
  if (verificar.tipo === "bloqueado") {
    razones.push({ id: "a7-razon-verificar", texto: verificar.razon });
    botones.push(
      <button key="v" type="button" className="cl-btn cl-btn--secundario" disabled aria-describedby="a7-razon-verificar">
        Verificar pago
      </button>,
    );
  }
  return (
    <>
      <CabezaDetalle
        ids={`${d.rifa.id} · ${d.rifa.rifador}`}
        titulo={`Derechos de ${d.rifa.nombre}`}
        monto={pesos(d.valor)}
        etiquetas={<EtiquetaA7 etiqueta={ETIQUETA_DERECHOS[d.estado]} />}
      />
      <div className="cl-detalle__cuerpo">
        {d.estado === "pago_incompleto" && <AvisoDetalle icono="alerta">Sin el pago completo la rifa no se radica ante el operador.</AvisoDetalle>}
        <Desglose
          lineas={[
            { concepto: "Total emitido", nota: `${numero(d.boletos)} × ${pesos(d.precio)}`, monto: d.totalEmitido },
            { concepto: "Derechos", nota: porcentaje(d.porcentaje), monto: d.valor },
            ...d.pagos.map((pg) => ({ concepto: "Consignado", nota: `${fechaHora(pg.cuando)} · ${pg.movimiento}`, monto: pg.valor, tipo: "resta" as const })),
            { concepto: "Falta", monto: d.falta, tipo: "total" as const },
          ]}
          pie={
            <>
              Próximo giro al operador: <span className="cl-mono">{dia(d.proximoGiro)}</span>
              {d.girado && (
                <>
                  {" "}
                  · Girado el <span className="cl-mono">{dia(d.girado)}</span>
                </>
              )}
            </>
          }
        />
        {cargos && <LiquidacionDerechos derechos={d.valor} cargos={cargos} />}
        {d.pagos.length > 0 && (
          <section className="px-g2-seccion" aria-label="Comprobantes">
            <h3 className="cl-cuerpo-fuerte">Comprobante</h3>
            <ul className="px-g2-comprobantes">
              {d.pagos.map((pg) => (
                <li key={pg.movimiento}>
                  <Icono nombre="documento" />
                  <span>
                    Comprobante de consignación
                    <small>
                      {pg.comprobante.formato} · {dia(pg.comprobante.fecha)} · {pg.comprobante.nombre}
                    </small>
                  </span>
                  <span className="cl-dato">{pesos(pg.valor)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {d.saldoPedido && (
          <p className="px-g2-nota">
            {d.saldoPedido.quien === c.yo ? "Pediste" : `${nombrePersona(d.saldoPedido.quien, c.equipo)} pidió`} el saldo el{" "}
            <span className="cl-mono">{fechaHora(d.saldoPedido.cuando)}</span>. Motivo: {textoMotivo(d.saldoPedido.motivo.codigo)}.
          </p>
        )}
        {d.verificado && (
          <p className="px-g2-nota">
            Pago verificado por {nombrePersona(d.verificado.quien, c.equipo)} el <span className="cl-mono">{fechaHora(d.verificado.cuando)}</span>.
          </p>
        )}
        <HistorialA7 eventos={d.historial} equipo={c.equipo} hrefBitacora={hrefBitacora(d.rifa.id)} />
      </div>
      <BarraAcciones razones={razones} botones={botones} />
    </>
  );
}

// ═════════════════════════════ Devoluciones ═════════════════════════════

export function DetalleDevolucionVista({ d, c }: { d: DetalleDevolucion; c: ContextoA7 }) {
  const aprobar = presentar(d.acciones.aprobar, c.yo, c.equipo);
  const retener = presentar(d.acciones.retener, c.yo, c.equipo);
  const porAprobar = d.estado === "por_aprobar" || d.estado === "aprobacion_1";
  const varios = d.destinatarios > 1;
  const razones: { id: string; texto: string }[] = [];
  const botones: ReactNode[] = [];
  const ordinal = d.doble ? " (2 de 2)" : " (1 de 2)";
  if (aprobar.tipo === "boton") botones.push(<BotonEnlace key="a" href={accionHref(c, "aprobar")}>Aprobar devolución{ordinal}</BotonEnlace>);
  if (aprobar.tipo === "bloqueado") {
    razones.push({ id: "a7-razon-devolucion", texto: aprobar.razon });
    botones.push(<BotonDeshabilitado key="a" texto={`Aprobar devolución${ordinal}`} idRazon="a7-razon-devolucion" />);
  }
  // g2 §6: quien dio la primera aprobación ve sus dos botones deshabilitados con «Ya diste la primera aprobación.»
  const yaAprobo = d.acciones.aprobar !== true && d.acciones.aprobar.razon === "ya_aprobaste";
  if (retener.tipo === "boton" && !yaAprobo) {
    botones.push(<BotonEnlace key="r" href={accionHref(c, "retener")} secundario>Retener</BotonEnlace>);
  } else if (retener.tipo === "boton" && yaAprobo) {
    botones.push(
      <button key="r" type="button" className="cl-btn cl-btn--secundario" disabled aria-describedby="a7-razon-devolucion">
        Retener
      </button>,
    );
  }
  const pidioPersona = d.pidio.actor.tipo === "persona";
  const pidio = d.pidio.actor.tipo === "persona" ? nombrePersona(d.pidio.actor.clave, c.equipo) : "el sistema";
  return (
    <>
      <CabezaDetalle
        ids={`${d.id} · ${d.rifa.id} · ${d.rifa.nombre}`}
        titulo={`Devolución a ${varios ? `${numero(d.destinatarios)} compradores` : d.primerDestinatario.alias}`}
        monto={pesos(d.valor)}
        vence={
          d.pagada ? (
            <EtiquetaVence fecha={dia(d.pagada)} texto="Pagada" urgente={false} />
          ) : d.vence ? (
            <EtiquetaVence fecha={dia(d.vence)} urgente={d.vence <= c.hoy} />
          ) : undefined
        }
        etiquetas={<EtiquetaA7 etiqueta={ETIQUETA_DEVOLUCION[d.estado]} />}
      />
      <div className="cl-detalle__cuerpo">
        {d.estado === "retenida" && d.retencion && (
          <AvisoDetalle>
            La retuvo {nombrePersona(d.retencion.quien, c.equipo)} el <span className="cl-dato">{fechaHora(d.retencion.cuando)}</span>. Motivo:{" "}
            {textoMotivo(d.retencion.motivo.codigo)}
            {d.retencion.motivo.detalle ? ` · ${d.retencion.motivo.detalle}` : ""}
          </AvisoDetalle>
        )}
        {(porAprobar || d.doble) && (
          <DobleA7
            doble={d.doble}
            equipo={c.equipo}
            quienes="Finanzas, Cumplimiento o superadministrador"
            pie={
              <>
                La pidió {pidio} el <span className="cl-mono">{fechaHora(d.pidio.cuando)}</span>.{pidioPersona ? " Quien la pide no la aprueba." : ""}
              </>
            }
          />
        )}
        <Desglose
          lineas={[
            {
              concepto: (
                <>
                  <span className="cl-mono">{numero(d.boletos)}</span> {d.boletos === 1 ? "boleto" : "boletos"} × <span className="cl-mono">{pesos(d.precio)}</span>
                </>
              ),
              monto: d.boletos * d.precio,
            },
            { concepto: "Comisión de Clover", monto: d.comision, tipo: "resta" },
            { concepto: "Total a devolver", monto: d.valor, tipo: "total" },
          ]}
          pie={`Se devuelve a ${varios ? "cada comprador" : "la persona"} el valor completo que pagó, al mismo medio de pago.${d.comision === 0 && d.motivo.codigo === "rifa_suspendida" ? " Clover no cobra comisión en una rifa suspendida." : ""}`}
        />
        <section className="px-g2-seccion" aria-label="Motivo">
          <h3 className="cl-cuerpo-fuerte">Motivo</h3>
          <p className="cl-cuerpo">
            {textoMotivo(d.motivo.codigo)}
            {d.motivo.detalle ? ` · ${d.motivo.detalle}` : ""}
            {d.contexto && (
              <>
                {" "}
                (<ConDatos texto={d.contexto} />)
              </>
            )}
          </p>
          {(d.caso || d.partida) && (
            <p className="px-g2-nota">
              {d.caso && (
                <>
                  Viene del caso{" "}
                  <Link className="px-g2-enlace" href={`/reclamos?id=${d.caso}`}>
                    {d.caso}
                  </Link>
                  {d.partida ? " · " : ""}
                </>
              )}
              {d.partida && (
                <>
                  Viene de la partida{" "}
                  <Link className="px-g2-enlace" href={`${RUTA}?pestana=conciliacion&id=${d.rifa.id}`}>
                    {d.partida}
                  </Link>
                </>
              )}
            </p>
          )}
        </section>
        <details className="px-a7-desplegable">
          <summary className="px-g2-enlace px-g2-enlace--16">{varios ? `Ver los ${numero(d.destinatarios)} compradores` : "Ver a quién se devuelve"}</summary>
          <ul className="px-a7-compradores">
            {d.lista.map((x, i) => (
              <li key={`${x.usuario.id}-${x.boleto ?? i}`}>
                <span>
                  {x.usuario.alias}
                  {x.usuario.nombre ? <span className="px-g2-nota"> · {x.usuario.nombre}</span> : null}
                </span>
                <span className="cl-dato">{x.boleto !== undefined ? `N.º ${boleto(x.boleto, d.rifa.boletos)}` : "—"}</span>
                <span className="cl-dato">{pesos(x.valor)}</span>
              </li>
            ))}
          </ul>
        </details>
        <HistorialA7 eventos={d.historial} equipo={c.equipo} hrefBitacora={hrefBitacora(d.id)} />
      </div>
      <BarraAcciones razones={razones} botones={botones} />
    </>
  );
}

// ═════════════════════════════ Contracargos ═════════════════════════════

export function DetalleContracargoVista({ d, c }: { d: DetalleContracargo; c: ContextoA7 }) {
  const responder = presentar(d.acciones.responder, c.yo, c.equipo);
  const aceptar = presentar(d.acciones.aceptar, c.yo, c.equipo);
  const botones: ReactNode[] = [];
  if (responder.tipo === "boton") botones.push(<BotonEnlace key="r" href={accionHref(c, "responder")}>Responder con evidencia</BotonEnlace>);
  if (aceptar.tipo === "boton") botones.push(<BotonEnlace key="a" href={accionHref(c, "aceptar")} secundario>Aceptar contracargo y anular boleto</BotonEnlace>);
  return (
    <>
      <CabezaDetalle
        ids={`${d.id} · ${d.rifa.id} · ${d.rifa.nombre} · N.º ${boleto(d.boleto, d.rifa.boletos)}`}
        titulo={`Contracargo de ${d.usuario.alias}`}
        monto={pesos(d.valor)}
        vence={d.estado === "por_responder" ? <EtiquetaVence fecha={dia(d.vence)} urgente={d.vence <= c.hoy} /> : undefined}
        etiquetas={<EtiquetaA7 etiqueta={ETIQUETA_CONTRACARGO[d.estado]} />}
      />
      <div className="cl-detalle__cuerpo">
        {d.alerta && (
          <AvisoDetalle icono="alerta">
            Este contracargo está ligado a la alerta <span className="cl-dato">{d.alerta}</span> en Reclamos y fraude.{" "}
            <Link className="px-g2-enlace" href={`/reclamos?pestana=alertas&id=${d.alerta}`}>
              Ver alerta
            </Link>
          </AvisoDetalle>
        )}
        <section className="px-g2-seccion" aria-label="Pago">
          <h3 className="cl-cuerpo-fuerte">Pago</h3>
          <Datos
            datos={[
              { etiqueta: "Pagado", valor: fechaHora(d.pago.cuando) },
              { etiqueta: "Boleto", valor: `N.º ${boleto(d.boleto, d.rifa.boletos)} · nominativo a nombre de ${d.pago.nominativoA}` },
              { etiqueta: "Verificación del banco", valor: d.pago.verificacionBanco === "aprobada" ? "Aprobada" : "Sin verificación" },
              { etiqueta: "Recibido", valor: fechaHora(d.recibido) },
            ]}
          />
        </section>
        <section className="px-g2-seccion" aria-label="Motivo del banco">
          <h3 className="cl-cuerpo-fuerte">Motivo del banco</h3>
          <p className="cl-cuerpo">«{d.motivoBanco}»</p>
          <p className="px-g2-nota">
            Fecha límite para responder: <span className="cl-mono">{dia(d.vence)}</span>
          </p>
        </section>
        <section className="px-g2-seccion" aria-label="Evidencia">
          <h3 className="cl-cuerpo-fuerte">{d.respuesta ? "Evidencia enviada" : "Evidencia que se enviaría"}</h3>
          <ul className="px-chequeos">
            {d.evidencias.map((e) => {
              const enviada = d.respuesta ? d.respuesta.evidencias.includes(e.codigo) : e.disponible;
              return (
                <li key={e.codigo} className="px-chequeo">
                  {enviada ? <Icono nombre="check-circulo" /> : <span className="px-a7-circulo" aria-hidden="true" />}
                  <span className="px-chequeo__texto">
                    <span>
                      <span className="cl-oculto">{enviada ? "Disponible: " : "No disponible: "}</span>
                      <ConDatos texto={e.texto} />
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
        {d.respuesta && (
          <p className="px-g2-nota">
            Respondido por {nombrePersona(d.respuesta.quien, c.equipo)} el <span className="cl-mono">{fechaHora(d.respuesta.cuando)}</span>.
          </p>
        )}
        {d.aceptado && (
          <p className="px-g2-nota">
            Aceptado por {nombrePersona(d.aceptado.quien, c.equipo)} el <span className="cl-mono">{fechaHora(d.aceptado.cuando)}</span>. Motivo:{" "}
            {textoMotivo(d.aceptado.motivo.codigo)}.
          </p>
        )}
        <HistorialA7 eventos={d.historial} equipo={c.equipo} hrefBitacora={hrefBitacora(d.id)} />
      </div>
      <BarraAcciones razones={[]} botones={botones} />
    </>
  );
}

export type { Presentacion };
