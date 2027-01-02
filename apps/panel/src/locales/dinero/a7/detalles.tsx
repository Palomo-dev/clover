/**
 * A7 Finanzas · detalle de cada pestaña (componentes de servidor sin estado): una tarjeta con
 * la cifra que decide, lo que falta, la cuenta, los datos, el historial y la barra de decisión.
 * Cada acción sale de `detalle.acciones`: botón, botón con candado y su razón, o nada
 * (lo que el rol no puede hacer no se muestra).
 */
import type { ReactNode } from "react";
import { Cifra, Datos, Detalle, Documentos, ListaReglas, Pliegue, SeccionDetalle, type ReglaPanel } from "@clover/ui-web";
import type { ClavePersona, DobleAprobacion, Permiso } from "@/datos/tipos/comun";
import {
  ETIQUETA_CONTRACARGO, ETIQUETA_DERECHOS, ETIQUETA_DESEMBOLSO, ETIQUETA_DEVOLUCION, TEXTO_REVISION, textoMotivo,
  type AccionPartida, type CargosDerechos, type ChequeoDesembolso, type DetalleConciliacion, type DetalleContracargo, type DetalleDerechos,
  type DetalleDesembolso, type DetalleDevolucion, type Partida, type UsuarioBreve,
} from "@/datos/tipos/dinero";
import { Historial, Razon, Sugerencia } from "@/locales/bloques";
import { urlCon } from "@/locales/cola";
import { boleto, cuando, fecha, fechaHora, numero, pesos, porcentaje } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BarraDecision, BotonConCandado, BotonEnlace, EnlaceTexto } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";
import { conNombres, conPunto, Cuenta, dia, diaVisto, nombrePersona, Nota, Pasos, pesosConSigno, pesosJuntos, type PasoLinea } from "../piezas";
import { CuentaLiquidacion, LiquidacionDerechos } from "./cargos";
import { EtiquetaA7 } from "./cola";
import { boletosDe, plural, presentar, puedeReintentar, RUTA, type ContextoA7 } from "./util";

const accionHref = (c: ContextoA7, accion: string, extra: Record<string, string | undefined> = {}) =>
  urlCon(RUTA, c.p, { accion, partida: undefined, motivo: undefined, ...extra });

const hrefBitacora = (q: string) => `/bitacora?q=${encodeURIComponent(q)}`;
const visto = (iso: string, c: ContextoA7) => cuando(iso, `${c.hoy}T23:00:00-05:00`);
const nombreDe = (u: UsuarioBreve) => u.nombre ?? u.alias;
/** «Pago incompleto · detalle»; si lo escrito ya empieza por el motivo, no se repite. */
const motivoCompleto = (m: { codigo: string; detalle?: string }) =>
  m.detalle?.startsWith(textoMotivo(m.codigo)) ? m.detalle : [textoMotivo(m.codigo), m.detalle].filter(Boolean).join(" · ");

// ───────────────────────────── Doble aprobación ─────────────────────────────

function pasosDoble(doble: DobleAprobacion | undefined, c: ContextoA7, quienes: string, sinLaSegunda = ""): PasoLinea[] {
  if (!doble) {
    return [
      { estado: "ahora", titulo: "Primera aprobación", detalle: quienes },
      { estado: "falta", titulo: "Segunda aprobación", detalle: "Otra persona" },
    ];
  }
  const nombre = (x: ClavePersona) => nombrePersona(x, c.equipo);
  const primera: PasoLinea = {
    estado: "hecho",
    titulo: `${nombre(doble.primera.quien)} aprobó`,
    detalle: `${fechaHora(doble.primera.cuando)} · ${motivoCompleto(doble.motivo)}`,
  };
  if (doble.rechazo) {
    return [primera, { estado: "falla", titulo: `${nombre(doble.rechazo.quien)} la rechazó`, detalle: `${fechaHora(doble.rechazo.cuando)} · ${motivoCompleto(doble.rechazo.motivo)}` }];
  }
  if (doble.segunda) return [primera, { estado: "hecho", titulo: `${nombre(doble.segunda.quien)} aprobó`, detalle: fechaHora(doble.segunda.cuando) }];
  return [primera, { estado: "ahora", titulo: "Falta la segunda aprobación", detalle: `${quienes}${sinLaSegunda}` }];
}

// ═════════════════════════════ Desembolsos ═════════════════════════════

const CHEQUEO: Record<ChequeoDesembolso["codigo"], { texto: string; corto: string; falta: string }> = {
  sorteo_confirmado: { texto: "Sorteo confirmado con dos fuentes", corto: "sorteo", falta: "El resultado está por confirmar" },
  ganador_verificado: { texto: "Ganador verificado", corto: "ganador", falta: "Falta verificar a quien ganó" },
  acta_firmada: { texto: "Acta de entrega firmada", corto: "acta", falta: "La entrega no está cerrada" },
  conciliacion: { texto: "Conciliación sin diferencias", corto: "conciliación", falta: "Quedan partidas por resolver" },
  sin_reclamos: { texto: "Sin contracargos ni reclamos", corto: "reclamos", falta: "Hay uno abierto" },
  cuenta_verificada: { texto: "Cuenta bancaria verificada", corto: "cuenta", falta: "Falta el certificado del banco" },
};

function notaChequeo(x: ChequeoDesembolso, totalBoletos: number): string | undefined {
  if (x.codigo === "ganador_verificado") return x.boleto !== undefined ? `Boleto ${boleto(x.boleto, totalBoletos)}` : undefined;
  if (!x.fecha) return undefined;
  if (x.codigo === "sorteo_confirmado") return fechaHora(x.fecha);
  if (x.codigo === "conciliacion") return `Corte ${fechaHora(x.fecha)}`;
  return x.codigo === "cuenta_verificada" ? `Certificado del ${dia(x.fecha)}` : fecha(x.fecha);
}

