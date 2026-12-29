import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { fuenteDeDatos, obtenerRepositorio } from "@/datos";
import type { IdMovimiento, IdRifa, IdUsuario, Loteria, Resultado } from "@/datos/tipos/comun";
import type { FiltroFinanzas } from "@/datos/tipos/dinero";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { ColaVacia, DetalleVacio } from "@/locales/estados";
import { cuando, fechaHora, NOMBRE_LOTERIA } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { Cola, EnlaceTexto, Herramientas, Pagina, PanelFiltros, Pestanas, VencenHoy } from "@/locales/marco";
import { exigirPantalla } from "@/locales/sesion";
import { tienePermiso } from "@/reglas/permisos";
import {
  FilasConciliacion, FilasContracargos, FilasDerechos, FilasDesembolsos, FilasDevoluciones, filtrosDe, idDesembolso, ROTULOS, Segmentos, SinFilas,
} from "@/locales/dinero/a7/cola";
import { cargosDerechos } from "@/locales/dinero/a7/cargos";
import { Comisiones } from "@/locales/dinero/a7/comisiones";
import {
  DetalleConciliacionVista, DetalleContracargoVista, DetalleDerechosVista, DetalleDesembolsoVista, DetalleDevolucionVista,
} from "@/locales/dinero/a7/detalles";
import {
  DialogosConciliacion, DialogosContracargo, DialogosDerechos, DialogosDesembolso, DialogosDevolucion,
} from "@/locales/dinero/a7/dialogos";
import { AYUDA, leerPestana, leerSegmento, NOMBRE_FILAS, PESTANAS, plural, RUTA, VACIO_SEGMENTO, type ContextoA7 } from "@/locales/dinero/a7/util";
import { AvisoSolos, DetallePagoSolo, DialogosSolos, FilasSolos } from "@/locales/dinero/a7/solos";
import { Nota } from "@/locales/dinero/piezas";
import { Libro } from "@/locales/servidor/finanzas";

export const metadata = { title: "Finanzas" };

const POR_PAGINA = 8;
const SIN_DIALOGO = { accion: undefined, partida: undefined, motivo: undefined, comprador: undefined, hoja: undefined };

/** Lectura del repositorio: sin permiso → /sin-permiso; cualquier otro error → error.tsx (ERR-503). */
function exigir<T>(r: Resultado<T>): T {
  if (r.ok) return r.valor;
  if (r.error === "sin_permiso") redirect("/sin-permiso");
  throw new Error(r.mensaje);
}

/**
 * A7 · Finanzas. Estados por URL:
 * `?id=MV-004812` · `?segmento=por_aprobar|retenidos|pagados` · `?filtros=1` ·
 * `?id=MV-004812&accion=aprobar|retener|liberar|pedir` ·
 * `?pestana=devoluciones&id=MV-004820&accion=aprobar|retener|compradores` · `?pestana=derechos&id=RF-00158&accion=pedir-saldo|verificar` ·
 * `?pestana=conciliacion&id=RF-00151&accion=anular-boleto|explicar|pedir-devolucion|abrir-caso&partida=MV-…` · `accion=conciliar` ·
 * `?pestana=contracargos&id=MV-004611&accion=responder|aceptar` · `?pestana=comisiones&periodo=2026-11`.
 */
