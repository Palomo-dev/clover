import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { obtenerRepositorio } from "@/datos";
import type { IdMovimiento, IdRifa, IdUsuario, Loteria, Resultado } from "@/datos/tipos/comun";
import type { FiltroFinanzas } from "@/datos/tipos/dinero";
import { ColaVacia } from "@/locales/bloques";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { fechaHora, NOMBRE_LOTERIA } from "@/locales/formato";
import { exigirPantalla } from "@/locales/sesion";
import {
  AvisoCola, CabeceraFinanzas, ColaConciliacion, ColaContracargos, ColaDerechos, ColaDesembolsos, ColaDevoluciones,
  HerramientasCola, idDesembolso, PestanasFinanzas, PieCola,
} from "@/locales/dinero/a7/cola";
import { cargosDerechos } from "@/locales/dinero/a7/cargos";
import { Comisiones } from "@/locales/dinero/a7/comisiones";
import {
  DetalleConciliacionVista, DetalleContracargoVista, DetalleDerechosVista, DetalleDesembolsoVista, DetalleDevolucionVista,
} from "@/locales/dinero/a7/detalles";
import {
  DialogosConciliacion, DialogosContracargo, DialogosDerechos, DialogosDesembolso, DialogosDevolucion,
} from "@/locales/dinero/a7/dialogos";
import type { ContextoA7 } from "@/locales/dinero/a7/piezas-detalle";
import { AYUDA, leerPestana, leerSegmento, RUTA, VACIO } from "@/locales/dinero/a7/util";

export const metadata = { title: "Finanzas" };