/** «Sorteo, ganador, acta y cuenta». */
function enLista(partes: string[]): string {
  const t = partes.length > 1 ? `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}` : (partes[0] ?? "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function Chequeos({ d }: { d: DetalleDesembolso }) {
  const regla = (x: ChequeoDesembolso): ReglaPanel => {
    const detalle = x.cumplido ? notaChequeo(x, d.liquidacion.boletos) : CHEQUEO[x.codigo].falta;
    return { clave: x.codigo, texto: CHEQUEO[x.codigo].texto, estado: x.cumplido ? "cumple" : "no-cumple", ...(detalle ? { detalle } : {}) };
  };
  const faltan = d.chequeos.filter((x) => !x.cumplido);
  const cumplen = d.chequeos.filter((x) => x.cumplido);
  return (
    <SeccionDetalle titulo="Antes de aprobar" accion={<EnlaceTexto href={`/entregas?id=${d.rifa.id}`}>Ver el acta</EnlaceTexto>}>
      {faltan.length > 0 && <ListaReglas reglas={faltan.map(regla)} />}
      {cumplen.length > 0 && (
        <Pliegue titulo={cumplen.length === 1 ? "1 condición cumple" : `${cumplen.length} condiciones cumplen`} detalle={enLista(cumplen.map((x) => CHEQUEO[x.codigo].corto))}>
          <ListaReglas reglas={cumplen.map(regla)} />
        </Pliegue>
      )}
    </SeccionDetalle>
  );
}

export function DesgloseDesembolso({ d }: { d: DetalleDesembolso }) {
  const l = d.liquidacion;
  const der = l.derechos;
  // Una rifa Verificada por Clover no paga derechos: ni la nota ni sus cargos.
  const conDerechos = l.aplicaDerechos !== false;
  const cuantos = `${numero(l.vendidos)} de ${numero(l.boletos)} boletos`;
  return (
    <>
      <SeccionDetalle titulo="Desglose">
        <Cuenta
          etiqueta="Desglose del desembolso"
          moneda={d.rifa.moneda}
          lineas={[
            { concepto: "Total emitido", nota: `${numero(l.boletos)} × ${pesos(l.precio, d.rifa.moneda)}`, monto: l.totalEmitido },
            ...(l.recaudadoPasarela === l.vendido
              ? [{ concepto: "Recaudado", nota: cuantos, monto: l.vendido }]
              : [
                  { concepto: "Vendido", nota: cuantos, monto: l.vendido },
                  ...(l.recaudadoPasarela === null ? [] : [{ concepto: "Recaudado en la pasarela", nota: l.conciliado ? undefined : "falta conciliar", monto: l.recaudadoPasarela }]),
                ]),
            // Pagada por adelantado: no se descuenta, y lo que sobró vuelve más abajo.
            ...(l.comision > 0 || !l.devolucionComision ? [{ concepto: "Comisión de Clover", nota: `${porcentaje(l.comisionPorcentaje)} de lo vendido`, monto: l.comision, resta: true }] : []),
            { concepto: "Pasarela", nota: `${porcentaje(l.pasarelaPorcentaje)} de lo vendido`, monto: l.pasarela, resta: true },
            { concepto: "Contracargos y devoluciones", monto: l.contracargosYDevoluciones, resta: true },
            ...(l.premioComprado ? [{ concepto: "Premio que compró Clover", monto: l.premioComprado, resta: true }] : []),
            ...(l.saldosOtrasRifas ? [{ concepto: "Saldos de otras rifas", nota: "devueltos después de pagarle", monto: l.saldosOtrasRifas, resta: true }] : []),
            ...(l.devolucionComision ? [{ concepto: "Comisión que se le devuelve", nota: "por lo no vendido", monto: l.devolucionComision }] : []),
            ...(conDerechos && l.devolucionDerechos ? [{ concepto: "Derechos que se le devuelven", nota: "por lo no vendido", monto: l.devolucionDerechos }] : []),
          ]}
          total={{ concepto: "Total a desembolsar", monto: l.neto }}
        />
        {conDerechos && (
          <Nota icono="banco">
            Los derechos ({pesos(der.valor, d.rifa.moneda)}, {porcentaje(der.porcentaje)} del total emitido)
            {der.pagados
              ? ` los pagó el rifador por adelantado el ${dia(der.pagados)}${der.movimiento ? `, ${der.movimiento}` : ""}${der.girados ? `, y se giraron el ${dia(der.girados)}` : ""}. `
              : " los paga el rifador por adelantado. "}
            {l.devolucionDerechos ? "Aquí solo vuelve lo que sobró." : "No se descuentan aquí."}
          </Nota>
        )}
      </SeccionDetalle>
      {conDerechos && der.cargos && <LiquidacionDerechos derechos={der.valor} cargos={der.cargos} />}
    </>
  );
}

/** Lo que dice bajo el valor, según lo que falta para que salga. */
function queSigue(d: DetalleDesembolso, cuenta: string): string {
  switch (d.estado) {
    case "retenido":
      return d.retencion?.causa === "manual" ? "No sale hasta que alguien lo libere" : "Se puede pedir cuando la entrega esté cerrada";
    case "por_pedir":
      return "La entrega está cerrada: ya se puede pedir";
    case "en_transferencia":
      return `Va en camino a la cuenta ${cuenta}`;
    case "pagado":
      return `Salió a la cuenta ${cuenta}`;
    case "devuelto_banco":
      return `El banco devolvió el pago a la cuenta ${cuenta}`;
    default:
      return d.aprobacionesRequeridas === 2 ? "Sale el mismo día de la segunda aprobación" : `Hasta ${pesosJuntos(20_000_000)} basta una aprobación`;
  }
}

function etiquetasDesembolso(d: DetalleDesembolso, c: ContextoA7): ReactNode {
  const r = d.retencion;
  if (d.estado === "retenido" && r) {
    if (r.causa === "manual") return <Etiq texto={`Retenido por ${nombrePersona(r.quien, c.equipo)}`} icono="candado" />;
    return (
      <>
        <Etiq texto="Retenido" icono="candado" />
        {r.causa === "sorteo" && <Etiq texto="Falta el sorteo" icono="reloj" />}
        {r.causa === "entrega" && r.vencida && <Etiq texto="La entrega venció" tono="alerta" icono="reloj" />}
      </>
    );
  }
  const abierto = d.estado === "por_aprobar" || d.estado === "aprobacion_1";
  return (
    <>
      {d.estado === "pagado" ? <Etiq texto="Pagado" tono="exito" icono="check" /> : <EtiquetaA7 etiqueta={ETIQUETA_DESEMBOLSO[d.estado]} />}
      {d.aprobacionesRequeridas === 2 ? <Etiq texto={`Más de ${pesos(20_000_000)}`} /> : abierto && <Etiq texto="Una aprobación" />}
    </>
  );
}

function venceDesembolso(d: DetalleDesembolso, c: ContextoA7): { etiqueta: string; valor: string } | undefined {
  const r = d.retencion;
  if (d.estado === "retenido" && r?.causa === "manual") return { etiqueta: "Retenido", valor: visto(r.cuando, c) };
  if (d.estado === "retenido" && r?.causa === "entrega") return { etiqueta: r.vencida ? "Entrega vencida" : "Entrega vence", valor: diaVisto(r.venceEntrega, c.hoy) };
  if (d.estado === "pagado") return d.pagado ? { etiqueta: "Pagado", valor: visto(d.pagado, c) } : undefined;
  return d.vence ? { etiqueta: "Vence", valor: diaVisto(d.vence, c.hoy) } : undefined;
}

export function DetalleDesembolsoVista({ d, c }: { d: DetalleDesembolso; c: ContextoA7 }) {
  const accion = (a: keyof DetalleDesembolso["acciones"]) => presentar(d.acciones[a], c.yo, c.equipo);
  const [aprobar, retener, liberar, pedir] = [accion("aprobar"), accion("retener"), accion("liberar"), accion("pedir")];
  const bloqueo = d.acciones.aprobar === true ? undefined : d.acciones.aprobar;
  const doble = d.aprobacionesRequeridas === 2;
  const porAprobar = d.estado === "por_aprobar" || d.estado === "aprobacion_1";
  /** Ve Finanzas pero no decide: los botones salen con candado y se dice quién lo hace. */
  const soloVe = porAprobar && bloqueo?.razon === "sin_permiso";
  const cuenta = d.cuenta.terminacion ? `•••• ${d.cuenta.terminacion}` : "del rifador";
  const textoAprobar = doble ? `Aprobar ${d.doble ? 2 : 1} de 2` : "Aprobar";
  const r = d.retencion;
  const manual = d.estado === "retenido" && r?.causa === "manual" ? r : undefined;
  const faltaEntrega = d.estado === "retenido" && !manual;

  const pidio = d.pidio && (d.pidio.quien === c.yo ? `Lo pediste tú el ${fechaHora(d.pidio.cuando)}.` : `Lo pidió ${nombrePersona(d.pidio.quien, c.equipo)} el ${fecha(d.pidio.cuando)}.`);
  const frase = soloVe
    ? undefined
    : aprobar.tipo === "boton" && doble && d.doble
      ? "Con tu aprobación se completan las dos."
      : liberar.tipo === "boton"
        ? "El rifador sabe que hay una revisión, sin el detalle."
        : porAprobar
          ? pidio
          : d.estado === "pagado"
            ? "El rifador recibió el aviso."
            : undefined;

  const botones: ReactNode[] = [];
  const razones: ReactNode[] = [];
  if (soloVe) {
    botones.push(<BotonConCandado key="r" id="fin-ver">Retener</BotonConCandado>, <BotonConCandado key="a" id="fin-ver">{textoAprobar}</BotonConCandado>);
    razones.push(<Razon key="v" id="fin-ver-razon">Puedes consultar Finanzas, pero no decidir. Eso lo hace el equipo de Finanzas.</Razon>);
  }
  if (retener.tipo === "boton") botones.push(<BotonEnlace key="retener" href={accionHref(c, "retener")}>Retener</BotonEnlace>);
  if (aprobar.tipo === "boton") botones.push(<BotonEnlace key="aprobar" tono="aprobar" href={accionHref(c, "aprobar")}>{textoAprobar}</BotonEnlace>);
  if (aprobar.tipo === "bloqueado") {
    botones.push(<BotonConCandado key="aprobar" id="fin-aprobar">{textoAprobar}</BotonConCandado>);
    razones.push(<Razon key="aprobar" id="fin-aprobar-razon">{aprobar.razon}</Razon>);
  }
  if (liberar.tipo === "boton") botones.push(<BotonEnlace key="liberar" tono="negro" href={accionHref(c, "liberar")}>Liberar</BotonEnlace>);
  if (faltaEntrega) botones.push(<BotonEnlace key="entrega" tono="negro" href={`/entregas?id=${d.rifa.id}`}>Ver la entrega</BotonEnlace>);
  if (pedir.tipo === "boton") botones.push(<BotonEnlace key="pedir" tono="negro" href={accionHref(c, "pedir")}>Pedir desembolso</BotonEnlace>);
  if (pedir.tipo === "bloqueado") {
    botones.push(<BotonConCandado key="pedir" id="fin-pedir">Pedir desembolso</BotonConCandado>);
    razones.push(<Razon key="pedir" id="fin-pedir-razon">{pedir.razon}</Razon>);
  }

  const noPueden = d.doble && [nombrePersona(d.doble.primera.quien, c.equipo), ...(d.pidio ? [`${nombrePersona(d.pidio.quien, c.equipo)}, que lo pidió`] : [])];
  const sinLaSegunda = noPueden ? `. No ${noPueden.length > 1 ? "pueden" : "puede"} darla ${noPueden.join(" ni ")}` : "";
  const pasos = pasosDoble(d.doble, c, "Finanzas o superadministrador", sinLaSegunda);
  if (d.estado === "en_transferencia") pasos.push({ estado: "ahora", titulo: "Pago en camino", detalle: "El banco ya tiene la orden" });
  if (d.estado === "pagado" && d.pagado) pasos.push({ estado: "hecho", titulo: "Pagado", detalle: fechaHora(d.pagado) });

  const chequeos = <Chequeos d={d} />;
  const faltaAlgo = d.chequeos.some((x) => !x.cumplido);
  const vence = venceDesembolso(d, c);
  return (
    <Detalle
      titulo={`Desembolso a ${d.cuenta.titular || d.rifa.rifador}`}
      referencia={[d.rifa.nombre, d.rifa.id, d.movimiento ?? "Sin solicitud"].join(" · ")}
      estado={etiquetasDesembolso(d, c)}
      {...(vence ? { vence } : {})}
      acciones={
        (botones.length > 0 || frase) && (
          <BarraDecision {...(frase ? { responsable: frase } : {})} {...(razones.length > 0 ? { notas: razones } : {})}>
            {botones}
          </BarraDecision>
        )
      }
    >
      <SeccionDetalle>
        <Cifra etiqueta="Total" valor={pesos(d.valor, d.rifa.moneda)} detalle={queSigue(d, cuenta)} />
      </SeccionDetalle>
      {doble && (porAprobar || d.doble) && (
        <SeccionDetalle titulo="Doble aprobación">
          <Pasos etiqueta="Doble aprobación" pasos={pasos} />
        </SeccionDetalle>
      )}
      {manual && (
        <SeccionDetalle titulo="Por qué se retuvo">
          <p>
            {textoMotivo(manual.motivo.codigo)}.{manual.motivo.detalle ? ` «${manual.motivo.detalle}»` : ""}
          </p>
        </SeccionDetalle>
      )}
      {faltaAlgo && chequeos}
      <DesgloseDesembolso d={d} />
      {!faltaAlgo && chequeos}
      {d.sugerencia && (
        <SeccionDetalle>
          <Sugerencia sugerencia={d.sugerencia} />
        </SeccionDetalle>
      )}
      <SeccionDetalle titulo="Cuenta de destino">
        <Datos
          columnas={3}
          filas={[
            { etiqueta: "Titular", valor: d.cuenta.titular || d.rifa.rifador, ...(d.cuenta.nit ? { nota: `NIT ${d.cuenta.nit}` } : {}) },
            { etiqueta: "Cuenta", valor: d.cuenta.terminacion ? `${d.cuenta.tipo === "ahorros" ? "Ahorros" : "Corriente"} •••• ${d.cuenta.terminacion}` : "Sin cuenta registrada" },
            { etiqueta: "Verificada", valor: d.cuenta.verificada ? dia(d.cuenta.verificada) : "Sin verificar" },
          ]}
        />
      </SeccionDetalle>
      <Historial eventos={conNombres(d.historial, { [d.rifa.rifadorId]: d.rifa.rifador })} equipo={c.equipo} hrefBitacora={hrefBitacora(d.movimiento ?? d.rifa.id)} />
    </Detalle>
  );
}

// ═════════════════════════════ Conciliación ═════════════════════════════

const ACCION_PARTIDA: Record<AccionPartida, { texto: string; accion: string; orden: number }> = {
  anular_boleto: { texto: "Anular el boleto", accion: "anular-boleto", orden: 0 },
  pedir_devolucion: { texto: "Pedir devolución", accion: "pedir-devolucion", orden: 1 },
  abrir_caso: { texto: "Abrir caso", accion: "abrir-caso", orden: 2 },
  marcar_explicada: { texto: "Marcar como explicada", accion: "explicar", orden: 3 },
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
  const acciones = accionesPartida(p, c).sort((a, b) => ACCION_PARTIDA[a].orden - ACCION_PARTIDA[b].orden);
  return (
    <li>
      <div className="pn-partida">
        <div>
          <b className="pn-fuerte">{p.usuario.alias}</b>
          {p.movimientos.length > 0 && ` · ${p.movimientos.join(" y ")}`}
          <p>
            {conPunto(p.detalle)}
            {p.nota && ` ${conPunto(p.nota)}`}
            {p.caso && (
              <>
                {" "}
                Caso <EnlaceTexto href={`/reclamos?id=${p.caso}`}>{p.caso}</EnlaceTexto>
              </>
            )}
          </p>
        </div>
        <div className="pn-partida__fin">
          <b>{pesosConSigno(p.valor)}</b>
          {p.estado === "abierta" ? <Etiq texto="Abierta" tono="activa" /> : <Etiq texto={p.estado === "explicada" ? "Explicada" : "Resuelta"} tono="exito" icono="check" />}
        </div>
      </div>
      {acciones.length > 0 && (
        <div className="pn-botones">
          {acciones.map((a) => (
            <BotonEnlace key={a} compacto tono={a === "anular_boleto" ? "rechazar" : "blanco"} href={accionHref(c, ACCION_PARTIDA[a].accion, { partida: p.id })}>
              {ACCION_PARTIDA[a].texto}
            </BotonEnlace>
          ))}
        </div>
      )}
    </li>
  );
}

export function DetalleConciliacionVista({ d, c, hrefExportar }: { d: DetalleConciliacion; c: ContextoA7; hrefExportar: string }) {
  const conciliar = presentar(d.acciones.conciliar, c.yo, c.equipo);
  const dif = d.diferencia;
  /** Con todas las partidas explicadas, la diferencia ya no es un problema. */
  const falla = dif !== 0 && (d.partidasAbiertas > 0 || d.lista.length === 0);
  const contra = d.pasarela.contracargos;
  const cerrada = d.estado === "conciliado";
  const nombres = Object.fromEntries([[d.rifa.rifadorId, d.rifa.rifador], ...d.lista.map((p) => [p.usuario.id, p.usuario.alias])]) as Record<string, string>;
  return (
    <Detalle
      titulo={`Conciliación de ${d.rifa.nombre}`}
      referencia={`${d.rifa.id} · ${d.rifa.rifador}`}
      estado={
        d.partidasAbiertas > 0 ? (
          <Etiq texto={plural(d.partidasAbiertas, "partida abierta", "partidas abiertas")} tono="activa" />
        ) : (
          <Etiq texto={cerrada ? "Conciliada" : "Sin partidas abiertas"} tono="exito" icono="check" />
        )
      }
      vence={{ etiqueta: "Corte", valor: visto(d.corte, c) }}
      acciones={
        <BarraDecision
          {...(conciliar.tipo === "boton" ? { responsable: "Todas las partidas tienen explicación." } : {})}
          {...(conciliar.tipo === "bloqueado" ? { notas: <Razon id="fin-conciliar-razon">{conciliar.razon}</Razon> } : {})}
        >
          <a className="cl-btn cl-btn--secundario" href={hrefExportar} download>
            <Icono nombre="descargar" />
            Exportar partidas
          </a>
          {conciliar.tipo === "bloqueado" && <BotonConCandado id="fin-conciliar">Conciliar</BotonConCandado>}
          {conciliar.tipo === "boton" && <BotonEnlace tono="aprobar" href={accionHref(c, "conciliar")}>Conciliar</BotonEnlace>}
        </BarraDecision>
      }
    >
      <SeccionDetalle>
        <Cifra
          etiqueta="Diferencia"
          valor={pesosConSigno(dif, d.rifa.moneda)}
          detalle={
            falla
              ? `La pasarela tiene ${dif > 0 ? "más" : "menos"} que los boletos emitidos`
              : d.lista.length > 0
                ? "Cada diferencia tiene explicación"
                : "Lo que cobró la pasarela coincide con los boletos emitidos"
          }
          {...(falla ? { className: "pn-cifra-falla" } : {})}
        />
      </SeccionDetalle>
      <SeccionDetalle>
        <div className="pn-rejilla-2">
          <div className="pn-caja-gris">
            <span className="pn-etiqueta">En Clover</span>
            <p className="pn-numero">{pesos(d.clover.valor, d.rifa.moneda)}</p>
            <p className="pn-tenue">{plural(d.clover.boletos, "boleto emitido", "boletos emitidos")}</p>
          </div>
          <div className="pn-caja-gris">
            <span className="pn-etiqueta">En la pasarela</span>
            <p className="pn-numero">{pesos(d.pasarela.valor, d.rifa.moneda)}</p>
            <p className="pn-tenue">{plural(d.pasarela.pagos, "pago aprobado", "pagos aprobados")}</p>
            {contra.cantidad > 0 && (
              <p className="pn-tenue">
                − {pesos(contra.valor, d.rifa.moneda)} en {plural(contra.cantidad, "contracargo", "contracargos")}: quedan {pesos(d.pasarela.neto, d.rifa.moneda)}
              </p>
            )}
          </div>
        </div>
      </SeccionDetalle>
      <SeccionDetalle titulo="Partidas">
        {d.lista.length === 0 ? (
          <p className="pn-tenue">Esta rifa no tiene partidas.</p>
        ) : (
          <ul className="pn-partidas" role="list">
            {d.lista.map((p) => (
              <PartidaVista key={p.id} p={p} c={c} />
            ))}
          </ul>
        )}
      </SeccionDetalle>
      {d.sugerencia && (
        <SeccionDetalle>
          <Sugerencia sugerencia={d.sugerencia} />
        </SeccionDetalle>
      )}
      <Historial eventos={conNombres(d.historial, nombres)} equipo={c.equipo} hrefBitacora={hrefBitacora(d.rifa.id)} />
    </Detalle>
  );
}

// ═════════════════════════════ Derechos ═════════════════════════════

/** `cargos`: liquidación A-21 sobre los derechos (la calcula la página con `repo.parametros()`). */
export function DetalleDerechosVista({ d, c, cargos }: { d: DetalleDerechos; c: ContextoA7; cargos?: CargosDerechos }) {
  const pedirSaldo = presentar(d.acciones.pedirSaldo, c.yo, c.equipo);
  const verificar = presentar(d.acciones.verificar, c.yo, c.equipo);
  const incompleto = d.estado === "pago_incompleto";
  const [ultimo, ...antes] = [...d.pagos].reverse();
  const cuenta = (
    <Cuenta
      etiqueta="Cuenta de los derechos"
          moneda={d.rifa.moneda}
      lineas={[
        { concepto: "Total emitido", nota: `${numero(d.boletos)} × ${pesos(d.precio, d.rifa.moneda)}`, monto: d.totalEmitido },
        { concepto: "Derechos", nota: `${porcentaje(d.porcentaje)} del total emitido`, monto: d.valor },
        ...d.pagos.map((x) => ({ concepto: "Consignado", nota: antes.length > 0 ? `${fechaHora(x.cuando)} · ${x.movimiento}` : fechaHora(x.cuando), monto: x.valor, resta: true })),
      ]}
      total={{ concepto: "Falta", monto: d.falta }}
    />
  );
  const cifra = incompleto
    ? { etiqueta: "Falta por pagar", valor: pesos(d.falta, d.rifa.moneda), detalle: "Sin el pago completo la rifa no se radica" }
    : {
        etiqueta: "Consignado",
        valor: pesos(d.consignado, d.rifa.moneda),
        detalle: `${d.consignado === d.valor ? "Coincide con los derechos" : `Los derechos son ${pesos(d.valor, d.rifa.moneda)}`}: ${porcentaje(d.porcentaje)} de ${pesosJuntos(d.totalEmitido, d.rifa.moneda)}`,
      };
  const hayBarra = pedirSaldo.tipo === "boton" || verificar.tipo !== "nada";
  return (
    <Detalle
      titulo={`Derechos de ${d.rifa.nombre}`}
      referencia={[d.rifa.id, d.rifa.rifador, ...(ultimo ? [ultimo.movimiento] : [])].join(" · ")}
      estado={
        d.estado === "verificado" || d.estado === "girado" ? (
          <Etiq texto={ETIQUETA_DERECHOS[d.estado].texto} tono="exito" icono="check" />
        ) : (
          <Etiq texto={ETIQUETA_DERECHOS[d.estado].texto} tono="activa" />
        )
      }
      vence={d.girado ? { etiqueta: "Girado", valor: diaVisto(d.girado, c.hoy) } : { etiqueta: "Próximo giro", valor: diaVisto(d.proximoGiro, c.hoy) }}
      acciones={
        hayBarra && (
          <BarraDecision
            {...(verificar.tipo === "boton" ? { responsable: "Compara el comprobante con el movimiento del banco." } : {})}
            {...(verificar.tipo === "bloqueado" ? { notas: <Razon id="fin-verificar-razon">{verificar.razon}</Razon> } : {})}
          >
            {pedirSaldo.tipo === "boton" && <BotonEnlace tono="negro" href={accionHref(c, "pedir-saldo")}>Pedir el saldo</BotonEnlace>}
            {verificar.tipo === "bloqueado" && <BotonConCandado id="fin-verificar">Verificar</BotonConCandado>}
            {verificar.tipo === "boton" && <BotonEnlace tono="aprobar" href={accionHref(c, "verificar")}>Verificar el pago</BotonEnlace>}
          </BarraDecision>
        )
      }
    >
      <SeccionDetalle>
        <Cifra {...cifra} />
      </SeccionDetalle>
      {incompleto && <SeccionDetalle titulo="Cuenta">{cuenta}</SeccionDetalle>}
      {incompleto && cargos && <LiquidacionDerechos derechos={d.valor} cargos={cargos} />}
      {d.pagos.length > 0 && (
        <SeccionDetalle titulo={d.pagos.length === 1 ? "Comprobante" : "Comprobantes"}>
          <Documentos
            items={d.pagos.map((x) => ({
              clave: x.movimiento,
              nombre: `Consignación ${d.rifa.id}`,
              detalle: `${x.comprobante.formato} · ${fechaHora(x.cuando)} · ${pesos(x.valor, d.rifa.moneda)}`,
            }))}
          />
        </SeccionDetalle>
      )}
      {(d.saldoPedido || d.verificado) && (
        <SeccionDetalle>
          {d.saldoPedido && (
            <p>
              {d.saldoPedido.quien === c.yo ? "Pediste" : `${nombrePersona(d.saldoPedido.quien, c.equipo)} pidió`} el saldo el {fechaHora(d.saldoPedido.cuando)}. {conPunto(motivoCompleto(d.saldoPedido.motivo))}
            </p>
          )}
          {d.verificado && (
            <p>
              {d.verificado.quien === c.yo ? "Verificaste" : `${nombrePersona(d.verificado.quien, c.equipo)} verificó`} el pago el {fechaHora(d.verificado.cuando)}.
            </p>
          )}
        </SeccionDetalle>
      )}
      {!incompleto && (
        <SeccionDetalle>
          <Pliegue
            icono={null}
            abierto={d.estado !== "por_verificar"}
            titulo="Cuenta y liquidación"
            detalle={cargos ? `Total a liquidar ${pesos(cargos.total, d.rifa.moneda)}` : `${porcentaje(d.porcentaje)} del total emitido`}
          >
            <div className="pn-cuentas">
              {cuenta}
              {cargos && <CuentaLiquidacion derechos={d.valor} cargos={cargos} />}
            </div>
          </Pliegue>
        </SeccionDetalle>
      )}
      <Historial eventos={conNombres(d.historial, { [d.rifa.rifadorId]: d.rifa.rifador })} equipo={c.equipo} hrefBitacora={hrefBitacora(d.rifa.id)} />
    </Detalle>
  );
}

// ═════════════════════════════ Devoluciones ═════════════════════════════

const EN_EL_DETALLE = 6;

/** Persona, boleto y valor. También en el diálogo «37 compradores». */
export function TablaCompradores({ d, lista, titulo }: { d: DetalleDevolucion; lista: DetalleDevolucion["lista"]; titulo: string }) {
  return (
    <table className="cl-tabla cl-tabla--estatica pn-tabla">
      <caption className="cl-oculto">{titulo}</caption>
      <thead>
        <tr>
          <th scope="col">Persona</th>
          <th scope="col">Boleto</th>
          <th scope="col" className="cl-tabla__num">Valor</th>
        </tr>
      </thead>
      <tbody>
        {lista.map((x, i) => (
          <tr key={`${x.usuario.id}-${x.boleto ?? i}`}>
            <td>
              {nombreDe(x.usuario)}
              {x.usuario.nombre && <span className="pn-tenue"> · {x.usuario.alias}</span>}
            </td>
            <td>{x.boleto !== undefined ? <span className="pn-boleto">{boleto(x.boleto, d.rifa.boletos)}</span> : "—"}</td>
            <td className="cl-tabla__num">{pesos(x.valor, d.rifa.moneda)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function DetalleDevolucionVista({ d, c }: { d: DetalleDevolucion; c: ContextoA7 }) {
  const aprobar = presentar(d.acciones.aprobar, c.yo, c.equipo);
  const retener = presentar(d.acciones.retener, c.yo, c.equipo);
  const porAprobar = d.estado === "por_aprobar" || d.estado === "aprobacion_1";
  const varios = d.destinatarios > 1;
  const texto = `Aprobar ${d.doble ? 2 : 1} de 2`;
  // Quien dio la primera ya no decide: ve la segunda con candado y su razón.
  const yaAprobo = d.acciones.aprobar !== true && d.acciones.aprobar.razon === "ya_aprobaste";
  const pidio = d.pidio.actor.tipo === "persona"
    ? `${d.pidio.actor.clave === c.yo ? "La pediste tú" : `La pidió ${nombrePersona(d.pidio.actor.clave, c.equipo)}`} el ${fecha(d.pidio.cuando)}.`
    : `La creó el sistema el ${fecha(d.pidio.cuando)}.`;
  // Lo que ya se dice en «Por qué» no se repite en el paso.
  const doble = d.doble && d.doble.motivo.detalle === d.motivo.detalle ? { ...d.doble, motivo: { codigo: d.doble.motivo.codigo, detalle: "" } } : d.doble;
  const cuenta = (
    <Cuenta
      etiqueta="Cuenta de la devolución"
          moneda={d.rifa.moneda}
      lineas={[
        { concepto: d.boletos === 1 ? "Boleto" : "Boletos", nota: `${numero(d.boletos)} × ${pesos(d.precio, d.rifa.moneda)}`, monto: d.boletos * d.precio },
        { concepto: "Comisión de Clover", ...(d.comision === 0 && d.motivo.codigo === "rifa_suspendida" ? { nota: "no se cobra en una rifa suspendida" } : {}), monto: d.comision, resta: true },
      ]}
      total={{ concepto: "Total a devolver", monto: d.valor }}
    />
  );
  const reintentar = puedeReintentar(d, c);
  const hayBarra = retener.tipo === "boton" || aprobar.tipo !== "nada" || reintentar;
  const nombres = Object.fromEntries([[d.rifa.rifadorId, d.rifa.rifador], ...d.lista.map((x) => [x.usuario.id, nombreDe(x.usuario)])]) as Record<string, string>;
  return (
    <Detalle
      titulo={`Devolución a ${varios ? `${numero(d.destinatarios)} compradores` : nombreDe(d.primerDestinatario)}`}
      referencia={`${d.rifa.nombre} · ${d.rifa.id} · ${d.id}`}
      estado={d.estado === "devuelta" ? <Etiq texto="Devuelta" tono="exito" icono="check" /> : <EtiquetaA7 etiqueta={ETIQUETA_DEVOLUCION[d.estado]} />}
      {...(d.pagada
        ? { vence: { etiqueta: "Devuelta", valor: diaVisto(d.pagada, c.hoy) } }
        : d.vence
          ? { vence: { etiqueta: "Vence", valor: diaVisto(d.vence, c.hoy) } }
          : {})}
      acciones={
        hayBarra && (
          <BarraDecision
            {...(aprobar.tipo === "boton" ? { responsable: d.doble ? "Con tu aprobación se completan las dos." : pidio } : {})}
            {...(aprobar.tipo === "bloqueado" ? { notas: <Razon id="fin-devolver-razon">{aprobar.razon}</Razon> } : {})}
          >
            {retener.tipo === "boton" && !yaAprobo && <BotonEnlace href={accionHref(c, "retener")}>Retener</BotonEnlace>}
            {reintentar && <BotonEnlace tono="negro" href={accionHref(c, "reintentar")}>Reintentar</BotonEnlace>}
            {aprobar.tipo === "boton" && <BotonEnlace tono="aprobar" href={accionHref(c, "aprobar")}>{texto}</BotonEnlace>}
            {aprobar.tipo === "bloqueado" && <BotonConCandado id="fin-devolver">{texto}</BotonConCandado>}
          </BarraDecision>
        )
      }
    >
      <SeccionDetalle>
        <Cifra
          etiqueta="Total"
          valor={pesos(d.valor, d.rifa.moneda)}
          detalle={d.estado === "retenida" ? "No sale hasta que alguien la libere" : varios ? "Cada uno recibe todo lo que pagó, al mismo medio de pago" : "Al mismo medio de pago"}
        />
      </SeccionDetalle>
      {d.estado === "retenida" && d.retencion && (
        <SeccionDetalle titulo="Por qué se retuvo">
          <p>
            {textoMotivo(d.retencion.motivo.codigo)}.{d.retencion.motivo.detalle ? ` «${d.retencion.motivo.detalle}»` : ""} La retuvo {nombrePersona(d.retencion.quien, c.equipo)} el{" "}
            {fechaHora(d.retencion.cuando)}.
          </p>
        </SeccionDetalle>
      )}
      {(porAprobar || d.doble) && (
        <SeccionDetalle titulo="Doble aprobación">
          <Pasos etiqueta="Doble aprobación" pasos={pasosDoble(doble, c, "Finanzas, Cumplimiento o superadministrador")} />
        </SeccionDetalle>
      )}
      <SeccionDetalle titulo="Por qué">
        <p className="pn-cuerpo">
          {conPunto(motivoCompleto(d.motivo).replace(" · ", ". "))}
          {d.contexto ? ` ${conPunto(mayuscula(d.contexto))}` : ""}
          {d.pidio.actor.tipo === "persona" && (aprobar.tipo !== "boton" || d.doble) ? ` ${pidio}` : ""}
        </p>
        {(d.caso || d.partida) && (
          <p className="pn-enlaces">
            {d.caso && <EnlaceTexto href={`/reclamos?id=${d.caso}`}>Caso {d.caso}</EnlaceTexto>}
            {d.partida && <EnlaceTexto href={`${RUTA}?pestana=conciliacion&id=${d.rifa.id}`}>Partida {d.partida}</EnlaceTexto>}
          </p>
        )}
      </SeccionDetalle>
      {varios ? (
        <>
          <SeccionDetalle titulo="Cuenta">{cuenta}</SeccionDetalle>
          <SeccionDetalle
            titulo="Compradores"
            {...(d.lista.length > EN_EL_DETALLE ? { accion: <EnlaceTexto href={accionHref(c, "compradores")}>Ver los {numero(d.lista.length)}</EnlaceTexto> } : {})}
          >
            <TablaCompradores d={d} lista={d.lista.slice(0, EN_EL_DETALLE)} titulo="Compradores que reciben la devolución" />
          </SeccionDetalle>
        </>
      ) : (
        <SeccionDetalle>
          <Pliegue icono={null} titulo="Cuenta y comprador" detalle={`${numero(d.boletos)} ${d.boletos === 1 ? "boleto" : "boletos"} × ${pesos(d.precio, d.rifa.moneda)}`}>
            {cuenta}
            <TablaCompradores d={d} lista={d.lista} titulo="Quién recibe la devolución" />
          </Pliegue>
        </SeccionDetalle>
      )}
      <Historial eventos={conNombres(d.historial, nombres)} equipo={c.equipo} hrefBitacora={hrefBitacora(d.id)} />
    </Detalle>
  );
}

// ═════════════════════════════ Contracargos ═════════════════════════════

function enQueVa(r: NonNullable<DetalleContracargo["respuesta"]>): string {
  if (r.envio === "enviada") return r.enviadaEn ? `Le llegó a la pasarela el ${fechaHora(r.enviadaEn)}.` : "Ya le llegó a la pasarela.";
  if (r.envio === "por_enviar") return "Sale hacia el banco en unos minutos.";
  if (r.envio === "rechazada") return "La pasarela no la recibió.";
  return "Todavía no le ha llegado al banco: falta conectar la pasarela de pagos.";
}

export function DetalleContracargoVista({ d, c }: { d: DetalleContracargo; c: ContextoA7 }) {
  const responder = presentar(d.acciones.responder, c.yo, c.equipo);
  const aceptar = presentar(d.acciones.aceptar, c.yo, c.equipo);
  const n = boletosDe(d);
  const varios = (d.boletos?.length ?? 1) > 1;
  const abierto = d.estado === "por_responder";
  const enviada = d.respuesta?.envio === "enviada";
  const vence = abierto
    ? { etiqueta: "Vence", valor: diaVisto(d.vence, c.hoy) }
    : d.aceptado
      ? { etiqueta: "Aceptado", valor: visto(d.aceptado.cuando, c) }
      : d.respuesta
        ? { etiqueta: "Respondido", valor: visto(d.respuesta.cuando, c) }
        : undefined;
  return (
    <Detalle
      titulo={`Contracargo de ${nombreDe(d.usuario)}`}
      referencia={`@${d.usuario.alias} · ${varios ? "boletos" : "boleto"} ${n} · ${d.rifa.id} · ${d.id}`}
      estado={<EtiquetaA7 etiqueta={ETIQUETA_CONTRACARGO[d.estado]} />}
      {...(vence ? { vence } : {})}
      acciones={
        (responder.tipo === "boton" || aceptar.tipo === "boton") && (
          <BarraDecision responsable="El banco decide.">
            {aceptar.tipo === "boton" && <BotonEnlace tono="rechazar" href={accionHref(c, "aceptar")}>{d.revision === "parcial_sin_numero" ? "Aceptar" : varios ? "Aceptar y anular boletos" : "Aceptar y anular boleto"}</BotonEnlace>}
            {responder.tipo === "boton" && <BotonEnlace tono="negro" href={accionHref(c, "responder")}>Responder con evidencia</BotonEnlace>}
          </BarraDecision>
        )
      }
    >
      <SeccionDetalle>
        <Cifra etiqueta="Total" valor={pesos(d.valor, d.rifa.moneda)} detalle={`«${d.motivoBanco}», dice el banco`} />
      </SeccionDetalle>
      {d.revision && (
        <SeccionDetalle titulo="Por revisar">
          <p>{TEXTO_REVISION[d.revision]}</p>
          {c.permisos.includes("finanzas.aprobar") && <BotonEnlace href={accionHref(c, "revisar")}>Marcar como revisado</BotonEnlace>}
        </SeccionDetalle>
      )}
      <SeccionDetalle titulo="Pago">
        <Datos
          columnas={3}
          filas={[
            { etiqueta: "Pagado", valor: fechaHora(d.pago.cuando) },
            { etiqueta: varios ? "Boletos" : "Boleto", valor: `${n}, a nombre de ${d.pago.nominativoA}` },
            d.pago.verificacionBanco
              ? { etiqueta: "Verificación del banco", valor: d.pago.verificacionBanco === "aprobada" ? "Aprobada" : "Sin verificación" }
              : { etiqueta: "Verificación del banco", valor: "—", nota: "La pasarela no nos lo dice" },
            { etiqueta: "Recibido", valor: fechaHora(d.recibido) },
            { etiqueta: "Rifa", valor: d.rifa.nombre },
            ...(d.alerta ? [{ etiqueta: "Alerta ligada", valor: <EnlaceTexto href={`/reclamos?pestana=alertas&id=${d.alerta}`}>{d.alerta}</EnlaceTexto> }] : []),
            ...(abierto ? [] : [{ etiqueta: "Límite del banco", valor: dia(d.vence) }]),
          ]}
        />
      </SeccionDetalle>
      <SeccionDetalle titulo={d.respuesta ? (enviada ? "Evidencia enviada" : "Evidencia elegida") : "Evidencia que podemos enviar"}>
        <ListaReglas
          reglas={d.evidencias.map((e) => {
            const va = d.respuesta ? d.respuesta.evidencias.includes(e.codigo) : e.disponible;
            // «Identidad verificada el 14/09/2026» → la fecha, en la segunda línea.
            const [, texto = e.texto, cuandoFue] = /^(.*) el (\d{2}\/\d{2}\/\d{4})$/.exec(e.texto) ?? [];
            return { clave: e.codigo, texto, ...(cuandoFue ? { detalle: cuandoFue } : {}), estado: va ? "cumple" : "falta", dice: d.respuesta ? (va ? (enviada ? "Enviada" : "Elegida") : enviada ? "No se envió" : "Sin marcar") : va ? "Lista" : "No la tenemos" };
          })}
        />
        {d.respuesta && (
          <p className="pn-tenue">
            Respondió {nombrePersona(d.respuesta.quien, c.equipo)} el {fechaHora(d.respuesta.cuando)}. {enQueVa(d.respuesta)}
          </p>
        )}
      </SeccionDetalle>
      {d.aceptado && (
        <SeccionDetalle titulo="Por qué se aceptó">
          <p>
            {conPunto(motivoCompleto(d.aceptado.motivo))} Lo aceptó {nombrePersona(d.aceptado.quien, c.equipo)} el {fechaHora(d.aceptado.cuando)}.
          </p>
        </SeccionDetalle>
      )}
      <Historial eventos={conNombres(d.historial, { [d.usuario.id]: nombreDe(d.usuario), [d.rifa.rifadorId]: d.rifa.rifador })} equipo={c.equipo} hrefBitacora={hrefBitacora(d.id)} />
    </Detalle>
  );
}