export default async function Finanzas({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A7", "finanzas.ver");
  const repo = obtenerRepositorio();
  const pestana = leerPestana(param(p, "pestana"));
  const segmento = leerSegmento(param(p, "segmento"));
  const pagina = Math.max(1, Math.floor(Number(param(p, "pagina") ?? 1)) || 1);
  const q = param(p, "q")?.trim();
  const loteria = param(p, "loteria");
  const rifador = param(p, "rifador");
  const periodo = param(p, "periodo");
  const filtro: FiltroFinanzas = {
    pestana,
    pagina,
    porPagina: POR_PAGINA,
    ...(pestana === "desembolsos" ? { segmento, masDelUmbral: param(p, "umbral") === "1" } : {}),
    ...(q ? { busqueda: q } : {}),
    ...(loteria && loteria in NOMBRE_LOTERIA ? { loteria: loteria as Loteria } : {}),
    ...(rifador ? { rifador: rifador as IdUsuario } : {}),
    ...(pestana === "comisiones" && periodo ? { periodo } : {}),
  };
  // Con el servidor, las devoluciones solo se buscan: no reciben rifador ni lotería. Derechos y comisiones son otra tabla.
  const conApi = fuenteDeDatos() === "api";
  const seFiltra = !conApi || pestana === "desembolsos" || pestana === "conciliacion" || pestana === "contracargos";
  const [cola, equipo, tablero, todas, cuentas] = await Promise.all([
    repo.colaFinanzas(token, filtro).then(exigir),
    repo.equipo(),
    repo.tablero(token),
    // Para el filtro «Rifador»: los rifadores de la pestaña, sin los demás filtros.
    pestana === "comisiones" || segmento === "solos" || !seFiltra
      ? Promise.resolve(null)
      : repo.colaFinanzas(token, { pestana, ...(pestana === "desembolsos" ? { segmento } : {}), porPagina: 500 }).then(exigir),
    conApi ? repo.cuentasBancarias(token, "por_confirmar") : Promise.resolve(null),
  ]);

  const accion = param(p, "accion");
  const resumen = cola.resumen;
  const hoy = sesion.ahora.slice(0, 10);
  const marco = {
    titulo: "Finanzas",
    marcas: <VencenHoy n={tablero?.colas.find((x) => x.cola === "A7")?.vencenHoy ?? 0} />,
    descripcion: `${plural(resumen.pendientes, "pendiente", "pendientes")} · corte de la pasarela de ${cuando(resumen.corte.error?.mostrado ?? resumen.corte.cuando, sesion.ahora)}`,
    acciones: (
      <a className="cl-btn cl-btn--secundario" href={`${RUTA}/corte`} download>
        <Icono nombre="descargar" />
        Descargar el corte
      </a>
    ),
  };
  const pestanas = (aviso?: ReactNode) => (
    <>
      <Pestanas
        etiqueta="Pestañas de Finanzas"
        ruta={RUTA}
        parametros={p}
        actual={pestana}
        soltar={["q", "segmento", "umbral", "loteria", "rifador", "periodo", ...Object.keys(SIN_DIALOGO)]}
        pestanas={[
          ...PESTANAS.map((x) => ({ ...x, conteo: resumen.pestanas[x.codigo] ?? 0 })),
          ...(cuentas?.ok ? [{ codigo: "cuentas", texto: "Cuentas", conteo: cuentas.valor.filas.length, href: "/finanzas/cuentas" }] : []),
          ...(conApi ? [{ codigo: "cortes", texto: "Cortes", href: "/finanzas/cortes" }, { codigo: "por-revisar", texto: "Por revisar", href: "/finanzas/por-revisar" }] : []),
        ]}
      />
      {aviso && <div className="pn-aviso-paso">{aviso}</div>}
    </>
  );

  if (cola.pestana === "comisiones") {
    return (
      <Pagina {...marco} pestanas={pestanas()}>
        <Comisiones informe={cola.informe} />
      </Pagina>
    );
  }

  if (cola.pestana === "libro") {
    return (
      <Pagina {...marco} pestanas={pestanas()}>
        <Libro cual={cola.cual} repo={repo} token={token} p={p} hoy={hoy} puedePedir={tienePermiso(sesion, "finanzas.pedir")} />
      </Pagina>
    );
  }

  if (pestana === "desembolsos" && segmento === "solos") {
    const s = exigir(await repo.pagosSolos(token));
    const id = param(p, "id") ?? s.filas[0]?.rifa.id;
    const d = s.filas.find((x) => x.rifa.id === id);
    const pp: Parametros = id ? { ...p, id } : p;
    const accion = param(p, "accion");
    return (
      <Pagina
        {...marco}
        pestanas={pestanas(<AvisoSolos s={s} p={pp} />)}
        cola={
          <Cola
            etiqueta="Cola de pagos que salen solos"
            ruta={RUTA}
            parametros={p}
            herramientas={<Segmentos p={p} actual="solos" conteos={resumen.segmentos} />}
            rotulos={ROTULOS.desembolsos}
            total={s.filas.length}
            pagina={1}
            porPagina={Math.max(s.filas.length, 1)}
            vacia={<ColaVacia {...VACIO_SEGMENTO.solos} />}
          >
            <FilasSolos filas={s.filas} ahora={sesion.ahora} href={(x) => urlCon(RUTA, p, { id: x, ...SIN_DIALOGO })} {...(id ? { elegido: id } : {})} />
          </Cola>
        }
      >
        {d ? <DetallePagoSolo d={d} s={s} p={pp} ahora={sesion.ahora} /> : <DetalleVacio titulo="Elige un pago" texto="Aquí ves por qué sale solo y hasta cuándo puedes frenarlo." />}
        <DialogosSolos s={s} volver={urlCon(RUTA, pp, SIN_DIALOGO)} {...(d ? { d } : {})} {...(accion ? { accion } : {})} />
      </Pagina>
    );
  }

  const rifadores = new Map<string, string>();
  if (todas && todas.pestana !== "comisiones" && todas.pestana !== "libro") {
    for (const f of todas.filas.elementos as { rifa: { rifadorId: string; rifador: string } }[]) rifadores.set(f.rifa.rifadorId, f.rifa.rifador);
  }
  const listaRifadores = [...rifadores].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  const filtros = seFiltra ? filtrosDe(pestana, listaRifadores) : [];

  // Fila elegida: la de la URL o la primera de la cola.
  const ids: string[] =
    cola.pestana === "desembolsos" ? cola.filas.elementos.map(idDesembolso)
    : cola.pestana === "conciliacion" || cola.pestana === "derechos" ? cola.filas.elementos.map((f) => f.rifa.id)
    : cola.filas.elementos.map((f) => f.id);
  const filtrando = param(p, "filtros") === "1";
  const id = filtrando ? undefined : (param(p, "id") ?? ids[0]);
  const pp: Parametros = id ? { ...p, id } : p;
  const href = (x: string) => urlCon(RUTA, p, { id: x, filtros: undefined, ...SIN_DIALOGO });
  const volver = urlCon(RUTA, pp, SIN_DIALOGO);
  const c: ContextoA7 = { yo: sesion.persona.clave, equipo, p: pp, hoy, permisos: sesion.permisos };

  const propsFilas = { href, hoy, ...(id ? { elegido: id } : {}) };
  let filas: ReactNode;
  let detalle: ReactNode =
    pestana === "desembolsos" && segmento === "pagados" ? (
      <DetalleVacio titulo="Elige un desembolso" texto="Aquí ves el desglose, la cuenta y el comprobante." />
    ) : (
      <DetalleVacio titulo="Elige un movimiento" texto="Aquí ves el desglose y lo que falta para pagar." />
    );
  let dialogos: ReactNode = null;
  let aviso: ReactNode = null;
  const noEncontrado = (r: Resultado<unknown>) => {
    if (!r.ok && r.error === "sin_permiso") redirect("/sin-permiso");
    return <DetalleVacio titulo="No encontramos este movimiento" texto={r.ok ? "" : r.mensaje} />;
  };

  switch (cola.pestana) {
    case "desembolsos": {
      filas = <FilasDesembolsos filas={cola.filas.elementos} {...propsFilas} />;
      if (id) {
        const r = await repo.detalleDesembolso(token, id as IdMovimiento | IdRifa);
        if (r.ok) {
          detalle = <DetalleDesembolsoVista d={r.valor} c={c} />;
          dialogos = <DialogosDesembolso d={r.valor} c={c} volver={volver} {...(accion ? { accion } : {})} />;
        } else detalle = noEncontrado(r);
      }
      break;
    }
    case "conciliacion": {
      filas = <FilasConciliacion filas={cola.filas.elementos} {...(id ? { elegido: id } : {})} href={href} />;
      if (resumen.corte.error) {
        aviso = (
          <Nota rol="alert" accion={<a className="cl-enlace" href={urlCon(RUTA, pp, {})}>Reintentar</a>}>
            No pudimos leer el corte de la pasarela de hoy. Mostramos el del {fechaHora(resumen.corte.error.mostrado)}. {resumen.corte.error.codigo}
          </Nota>
        );
      }
      if (id) {
        const r = await repo.detalleConciliacion(token, id as IdRifa);
        if (r.ok) {
          detalle = <DetalleConciliacionVista d={r.valor} c={c} hrefExportar={`${RUTA}/partidas?rifa=${encodeURIComponent(r.valor.rifa.id)}`} />;
          const partida = param(p, "partida");
          dialogos = <DialogosConciliacion d={r.valor} c={c} volver={volver} {...(accion ? { accion } : {})} {...(partida ? { partidaId: partida } : {})} />;
        } else detalle = noEncontrado(r);
      }
      break;
    }
    case "derechos": {
      filas = <FilasDerechos filas={cola.filas.elementos} {...propsFilas} />;
      if (id) {
        const [r, parametros] = await Promise.all([repo.detalleDerechos(token, id as IdRifa), repo.parametros()]);
        if (r.ok) {
          detalle = <DetalleDerechosVista d={r.valor} c={c} cargos={cargosDerechos(parametros, r.valor.valor)} />;
          dialogos = <DialogosDerechos d={r.valor} c={c} volver={volver} {...(accion ? { accion } : {})} />;
        } else detalle = noEncontrado(r);
      }
      break;
    }
    case "devoluciones": {
      filas = <FilasDevoluciones filas={cola.filas.elementos} {...propsFilas} />;
      if (id) {
        const r = await repo.detalleDevolucion(token, id as IdMovimiento);
        if (r.ok) {
          detalle = <DetalleDevolucionVista d={r.valor} c={c} />;
          dialogos = <DialogosDevolucion d={r.valor} c={c} volver={volver} {...(accion ? { accion } : {})} />;
        } else detalle = noEncontrado(r);
      }
      break;
    }
    case "contracargos": {
      filas = <FilasContracargos filas={cola.filas.elementos} {...propsFilas} />;
      if (cola.alerta) {
        const n = resumen.pestanas.contracargos ?? 0;
        aviso = (
          <Nota accion={<EnlaceTexto href={`/reclamos?pestana=alertas&id=${cola.alerta}`}>Ver la alerta</EnlaceTexto>}>
            {n > 1 ? `Los ${n} contracargos por responder vienen de la misma alerta` : "El contracargo por responder viene de una alerta"}: {cola.alerta}.
          </Nota>
        );
      }
      if (id) {
        const r = await repo.detalleContracargo(token, id as IdMovimiento);
        if (r.ok) {
          detalle = <DetalleContracargoVista d={r.valor} c={c} />;
          dialogos = <DialogosContracargo d={r.valor} c={c} volver={volver} {...(accion ? { accion } : {})} />;
        } else detalle = noEncontrado(r);
      }
      break;
    }
  }

  const total = cola.filas.total;
  const [uno, varios] = NOMBRE_FILAS[cola.pestana];
  const desembolsos = cola.pestana === "desembolsos";
  return (
    <Pagina
      {...marco}
      pestanas={pestanas(aviso)}
      cola={
        <Cola
          etiqueta={`Cola de ${varios}`}
          ruta={RUTA}
          parametros={p}
          herramientas={
            <>
              {(seFiltra || pestana === "devoluciones") && <Herramientas ruta={RUTA} parametros={p} buscar="Rifa, rifador o movimiento" filtros={filtros} conservar={["pestana", "segmento"]} />}
              {desembolsos && <Segmentos p={p} actual={segmento} conteos={resumen.segmentos} />}
            </>
          }
          rotulos={ROTULOS[cola.pestana]}
          total={total}
          pagina={cola.filas.pagina}
          porPagina={cola.filas.porPagina}
          nota={AYUDA[cola.pestana]}
          vacia={<SinFilas p={p} pestana={cola.pestana} segmento={segmento} filtros={filtros} abiertos={resumen.segmentos.abiertos} />}
        >
          {filas}
        </Cola>
      }
    >
      {filtrando ? (
        <PanelFiltros ruta={RUTA} parametros={p} filtros={filtros} resultado={plural(total, uno, varios)} conservar={["pestana", "q", "segmento"]} />
      ) : (
        detalle
      )}
      {dialogos}
    </Pagina>
  );
}