const POR_PAGINA = 8;
const NUMERO_PALABRA = ["", "un", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez"];

/** Lectura del repositorio: sin permiso → /sin-permiso; cualquier otro error → error.tsx (ERR-503). */
function exigir<T>(r: Resultado<T>): T {
  if (r.ok) return r.valor;
  if (r.error === "sin_permiso") redirect("/sin-permiso");
  throw new Error(r.mensaje);
}

function DetalleNoEncontrado({ texto }: { texto: string }) {
  return (
    <div className="cl-detalle__cuerpo">
      <p className="cl-cuerpo cl-texto-2">{texto}</p>
    </div>
  );
}

/**
 * A7 · Finanzas. Estados por URL (plan/g2.md):
 * principal `?id=MV-004812` · 6.a `?pestana=conciliacion&id=RF-00151` · separación `?id=MV-004797` ·
 * 6.b `?id=MV-004812&accion=aprobar` · `accion=retener|liberar|pedir` ·
 * `?pestana=devoluciones&id=MV-004820&accion=aprobar|retener` · `?pestana=derechos&id=RF-00158&accion=pedir-saldo|verificar` ·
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
  const [cola, equipo, todas] = await Promise.all([
    repo.colaFinanzas(token, filtro).then(exigir),
    repo.equipo(),
    // Para el menú «Rifador»: los rifadores de la pestaña, sin los demás filtros.
    pestana === "comisiones"
      ? Promise.resolve(null)
      : repo.colaFinanzas(token, { pestana, ...(pestana === "desembolsos" ? { segmento } : {}), porPagina: 500 }).then(exigir),
  ]);

  const accion = param(p, "accion");
  const resumen = cola.resumen;
  const hrefCorte = `${RUTA}/corte`;
  const cabecera = (
    <>
      <CabeceraFinanzas resumen={resumen} hrefCorte={hrefCorte} />
      <PestanasFinanzas resumen={resumen} actual={pestana} />
    </>
  );

  if (cola.pestana === "comisiones") {
    return (
      <div className="px-g2-pagina px-a7">
        {cabecera}
        <Comisiones informe={cola.informe} />
      </div>
    );
  }

  const rifadores = new Map<string, string>();
  if (todas && todas.pestana !== "comisiones") {
    for (const f of todas.filas.elementos as { rifa: { rifadorId: string; rifador: string } }[]) rifadores.set(f.rifa.rifadorId, f.rifa.rifador);
  }
  const listaRifadores = [...rifadores].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  // Fila elegida: la de la URL o la primera de la cola.
  const ids: string[] =
    cola.pestana === "desembolsos" ? cola.filas.elementos.map(idDesembolso)
    : cola.pestana === "conciliacion" || cola.pestana === "derechos" ? cola.filas.elementos.map((f) => f.rifa.id)
    : cola.filas.elementos.map((f) => f.id);
  const id = param(p, "id") ?? ids[0];
  const pp: Parametros = id ? { ...p, id } : p;
  const href = (x: string) => urlCon(RUTA, p, { id: x, accion: undefined, partida: undefined, motivo: undefined });
  const volver = urlCon(RUTA, pp, { accion: undefined, partida: undefined, motivo: undefined });
  const c: ContextoA7 = { yo: sesion.persona.clave, equipo, p: pp, hoy: sesion.ahora.slice(0, 10), permisos: sesion.permisos };

  let tabla: ReactNode;
  let detalle: ReactNode = <DetalleNoEncontrado texto="Elige un elemento de la cola para ver su detalle." />;
  let dialogos: ReactNode = null;
  let aviso: ReactNode = null;
  const noEncontrado = (r: Resultado<unknown>) => {
    if (!r.ok && r.error === "sin_permiso") redirect("/sin-permiso");
    return <DetalleNoEncontrado texto={r.ok ? "" : r.mensaje} />;
  };

  switch (cola.pestana) {
    case "desembolsos": {
      tabla = <ColaDesembolsos filas={cola.filas.elementos} segmento={cola.segmento} elegido={id} href={href} />;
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
      tabla = <ColaConciliacion filas={cola.filas.elementos} elegido={id} href={href} />;
      if (resumen.corte.error) {
        aviso = (
          <AvisoCola alerta>
            No pudimos leer el corte de la pasarela de hoy. Mostramos el del <span className="cl-dato">{fechaHora(resumen.corte.error.mostrado)}</span>.{" "}
            <a className="px-g2-enlace" href={urlCon(RUTA, pp, {})}>
              Reintentar
            </a>{" "}
            <span className="cl-dato cl-texto-2">{resumen.corte.error.codigo}</span>
          </AvisoCola>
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
      tabla = <ColaDerechos filas={cola.filas.elementos} elegido={id} href={href} />;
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
      tabla = <ColaDevoluciones filas={cola.filas.elementos} elegido={id} href={href} />;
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
      tabla = <ColaContracargos filas={cola.filas.elementos} elegido={id} href={href} />;
      if (cola.alerta) {
        const n = resumen.pestanas.contracargos ?? 0;
        aviso = (
          <AvisoCola>
            {n > 1 ? `Los ${NUMERO_PALABRA[n] ?? n} contracargos por responder están ligados` : "El contracargo por responder está ligado"} a la alerta{" "}
            <span className="cl-dato">{cola.alerta}</span> en Reclamos y fraude.{" "}
            <a className="px-g2-enlace" href={`/reclamos?pestana=alertas&id=${cola.alerta}`}>
              Ver alerta
            </a>
          </AvisoCola>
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
  const conFiltros = !!(q || loteria || rifador || param(p, "umbral"));
  const textoVacio = conFiltros
    ? "No hay resultados con estos filtros."
    : cola.pestana === "desembolsos" && cola.segmento !== "por_aprobar"
      ? `No hay desembolsos ${{ abiertos: "abiertos", retenidos: "retenidos", pagados: "pagados", por_aprobar: "por aprobar" }[cola.segmento]}.`
      : VACIO[cola.pestana];

  return (
    <div className="px-g2-pagina px-a7">
      {cabecera}
      <div className="cl-panel-area">
        <section className="cl-panel-cola" aria-label="Cola">
          <HerramientasCola p={p} pestana={pestana} segmento={segmento} segmentos={resumen.segmentos} rifadores={listaRifadores} />
          {aviso}
          {cola.filas.elementos.length > 0 ? (
            tabla
          ) : (
            <div className="px-a7-vacio">
              <ColaVacia titulo={textoVacio} {...(conFiltros ? { texto: "Prueba con otra búsqueda o quita los filtros." } : {})} />
            </div>
          )}
          <PieCola ayuda={AYUDA[cola.pestana]} total={total} pagina={cola.filas.pagina} porPagina={cola.filas.porPagina} p={p} />
        </section>
        <aside className="cl-detalle" aria-label="Detalle">
          {detalle}
        </aside>
      </div>
      {dialogos}
    </div>
  );
}
